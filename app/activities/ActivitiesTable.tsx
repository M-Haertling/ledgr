'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { deleteActivity } from '@/lib/actions/activities';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import Icon from '@/app/components/Icon';
import { formatRowDate } from '@/lib/utils/date';
import BudgetBar from '@/app/components/BudgetBar';
import MultiSelect from '@/app/components/MultiSelect';
import SetupTable, { type SetupColumn } from '@/app/components/SetupTable';
import StatusBadge from '@/app/components/StatusBadge';
import { ACTIVITY_STATUSES } from '@/lib/utils/activityStatus';

type ActivityRow = {
  id: number;
  name: string;
  description: string | null;
  status: string;
  type: string | null;
  budget: number | null;
  updateCount: number;
  totalCost: number;
  startDate: string | null;
  endDate: string | null;
};

type SortCol = 'name' | 'status' | 'type' | 'startDate' | 'endDate' | 'updateCount' | 'totalCost';
type SortDir = 'asc' | 'desc';

const STATUS_OPTIONS = ACTIVITY_STATUSES.map((s) => ({ id: s, name: s }));

function sortValue(a: ActivityRow, col: SortCol): string | number {
  switch (col) {
    case 'name': return a.name.toLowerCase();
    case 'status': return a.status;
    case 'type': return a.type ?? '';
    case 'startDate': return a.startDate ?? '';
    case 'endDate': return a.endDate ?? '';
    case 'updateCount': return a.updateCount;
    case 'totalCost': return a.totalCost;
  }
}

const Dash = () => <span className="text-muted">—</span>;

export default function ActivitiesTable({ activities }: { activities: ActivityRow[] }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [sortCol, setSortCol] = useState<SortCol>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const handleSort = (col: SortCol) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const typeOptions = useMemo(
    () => [...new Set(activities.map((a) => a.type).filter((t): t is string => !!t))]
      .sort()
      .map((t) => ({ id: t, name: t })),
    [activities],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = activities.filter((a) =>
      (!q || a.name.toLowerCase().includes(q) || (a.description ?? '').toLowerCase().includes(q)) &&
      (statusFilter.length === 0 || statusFilter.includes(a.status)) &&
      (typeFilter.length === 0 || (!!a.type && typeFilter.includes(a.type))),
    );
    return rows.sort((a, b) => {
      const av = sortValue(a, sortCol);
      const bv = sortValue(b, sortCol);
      if (av === bv) return 0;
      const cmp = av < bv ? -1 : 1;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [activities, search, statusFilter, typeFilter, sortCol, sortDir]);

  const sortIndicator = (col: SortCol) =>
    sortCol !== col
      ? <span className="sort-indicator is-idle">↕</span>
      : <span className="sort-indicator">{sortDir === 'asc' ? '↑' : '↓'}</span>;

  const sortable = (label: string, col: SortCol, rest: Partial<SetupColumn> = {}): SetupColumn => ({
    label: <>{label} {sortIndicator(col)}</>,
    onSort: () => handleSort(col),
    ...rest,
  });

  const columns: SetupColumn[] = [
    sortable('Name', 'name'),
    sortable('Status', 'status', { width: '7rem' }),
    sortable('Type', 'type', { width: '7rem' }),
    sortable('Started', 'startDate', { width: '7rem' }),
    sortable('Finished', 'endDate', { width: '7rem' }),
    sortable('Updates', 'updateCount', { width: '6rem', align: 'right' }),
    sortable('Spent / budget', 'totalCost', { width: '15rem' }),
    { label: 'Actions', width: '6rem', srOnly: true },
  ];

  const hasFilters = statusFilter.length > 0 || typeFilter.length > 0 || !!search.trim();

  return (
    <div>
      <div className="filter-bar">
        <input
          type="search"
          className="form-input filter-search"
          placeholder="Search name or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search activities"
        />
        <MultiSelect label="Status" options={STATUS_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
        <MultiSelect label="Type" options={typeOptions} value={typeFilter} onChange={setTypeFilter} />
        {hasFilters && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => { setSearch(''); setStatusFilter([]); setTypeFilter([]); }}
          >
            Clear
          </button>
        )}
      </div>

      {activities.length === 0 ? (
        <div className="card empty-state"><p>No activities yet. Use “+ New activity” to start one.</p></div>
      ) : filtered.length === 0 ? (
        <div className="card empty-state"><p>No activities match your filters.</p></div>
      ) : (
        <SetupTable columns={columns}>
          <tbody>
            {filtered.map((a) => (
              <tr key={a.id}>
                <td>
                  <Link href={`/activities/${a.id}`} className="setup-link" title={a.name}>{a.name}</Link>
                  {a.description && <div className="setup-sub-line" title={a.description}>{a.description}</div>}
                </td>
                <td><StatusBadge status={a.status} /></td>
                <td>{a.type ? <span className="badge">{a.type}</span> : <Dash />}</td>
                <td className="nowrap">{a.startDate ? formatRowDate(a.startDate) : <Dash />}</td>
                <td className="nowrap">{a.endDate ? formatRowDate(a.endDate) : <Dash />}</td>
                <td className="num">{a.updateCount}</td>
                <td><BudgetBar spent={a.totalCost} budget={a.budget} /></td>
                <td>
                  <div className="row-actions">
                    <Link href={`/activities/${a.id}`} className="icon-btn" title="View" aria-label={`View ${a.name}`}>
                      <Icon name="eye" />
                    </Link>
                    <ConfirmDeleteButton
                      action={deleteActivity.bind(null, a.id)}
                      className="icon-btn icon-btn-danger"
                      label={<Icon name="trash" />}
                      confirmLabel="Delete?"
                      title="Delete (click twice)"
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </SetupTable>
      )}
    </div>
  );
}

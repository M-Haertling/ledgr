'use client';

import { useState } from 'react';
import type { PlannedRow, UploadPlan } from '@/lib/api/uploadImport';
import CategoryDot from '@/app/components/CategoryDot';
import TxAmount from '@/app/components/TxAmount';
import { formatRowDate } from '@/lib/utils/date';
import { pluralize } from '@/lib/utils/text';

type View = 'all' | 'new' | 'duplicate' | 'failed' | 'flagged';

const isFlagged = (r: PlannedRow) => r.status !== 'failed' && !!(r.repeatedInFile || r.balanceLine);

/** Which rows a fresh check imports: every new row. Duplicates are opt-in, failures can't be. */
export function defaultInclude(plan: UploadPlan): Set<number> {
  return new Set(plan.rows.filter(r => r.status === 'new').map(r => r.rowNumber));
}

/**
 * The upload check: every row of the file as it would be imported (date,
 * description, category, amount and direction), whether it's new, already in
 * the account, or invalid, with a checkbox per row for what gets imported.
 * Rows worth a second look are flagged: identical rows within the file, and
 * balance lines a bank adds that aren't purchases.
 */
export default function UploadCheck({
  plan,
  include,
  onChange,
}: {
  plan: UploadPlan;
  include: Set<number>;
  onChange: (next: Set<number>) => void;
}) {
  const { summary } = plan;
  const [view, setView] = useState<View>(summary.flagged > 0 ? 'flagged' : summary.new > 0 ? 'new' : 'all');

  const visible = plan.rows.filter(r =>
    view === 'all' ? true : view === 'flagged' ? isFlagged(r) : r.status === view);

  const toggle = (rowNumber: number) => {
    const next = new Set(include);
    if (next.has(rowNumber)) next.delete(rowNumber); else next.add(rowNumber);
    onChange(next);
  };

  const views: { key: View; label: string; count: number }[] = [
    { key: 'flagged', label: 'Needs a look', count: summary.flagged },
    { key: 'new', label: 'New', count: summary.new },
    { key: 'duplicate', label: 'Already imported', count: summary.duplicate },
    { key: 'failed', label: 'Failed', count: summary.failed },
    { key: 'all', label: 'All rows', count: summary.total },
  ];

  return (
    <div className="upload-check">
      <div className="stat-row mb-4">
        <div className="stat">
          <div className="stat-value text-success">{summary.new.toLocaleString()}</div>
          <div className="stat-label">New</div>
        </div>
        <div className="stat">
          <div className="stat-value text-muted">{summary.duplicate.toLocaleString()}</div>
          <div className="stat-label">Already imported</div>
        </div>
        <div className="stat">
          <div className={`stat-value ${summary.failed > 0 ? 'text-danger' : 'text-muted'}`}>{summary.failed.toLocaleString()}</div>
          <div className="stat-label">Failed</div>
        </div>
        <div className="stat">
          <div className={`stat-value ${summary.flagged > 0 ? 'text-warning' : 'text-muted'}`}>{summary.flagged.toLocaleString()}</div>
          <div className="stat-label">Needs a look</div>
        </div>
      </div>

      {summary.total > 0 && summary.failed === summary.total && (
        <div className="alert alert-error mb-4" role="alert">
          <strong>None of the rows could be read.</strong>
          <p>The column mapping doesn&apos;t fit this file — check which columns are mapped to Date, Description and Amount above, then check the file again.</p>
        </div>
      )}
      {summary.failed > 0 && summary.failed < summary.total && summary.failed * 2 >= summary.total && (
        <p className="form-error mb-2">Most rows failed; the column mapping may not fit this file.</p>
      )}

      {summary.flagged > 0 && (
        <p className="form-hint mb-2">
          Flagged rows are included unless you untick them. Identical rows in one file are usually real
          (two of the same charge on one day); a balance line is the bank moving a balance, not a purchase,
          so import it and mark it as a transfer, or leave it out.
        </p>
      )}

      <div className="chip-row mb-2" role="group" aria-label="Show rows">
        {views.filter(v => v.count > 0 || v.key === 'all').map(v => (
          <button
            key={v.key}
            type="button"
            className={`filter-chip${view === v.key ? ' active' : ''}`}
            aria-pressed={view === v.key}
            onClick={() => setView(v.key)}
          >
            {v.label} ({v.count.toLocaleString()})
          </button>
        ))}
      </div>

      <div className="table-container upload-check-table">
        <table className="table table-compact">
          <thead>
            <tr>
              <th className="upload-check-select"><span className="sr-only">Import</span></th>
              <th className="upload-check-date">Date</th>
              <th>Description</th>
              <th className="upload-check-category">Category</th>
              <th className="num upload-check-amount">Amount</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr><td colSpan={5} className="empty-state">No rows here.</td></tr>
            )}
            {visible.map(r => (
              <tr key={r.rowNumber} className={isFlagged(r) ? 'upload-row-flagged' : undefined}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Import row ${r.rowNumber}`}
                    checked={include.has(r.rowNumber)}
                    disabled={r.status === 'failed'}
                    onChange={() => toggle(r.rowNumber)}
                  />
                </td>
                {r.status === 'failed' ? (
                  <td colSpan={4}>
                    <div className="text-muted cell-ellipsis" title={r.cells?.join(', ')}>
                      {r.cells?.filter(Boolean).join(' · ') || '(empty row)'}
                    </div>
                    <div className="upload-check-note">
                      <span className="badge upload-status-failed">{r.reason}</span>
                      <span>Row {r.rowNumber}</span>
                    </div>
                  </td>
                ) : (
                  <>
                    <td>{r.date ? formatRowDate(new Date(`${r.date}T00:00:00Z`)) : ''}</td>
                    <td>
                      <div className="upload-check-desc">{r.description}</div>
                      <div className="upload-check-note">
                        {r.status === 'new'
                          ? <span className="badge upload-status-new">New</span>
                          : <span className="badge" title="The account already has this transaction. Tick the box to import another copy.">Already imported</span>}
                        {r.repeatedInFile && <span className="text-warning">Appears {r.repeatedInFile} times in this file</span>}
                        {r.balanceLine && <span className="text-warning">Looks like a balance line, not a purchase</span>}
                        <span>Row {r.rowNumber}</span>
                      </div>
                    </td>
                    <td>
                      {r.category ? (
                        <span className="category-label"><CategoryDot color={r.category.color} />{r.category.name}</span>
                      ) : (
                        <span className="text-muted">Uncategorized</span>
                      )}
                    </td>
                    <td className="num"><TxAmount amount={r.amount ?? 0} isCredit={!!r.isCredit} /></td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="form-hint mt-2">
        {pluralize(include.size, 'row')} selected to import.
        {summary.duplicate > 0 && ' Rows already in the account are left out; tick one to import another copy.'}
      </p>
    </div>
  );
}

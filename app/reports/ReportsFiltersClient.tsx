'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import MultiSelect from '@/app/components/MultiSelect';
import FilterBar from '@/app/components/FilterBar';
import PeriodPicker, { type PeriodValue } from '@/app/components/PeriodPicker';
import type { Period } from '@/lib/utils/period';

type CategoryOption = { id: number; name: string; color?: string | null; isParent?: boolean; indent?: boolean };

/** Reports open on the year so far. */
const REPORTS_DEFAULT_PERIOD: Period = 'ytd';

type ReportsFiltersClientProps = {
  period: Period;
  /** Custom-period dates (YYYY-MM-DD); blank for presets. */
  fromValue: string;
  toValue: string;
  initialAccountIds: string[];
  initialCategoryIds: string[];
  initialTagIds: string[];
  initialIncludeUncategorized: boolean;
  groupBy: 'category' | 'parent';
  accounts: { id: number; name: string; color: string | null }[];
  categoryOptions: CategoryOption[];
  tags: { id: number; name: string }[];
};

type State = {
  period: PeriodValue;
  groupBy: string;
  accountIds: string[];
  categoryIds: string[];
  tagIds: string[];
  includeUncategorized: boolean;
};

/** The Reports filter row (shared `FilterBar`) with the Category/Group view toggle at its end. Every change applies at once. */
export default function ReportsFiltersClient({
  period: initialPeriod,
  fromValue,
  toValue,
  initialAccountIds,
  initialCategoryIds,
  initialTagIds,
  initialIncludeUncategorized,
  groupBy,
  accounts,
  categoryOptions,
  tags,
}: ReportsFiltersClientProps) {
  const initialPeriodValue: PeriodValue = { period: initialPeriod, from: fromValue, to: toValue };
  const [period, setPeriod] = useState<PeriodValue>(initialPeriodValue);
  const [accountIds, setAccountIds] = useState<string[]>(initialAccountIds);
  const [categoryIds, setCategoryIds] = useState<string[]>(initialCategoryIds);
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds);
  const [includeUncategorized, setIncludeUncategorized] = useState<boolean>(initialIncludeUncategorized);

  const router = useRouter();

  // Re-sync from the URL during render whenever the incoming filters change,
  // instead of mirroring props in effects.
  const incomingKey = JSON.stringify([initialPeriod, fromValue, toValue, initialAccountIds, initialCategoryIds, initialTagIds, initialIncludeUncategorized]);
  const [syncedKey, setSyncedKey] = useState(incomingKey);
  if (incomingKey !== syncedKey) {
    setSyncedKey(incomingKey);
    setPeriod(initialPeriodValue);
    setAccountIds(initialAccountIds);
    setCategoryIds(initialCategoryIds);
    setTagIds(initialTagIds);
    setIncludeUncategorized(initialIncludeUncategorized);
  }

  /** Navigate with the current filters plus `o`. */
  function apply(o: Partial<State> = {}) {
    const s: State = { period, groupBy, accountIds, categoryIds, tagIds, includeUncategorized, ...o };
    const params = new URLSearchParams();
    if (s.period.period !== REPORTS_DEFAULT_PERIOD) params.set('period', s.period.period);
    if (s.period.period === 'custom') {
      if (s.period.from) params.set('from', s.period.from);
      if (s.period.to) params.set('to', s.period.to);
    }
    if (s.accountIds.length) params.set('accountIds', s.accountIds.join(','));
    if (s.categoryIds.length) params.set('categoryIds', s.categoryIds.join(','));
    if (s.tagIds.length) params.set('tagIds', s.tagIds.join(','));
    if (!s.includeUncategorized) params.set('includeUncategorized', 'false');
    // By group is the page's default, so only By category goes in the URL.
    if (s.groupBy === 'category') params.set('groupBy', 'category');
    const qs = params.toString();
    router.push(`/reports${qs ? `?${qs}` : ''}`);
  }

  const handleClear = () => {
    const cleared = { period: { period: REPORTS_DEFAULT_PERIOD, from: '', to: '' }, accountIds: [], categoryIds: [], tagIds: [], includeUncategorized: true };
    setPeriod(cleared.period);
    setAccountIds([]);
    setCategoryIds([]);
    setTagIds([]);
    setIncludeUncategorized(true);
    apply(cleared);
  };

  const hasFilters = period.period !== REPORTS_DEFAULT_PERIOD || accountIds.length > 0 || categoryIds.length > 0 || tagIds.length > 0 || !includeUncategorized;

  return (
    <FilterBar
      hasFilters={hasFilters}
      onClear={handleClear}
      end={
        <div className="btn-group" role="group" aria-label="View by">
          <button
            type="button"
            className={`btn btn-sm ${groupBy === 'category' ? 'active' : ''}`}
            aria-pressed={groupBy === 'category'}
            onClick={() => apply({ groupBy: 'category' })}
          >
            By category
          </button>
          <button
            type="button"
            className={`btn btn-sm ${groupBy === 'parent' ? 'active' : ''}`}
            aria-pressed={groupBy === 'parent'}
            onClick={() => apply({ groupBy: 'parent' })}
          >
            By group
          </button>
        </div>
      }
    >
      <PeriodPicker
        value={period}
        defaultPeriod={REPORTS_DEFAULT_PERIOD}
        onChange={(next) => {
          setPeriod(next);
          if (next.period !== 'custom' || next.from || next.to) apply({ period: next });
        }}
      />
      <MultiSelect
        label="Accounts"
        options={accounts.map(a => ({ id: a.id, name: a.name, color: a.color, isAccount: true }))}
        value={accountIds}
        onChange={(ids) => { setAccountIds(ids); apply({ accountIds: ids }); }}
      />
      <MultiSelect
        label="Categories"
        options={categoryOptions}
        value={categoryIds}
        onChange={(ids) => { setCategoryIds(ids); apply({ categoryIds: ids }); }}
      />
      <MultiSelect
        label="Tags"
        options={tags.map(t => ({ id: t.id, name: `#${t.name}` }))}
        value={tagIds}
        onChange={(ids) => { setTagIds(ids); apply({ tagIds: ids }); }}
      />
      <button
        type="button"
        className={`filter-chip${!includeUncategorized ? ' active' : ''}`}
        aria-pressed={!includeUncategorized}
        onClick={() => { setIncludeUncategorized(!includeUncategorized); apply({ includeUncategorized: !includeUncategorized }); }}
        title="Leave uncategorized transactions out of every total"
      >
        Exclude uncategorized
      </button>
    </FilterBar>
  );
}

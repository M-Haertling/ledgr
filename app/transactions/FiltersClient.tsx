'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import MultiSelect from '@/app/components/MultiSelect';
import FilterBar from '@/app/components/FilterBar';
import PeriodPicker, { type PeriodValue } from '@/app/components/PeriodPicker';
import type { Period } from '@/lib/utils/period';

type CategoryOption = { id: number; name: string; color?: string | null; isParent?: boolean; indent?: boolean };

/** Transactions show every date unless a period is chosen. */
const TRANSACTIONS_DEFAULT_PERIOD: Period = 'all';

type FiltersClientProps = {
  initialSearch: string;
  initialPeriod: Period;
  /** Custom-period dates (YYYY-MM-DD); blank for presets. */
  initialFrom: string;
  initialTo: string;
  initialType: string;
  initialUncategorized: boolean;
  initialAccountIds: string[];
  initialCategoryIds: string[];
  initialTagIds: string[];
  sortCol: string;
  sortDir: string;
  /** Active upload filter (from the Upload History "View" link); kept by every change, dropped by Clear filters. */
  uploadId?: number;
  accounts: { id: number; name: string; color: string | null }[];
  categoryOptions: CategoryOption[];
  tags: { id: number; name: string }[];
};

type FilterState = {
  search: string;
  period: PeriodValue;
  type: string;
  uncategorized: boolean;
  accountIds: string[];
  categoryIds: string[];
  tagIds: string[];
};

const SEARCH_DEBOUNCE_MS = 350;

/** The Transactions filter row (shared `FilterBar`). Filters apply as they change; search is debounced. */
export default function FiltersClient({
  initialSearch,
  initialPeriod,
  initialFrom,
  initialTo,
  initialType,
  initialUncategorized,
  initialAccountIds,
  initialCategoryIds,
  initialTagIds,
  sortCol,
  sortDir,
  uploadId,
  accounts,
  categoryOptions,
  tags,
}: FiltersClientProps) {
  const initialPeriodValue: PeriodValue = { period: initialPeriod, from: initialFrom, to: initialTo };
  const [search, setSearch] = useState(initialSearch);
  const [period, setPeriod] = useState<PeriodValue>(initialPeriodValue);
  const [type, setType] = useState(initialType);
  const [uncategorized, setUncategorized] = useState(initialUncategorized);
  const [accountIds, setAccountIds] = useState<string[]>(initialAccountIds);
  const [categoryIds, setCategoryIds] = useState<string[]>(initialCategoryIds);
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds);

  const router = useRouter();
  const lastPushedSearch = useRef(initialSearch);

  // Re-sync from the URL (back/forward, links) during render whenever the
  // incoming filters change, instead of mirroring props in effects.
  const incomingKey = JSON.stringify([
    initialSearch, initialPeriod, initialFrom, initialTo, initialType, initialUncategorized,
    initialAccountIds, initialCategoryIds, initialTagIds,
  ]);
  const [syncedKey, setSyncedKey] = useState(incomingKey);
  if (incomingKey !== syncedKey) {
    setSyncedKey(incomingKey);
    setSearch(initialSearch);
    setPeriod(initialPeriodValue);
    setType(initialType);
    setUncategorized(initialUncategorized);
    setAccountIds(initialAccountIds);
    setCategoryIds(initialCategoryIds);
    setTagIds(initialTagIds);
  }
  useEffect(() => { lastPushedSearch.current = initialSearch; }, [initialSearch]);

  // The latest filters, read through a ref so the debounced search push (scheduled
  // in an earlier render) can't overwrite a filter changed while it was waiting.
  const currentRef = useRef<FilterState>({ search, period, type, uncategorized, accountIds, categoryIds, tagIds });
  currentRef.current = { search, period, type, uncategorized, accountIds, categoryIds, tagIds };

  /** Navigate with the current filters plus `overrides`; always returns to page 1. */
  const apply = (overrides: Partial<FilterState> = {}, keepUpload = true) => {
    const s = { ...currentRef.current, ...overrides };
    lastPushedSearch.current = s.search;
    const params = new URLSearchParams();
    if (s.search) params.set('search', s.search);
    if (s.period.period !== TRANSACTIONS_DEFAULT_PERIOD) params.set('period', s.period.period);
    if (s.period.period === 'custom') {
      if (s.period.from) params.set('from', s.period.from);
      if (s.period.to) params.set('to', s.period.to);
    }
    if (s.type) params.set('type', s.type);
    if (s.uncategorized) params.set('uncategorized', 'true');
    if (s.accountIds.length) params.set('accountIds', s.accountIds.join(','));
    if (s.categoryIds.length) params.set('categoryIds', s.categoryIds.join(','));
    if (s.tagIds.length) params.set('tagIds', s.tagIds.join(','));
    if (keepUpload && uploadId) params.set('uploadId', String(uploadId));
    if (sortCol !== 'date') params.set('sortCol', sortCol);
    if (sortDir !== 'desc') params.set('sortDir', sortDir);
    const qs = params.toString();
    router.push(`/transactions${qs ? `?${qs}` : ''}`);
  };

  // Debounced search: wait for typing to pause, and skip when the URL already has this value.
  useEffect(() => {
    if (search === lastPushedSearch.current) return;
    const t = setTimeout(() => {
      lastPushedSearch.current = search;
      apply({ search });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const hasFilters = !!(
    search || period.period !== TRANSACTIONS_DEFAULT_PERIOD || type || uncategorized ||
    accountIds.length || categoryIds.length || tagIds.length || uploadId
  );

  const handleClear = () => {
    const cleared: FilterState = {
      search: '',
      period: { period: TRANSACTIONS_DEFAULT_PERIOD, from: '', to: '' },
      type: '',
      uncategorized: false,
      accountIds: [],
      categoryIds: [],
      tagIds: [],
    };
    setSearch('');
    setPeriod(cleared.period);
    setType('');
    setUncategorized(false);
    setAccountIds([]);
    setCategoryIds([]);
    setTagIds([]);
    apply(cleared, false);
  };

  return (
    <FilterBar
      search={{
        value: search,
        onChange: setSearch,
        placeholder: 'Search description & notes (* is a wildcard)',
        label: 'Search transactions',
      }}
      hasFilters={hasFilters}
      onClear={handleClear}
    >
      <PeriodPicker
        value={period}
        defaultPeriod={TRANSACTIONS_DEFAULT_PERIOD}
        onChange={(next) => {
          setPeriod(next);
          // A custom period waits for at least one date before filtering.
          if (next.period !== 'custom' || next.from || next.to) apply({ period: next });
        }}
      />
      <select
        className={`form-select${type ? ' is-active' : ''}`}
        value={type}
        aria-label="Type"
        onChange={e => { setType(e.target.value); apply({ type: e.target.value }); }}
      >
        <option value="">All types</option>
        <option value="credit">Money in</option>
        <option value="debit">Money out</option>
        <option value="transfer">Transfers</option>
      </select>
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
        className={`filter-chip${uncategorized ? ' active' : ''}`}
        aria-pressed={uncategorized}
        onClick={() => { setUncategorized(!uncategorized); apply({ uncategorized: !uncategorized }); }}
        title="Show only transactions that still need a category"
      >
        Uncategorized only
      </button>
    </FilterBar>
  );
}

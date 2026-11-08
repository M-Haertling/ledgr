'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import MultiSelect from './MultiSelect';

type CategoryOption = { id: number; name: string; color?: string | null; isParent?: boolean; indent?: boolean };

type FiltersClientProps = {
  initialSearch: string;
  initialFrom: string;
  initialTo: string;
  initialType: string;
  initialUncategorized: boolean;
  initialAccountIds: string[];
  initialCategoryIds: string[];
  initialTagIds: string[];
  sortCol: string;
  sortDir: string;
  /** Active upload filter (from the Upload History "View" link); kept by every change, dropped by Clear. */
  uploadId?: number;
  accounts: { id: number; name: string }[];
  categoryOptions: CategoryOption[];
  tags: { id: number; name: string }[];
};

type FilterState = {
  search: string;
  from: string;
  to: string;
  type: string;
  uncategorized: boolean;
  accountIds: string[];
  categoryIds: string[];
  tagIds: string[];
};

const SEARCH_DEBOUNCE_MS = 350;

/** Filters apply as they change (search is debounced); there is no Filter button. */
export default function FiltersClient({
  initialSearch,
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
  const [search, setSearch] = useState(initialSearch);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [type, setType] = useState(initialType);
  const [uncategorized, setUncategorized] = useState(initialUncategorized);
  const [accountIds, setAccountIds] = useState<string[]>(initialAccountIds);
  const [categoryIds, setCategoryIds] = useState<string[]>(initialCategoryIds);
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds);

  const router = useRouter();
  const lastPushedSearch = useRef(initialSearch);

  // Re-sync from the URL (back/forward, Clear, links) during render whenever the
  // incoming filters change, instead of mirroring props in effects.
  const incomingKey = JSON.stringify([
    initialSearch, initialFrom, initialTo, initialType, initialUncategorized,
    initialAccountIds, initialCategoryIds, initialTagIds,
  ]);
  const [syncedKey, setSyncedKey] = useState(incomingKey);
  if (incomingKey !== syncedKey) {
    setSyncedKey(incomingKey);
    setSearch(initialSearch);
    setFrom(initialFrom);
    setTo(initialTo);
    setType(initialType);
    setUncategorized(initialUncategorized);
    setAccountIds(initialAccountIds);
    setCategoryIds(initialCategoryIds);
    setTagIds(initialTagIds);
  }
  useEffect(() => { lastPushedSearch.current = initialSearch; }, [initialSearch]);

  // The latest filters, read through a ref so the debounced search push (scheduled
  // in an earlier render) can't overwrite a filter changed while it was waiting.
  const currentRef = useRef<FilterState>({ search, from, to, type, uncategorized, accountIds, categoryIds, tagIds });
  currentRef.current = { search, from, to, type, uncategorized, accountIds, categoryIds, tagIds };

  /** Navigate with the current filters plus `overrides`; always returns to page 1. */
  const apply = (overrides: Partial<FilterState> = {}) => {
    const s = { ...currentRef.current, ...overrides };
    lastPushedSearch.current = s.search;
    const params = new URLSearchParams();
    if (s.search) params.set('search', s.search);
    if (s.from) params.set('from', s.from);
    if (s.to) params.set('to', s.to);
    if (s.type) params.set('type', s.type);
    if (s.uncategorized) params.set('uncategorized', 'true');
    if (s.accountIds.length) params.set('accountIds', s.accountIds.join(','));
    if (s.categoryIds.length) params.set('categoryIds', s.categoryIds.join(','));
    if (s.tagIds.length) params.set('tagIds', s.tagIds.join(','));
    if (uploadId) params.set('uploadId', String(uploadId));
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

  const hasFilters = !!(search || from || to || type || uncategorized || accountIds.length || categoryIds.length || tagIds.length);

  const handleClear = () => {
    setSearch('');
    lastPushedSearch.current = '';
    setFrom('');
    setTo('');
    setType('');
    setUncategorized(false);
    setAccountIds([]);
    setCategoryIds([]);
    setTagIds([]);
    const params = new URLSearchParams();
    if (sortCol !== 'date') params.set('sortCol', sortCol);
    if (sortDir !== 'desc') params.set('sortDir', sortDir);
    const qs = params.toString();
    router.push(`/transactions${qs ? `?${qs}` : ''}`);
  };

  return (
    <div className="card mb-4">
      <div className="flex gap-4 items-end flex-wrap">
        <div className="form-group" style={{ flex: 2, minWidth: '180px' }}>
          <label className="form-label">Search</label>
          <input
            type="text"
            className="form-input"
            placeholder="Search description & notes (use * as wildcard)"
            value={search}
            onChange={e => setSearch(e.target.value)}
            title="Search description and notes. Use * as wildcard (e.g., 'AMAZ*' matches 'AMAZON')"
          />
        </div>
        <div className="form-group" style={{ minWidth: '120px' }}>
          <label className="form-label">From</label>
          <input
            type="date"
            className="form-input"
            value={from}
            onChange={e => { setFrom(e.target.value); apply({ from: e.target.value }); }}
          />
        </div>
        <div className="form-group" style={{ minWidth: '120px' }}>
          <label className="form-label">To</label>
          <input
            type="date"
            className="form-input"
            value={to}
            onChange={e => { setTo(e.target.value); apply({ to: e.target.value }); }}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Type</label>
          <select
            className="form-select"
            value={type}
            onChange={e => { setType(e.target.value); apply({ type: e.target.value }); }}
          >
            <option value="">All</option>
            <option value="credit">Credits</option>
            <option value="debit">Debits</option>
            <option value="transfer">Transfers</option>
          </select>
        </div>
      </div>

      <div className="flex gap-2 mt-2 items-center" style={{ flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`filter-chip${uncategorized ? ' active' : ''}`}
          aria-pressed={uncategorized}
          onClick={() => { setUncategorized(!uncategorized); apply({ uncategorized: !uncategorized }); }}
          title="Show only transactions that still need a category"
        >
          Uncategorized only
        </button>
        <MultiSelect
          paramName="accountIds"
          label="Accounts"
          options={accounts.map(a => ({ id: a.id, name: a.name }))}
          selected={accountIds}
          value={accountIds}
          onChange={(ids) => { setAccountIds(ids); apply({ accountIds: ids }); }}
        />
        <MultiSelect
          paramName="categoryIds"
          label="Categories"
          options={categoryOptions}
          selected={categoryIds}
          value={categoryIds}
          onChange={(ids) => { setCategoryIds(ids); apply({ categoryIds: ids }); }}
        />
        <MultiSelect
          paramName="tagIds"
          label="Tags"
          options={tags.map(t => ({ id: t.id, name: `#${t.name}` }))}
          selected={tagIds}
          value={tagIds}
          onChange={(ids) => { setTagIds(ids); apply({ tagIds: ids }); }}
        />
        {hasFilters && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleClear}>Clear</button>
        )}
      </div>
    </div>
  );
}

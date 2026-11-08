'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import MultiSelect from '../transactions/MultiSelect';

type CategoryOption = { id: number; name: string; color?: string | null; isParent?: boolean; indent?: boolean };

type ReportsFiltersClientProps = {
  preset: string;
  /** Resolved range start/end (YYYY-MM-DD), used to prefill the Custom date inputs. */
  fromValue: string;
  toValue: string;
  initialAccountIds: string[];
  initialCategoryIds: string[];
  initialTagIds: string[];
  initialIncludeUncategorized: boolean;
  groupBy: 'category' | 'parent';
  accounts: { id: number; name: string }[];
  categoryOptions: CategoryOption[];
  tags: { id: number; name: string }[];
};

type Overrides = Partial<{
  groupBy: string;
  accountIds: string[];
  categoryIds: string[];
  tagIds: string[];
  includeUncategorized: boolean;
  from: string;
  to: string;
}>;

/** Every filter applies as it changes — there is no Apply button. */
export default function ReportsFiltersClient({
  preset,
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
  const [accountIds, setAccountIds] = useState<string[]>(initialAccountIds);
  const [categoryIds, setCategoryIds] = useState<string[]>(initialCategoryIds);
  const [tagIds, setTagIds] = useState<string[]>(initialTagIds);
  const [includeUncategorized, setIncludeUncategorized] = useState<boolean>(initialIncludeUncategorized);
  const [from, setFrom] = useState(fromValue);
  const [to, setTo] = useState(toValue);

  const router = useRouter();

  // Re-sync from the URL during render whenever the incoming filters change,
  // instead of mirroring props in effects.
  const incomingKey = JSON.stringify([initialAccountIds, initialCategoryIds, initialTagIds, initialIncludeUncategorized, fromValue, toValue]);
  const [syncedKey, setSyncedKey] = useState(incomingKey);
  if (incomingKey !== syncedKey) {
    setSyncedKey(incomingKey);
    setAccountIds(initialAccountIds);
    setCategoryIds(initialCategoryIds);
    setTagIds(initialTagIds);
    setIncludeUncategorized(initialIncludeUncategorized);
    setFrom(fromValue);
    setTo(toValue);
  }

  /** Navigate with the current filters plus `o`. */
  function apply(o: Overrides = {}) {
    const s = { accountIds, categoryIds, tagIds, includeUncategorized, from, to, groupBy: groupBy as string, ...o };
    const params = new URLSearchParams();
    params.set('preset', preset);
    if (preset === 'custom' && s.from) params.set('from', s.from);
    if (preset === 'custom' && s.to) params.set('to', s.to);
    if (s.accountIds.length) params.set('accountIds', s.accountIds.join(','));
    if (s.categoryIds.length) params.set('categoryIds', s.categoryIds.join(','));
    if (s.tagIds.length) params.set('tagIds', s.tagIds.join(','));
    if (!s.includeUncategorized) params.set('includeUncategorized', 'false');
    if (s.groupBy === 'parent') params.set('groupBy', 'parent');
    router.push(`/reports?${params}`);
  }

  const handleClear = () => {
    setAccountIds([]);
    setCategoryIds([]);
    setTagIds([]);
    setIncludeUncategorized(true);
    apply({ accountIds: [], categoryIds: [], tagIds: [], includeUncategorized: true });
  };

  const hasFilters = accountIds.length > 0 || categoryIds.length > 0 || tagIds.length > 0 || !includeUncategorized;

  return (
    <div>
      {preset === 'custom' && (
        <div className="flex gap-2 items-end mb-2" style={{ flexWrap: 'wrap' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">From</label>
            <input
              type="date"
              className="form-input"
              value={from}
              onChange={e => { setFrom(e.target.value); apply({ from: e.target.value }); }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">To</label>
            <input
              type="date"
              className="form-input"
              value={to}
              onChange={e => { setTo(e.target.value); apply({ to: e.target.value }); }}
            />
          </div>
        </div>
      )}

      <div className="flex gap-2 items-center mb-2" style={{ flexWrap: 'wrap' }}>
        <span className="form-label" style={{ marginBottom: 0 }}>View by:</span>
        <div className="btn-group">
          <button
            type="button"
            className={`btn btn-sm ${groupBy === 'category' ? 'active' : ''}`}
            onClick={() => apply({ groupBy: 'category' })}
          >
            Category
          </button>
          <button
            type="button"
            className={`btn btn-sm ${groupBy === 'parent' ? 'active' : ''}`}
            onClick={() => apply({ groupBy: 'parent' })}
          >
            Group
          </button>
        </div>
      </div>

      <div className="flex gap-2 items-center" style={{ flexWrap: 'wrap' }}>
        <span className="form-label" style={{ marginBottom: 0 }}>Filter by:</span>
        <MultiSelect
          paramName="accountIds"
          label="Accounts"
          options={accounts.map(a => ({ id: a.id, name: a.name }))}
          selected={accountIds}
          value={accountIds}
          onChange={(ids) => { setAccountIds(ids); apply({ accountIds: ids }); }}
          basePath="/reports"
        />
        <MultiSelect
          paramName="categoryIds"
          label="Categories"
          options={categoryOptions}
          selected={categoryIds}
          value={categoryIds}
          onChange={(ids) => { setCategoryIds(ids); apply({ categoryIds: ids }); }}
          basePath="/reports"
        />
        <MultiSelect
          paramName="tagIds"
          label="Tags"
          options={tags.map(t => ({ id: t.id, name: `#${t.name}` }))}
          selected={tagIds}
          value={tagIds}
          onChange={(ids) => { setTagIds(ids); apply({ tagIds: ids }); }}
          basePath="/reports"
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.875rem' }}>
          <input
            type="checkbox"
            checked={includeUncategorized}
            onChange={e => { setIncludeUncategorized(e.target.checked); apply({ includeUncategorized: e.target.checked }); }}
          />
          Include uncategorized
        </label>
        {hasFilters && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleClear}>
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}

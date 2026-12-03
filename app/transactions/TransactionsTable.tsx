'use client';

import Icon from '@/app/components/Icon';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import CategoryPicker from './CategoryPicker';
import TagPicker from './TagPicker';
import TypePicker from './TypePicker';
import NotePicker from './NotePicker';
import SplitPicker from './SplitPicker';
import TransferLinkPicker from './TransferLinkPicker';
import ActivityPickerDialog from './ActivityPickerDialog';
import { getTransactionSplits, type SplitItem } from '@/lib/actions/transactions';
import { formatRowDate } from '@/lib/utils/date';
import { formatMoney } from '@/lib/utils/amount';
import TxAmount from '@/app/components/TxAmount';
import CategoryDot from '@/app/components/CategoryDot';

function normalizeDesc(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/[*#]\w+/g, '')
    .replace(/\b\d[\d\-\/]*\b/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(desc: string): string[] {
  return desc.toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length >= 3);
}

function buildMaps(history: { description: string; categoryId: number }[]) {
  const freqMap = new Map<string, Map<number, number>>();
  const tokenIndex = new Map<string, Map<number, number>>();
  for (const { description, categoryId } of history) {
    const key = normalizeDesc(description);
    if (!freqMap.has(key)) freqMap.set(key, new Map());
    freqMap.get(key)!.set(categoryId, (freqMap.get(key)!.get(categoryId) ?? 0) + 1);
    for (const token of tokenize(description)) {
      if (!tokenIndex.has(token)) tokenIndex.set(token, new Map());
      tokenIndex.get(token)!.set(categoryId, (tokenIndex.get(token)!.get(categoryId) ?? 0) + 1);
    }
  }
  return { freqMap, tokenIndex };
}

function getSuggestions(
  description: string,
  freqMap: Map<string, Map<number, number>>,
  tokenIndex: Map<string, Map<number, number>>,
  max = 3
): number[] {
  const key = normalizeDesc(description);
  const exact = freqMap.get(key);
  if (exact?.size) {
    return [...exact.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([id]) => id);
  }
  const scores = new Map<number, number>();
  for (const token of tokenize(description)) {
    for (const [catId, n] of tokenIndex.get(token) ?? []) {
      scores.set(catId, (scores.get(catId) ?? 0) + n);
    }
  }
  return [...scores.entries()]
    .filter(([, s]) => s >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([id]) => id);
}

const ACCOUNT_COLORS = ['#2563eb', '#059669', '#d97706', '#9333ea', '#db2777', '#0891b2', '#65a30d', '#ea580c'];
/** Stable per-account dot color so accounts are tellable apart at a glance. */
const accountColor = (id: number) => ACCOUNT_COLORS[id % ACCOUNT_COLORS.length];

type Category = { id: number; name: string; color: string | null; parentId?: number | null; parentName?: string | null };
type Activity = { id: number; name: string; status: string; type: string | null };
type Transaction = {
  id: number;
  date: Date;
  createdAt: Date;
  description: string;
  amount: string;
  isCredit: boolean;
  type: string;
  transferPairId: number | null;
  accountId: number;
  categoryId: number | null;
  notes: string | null;
  isSplit: boolean;
  parentTransactionId: number | null;
  account: { id: number; name: string };
  category: { id: number; name: string; color: string | null } | null;
  transactionTags: { tagId: number; tag: { id: number; name: string } }[];
  splitChildren?: { id: number }[];
  /** Set only on split line items surfaced directly by a category/tag filter. */
  splitParent?: {
    id: number;
    description: string;
    amount: string;
    transactionTags?: { tagId: number; tag: { id: number; name: string } }[];
  } | null;
};

export default function TransactionsTable({
  transactions,
  categories,
  allTags,
  activities,
  categorizedHistory,
  currentPage,
  totalPages,
  sortCol,
  sortDir,
}: {
  transactions: Transaction[];
  categories: Category[];
  allTags: { id: number; name: string }[];
  activities: Activity[];
  categorizedHistory: { description: string; categoryId: number }[];
  currentPage: number;
  totalPages: number;
  sortCol: string;
  sortDir: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Entry Date is rarely useful, so it's hidden unless asked for (remembered per browser).
  const [showEntryDate, setShowEntryDate] = useState(false);
  useEffect(() => {
    // Read after mount (localStorage isn't available during SSR, so a lazy initializer would mismatch hydration).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setShowEntryDate(localStorage.getItem('tx.showEntryDate') === '1'); } catch { /* storage unavailable */ }
  }, []);
  const toggleEntryDate = (on: boolean) => {
    setShowEntryDate(on);
    try { localStorage.setItem('tx.showEntryDate', on ? '1' : '0'); } catch { /* storage unavailable */ }
  };
  const colCount = showEntryDate ? 9 : 8;

  const { freqMap, tokenIndex } = useMemo(() => buildMaps(categorizedHistory), [categorizedHistory]);

  // Multi-select state (resets per page render — selection is scoped to the current page)
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [showActivityDialog, setShowActivityDialog] = useState(false);

  // Expand/collapse of split parents to reveal their line items (lazy-loaded).
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [splitsCache, setSplitsCache] = useState<Record<number, SplitItem[]>>({});

  const toggleExpand = (txId: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(txId)) {
        next.delete(txId);
      } else {
        next.add(txId);
        if (!splitsCache[txId]) {
          getTransactionSplits(txId).then((items) =>
            setSplitsCache((c) => ({ ...c, [txId]: items }))
          );
        }
      }
      return next;
    });
  };

  const allOnPageSelected = transactions.length > 0 && transactions.every((tx) => selected.has(tx.id));

  const toggleOne = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllOnPage = () => {
    setSelected((prev) => {
      if (transactions.every((tx) => prev.has(tx.id))) {
        const next = new Set(prev);
        for (const tx of transactions) next.delete(tx.id);
        return next;
      }
      const next = new Set(prev);
      for (const tx of transactions) next.add(tx.id);
      return next;
    });
  };

  const setSort = (col: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (params.get('sortCol') === col) {
      params.set('sortDir', params.get('sortDir') === 'asc' ? 'desc' : 'asc');
    } else {
      params.set('sortCol', col);
      params.set('sortDir', 'desc');
    }
    params.delete('page');
    router.push(`/transactions?${params.toString()}`);
  };

  const setPage = (page: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String(page));
    router.push(`/transactions?${params.toString()}`);
  };

  const sortHeader = (col: string, label: string, className?: string) => (
    <th className={['sortable', className].filter(Boolean).join(' ')} aria-sort={sortCol === col ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" className="th-sort-btn" onClick={() => setSort(col)}>
        {label} {sortIndicator(col)}
      </button>
    </th>
  );

  const sortIndicator = (col: string) => {
    if (sortCol !== col) return <span className="sort-indicator is-idle">↕</span>;
    return <span className="sort-indicator">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  if (transactions.length === 0) {
    return <div className="card empty-state"><p>No transactions match these filters.</p></div>;
  }

  return (
    <>
      {selected.size > 0 && (
        <div className="selection-bar">
          <span className="font-semibold">
            {selected.size} selected <span className="text-muted text-sm">(this page)</span>
          </span>
          <span className="flex-1" />
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowActivityDialog(true)}
          >
            Add to activity…
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </button>
        </div>
      )}

      {showActivityDialog && (
        <ActivityPickerDialog
          activities={activities}
          transactionIds={[...selected]}
          onClose={() => setShowActivityDialog(false)}
          onDone={() => {
            setSelected(new Set());
            setShowActivityDialog(false);
          }}
        />
      )}
      <div className="table-options">
        <label>
          <input type="checkbox" checked={showEntryDate} onChange={(e) => toggleEntryDate(e.target.checked)} />
          Show entry date
        </label>
      </div>
      <div className="table-container">
        <table className="table table-transactions table-stack">
          <thead>
            <tr>
              <th className="c-select">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={toggleAllOnPage}
                  title="Select all on this page"
                />
              </th>
              {sortHeader('date', 'Date')}
              {showEntryDate && sortHeader('entryDate', 'Entry date')}
              {sortHeader('description', 'Description')}
              <th>Account</th>
              <th>Category</th>
              <th>Type</th>
              {sortHeader('amount', 'Amount', 'num')}
              <th className="c-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((tx) => {
              const splitCount = tx.splitChildren?.length ?? 0;
              const isExpanded = expanded.has(tx.id);
              // A split line item pulled in directly by a category/tag filter. It
              // carries its own amount and category, so it stands as its own row.
              const isLineItem = tx.parentTransactionId !== null;
              return (
              <Fragment key={tx.id}>
              <tr className={selected.has(tx.id) ? 'is-selected' : undefined}>
                <td className="c-select">
                  <input
                    type="checkbox"
                    checked={selected.has(tx.id)}
                    onChange={() => toggleOne(tx.id)}
                  />
                </td>
                <td className="c-date">
                  {formatRowDate(tx.date)}
                </td>
                {showEntryDate && (
                  <td className="c-entry">
                    {formatRowDate(tx.createdAt)}
                  </td>
                )}
                <td className="tx-desc c-desc" title={tx.description}>
                  <div className="c-desc-text">
                    {tx.isSplit && (
                      <button
                        type="button"
                        className="expand-btn"
                        onClick={() => toggleExpand(tx.id)}
                        title={isExpanded ? 'Hide line items' : 'Show line items'}
                        aria-expanded={isExpanded}
                      >
                        {isExpanded ? '▾' : '▸'}
                      </button>
                    )}
                    {isLineItem && <span className="tx-subrow-marker">↳</span>}
                    {tx.description}
                  </div>
                  {isLineItem && tx.splitParent && (
                    <div
                      className="tx-desc-sub"
                      title={`Line item of ${tx.splitParent.description} (${formatMoney(tx.splitParent.amount)})`}
                    >
                      part of {tx.splitParent.description}
                    </div>
                  )}
                </td>
                <td className="c-account">
                  <span className="account-chip" title={tx.account.name}>
                    <span className="color-dot" style={{ backgroundColor: accountColor(tx.account.id) }} />
                    <span>{tx.account.name}</span>
                  </span>
                </td>
                <td className="c-category">
                  <CategoryPicker
                    transactionId={tx.id}
                    currentCategoryId={tx.categoryId}
                    categories={categories}
                    suggestedCategoryIds={getSuggestions(tx.description, freqMap, tokenIndex)}
                    transactionType={tx.type}
                    isSplit={tx.isSplit}
                  />
                </td>
                <td className="c-type">
                  <TypePicker
                    transactionId={tx.id}
                    currentType={tx.type}
                    isCredit={tx.isCredit}
                    date={tx.date}
                  />
                </td>
                <td className="c-amount">
                  <TxAmount amount={tx.amount} isCredit={tx.isCredit} type={tx.type} />
                </td>
                <td className="c-actions">
                  <div className="tx-actions">
                    <NotePicker
                      transactionId={tx.id}
                      currentNotes={tx.notes}
                    />
                    <TagPicker
                      transactionId={tx.id}
                      allTags={allTags}
                      currentTags={tx.transactionTags}
                      inheritedTags={isLineItem ? tx.splitParent?.transactionTags ?? [] : []}
                    />
                    {isLineItem ? (
                      // A line item can't itself be split; reserve the slot so the
                      // note/tag icons stay aligned with every other row.
                      <span className="tx-icon-btn" aria-hidden="true" />
                    ) : tx.type === 'transfer' ? (
                      // Transfers can't be split — the scissors slot instead views
                      // the linked transfer pair, keeping three aligned actions.
                      <TransferLinkPicker
                        transactionId={tx.id}
                        transferPairId={tx.transferPairId}
                        date={tx.date}
                        description={tx.description}
                        amount={tx.amount}
                        isCredit={tx.isCredit}
                        accountName={tx.account.name}
                      />
                    ) : (
                      <SplitPicker
                        transactionId={tx.id}
                        description={tx.description}
                        amount={tx.amount}
                        type={tx.type}
                        isSplit={tx.isSplit}
                        splitCount={splitCount}
                        categories={categories}
                      />
                    )}
                  </div>
                </td>
              </tr>
              {tx.isSplit && isExpanded && (
                splitsCache[tx.id]
                  ? splitsCache[tx.id].map((item) => (
                      <tr key={`split-${item.id}`} className="tx-subrow">
                        <td />
                        <td colSpan={showEntryDate ? 2 : 1} />
                        <td className="c-desc" title={item.description}>
                          <span className="tx-subrow-marker">↳</span>{item.description}
                        </td>
                        <td />
                        <td className="c-category">
                          {item.category ? (
                            <span className="category-label">
                              <CategoryDot color={item.category.color} />
                              {item.category.name}
                            </span>
                          ) : (
                            <span className="chip-accent">Uncategorized</span>
                          )}
                        </td>
                        <td />
                        <td className="c-amount">
                          <TxAmount amount={item.amount} isCredit={tx.isCredit} />
                        </td>
                        <td className="c-actions" title={item.notes ?? ''}>
                          {item.notes ? <Icon name="note" size={13} /> : ''}
                        </td>
                      </tr>
                    ))
                  : (
                    <tr className="tx-subrow">
                      <td className="c-desc" colSpan={colCount}>Loading line items…</td>
                    </tr>
                  )
              )}
              </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="pagination">
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage === 0}
          >
            ← Previous
          </button>
          <span className="text-muted">
            Page {currentPage + 1} of {totalPages}
          </span>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage >= totalPages - 1}
          >
            Next →
          </button>
        </div>
      )}
    </>
  );
}

export const dynamic = 'force-dynamic';

import PageHeader from '@/app/components/PageHeader';
import CategoryDot, { NEUTRAL_CATEGORY_COLOR } from '@/app/components/CategoryDot';
import { db } from '@/lib/db';
import { transactions, categories, accounts } from '@/lib/db/schema';
import { and, asc, eq, sql } from 'drizzle-orm';
import Link from 'next/link';
import SpendingIncomeChart from './SpendingIncomeChart';
import SpendingByCategoryChart, { type MonthlyCategoryRow, type ChartSeries } from './SpendingByCategoryChart';
import { splitTopN } from '@/lib/utils/topN';
import { distinctColors } from '@/lib/utils/chartColors';
import ReportsFiltersClient from './ReportsFiltersClient';
import { expandCategoryIds } from '@/lib/utils/categories';
import { buildCategoryOptions } from '@/lib/utils/categoryOptions';
import { formatMoney } from '@/lib/utils/amount';
import { formatLongDate } from '@/lib/utils/date';
import { getGroupSpending, getMonthlyGroupSpending, spendingWhere, type SpendingFilters } from '@/lib/api/spending';
import { splitSpending, UNCATEGORIZED_IN, UNCATEGORIZED_OUT, type GroupSpendingRow } from '@/lib/utils/spending';

/** Most series the over-time chart draws; the rest are folded into "Other". */
const MAX_SERIES = 6;
const OTHER_COLOR = '#64748b';

const toIsoDay = (d: Date) => d.toISOString().split('T')[0];

/** Transactions filters that reproduce one group's rows (merged with the period and page filters). */
function drillFor(key: string, categoryId: number | null): Record<string, string> {
  if (key === UNCATEGORIZED_OUT) return { uncategorized: 'true', type: 'debit' };
  if (key === UNCATEGORIZED_IN) return { uncategorized: 'true', type: 'credit' };
  return { categoryIds: String(categoryId) };
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;

  // Dates are stored at UTC midnight, so period bounds are built in UTC too.
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const preset = (params.preset as string) || 'ytd';
  const fromStr = params.from as string;
  const toStr = params.to as string;
  const groupBy = (params.groupBy as string) === 'category' ? 'category' : 'parent';

  let from: Date;
  let to: Date;
  if (preset === 'ytd') {
    from = new Date(Date.UTC(y, 0, 1));
    to = now;
  } else if (preset === 'prevmonth') {
    from = new Date(Date.UTC(y, m - 1, 1));
    to = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  } else if (preset === '1year') {
    from = new Date(Date.UTC(y - 1, m, now.getUTCDate()));
    to = now;
  } else if (preset === 'custom' && fromStr) {
    from = new Date(fromStr);
    to = toStr ? new Date(toStr) : now;
  } else {
    from = new Date(Date.UTC(y, m, 1));
    to = now;
  }

  const includeUncategorized = params.includeUncategorized !== 'false';

  const listParam = (v: string | string[] | undefined) =>
    v ? (Array.isArray(v) ? v : v.split(',')).map(Number).filter(Boolean) : [];
  const accountIds = listParam(params.accountIds);
  const rawCategoryIds = listParam(params.categoryIds);
  const tagIds = listParam(params.tagIds);

  const allCategoriesRaw = await db.query.categories.findMany({
    orderBy: [asc(categories.name)],
    with: { parent: { columns: { id: true, name: true } } },
  });
  const allCategories = allCategoriesRaw.map(({ parent, ...c }) => ({ ...c, parentName: parent?.name ?? null }));
  const categoryIds = expandCategoryIds(rawCategoryIds, allCategories);

  const filters: SpendingFilters = { from, to, groupBy, accountIds, categoryIds, tagIds, includeUncategorized };

  // One definition of spending (see lib/utils/spending.ts): each group's net, split
  // into spending (net > 0) and income & credits (net < 0). Cards, breakdown and
  // charts all come from these two queries so their numbers agree.
  const [groupRows, monthlyRows, accountSpending, allAccounts, allTags] = await Promise.all([
    getGroupSpending(filters),
    getMonthlyGroupSpending(filters),
    db.select({
      accountId: transactions.accountId,
      accountName: accounts.name,
      total: sql<string>`COALESCE(SUM(CAST(${transactions.amount} AS NUMERIC)), 0)`,
    })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(spendingWhere(filters), eq(transactions.isCredit, false)))
      .groupBy(transactions.accountId, accounts.name)
      .orderBy(sql`SUM(CAST(${transactions.amount} AS NUMERIC)) DESC`),
    db.query.accounts.findMany(),
    db.query.tags.findMany(),
  ]);

  const { spendingRows, creditRows, totalSpending, totalCredits } = splitSpending(groupRows);
  const net = totalCredits - totalSpending;

  // One color per spending group, shared by the line chart and the breakdown, with
  // duplicate category colors made distinct. Credit groups aren't charted, so they
  // keep their own color (neutral when unset) rather than a palette color.
  const colorList = distinctColors(spendingRows.map((r) => r.color));
  const colorOf = new Map(spendingRows.map((r, i) => [r.key, colorList[i]]));
  const rowColor = (r: GroupSpendingRow) => colorOf.get(r.key) ?? r.color ?? NEUTRAL_CATEGORY_COLOR;

  // Spending vs income by month, with the same split applied month by month.
  const byMonth = new Map<string, GroupSpendingRow[]>();
  for (const r of monthlyRows) {
    const list = byMonth.get(r.month);
    if (list) list.push(r);
    else byMonth.set(r.month, [r]);
  }
  const chartData = [...byMonth.entries()].map(([month, rows]) => {
    const s = splitSpending(rows);
    return { month, income: s.totalCredits, expenses: s.totalSpending };
  });

  // Over time: the top groups by spending, the long tail folded into "Other".
  const keyTotals = new Map(spendingRows.map((r) => [r.key, r.total]));
  const { top: topKeys, other: otherKeys } = splitTopN(keyTotals, MAX_SERIES);
  const otherKeySet = new Set(otherKeys);
  const topKeySet = new Set(topKeys);
  const lineByMonth = new Map<string, MonthlyCategoryRow>();
  for (const r of monthlyRows) {
    if (r.total <= 0 || !(topKeySet.has(r.key) || otherKeySet.has(r.key))) continue;
    const row = lineByMonth.get(r.month) ?? { month: r.month };
    const target = otherKeySet.has(r.key) ? 'other' : r.key;
    row[target] = ((row[target] as number | undefined) ?? 0) + r.total;
    lineByMonth.set(r.month, row);
  }
  const lineData = [...byMonth.keys()].map((month) => lineByMonth.get(month) ?? { month });
  const rowByKey = new Map(spendingRows.map((r) => [r.key, r]));
  const chartSeries: ChartSeries[] = topKeys.map((k) => {
    const r = rowByKey.get(k)!;
    return { key: k, name: r.name, color: rowColor(r), drill: drillFor(r.key, r.categoryId) };
  });
  if (otherKeys.length > 0) {
    chartSeries.push({ key: 'other', name: `Other (${otherKeys.length})`, color: OTHER_COLOR, drill: null });
  }

  const categoryOptions = buildCategoryOptions(allCategories);

  // Base params for preset links (preserve filters)
  const basePresetParams = new URLSearchParams();
  if (accountIds.length) basePresetParams.set('accountIds', accountIds.join(','));
  if (rawCategoryIds.length) basePresetParams.set('categoryIds', rawCategoryIds.join(','));
  if (tagIds.length) basePresetParams.set('tagIds', tagIds.join(','));
  if (!includeUncategorized) basePresetParams.set('includeUncategorized', 'false');
  if (groupBy === 'parent') basePresetParams.set('groupBy', 'parent');
  const presetHref = (p: string) => `/reports?${new URLSearchParams({ ...Object.fromEntries(basePresetParams), preset: p })}`;

  const txAccountIds = accountIds.join(',');
  const txCategoryIds = rawCategoryIds.join(',');
  const txTagIds = tagIds.join(',');

  function buildTxUrl(overrides: Record<string, string> = {}) {
    const p = new URLSearchParams({ from: toIsoDay(from), to: toIsoDay(to) });
    if (txAccountIds) p.set('accountIds', txAccountIds);
    if (txCategoryIds) p.set('categoryIds', txCategoryIds);
    if (txTagIds) p.set('tagIds', txTagIds);
    for (const [k, v] of Object.entries(overrides)) {
      if (v) p.set(k, v); else p.delete(k);
    }
    return `/transactions?${p}`;
  }
  const groupTxUrl = (r: GroupSpendingRow) => buildTxUrl({ categoryIds: '', ...drillFor(r.key, r.categoryId) });

  const groupLabel = groupBy === 'parent' ? 'Group' : 'Category';
  const accountTotal = accountSpending.reduce((s, a) => s + parseFloat(a.total), 0);

  return (
    <div>
      <PageHeader title="Reports" subtitle="Spending and income over time, by category or group." />

      <div className="card mb-4">
        <div className="flex gap-2 mb-4" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="form-label" style={{ marginBottom: 0 }}>Period:</span>
          <div className="btn-group">
            <Link href={presetHref('month')} className={`btn btn-sm ${preset === 'month' ? 'active' : ''}`}>Current Month</Link>
            <Link href={presetHref('prevmonth')} className={`btn btn-sm ${preset === 'prevmonth' ? 'active' : ''}`}>Previous Month</Link>
            <Link href={presetHref('ytd')} className={`btn btn-sm ${preset === 'ytd' ? 'active' : ''}`}>Year to Date</Link>
            <Link href={presetHref('1year')} className={`btn btn-sm ${preset === '1year' ? 'active' : ''}`}>1 Year</Link>
            <Link href={presetHref('custom')} className={`btn btn-sm ${preset === 'custom' ? 'active' : ''}`}>Custom</Link>
          </div>
        </div>

        <ReportsFiltersClient
          preset={preset}
          fromValue={fromStr || toIsoDay(from)}
          toValue={toStr || toIsoDay(to)}
          initialAccountIds={accountIds.map(String)}
          initialCategoryIds={rawCategoryIds.map(String)}
          initialTagIds={tagIds.map(String)}
          initialIncludeUncategorized={includeUncategorized}
          groupBy={groupBy}
          accounts={allAccounts.map(a => ({ id: a.id, name: a.name }))}
          categoryOptions={categoryOptions}
          tags={allTags.map(t => ({ id: t.id, name: t.name }))}
        />

        <div className="list-item-subtitle mt-2">
          Showing: {formatLongDate(from)} – {formatLongDate(to)}
          {accountIds.length > 0 && ` · ${accountIds.length} account${accountIds.length > 1 ? 's' : ''}`}
          {rawCategoryIds.length > 0 && ` · ${rawCategoryIds.length} categor${rawCategoryIds.length > 1 ? 'ies' : 'y'}`}
          {tagIds.length > 0 && ` · ${tagIds.length} tag${tagIds.length > 1 ? 's' : ''}`}
          {' · Transfers excluded'}
          {!includeUncategorized && ' · Uncategorized excluded'}
          {groupBy === 'parent' && ' · Grouped by parent'}
        </div>
      </div>

      {/* Summary cards: the same totals as the two lists below */}
      <div className="flex gap-4 mb-4 stack-sm">
        <a className="card w-full summary-card" href="#spending">
          <div className="list-item-subtitle">Spending</div>
          <div className="summary-card-value money-out">{formatMoney(-totalSpending)}</div>
        </a>
        <a className="card w-full summary-card" href="#income">
          <div className="list-item-subtitle">Income &amp; credits</div>
          <div className="summary-card-value money-in">{formatMoney(totalCredits, { signed: true })}</div>
        </a>
        <div className="card w-full summary-card">
          <div className="list-item-subtitle">Net</div>
          <div className={`summary-card-value ${net >= 0 ? 'money-in' : 'money-out'}`}>{formatMoney(net, { signed: true })}</div>
        </div>
      </div>

      <div className="card mb-4">
        <h2 className="card-title">Spending vs Income by Month</h2>
        <SpendingIncomeChart data={chartData} accountIds={txAccountIds} categoryIds={txCategoryIds} tagIds={txTagIds} />
      </div>

      <div className="card mb-4">
        <h2 className="card-title">Spending by {groupLabel} Over Time</h2>
        <SpendingByCategoryChart data={lineData} categories={chartSeries} accountIds={txAccountIds} tagIds={txTagIds} />
      </div>

      {/* Spending by group: share bars; every row opens the matching transactions */}
      <div className="card mb-4" id="spending">
        <h2 className="card-title">Spending by {groupLabel}</h2>
        {spendingRows.length === 0 ? (
          <p className="text-muted">No spending for this period.</p>
        ) : (
          <div className="breakdown-list">
            {spendingRows.map((r) => {
              const share = totalSpending > 0 ? (r.total / totalSpending) * 100 : 0;
              const color = rowColor(r);
              return (
                <a key={r.key} className="breakdown-row" href={groupTxUrl(r)} target="_blank" rel="noopener noreferrer">
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-2">
                      <CategoryDot color={color} />
                      <span style={{ fontWeight: 500 }}>{r.name}</span>
                    </div>
                    <span>
                      <span className="text-muted" style={{ fontSize: '0.8rem', marginRight: '0.75rem' }}>{share.toFixed(0)}%</span>
                      <span style={{ fontWeight: 600 }}>{formatMoney(r.total)}</span>
                    </span>
                  </div>
                  <div className="breakdown-bar"><div style={{ width: `${share}%`, backgroundColor: color }} /></div>
                </a>
              );
            })}
          </div>
        )}
      </div>

      {creditRows.length > 0 && (
        <div className="card mb-4" id="income">
          <h2 className="card-title">Income &amp; credits</h2>
          <div className="list-item-subtitle mb-4">
            {groupBy === 'parent' ? 'Groups' : 'Categories'} where credits exceed spending — {formatMoney(totalCredits, { signed: true })} in total, not counted as spending above.
            Linked transfers (such as card payments) are never counted here.
          </div>
          <div className="breakdown-list">
            {creditRows.map((r) => (
              <a key={r.key} className="breakdown-row" href={groupTxUrl(r)} target="_blank" rel="noopener noreferrer">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <CategoryDot color={rowColor(r)} />
                    <span style={{ fontWeight: 500 }}>{r.name}</span>
                  </div>
                  <span className="money-in" style={{ fontWeight: 600 }}>{formatMoney(-r.total, { signed: true })}</span>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="card-title">Spending by Account</h2>
        <div className="list-item-subtitle">Debits per account (refunds and income not netted).</div>
        <div className="breakdown-list mt-4">
          {accountSpending.length === 0 ? (
            <p className="text-muted">No data for this period.</p>
          ) : (
            accountSpending.map((acc) => {
              const total = parseFloat(acc.total);
              const share = accountTotal > 0 ? (total / accountTotal) * 100 : 0;
              return (
                <a key={acc.accountId} className="breakdown-row"
                  href={buildTxUrl({ accountIds: String(acc.accountId), type: 'debit' })} target="_blank" rel="noopener noreferrer">
                  <div className="flex justify-between items-center mb-1">
                    <span style={{ fontWeight: 500 }}>{acc.accountName}</span>
                    <span style={{ fontWeight: 600 }}>{formatMoney(total)}</span>
                  </div>
                  <div className="breakdown-bar"><div style={{ width: `${share}%`, backgroundColor: 'var(--primary)' }} /></div>
                </a>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

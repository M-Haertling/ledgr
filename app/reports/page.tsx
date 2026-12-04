export const dynamic = 'force-dynamic';

import PageHeader from '@/app/components/PageHeader';
import { NEUTRAL_CATEGORY_COLOR } from '@/app/components/CategoryDot';
import BreakdownRow from './BreakdownRow';
import { db } from '@/lib/db';
import { transactions, categories, accounts } from '@/lib/db/schema';
import { and, asc, eq, sql } from 'drizzle-orm';
import SpendingIncomeChart from './SpendingIncomeChart';
import SpendingByCategoryChart, { type MonthlyCategoryRow, type ChartSeries } from './SpendingByCategoryChart';
import { splitTopN } from '@/lib/utils/topN';
import { distinctColors } from '@/lib/utils/chartColors';
import ReportsFiltersClient from './ReportsFiltersClient';
import { expandCategoryIds } from '@/lib/utils/categories';
import { buildCategoryOptions } from '@/lib/utils/categoryOptions';
import { formatMoney } from '@/lib/utils/amount';
import { formatLongDate } from '@/lib/utils/date';
import { pluralize } from '@/lib/utils/text';
import { PERIOD_LABELS, periodFromParams, periodRange } from '@/lib/utils/period';
import { getGroupSpending, getMonthlyGroupSpending, spendingWhere, type SpendingFilters } from '@/lib/api/spending';
import { splitSpending, UNCATEGORIZED_IN, UNCATEGORIZED_OUT, type GroupSpendingRow } from '@/lib/utils/spending';

/** Most series the over-time chart draws; the rest are folded into "Other". */
const MAX_SERIES = 6;
const OTHER_COLOR = 'var(--chart-other)';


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

  // The shared periods (lib/utils/period.ts), in UTC like the stored dates.
  // `preset` is the old name of `period`, kept so existing links still work.
  const now = new Date();
  const customFrom = (params.from as string) || '';
  const customTo = (params.to as string) || '';
  const period = periodFromParams(
    { period: (params.period ?? params.preset) as string, from: customFrom, to: customTo },
    'ytd',
  );
  const range = periodRange(period, now, { from: customFrom, to: customTo });
  const from = range.from ? new Date(range.from) : new Date(Date.UTC(1970, 0, 1));
  const to = range.to ? new Date(range.to) : now;
  const groupBy = (params.groupBy as string) === 'category' ? 'category' : 'parent';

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
      accountColor: accounts.color,
      total: sql<string>`COALESCE(SUM(CAST(${transactions.amount} AS NUMERIC)), 0)`,
    })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .where(and(spendingWhere(filters), eq(transactions.isCredit, false)))
      .groupBy(transactions.accountId, accounts.name, accounts.color)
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
    // "Other" opens its folded categories together; uncategorized spending can't be
    // combined with a category filter, so then it isn't clickable.
    const folded = otherKeys.map((k) => rowByKey.get(k));
    const otherIds = folded.every((r) => r?.categoryId != null) ? folded.map((r) => r!.categoryId).join(',') : '';
    chartSeries.push({ key: 'other', name: `Other (${otherKeys.length})`, color: OTHER_COLOR, drill: otherIds ? { categoryIds: otherIds } : null });
  }

  const categoryOptions = buildCategoryOptions(allCategories);

  const txAccountIds = accountIds.join(',');
  const txCategoryIds = rawCategoryIds.join(',');
  const txTagIds = tagIds.join(',');

  function buildTxUrl(overrides: Record<string, string> = {}) {
    // Named periods carry over by name, so Transactions shows the same label.
    const p = new URLSearchParams(period === 'custom'
      ? { ...(customFrom && { from: customFrom }), ...(customTo && { to: customTo }) }
      : { period });
    if (txAccountIds) p.set('accountIds', txAccountIds);
    if (txCategoryIds) p.set('categoryIds', txCategoryIds);
    if (txTagIds) p.set('tagIds', txTagIds);
    for (const [k, v] of Object.entries(overrides)) {
      if (v) p.set(k, v); else p.delete(k);
    }
    return `/transactions?${p}`;
  }
  const groupTxUrl = (r: GroupSpendingRow) => buildTxUrl({ categoryIds: '', ...drillFor(r.key, r.categoryId) });

  const groupLabel = groupBy === 'parent' ? 'group' : 'category';
  const accountTotal = accountSpending.reduce((s, a) => s + parseFloat(a.total), 0);

  return (
    <div>
      <PageHeader title="Reports" subtitle="Spending and income over time, by category or group." />

      <div className="mb-4">
        <ReportsFiltersClient
          period={period}
          fromValue={period === 'custom' ? customFrom : ''}
          toValue={period === 'custom' ? customTo : ''}
          initialAccountIds={accountIds.map(String)}
          initialCategoryIds={rawCategoryIds.map(String)}
          initialTagIds={tagIds.map(String)}
          initialIncludeUncategorized={includeUncategorized}
          groupBy={groupBy}
          accounts={allAccounts.map(a => ({ id: a.id, name: a.name, color: a.color }))}
          categoryOptions={categoryOptions}
          tags={allTags.map(t => ({ id: t.id, name: t.name }))}
        />

        <div className="form-hint">
          Showing: {range.from ? `${formatLongDate(from)} – ${formatLongDate(to)}` : `${PERIOD_LABELS.all}${range.to ? ` to ${formatLongDate(to)}` : ''}`}
          {accountIds.length > 0 && ` · ${pluralize(accountIds.length, 'account')}`}
          {rawCategoryIds.length > 0 && ` · ${pluralize(rawCategoryIds.length, 'category', 'categories')}`}
          {tagIds.length > 0 && ` · ${pluralize(tagIds.length, 'tag')}`}
          {' · Transfers excluded'}
          {!includeUncategorized && ' · Uncategorized excluded'}
          {groupBy === 'parent' && ' · Grouped by parent'}
        </div>
      </div>

      {/* Summary cards: the same totals as the two lists below */}
      <div className="flex gap-4 mb-4 stack-sm">
        <a className="card w-full summary-card" href="#spending">
          <div className="form-hint">Spending</div>
          <div className="summary-card-value money-out">{formatMoney(-totalSpending)}</div>
        </a>
        <a className="card w-full summary-card" href="#income">
          <div className="form-hint">Income &amp; credits</div>
          <div className="summary-card-value money-in">{formatMoney(totalCredits, { signed: true })}</div>
        </a>
        <div className="card w-full summary-card">
          <div className="form-hint">Net</div>
          <div className={`summary-card-value ${net >= 0 ? 'money-in' : 'money-out'}`}>{formatMoney(net, { signed: true })}</div>
        </div>
      </div>

      <div className="card mb-4">
        <h2 className="card-title">Spending vs income by month</h2>
        <SpendingIncomeChart data={chartData} accountIds={txAccountIds} categoryIds={txCategoryIds} tagIds={txTagIds} />
      </div>

      <div className="card mb-4">
        <h2 className="card-title">Spending by {groupLabel} over time</h2>
        <SpendingByCategoryChart data={lineData} categories={chartSeries} accountIds={txAccountIds} tagIds={txTagIds} />
      </div>

      {/* Spending by group: share bars; every row opens the matching transactions */}
      <div className="card mb-4" id="spending">
        <h2 className="card-title">Spending by {groupLabel}</h2>
        {spendingRows.length === 0 ? (
          <p className="empty-state">No spending for this period.</p>
        ) : (
          <div className="breakdown-list">
            {spendingRows.map((r) => {
              const share = totalSpending > 0 ? (r.total / totalSpending) * 100 : 0;
              const color = rowColor(r);
              return (
                <BreakdownRow
                  key={r.key}
                  href={groupTxUrl(r)}
                  name={r.name}
                  dotColor={color}
                  share={share}
                  barColor={color}
                  value={formatMoney(r.total)}
                />
              );
            })}
          </div>
        )}
      </div>

      {creditRows.length > 0 && (
        <div className="card mb-4" id="income">
          <h2 className="card-title">Income &amp; credits</h2>
          <div className="form-hint mb-4">
            {groupBy === 'parent' ? 'Groups' : 'Categories'} where credits exceed spending — {formatMoney(totalCredits, { signed: true })} in total, not counted as spending above.
            Linked transfers (such as card payments) are never counted here.
          </div>
          <div className="breakdown-list">
            {creditRows.map((r) => (
              <BreakdownRow
                key={r.key}
                href={groupTxUrl(r)}
                name={r.name}
                dotColor={rowColor(r)}
                value={formatMoney(-r.total, { signed: true })}
                valueClassName="money-in"
              />
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="card-title">Spending by account</h2>
        <div className="form-hint">Debits per account (refunds and income not netted).</div>
        <div className="breakdown-list mt-4">
          {accountSpending.length === 0 ? (
            <p className="empty-state">No data for this period.</p>
          ) : (
            accountSpending.map((acc) => {
              const total = parseFloat(acc.total);
              const share = accountTotal > 0 ? (total / accountTotal) * 100 : 0;
              return (
                <BreakdownRow
                  key={acc.accountId}
                  href={buildTxUrl({ accountIds: String(acc.accountId), type: 'debit' })}
                  name={acc.accountName}
                  dotColor={acc.accountColor}
                  mark="account"
                  share={share}
                  value={formatMoney(total)}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

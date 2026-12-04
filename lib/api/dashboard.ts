import { db } from '@/lib/db';
import { transactions, uploads, accounts, activities } from '@/lib/db/schema';
import { and, eq, inArray, isNull, sql, max, desc } from 'drizzle-orm';
import { buildTransactionFilters } from '@/lib/api/transactionFilters';
import { getTransactionTotals } from '@/lib/api/transactionTotals';
import { mergeActivityTransactions } from '@/lib/api/activities';
import { getGroupSpending } from '@/lib/api/spending';
import { findTransferPairs } from '@/lib/api/transferMatching';
import { splitSpending } from '@/lib/utils/spending';

/** An account with no import in this many days is flagged on the Dashboard. */
export const STALE_IMPORT_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type AccountFreshness = { id: number; name: string; lastImport: Date | null };
export type StaleAccount = AccountFreshness & { daysAgo: number | null };

/**
 * Pure: accounts whose last import is older than `days` (or that never imported),
 * stalest first. `daysAgo` is null for an account that has never imported.
 */
export function findStaleAccounts(rows: AccountFreshness[], now: Date, days = STALE_IMPORT_DAYS): StaleAccount[] {
  return rows
    .map((r) => ({ ...r, daysAgo: r.lastImport ? Math.floor((now.getTime() - r.lastImport.getTime()) / DAY_MS) : null }))
    .filter((r) => r.daysAgo === null || r.daysAgo >= days)
    .sort((a, b) => (b.daysAgo ?? Infinity) - (a.daysAgo ?? Infinity));
}

/** Pure: the UTC month containing `d` as a half-open range `[start, next)`, plus the previous month's start. */
export function monthRange(d: Date): { start: Date; next: Date; prevStart: Date } {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  return {
    start: new Date(Date.UTC(y, m, 1)),
    next: new Date(Date.UTC(y, m + 1, 1)),
    prevStart: new Date(Date.UTC(y, m - 1, 1)),
  };
}

/** Pure: percent change from `prev` to `current`, or null when there is no baseline. */
export function percentChange(current: number, prev: number): number | null {
  if (!prev) return null;
  return ((current - prev) / prev) * 100;
}

/**
 * Pure: the newest month that is fully covered by data — the month before
 * `latest`'s month, unless `latest` is the last day of its month. Returns the
 * month's first day (UTC).
 */
export function lastCompleteMonth(latest: Date): Date {
  const y = latest.getUTCFullYear();
  const m = latest.getUTCMonth();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return latest.getUTCDate() === lastDay ? new Date(Date.UTC(y, m, 1)) : new Date(Date.UTC(y, m - 1, 1));
}

export type SpendingSummary = {
  /** First day (UTC) of the last complete month; null when there is no data. */
  month: Date | null;
  /** Net spending (see `splitSpending`) in `month`. */
  spent: number;
  prevMonth: Date | null;
  prevSpent: number;
  /** Newest transaction date overall (to show how stale the data is). */
  lastTransactionDate: Date | null;
};

/** Spending for one UTC month, by the same definition Reports uses (grouped by parent). */
async function spendingInMonth(start: Date): Promise<number> {
  const { next } = monthRange(start);
  const rows = await getGroupSpending({ from: start, to: new Date(next.getTime() - 1), groupBy: 'parent' });
  return splitSpending(rows).totalSpending;
}

/** Spending in the last complete month vs the month before it. */
export async function getSpendingSummary(): Promise<SpendingSummary> {
  const [{ last }] = await db.select({ last: max(transactions.date) }).from(transactions);
  if (!last) return { month: null, spent: 0, prevMonth: null, prevSpent: 0, lastTransactionDate: null };

  const month = lastCompleteMonth(last);
  const { prevStart } = monthRange(month);
  const [spent, prevSpent] = await Promise.all([spendingInMonth(month), spendingInMonth(prevStart)]);
  return { month, spent, prevMonth: prevStart, prevSpent, lastTransactionDate: last };
}

/** How many likely transfer pairs (e.g. card payments) have two legs that aren't linked yet. */
export async function getUnlinkedTransferCount(): Promise<number> {
  return (await findTransferPairs()).pairs.length;
}

export type AccountSummary = {
  id: number;
  name: string;
  type: string;
  color: string | null;
  transactionCount: number;
  /** Credits − debits over imported transactions (not a bank balance). */
  net: number;
  lastImport: Date | null;
};

/** Per-account transaction count, net of transactions and last import (latest upload, else newest entry). */
export async function getAccountSummaries(): Promise<AccountSummary[]> {
  const rows = await db
    .select({
      id: accounts.id,
      name: accounts.name,
      type: accounts.type,
      color: accounts.color,
      transactionCount: sql<number>`COUNT(${transactions.id}) FILTER (WHERE ${transactions.parentTransactionId} IS NULL)`,
      net: sql<string>`COALESCE(SUM(CASE WHEN ${transactions.isSplit} THEN 0 WHEN ${transactions.isCredit} THEN CAST(${transactions.amount} AS NUMERIC) ELSE -CAST(${transactions.amount} AS NUMERIC) END), 0)`,
      lastEntry: max(transactions.createdAt),
    })
    .from(accounts)
    .leftJoin(transactions, eq(transactions.accountId, accounts.id))
    .groupBy(accounts.id)
    .orderBy(accounts.name);

  const uploadRows = await db
    .select({ accountId: uploads.accountId, last: max(uploads.createdAt) })
    .from(uploads)
    .groupBy(uploads.accountId);
  const lastUpload = new Map(uploadRows.map((u) => [u.accountId, u.last]));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    color: r.color,
    transactionCount: Number(r.transactionCount),
    net: Number(r.net) || 0,
    lastImport: lastUpload.get(r.id) ?? r.lastEntry ?? null,
  }));
}

/** Count of transactions still needing a category (same rules as the Transactions "Uncategorized only" filter). */
export async function getUncategorizedCount(): Promise<number> {
  const filters = buildTransactionFilters({ uncategorized: true });
  const totals = await getTransactionTotals(and(...filters));
  return totals.count;
}

export type ActivityProgress = {
  id: number;
  name: string;
  status: string;
  budget: number | null;
  spent: number;
};

/** Activities that are in progress (Planning/Started) with what they've cost so far. */
export async function getActiveActivities(): Promise<ActivityProgress[]> {
  const rows = await db.query.activities.findMany({
    where: inArray(activities.status, ['Started', 'Planning']),
    orderBy: [desc(activities.createdAt)],
    with: {
      updates: { with: { updateTransactions: { with: { transaction: true } } } },
      activityTransactions: { with: { transaction: true } },
    },
  });
  return rows.map((a) => ({
      id: a.id,
      name: a.name,
      status: a.status,
      budget: a.budget ? parseFloat(a.budget) : null,
      spent: mergeActivityTransactions(
        a.updates.flatMap((u) => u.updateTransactions.map((ut) => ut.transaction)),
        a.activityTransactions.map((at) => at.transaction),
      ).totalCost,
    }));
}

/** The newest top-level transactions (split line items are represented by their parent). */
export async function getRecentTransactions(limit = 10) {
  return db.query.transactions.findMany({
    where: isNull(transactions.parentTransactionId),
    with: { account: true, category: true },
    orderBy: [desc(transactions.date), desc(transactions.id)],
    limit,
  });
}

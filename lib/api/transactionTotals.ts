import { db } from '@/lib/db';
import { transactions } from '@/lib/db/schema';
import { sql, count, type SQL } from 'drizzle-orm';

export type TransactionTotals = {
  /** Every row matching the filter, including transfers. */
  count: number;
  /** Rows of type `transfer`, which are excluded from the money sums. */
  transferCount: number;
  /** Sum of debits (positive number). */
  moneyOut: number;
  /** Sum of credits (positive number). */
  moneyIn: number;
  /** moneyIn − moneyOut. */
  net: number;
};

type RawTotals = {
  count: number | string;
  transferCount: number | string | null;
  moneyOut: string | number | null;
  moneyIn: string | number | null;
};

/** Pure: turn the aggregate row (numeric strings from pg) into a `TransactionTotals`. */
export function summarizeTotals(row: RawTotals): TransactionTotals {
  const moneyOut = Number(row.moneyOut ?? 0) || 0;
  const moneyIn = Number(row.moneyIn ?? 0) || 0;
  return {
    count: Number(row.count) || 0,
    transferCount: Number(row.transferCount ?? 0) || 0,
    moneyOut,
    moneyIn,
    net: moneyIn - moneyOut,
  };
}

/**
 * Totals across *all* rows matching `where` (not just one page). Pass the same
 * WHERE built by `buildTransactionFilters`, so split parents and line items are
 * never double-counted. Transfers are counted but left out of money in/out,
 * matching Reports, since both legs of a transfer net to zero.
 */
export async function getTransactionTotals(where: SQL | undefined): Promise<TransactionTotals> {
  const amount = sql`CAST(${transactions.amount} AS NUMERIC)`;
  const [row] = await db
    .select({
      count: count(),
      transferCount: sql<number>`COUNT(*) FILTER (WHERE ${transactions.type} = 'transfer')`,
      moneyOut: sql<string>`COALESCE(SUM(${amount}) FILTER (WHERE ${transactions.type} <> 'transfer' AND ${transactions.isCredit} = false), 0)`,
      moneyIn: sql<string>`COALESCE(SUM(${amount}) FILTER (WHERE ${transactions.type} <> 'transfer' AND ${transactions.isCredit} = true), 0)`,
    })
    .from(transactions)
    .where(where);
  return summarizeTotals(row);
}

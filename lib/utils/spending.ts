/**
 * The one definition of "spending" shared by Reports and the Dashboard. Client-safe.
 *
 * A group's (or category's) total is its net: debits − credits, with transfers and
 * split parents left out. Groups that net positive are **spending**; groups that
 * net negative (paychecks, refunds, cash back) are **income & credits**.
 * Uncategorized rows are split by direction first, so uncategorized spending is
 * never hidden by an uncategorized paycheck.
 */

export const UNCATEGORIZED_OUT = 'uncat-out';
export const UNCATEGORIZED_IN = 'uncat-in';
export const UNCATEGORIZED_COLOR = '#94a3b8';

export type GroupSpendingRow = {
  /** Stable key: the category/group id, or `uncat-out` / `uncat-in`. */
  key: string;
  categoryId: number | null;
  name: string;
  color: string | null;
  /** Net amount: debits − credits. Positive = spending, negative = income/credits. */
  total: number;
};

export type SpendingSplit<T extends GroupSpendingRow = GroupSpendingRow> = {
  /** Net-positive groups, largest first. */
  spendingRows: T[];
  /** Net-negative groups, largest credit first. */
  creditRows: T[];
  totalSpending: number;
  /** Sum of the credit groups as a positive number. */
  totalCredits: number;
};

/** The key for a group: its id, or the uncategorized key for the row's direction. */
export function groupKey(categoryId: number | null, isCredit: boolean | null): string {
  if (categoryId != null) return String(categoryId);
  return isCredit ? UNCATEGORIZED_IN : UNCATEGORIZED_OUT;
}

/** Display name for an uncategorized key; null for a real group. */
export function uncategorizedName(key: string): string | null {
  if (key === UNCATEGORIZED_OUT) return 'Uncategorized spending';
  if (key === UNCATEGORIZED_IN) return 'Uncategorized income';
  return null;
}

/** Split group totals into spending and income & credits (zero totals are dropped). */
export function splitSpending<T extends GroupSpendingRow>(rows: T[]): SpendingSplit<T> {
  const spendingRows = rows.filter((r) => r.total > 0).sort((a, b) => b.total - a.total);
  const creditRows = rows.filter((r) => r.total < 0).sort((a, b) => a.total - b.total);
  return {
    spendingRows,
    creditRows,
    totalSpending: spendingRows.reduce((s, r) => s + r.total, 0),
    totalCredits: creditRows.reduce((s, r) => s - r.total, 0),
  };
}

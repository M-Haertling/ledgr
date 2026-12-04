/** Usage numbers shown per category on the Categories page. Client-safe (no DB imports). */
export type CategoryUsage = {
  /** Transactions (and split line items) assigned this category, all time. */
  transactionCount: number;
  /** Net spend (debits − credits, no transfers) from Jan 1 of the current year. */
  ytdSpend: number;
  /** Automation rules that assign this category. */
  ruleCount: number;
};

export const EMPTY_USAGE: CategoryUsage = { transactionCount: 0, ytdSpend: 0, ruleCount: 0 };

/** Roll several categories' usage into one (a group row's totals). */
export function sumUsage(items: CategoryUsage[]): CategoryUsage {
  return items.reduce<CategoryUsage>(
    (acc, u) => ({
      transactionCount: acc.transactionCount + u.transactionCount,
      ytdSpend: acc.ytdSpend + u.ytdSpend,
      ruleCount: acc.ruleCount + u.ruleCount,
    }),
    EMPTY_USAGE,
  );
}

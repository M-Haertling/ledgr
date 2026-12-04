import { db } from '@/lib/db';
import { transactions, transactionTags, categorizationRules } from '@/lib/db/schema';
import { EMPTY_USAGE, type CategoryUsage } from '@/lib/utils/categoryUsage';
import { and, ne, gte, isNotNull, sql, count } from 'drizzle-orm';

/** Per-category usage for the Categories page. Split parents are skipped; their line items carry the amounts. */
export async function getCategoryUsage(now = new Date()): Promise<Map<number, CategoryUsage>> {
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const signed = sql`CASE WHEN ${transactions.isCredit} THEN -CAST(${transactions.amount} AS NUMERIC) ELSE CAST(${transactions.amount} AS NUMERIC) END`;
  const base = and(isNotNull(transactions.categoryId), ne(transactions.isSplit, true));

  const [counts, ytd, rules] = await Promise.all([
    db.select({ categoryId: transactions.categoryId, n: count() })
      .from(transactions).where(base).groupBy(transactions.categoryId),
    db.select({ categoryId: transactions.categoryId, spend: sql<string>`COALESCE(SUM(${signed}), 0)` })
      .from(transactions)
      .where(and(base, ne(transactions.type, 'transfer'), gte(transactions.date, yearStart)))
      .groupBy(transactions.categoryId),
    db.select({ categoryId: categorizationRules.categoryId, n: count() })
      .from(categorizationRules).where(isNotNull(categorizationRules.categoryId)).groupBy(categorizationRules.categoryId),
  ]);

  const map = new Map<number, CategoryUsage>();
  const entry = (id: number) => {
    let u = map.get(id);
    if (!u) { u = { ...EMPTY_USAGE }; map.set(id, u); }
    return u;
  };
  counts.forEach(r => { if (r.categoryId != null) entry(r.categoryId).transactionCount = Number(r.n); });
  ytd.forEach(r => { if (r.categoryId != null) entry(r.categoryId).ytdSpend = Number(r.spend) || 0; });
  rules.forEach(r => { if (r.categoryId != null) entry(r.categoryId).ruleCount = Number(r.n); });
  return map;
}

/** Number of transactions carrying each tag (tagId → count). */
export async function getTagUsage(): Promise<Map<number, number>> {
  const rows = await db
    .select({ tagId: transactionTags.tagId, n: sql<number>`COUNT(DISTINCT ${transactionTags.transactionId})` })
    .from(transactionTags)
    .groupBy(transactionTags.tagId);
  return new Map(rows.map(r => [r.tagId, Number(r.n)]));
}


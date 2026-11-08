import { db } from '@/lib/db';
import { transactions, categories, transactionTags } from '@/lib/db/schema';
import { and, or, eq, gte, lte, ne, inArray, exists, isNotNull, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { groupKey, uncategorizedName, UNCATEGORIZED_COLOR, type GroupSpendingRow } from '@/lib/utils/spending';

export type SpendingFilters = {
  from: Date;
  to: Date;
  /** `parent` rolls categories up into their group; `category` keeps each category. */
  groupBy: 'parent' | 'category';
  accountIds?: number[];
  /** Already expanded to include children (see `expandCategoryIds`). */
  categoryIds?: number[];
  tagIds?: number[];
  includeUncategorized?: boolean;
};

/**
 * WHERE for every spending/income figure: the period and filters, with transfers
 * and split parents always left out (split line items carry the amounts instead).
 * A category filter and a tag filter together match rows with either.
 */
export function spendingWhere(f: SpendingFilters): SQL | undefined {
  const { accountIds = [], categoryIds = [], tagIds = [], includeUncategorized = true } = f;
  const filters: (SQL | undefined)[] = [
    gte(transactions.date, f.from),
    lte(transactions.date, f.to),
    ne(transactions.type, 'transfer'),
    ne(transactions.isSplit, true),
  ];
  if (!includeUncategorized) filters.push(isNotNull(transactions.categoryId));
  if (accountIds.length > 0) filters.push(inArray(transactions.accountId, accountIds));

  const tagExists = tagIds.length > 0
    ? exists(db.select().from(transactionTags).where(
        and(eq(transactionTags.transactionId, transactions.id), inArray(transactionTags.tagId, tagIds)),
      ))
    : undefined;
  const inCategories = categoryIds.length > 0 ? inArray(transactions.categoryId, categoryIds) : undefined;
  if (inCategories && tagExists) filters.push(or(inCategories, tagExists));
  else filters.push(inCategories ?? tagExists);

  return and(...filters);
}

const parentCat = alias(categories, 'parent_cat');
const net = sql<string>`COALESCE(SUM(CASE WHEN ${transactions.isCredit} THEN -CAST(${transactions.amount} AS NUMERIC) ELSE CAST(${transactions.amount} AS NUMERIC) END), 0)`;

function groupExprs(groupBy: SpendingFilters['groupBy']) {
  const id = groupBy === 'parent' ? sql<number | null>`COALESCE(${parentCat.id}, ${categories.id})` : sql<number | null>`${categories.id}`;
  const name = groupBy === 'parent' ? sql<string | null>`COALESCE(${parentCat.name}, ${categories.name})` : sql<string | null>`${categories.name}`;
  const color = groupBy === 'parent' ? sql<string | null>`COALESCE(${parentCat.color}, ${categories.color})` : sql<string | null>`${categories.color}`;
  // Uncategorized rows are grouped by direction so spending and income stay apart.
  const direction = sql<boolean | null>`CASE WHEN ${categories.id} IS NULL THEN ${transactions.isCredit} END`;
  return { id, name, color, direction };
}

type RawRow = { id: number | null; name: string | null; color: string | null; direction: boolean | null; total: string };

function toRow(r: RawRow): GroupSpendingRow {
  const key = groupKey(r.id == null ? null : Number(r.id), r.direction);
  return {
    key,
    categoryId: r.id == null ? null : Number(r.id),
    name: uncategorizedName(key) ?? r.name ?? 'Unnamed',
    color: r.id == null ? UNCATEGORIZED_COLOR : r.color,
    total: Number(r.total) || 0,
  };
}

/** Net amount per group over the whole period. Feed it to `splitSpending`. */
export async function getGroupSpending(f: SpendingFilters): Promise<GroupSpendingRow[]> {
  const g = groupExprs(f.groupBy);
  const rows = await db
    .select({ id: g.id, name: g.name, color: g.color, direction: g.direction, total: net })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
    .where(spendingWhere(f))
    .groupBy(g.id, g.name, g.color, g.direction);
  return rows.map(toRow);
}

export type MonthlyGroupSpendingRow = GroupSpendingRow & {
  /** `Mon YYYY` label, e.g. `Mar 2026`. */
  month: string;
};

/** Net amount per group per month (oldest month first). */
export async function getMonthlyGroupSpending(f: SpendingFilters): Promise<MonthlyGroupSpendingRow[]> {
  const g = groupExprs(f.groupBy);
  const monthStart = sql`date_trunc('month', ${transactions.date})`;
  const rows = await db
    .select({
      month: sql<string>`TO_CHAR(${monthStart}, 'Mon YYYY')`,
      id: g.id, name: g.name, color: g.color, direction: g.direction, total: net,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(parentCat, eq(categories.parentId, parentCat.id))
    .where(spendingWhere(f))
    .groupBy(monthStart, g.id, g.name, g.color, g.direction)
    .orderBy(monthStart);
  return rows.map((r) => ({ ...toRow(r), month: r.month }));
}

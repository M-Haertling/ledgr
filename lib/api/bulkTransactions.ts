import { db } from '@/lib/db';
import { transactions, transactionTags, categoryTags } from '@/lib/db/schema';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { bulkEligibility } from '@/lib/utils/bulkTransactions';

/** A transaction's category before a change, kept so the change can be undone. */
export type PreviousCategory = { id: number; categoryId: number | null };

export type BulkCategoryResult = { changed: PreviousCategory[]; skipped: number };

async function loadRows(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: transactions.id,
      type: transactions.type,
      isSplit: transactions.isSplit,
      parentTransactionId: transactions.parentTransactionId,
      categoryId: transactions.categoryId,
    })
    .from(transactions)
    .where(inArray(transactions.id, ids));
}

/**
 * Set one category on many transactions, skipping transfers and split parents
 * (see `bulkEligibility`). Like a single change, the category's linked tags are
 * added. Rows already in the category count as unchanged. One DB transaction.
 */
export async function setCategoryForTransactions(ids: number[], categoryId: number | null): Promise<BulkCategoryResult> {
  const rows = await loadRows(ids);
  const { eligible, skipped } = bulkEligibility(rows, 'category');
  const changed = rows
    .filter((r) => eligible.includes(r.id) && r.categoryId !== categoryId)
    .map((r) => ({ id: r.id, categoryId: r.categoryId }));
  if (changed.length === 0) return { changed, skipped };

  const changedIds = changed.map((c) => c.id);
  await db.transaction(async (tx) => {
    await tx.update(transactions).set({ categoryId }).where(inArray(transactions.id, changedIds));
    if (categoryId !== null) {
      const linked = await tx.select({ tagId: categoryTags.tagId }).from(categoryTags).where(eq(categoryTags.categoryId, categoryId));
      if (linked.length > 0) {
        await tx.insert(transactionTags)
          .values(changedIds.flatMap((transactionId) => linked.map(({ tagId }) => ({ transactionId, tagId }))))
          .onConflictDoNothing();
      }
    }
  });
  return { changed, skipped };
}

/** Undo a category change: put each transaction's previous category back. Tags the change added are kept. */
export async function restoreCategories(previous: PreviousCategory[]): Promise<number> {
  if (previous.length === 0) return 0;
  await db.transaction(async (tx) => {
    for (const { id, categoryId } of previous) {
      await tx.update(transactions).set({ categoryId }).where(eq(transactions.id, id));
    }
  });
  return previous.length;
}

/** Add one tag to many transactions. Returns the ids that newly got it (for undo); the rest already had it. */
export async function addTagToTransactions(ids: number[], tagId: number): Promise<{ added: number[]; alreadyTagged: number }> {
  if (ids.length === 0) return { added: [], alreadyTagged: 0 };
  const inserted = await db.insert(transactionTags)
    .values(ids.map((transactionId) => ({ transactionId, tagId })))
    .onConflictDoNothing()
    .returning({ transactionId: transactionTags.transactionId });
  const added = inserted.map((r) => r.transactionId);
  return { added, alreadyTagged: ids.length - added.length };
}

/** Undo `addTagToTransactions`: remove the tag from exactly the transactions it was added to. */
export async function removeTagFromTransactions(ids: number[], tagId: number): Promise<number> {
  if (ids.length === 0) return 0;
  const deleted = await db.delete(transactionTags)
    .where(and(eq(transactionTags.tagId, tagId), inArray(transactionTags.transactionId, ids)))
    .returning({ transactionId: transactionTags.transactionId });
  return deleted.length;
}

/**
 * Mark many transactions as (unlinked) transfers, clearing their category like a
 * single conversion does. Skips existing transfers, split parents and line items.
 * Their partners can then be linked with Find transfer pairs.
 */
export async function markAsTransfers(ids: number[]): Promise<BulkCategoryResult> {
  const rows = await loadRows(ids);
  const { eligible, skipped } = bulkEligibility(rows, 'transfer');
  const changed = rows.filter((r) => eligible.includes(r.id)).map((r) => ({ id: r.id, categoryId: r.categoryId }));
  if (changed.length > 0) {
    await db.update(transactions)
      .set({ type: 'transfer', categoryId: null })
      .where(inArray(transactions.id, changed.map((c) => c.id)));
  }
  return { changed, skipped };
}

/**
 * Undo `markAsTransfers`: back to the row's natural type (credit/debit) with its
 * previous category — only for rows still unlinked, so a pair linked since is
 * left alone. Returns how many were restored.
 */
export async function unmarkTransfers(previous: PreviousCategory[]): Promise<number> {
  let restored = 0;
  await db.transaction(async (tx) => {
    for (const { id, categoryId } of previous) {
      const updated = await tx.update(transactions)
        .set({ type: sql`CASE WHEN ${transactions.isCredit} THEN 'credit' ELSE 'debit' END`, categoryId })
        .where(and(eq(transactions.id, id), eq(transactions.type, 'transfer'), isNull(transactions.transferPairId)))
        .returning({ id: transactions.id });
      restored += updated.length;
    }
  });
  return restored;
}

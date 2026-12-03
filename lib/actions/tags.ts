'use server';

import { db } from '@/lib/db';
import { tags, transactions, transactionTags, categoryTags } from '@/lib/db/schema';
import { eq, and, count, inArray } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { deleteTagWithCascade } from '@/lib/api/tags';

export async function createTag(formData: FormData) {
  const name = formData.get('name') as string;

  if (!name) {
    throw new Error('Name is required');
  }

  await db.insert(tags).values({
    name,
  });

  revalidatePath('/tags');
}

export async function deleteTag(id: number, _formData: FormData) {
  await deleteTagWithCascade(id);
  revalidatePath('/tags');
  revalidatePath('/transactions');
}

export async function attachTag(transactionId: number, tagId: number) {
  await db.insert(transactionTags).values({
    transactionId,
    tagId,
  }).onConflictDoNothing();

  revalidatePath('/transactions');
}

export async function detachTag(transactionId: number, tagId: number) {
  await db.delete(transactionTags).where(and(
    eq(transactionTags.transactionId, transactionId),
    eq(transactionTags.tagId, tagId)
  ));

  revalidatePath('/transactions');
}

export async function createTagDirect(name: string): Promise<{ id: number; name: string }> {
  if (!name) throw new Error('Name is required');

  const [tag] = await db.insert(tags).values({ name }).returning({ id: tags.id, name: tags.name });

  revalidatePath('/tags');
  revalidatePath('/transactions');
  return tag;
}

export async function updateTag(id: number, formData: FormData) {
  const name = formData.get('name') as string;

  if (!name) {
    throw new Error('Name is required');
  }

  await db.update(tags).set({ name }).where(eq(tags.id, id));
  revalidatePath('/tags');
}

export async function attachTagToCategory(tagId: number, categoryId: number) {
  await db.insert(categoryTags).values({ tagId, categoryId }).onConflictDoNothing();

  // Backfill all existing transactions already assigned to this category
  const existing = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.categoryId, categoryId));

  let tagged = 0;
  if (existing.length > 0) {
    const inserted = await db.insert(transactionTags)
      .values(existing.map(({ id }) => ({ transactionId: id, tagId })))
      .onConflictDoNothing()
      .returning({ transactionId: transactionTags.transactionId });
    tagged = inserted.length;
  }

  revalidatePath('/tags');
  revalidatePath('/transactions');
  // How many transactions newly got the tag, for the confirmation toast.
  return tagged;
}

/** How many transactions in `categoryId` currently carry `tagId` (asked before unlinking). */
export async function countTaggedInCategory(tagId: number, categoryId: number): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(transactionTags)
    .innerJoin(transactions, eq(transactions.id, transactionTags.transactionId))
    .where(and(eq(transactionTags.tagId, tagId), eq(transactions.categoryId, categoryId)));
  return Number(row?.n ?? 0);
}

/**
 * Unlink a tag from a category. Linking tagged the category's existing
 * transactions; with `removeFromTransactions` the tag is also taken off every
 * transaction in that category (including any tagged by hand or by a rule —
 * the caller asks first). Returns how many transaction tags were removed.
 */
export async function detachTagFromCategory(tagId: number, categoryId: number, removeFromTransactions = false) {
  let removed = 0;
  await db.transaction(async (tx) => {
    await tx.delete(categoryTags).where(and(
      eq(categoryTags.tagId, tagId),
      eq(categoryTags.categoryId, categoryId)
    ));
    if (removeFromTransactions) {
      const deleted = await tx.delete(transactionTags)
        .where(and(
          eq(transactionTags.tagId, tagId),
          inArray(
            transactionTags.transactionId,
            tx.select({ id: transactions.id }).from(transactions).where(eq(transactions.categoryId, categoryId)),
          ),
        ))
        .returning({ transactionId: transactionTags.transactionId });
      removed = deleted.length;
    }
  });
  revalidatePath('/tags');
  if (removeFromTransactions) revalidatePath('/transactions');
  return removed;
}

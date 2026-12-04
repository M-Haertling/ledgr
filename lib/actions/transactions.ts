'use server';

import { db } from '@/lib/db';
import { transactions, transactionTags } from '@/lib/db/schema';
import { eq, ne, inArray, and, isNull, or, asc } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import {
  deduplicateTransactions as deduplicateHelper,
  updateTransactionCategory as updateCategoryHelper,
  nextOccurrence,
} from '@/lib/api/transactions';
import { parseDateOnly } from '@/lib/utils/date';
import {
  setCategoryForTransactions as bulkSetCategoryHelper,
  restoreCategories as restoreCategoriesHelper,
  addTagToTransactions,
  removeTagFromTransactions,
  markAsTransfers,
  unmarkTransfers,
  type BulkCategoryResult,
  type PreviousCategory,
} from '@/lib/api/bulkTransactions';
import { findTransferPairs as findTransferPairsHelper, linkTransferPairs as linkTransferPairsHelper } from '@/lib/api/transferMatching';

export async function updateTransactionCategory(transactionId: number, categoryId: number | null) {
  await updateCategoryHelper(transactionId, categoryId);
  revalidatePath('/transactions');
}

export async function updateTransactionNotes(transactionId: number, notes: string | null) {
  await db.update(transactions)
    .set({ notes })
    .where(eq(transactions.id, transactionId));
  revalidatePath('/transactions');
}

export async function addTransaction(data: {
  accountId: number;
  date: string;
  description: string;
  amount: number;
  isCredit: boolean;
  categoryId?: number | null;
  notes?: string | null;
}) {
  const key = {
    accountId: data.accountId,
    date: parseDateOnly(data.date) ?? new Date(data.date),
    description: data.description,
    amount: Math.abs(data.amount).toString(),
    isCredit: data.isCredit,
  };
  await db.insert(transactions).values({
    ...key,
    // A second identical transaction is a real one entered on purpose.
    occurrence: await nextOccurrence(key),
    type: data.isCredit ? 'credit' : 'debit',
    categoryId: data.categoryId ?? null,
    notes: data.notes ?? null,
  });
  revalidatePath('/transactions');
}

export type TransferCandidate = {
  id: number;
  date: Date;
  description: string;
  amount: string;
  isCredit: boolean;
  account: { id: number; name: string; color: string | null };
};

export type TransferCandidateMatch = TransferCandidate & {
  /** Whole days between this candidate and the source transaction. */
  daysApart: number;
};

export type TransferCandidates = {
  /** The transaction being made a transfer; null if it no longer exists. */
  source: TransferCandidate | null;
  /** Possible other legs, closest date first (at most MAX_TRANSFER_CANDIDATES). */
  candidates: TransferCandidateMatch[];
};

const MAX_TRANSFER_CANDIDATES = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function findTransferCandidates(transactionId: number): Promise<TransferCandidates> {
  const tx = await db.query.transactions.findFirst({
    with: { account: true },
    where: eq(transactions.id, transactionId),
  });
  if (!tx) return { source: null, candidates: [] };

  // The other leg: same amount, opposite direction, a different account, not
  // already paired elsewhere, and a top-level row (never a split parent or line item).
  const candidates = await db.query.transactions.findMany({
    with: { account: true },
    where: and(
      eq(transactions.amount, tx.amount),
      eq(transactions.isCredit, !tx.isCredit),
      ne(transactions.accountId, tx.accountId),
      ne(transactions.id, transactionId),
      isNull(transactions.parentTransactionId),
      eq(transactions.isSplit, false),
      or(
        isNull(transactions.transferPairId),
        eq(transactions.transferPairId, transactionId)
      ),
    ),
  });

  const toCandidate = (c: typeof tx): TransferCandidate => ({
    id: c.id,
    date: c.date,
    description: c.description,
    amount: c.amount,
    isCredit: c.isCredit,
    account: { id: c.account.id, name: c.account.name, color: c.account.color },
  });

  return {
    source: toCandidate(tx),
    candidates: candidates
      .map(c => ({ ...toCandidate(c), daysApart: Math.round(Math.abs(c.date.getTime() - tx.date.getTime()) / DAY_MS) }))
      .sort((a, b) => a.daysApart - b.daysApart || b.id - a.id)
      .slice(0, MAX_TRANSFER_CANDIDATES),
  };
}

export async function linkTransferPair(txId1: number, txId2: number): Promise<void> {
  await db.update(transactions)
    .set({ type: 'transfer', transferPairId: txId2, categoryId: null })
    .where(eq(transactions.id, txId1));
  await db.update(transactions)
    .set({ type: 'transfer', transferPairId: txId1, categoryId: null })
    .where(eq(transactions.id, txId2));
  revalidatePath('/transactions');
}

export async function setTransactionAsTransfer(transactionId: number): Promise<void> {
  await db.update(transactions)
    .set({ type: 'transfer', categoryId: null })
    .where(eq(transactions.id, transactionId));
  revalidatePath('/transactions');
}

export async function revertTransactionFromTransfer(transactionId: number): Promise<void> {
  const [tx] = await db.select().from(transactions).where(eq(transactions.id, transactionId));
  if (!tx) return;

  // If linked, also revert the pair
  if (tx.transferPairId) {
    const pairNaturalType = await db
      .select({ isCredit: transactions.isCredit })
      .from(transactions)
      .where(eq(transactions.id, tx.transferPairId));
    if (pairNaturalType.length > 0) {
      await db.update(transactions)
        .set({ type: pairNaturalType[0].isCredit ? 'credit' : 'debit', transferPairId: null })
        .where(eq(transactions.id, tx.transferPairId));
    }
  }

  await db.update(transactions)
    .set({ type: tx.isCredit ? 'credit' : 'debit', transferPairId: null })
    .where(eq(transactions.id, transactionId));
  revalidatePath('/transactions');
}

export async function deduplicateTransactions(): Promise<number> {
  const count = await deduplicateHelper();
  revalidatePath('/transactions');
  return count;
}

export type SplitItemInput = {
  amount: number;
  description: string;
  categoryId?: number | null;
  notes?: string | null;
};

export type SplitItem = {
  id: number;
  description: string;
  amount: string;
  categoryId: number | null;
  notes: string | null;
  category: { id: number; name: string; color: string | null } | null;
};

const toCents = (n: number) => Math.round(n * 100);

/**
 * Itemize a transaction into child line items. The parent row is kept (marked
 * isSplit, category cleared) so CSV dedup and history stay intact; the children
 * carry their own amount/category/notes and are what reports count. Re-splitting
 * an already-split transaction replaces its existing line items.
 */
export async function splitTransaction(parentId: number, items: SplitItemInput[]): Promise<void> {
  const [parent] = await db.select().from(transactions).where(eq(transactions.id, parentId));
  if (!parent) throw new Error('Transaction not found');
  if (parent.parentTransactionId) throw new Error('A split line item cannot itself be split');
  if (parent.type === 'transfer') throw new Error('Transfers cannot be split');
  if (items.length < 2) throw new Error('A split needs at least two line items');
  if (items.some(it => toCents(it.amount) <= 0)) throw new Error('Each line item must be greater than zero');

  const sumCents = items.reduce((acc, it) => acc + toCents(it.amount), 0);
  if (sumCents !== toCents(Number(parent.amount))) {
    throw new Error('Split amounts must add up to the transaction total');
  }

  await deleteSplitChildren(parentId);
  await db.insert(transactions).values(items.map(it => ({
    accountId: parent.accountId,
    date: parent.date,
    description: it.description?.trim() || parent.description,
    amount: Math.abs(it.amount).toFixed(2),
    isCredit: parent.isCredit,
    type: parent.type,
    categoryId: it.categoryId ?? null,
    notes: it.notes?.trim() || null,
    parentTransactionId: parentId,
  })));
  await db.update(transactions)
    .set({ isSplit: true, categoryId: null })
    .where(eq(transactions.id, parentId));

  revalidatePath('/transactions');
  revalidatePath('/reports');
}

/** Remove a transaction's line items and return it to a normal, categorizable row. */
export async function unsplitTransaction(parentId: number): Promise<void> {
  await deleteSplitChildren(parentId);
  await db.update(transactions).set({ isSplit: false }).where(eq(transactions.id, parentId));
  revalidatePath('/transactions');
  revalidatePath('/reports');
}

export async function getTransactionSplits(parentId: number): Promise<SplitItem[]> {
  const rows = await db.query.transactions.findMany({
    where: eq(transactions.parentTransactionId, parentId),
    with: { category: true },
    orderBy: [asc(transactions.id)],
  });
  return rows.map(r => ({
    id: r.id,
    description: r.description,
    amount: r.amount,
    categoryId: r.categoryId,
    notes: r.notes,
    category: r.category ? { id: r.category.id, name: r.category.name, color: r.category.color } : null,
  }));
}

/** Delete the child line items of a split parent, clearing their tag links first. */
async function deleteSplitChildren(parentId: number): Promise<void> {
  const children = await db.select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.parentTransactionId, parentId));
  if (children.length === 0) return;
  const ids = children.map(r => r.id);
  await db.delete(transactionTags).where(inArray(transactionTags.transactionId, ids));
  await db.delete(transactions).where(inArray(transactions.id, ids));
}

/** Likely transfer pairs (e.g. card payments) whose legs aren't linked yet; see `lib/api/transferMatching.ts`. */
export async function findTransferPairs() {
  return findTransferPairsHelper();
}

/** Link reviewed `[outId, inId]` pairs as transfers. Returns how many were linked. */
export async function linkTransferPairs(pairs: [number, number][]): Promise<number> {
  const clean = (Array.isArray(pairs) ? pairs : []).filter(
    (p): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isInteger(n) && n > 0),
  );
  const linked = await linkTransferPairsHelper(clean);
  revalidatePath('/transactions');
  revalidatePath('/');
  revalidatePath('/reports');
  return linked;
}

// ── Bulk actions (Transactions selection bar) ────────────────────────────────
// Each returns what it changed so the result toast can offer Undo.

export async function bulkSetCategory(ids: number[], categoryId: number | null): Promise<BulkCategoryResult> {
  const result = await bulkSetCategoryHelper(ids, categoryId);
  revalidatePath('/transactions');
  return result;
}

export async function restoreTransactionCategories(previous: PreviousCategory[]): Promise<number> {
  const n = await restoreCategoriesHelper(previous);
  revalidatePath('/transactions');
  return n;
}

export async function bulkAddTag(ids: number[], tagId: number): Promise<{ added: number[]; alreadyTagged: number }> {
  const result = await addTagToTransactions(ids, tagId);
  revalidatePath('/transactions');
  return result;
}

export async function bulkRemoveTag(ids: number[], tagId: number): Promise<number> {
  const n = await removeTagFromTransactions(ids, tagId);
  revalidatePath('/transactions');
  return n;
}

export async function bulkMarkAsTransfer(ids: number[]): Promise<BulkCategoryResult> {
  const result = await markAsTransfers(ids);
  revalidatePath('/transactions');
  return result;
}

export async function undoMarkAsTransfer(previous: PreviousCategory[]): Promise<number> {
  const n = await unmarkTransfers(previous);
  revalidatePath('/transactions');
  return n;
}

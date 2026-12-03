import { db } from '@/lib/db';
import { transactions, accounts } from '@/lib/db/schema';
import { and, eq, ne, isNull, inArray } from 'drizzle-orm';
import { matchTransferPairs, couldPair, type TransferMatchResult, type TransferMatchRow } from '@/lib/utils/transferMatching';

/**
 * Top-level rows that could be one leg of an unlinked transfer: regular rows, and
 * rows already marked as a transfer whose partner was never linked.
 */
async function loadCandidates(ids?: number[]): Promise<TransferMatchRow[]> {
  const rows = await db
    .select({
      id: transactions.id,
      accountId: transactions.accountId,
      accountName: accounts.name,
      accountColor: accounts.color,
      date: transactions.date,
      description: transactions.description,
      amount: transactions.amount,
      isCredit: transactions.isCredit,
      type: transactions.type,
    })
    .from(transactions)
    .innerJoin(accounts, eq(transactions.accountId, accounts.id))
    .where(and(
      ne(transactions.isSplit, true),
      isNull(transactions.parentTransactionId),
      isNull(transactions.transferPairId),
      ids ? inArray(transactions.id, ids) : undefined,
    ));
  return rows;
}

export type TransferPairsReport = TransferMatchResult & {
  /**
   * Rows already marked as a transfer that have no partner and no proposed match —
   * usually because the other account's statement isn't imported. Newest first.
   */
  unpaired: TransferMatchRow[];
};

/** Likely transfer pairs (e.g. card payments) whose two legs aren't linked yet. */
export async function findTransferPairs(): Promise<TransferPairsReport> {
  const rows = await loadCandidates();
  const result = matchTransferPairs(rows);
  const matched = new Set(result.pairs.flatMap((p) => [p.out.id, p.in.id]));
  const ambiguous = new Set(result.ambiguous.map((a) => a.row.id));
  const unpaired = rows
    .filter((r) => r.type === 'transfer' && !matched.has(r.id) && !ambiguous.has(r.id))
    .sort((a, b) => b.date.getTime() - a.date.getTime() || b.id - a.id);
  return { ...result, unpaired };
}

/**
 * Link each `[outId, inId]` as a transfer pair (type `transfer`, paired, category
 * cleared), in one DB transaction. Every pair is re-checked against the database
 * first; pairs that no longer qualify are skipped. Returns how many were linked.
 */
export async function linkTransferPairs(pairs: [number, number][]): Promise<number> {
  if (pairs.length === 0) return 0;
  const rows = new Map((await loadCandidates(pairs.flat())).map((r) => [r.id, r]));
  const used = new Set<number>();
  const valid = pairs.filter(([a, b]) => {
    const ra = rows.get(a);
    const rb = rows.get(b);
    if (!ra || !rb || used.has(a) || used.has(b) || !couldPair(ra, rb)) return false;
    used.add(a);
    used.add(b);
    return true;
  });
  if (valid.length === 0) return 0;

  await db.transaction(async (tx) => {
    for (const [a, b] of valid) {
      await tx.update(transactions).set({ type: 'transfer', transferPairId: b, categoryId: null }).where(eq(transactions.id, a));
      await tx.update(transactions).set({ type: 'transfer', transferPairId: a, categoryId: null }).where(eq(transactions.id, b));
    }
  });
  return valid.length;
}

/**
 * Finding the two legs of a transfer (e.g. a card payment: a debit from checking
 * and a credit on the card) among regular transactions. Pure and client-safe.
 */

export type TransferMatchRow = {
  id: number;
  accountId: number;
  accountName: string;
  /** The account's dot color; null = neutral. */
  accountColor?: string | null;
  date: Date;
  description: string;
  /** Unsigned magnitude, as stored. */
  amount: string;
  isCredit: boolean;
  /** Stored type; `transfer` for a row already marked as a transfer but not paired. */
  type?: string;
};

export type TransferPair = {
  /** The debit leg: money leaving one account. */
  out: TransferMatchRow;
  /** The credit leg: the same money arriving in another account. */
  in: TransferMatchRow;
  daysApart: number;
};

export type TransferMatchResult = {
  /** Pairs where each leg has exactly one possible partner. */
  pairs: TransferPair[];
  /** Rows with more than one possible partner; these need a person to choose. */
  ambiguous: { row: TransferMatchRow; candidates: number }[];
};

export const TRANSFER_MATCH_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const cents = (amount: string) => Math.round(Math.abs(parseFloat(amount)) * 100);
const daysBetween = (a: Date, b: Date) => Math.round(Math.abs(a.getTime() - b.getTime()) / DAY_MS);

/** Whether `a` and `b` could be the two legs of one transfer. */
export function couldPair(a: TransferMatchRow, b: TransferMatchRow, maxDays = TRANSFER_MATCH_DAYS): boolean {
  return (
    a.isCredit !== b.isCredit &&
    a.accountId !== b.accountId &&
    cents(a.amount) === cents(b.amount) &&
    cents(a.amount) > 0 &&
    daysBetween(a.date, b.date) <= maxDays
  );
}

/**
 * Pair debits with credits of the same amount in a different account within
 * `maxDays`. Only unambiguous matches are returned as pairs: the debit has exactly
 * one candidate credit and that credit has exactly one candidate debit. Anything
 * with several candidates is reported as ambiguous instead of guessed.
 * Pass only unlinked top-level rows (no split parents, line items or paired transfers).
 */
export function matchTransferPairs(rows: TransferMatchRow[], { maxDays = TRANSFER_MATCH_DAYS } = {}): TransferMatchResult {
  const byAmount = new Map<number, TransferMatchRow[]>();
  for (const r of rows) {
    const k = cents(r.amount);
    if (k <= 0) continue;
    const list = byAmount.get(k);
    if (list) list.push(r);
    else byAmount.set(k, [r]);
  }

  const candidates = new Map<number, TransferMatchRow[]>();
  for (const group of byAmount.values()) {
    for (const r of group) {
      candidates.set(r.id, group.filter((o) => o.id !== r.id && couldPair(r, o, maxDays)));
    }
  }

  const pairs: TransferPair[] = [];
  const ambiguous: TransferMatchResult['ambiguous'] = [];
  for (const r of rows) {
    const mine = candidates.get(r.id) ?? [];
    if (mine.length > 1) {
      ambiguous.push({ row: r, candidates: mine.length });
      continue;
    }
    if (r.isCredit || mine.length !== 1) continue;
    const partner = mine[0];
    if ((candidates.get(partner.id) ?? []).length !== 1) continue;
    pairs.push({ out: r, in: partner, daysApart: daysBetween(r.date, partner.date) });
  }

  pairs.sort((a, b) => b.out.date.getTime() - a.out.date.getTime() || b.out.id - a.out.id);
  ambiguous.sort((a, b) => b.row.date.getTime() - a.row.date.getTime() || b.row.id - a.row.id);
  return { pairs, ambiguous };
}

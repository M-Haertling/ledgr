/**
 * Pure helpers for the Transactions bulk actions and "Make a rule". Client-safe.
 */

/** The row facts that decide whether a bulk action applies to a transaction. */
export type BulkRow = {
  id: number;
  type: string;
  isSplit: boolean;
  parentTransactionId: number | null;
};

export type BulkOperation = 'category' | 'tag' | 'transfer';

/**
 * Which rows a bulk action may change, matching what the row controls allow:
 * - `category`: not transfers (they carry no category) and not split parents
 *   (their category lives on the line items).
 * - `transfer`: not rows already marked as transfers, not split parents, and not
 *   split line items.
 * - `tag`: every row.
 */
export function bulkEligibility(rows: BulkRow[], op: BulkOperation): { eligible: number[]; skipped: number } {
  const ok = (r: BulkRow) => {
    switch (op) {
      case 'category': return r.type !== 'transfer' && !r.isSplit;
      case 'transfer': return r.type !== 'transfer' && !r.isSplit && r.parentTransactionId === null;
      case 'tag': return true;
    }
  };
  const eligible = rows.filter(ok).map((r) => r.id);
  return { eligible, skipped: rows.length - eligible.length };
}

const MAX_PATTERN_WORDS = 4;

/**
 * A starting rule pattern for a transaction description: its leading words, up
 * to the first word holding a digit (a store number, phone number or reference
 * code); `*` and `#` also end a word, so `AMAZON MKTPL*BC80T2Q52` gives
 * `AMAZON MKTPL`. Patterns match anywhere in a description, case-insensitively,
 * so no wildcard is needed. Falls back to the trimmed description.
 */
export function suggestRulePattern(description: string): string {
  const words: string[] = [];
  for (const raw of description.trim().split(/\s+/)) {
    const [head, ...rest] = raw.split(/[*#]/);
    if (/\d/.test(head)) break;
    if (head) words.push(head);
    if (rest.length > 0 || words.length >= MAX_PATTERN_WORDS) break;
  }
  return words.join(' ') || description.trim();
}

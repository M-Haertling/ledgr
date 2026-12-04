import { describe, it, expect } from 'vitest';
import { matchTransferPairs, couldPair, type TransferMatchRow } from '@/lib/utils/transferMatching';

let nextId = 1;
const row = (accountId: number, date: string, amount: string, isCredit: boolean): TransferMatchRow => ({
  id: nextId++,
  accountId,
  accountName: `Account ${accountId}`,
  date: new Date(`${date}T00:00:00Z`),
  description: 'x',
  amount,
  isCredit,
});

describe('couldPair', () => {
  it('needs opposite directions, different accounts, the same amount and a close date', () => {
    const out = row(1, '2026-04-02', '4703.73', false);
    expect(couldPair(out, row(2, '2026-04-03', '4703.73', true))).toBe(true);
    expect(couldPair(out, row(1, '2026-04-03', '4703.73', true))).toBe(false); // same account
    expect(couldPair(out, row(2, '2026-04-03', '4703.73', false))).toBe(false); // same direction
    expect(couldPair(out, row(2, '2026-04-03', '4703.74', true))).toBe(false); // different amount
    expect(couldPair(out, row(2, '2026-04-20', '4703.73', true))).toBe(false); // too far apart
  });
});

describe('matchTransferPairs', () => {
  it('pairs a debit with its one matching credit', () => {
    const out = row(1, '2026-04-03', '4703.73', false);
    const inn = row(2, '2026-04-02', '4703.73', true);
    const { pairs, ambiguous } = matchTransferPairs([out, inn, row(3, '2026-04-02', '12.00', false)]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].out.id).toBe(out.id);
    expect(pairs[0].in.id).toBe(inn.id);
    expect(pairs[0].daysApart).toBe(1);
    expect(ambiguous).toEqual([]);
  });

  it('respects the maxDays window', () => {
    const rows = [row(1, '2026-04-01', '50.00', false), row(2, '2026-04-04', '50.00', true)];
    expect(matchTransferPairs(rows, { maxDays: 2 }).pairs).toEqual([]);
    expect(matchTransferPairs(rows, { maxDays: 3 }).pairs).toHaveLength(1);
  });

  it('reports a debit with two possible credits as ambiguous instead of guessing', () => {
    const out = row(1, '2026-04-02', '100.00', false);
    const a = row(2, '2026-04-02', '100.00', true);
    const b = row(3, '2026-04-03', '100.00', true);
    const { pairs, ambiguous } = matchTransferPairs([out, a, b]);
    expect(pairs).toEqual([]);
    expect(ambiguous.map((x) => x.row.id)).toEqual([out.id]);
    expect(ambiguous[0].candidates).toBe(2);
  });

  it('does not pair a credit that two debits compete for', () => {
    const d1 = row(1, '2026-04-02', '75.00', false);
    const d2 = row(3, '2026-04-02', '75.00', false);
    const c = row(2, '2026-04-02', '75.00', true);
    const { pairs, ambiguous } = matchTransferPairs([d1, d2, c]);
    expect(pairs).toEqual([]);
    expect(ambiguous.map((x) => x.row.id)).toEqual([c.id]);
  });

  it('ignores zero amounts', () => {
    expect(matchTransferPairs([row(1, '2026-04-02', '0', false), row(2, '2026-04-02', '0', true)]).pairs).toEqual([]);
  });
});

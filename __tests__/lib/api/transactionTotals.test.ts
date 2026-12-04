import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

import { summarizeTotals } from '@/lib/api/transactionTotals';

describe('summarizeTotals', () => {
  it('converts pg numeric strings and computes net', () => {
    expect(summarizeTotals({ count: '12', transferCount: '2', moneyOut: '150.50', moneyIn: '1000' })).toEqual({
      count: 12,
      transferCount: 2,
      moneyOut: 150.5,
      moneyIn: 1000,
      net: 849.5,
    });
  });

  it('treats nulls and junk as zero', () => {
    expect(summarizeTotals({ count: 0, transferCount: null, moneyOut: null, moneyIn: 'abc' })).toEqual({
      count: 0,
      transferCount: 0,
      moneyOut: 0,
      moneyIn: 0,
      net: 0,
    });
  });

  it('goes negative when spending exceeds income', () => {
    expect(summarizeTotals({ count: 1, transferCount: 0, moneyOut: 20, moneyIn: 5 }).net).toBe(-15);
  });
});

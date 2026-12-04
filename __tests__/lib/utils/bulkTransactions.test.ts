import { describe, it, expect } from 'vitest';
import { bulkEligibility, suggestRulePattern, type BulkRow } from '@/lib/utils/bulkTransactions';

const row = (id: number, over: Partial<BulkRow> = {}): BulkRow => ({ id, type: 'debit', isSplit: false, parentTransactionId: null, ...over });

describe('bulkEligibility', () => {
  const rows = [
    row(1),
    row(2, { type: 'transfer' }),
    row(3, { isSplit: true }),
    row(4, { parentTransactionId: 3 }),
    row(5, { type: 'credit' }),
  ];

  it('category skips transfers and split parents, but allows line items', () => {
    expect(bulkEligibility(rows, 'category')).toEqual({ eligible: [1, 4, 5], skipped: 2 });
  });

  it('transfer skips existing transfers, split parents and line items', () => {
    expect(bulkEligibility(rows, 'transfer')).toEqual({ eligible: [1, 5], skipped: 3 });
  });

  it('tag applies to every row', () => {
    expect(bulkEligibility(rows, 'tag')).toEqual({ eligible: [1, 2, 3, 4, 5], skipped: 0 });
  });
});

describe('suggestRulePattern', () => {
  it('stops before words holding digits', () => {
    expect(suggestRulePattern('KROGER #0557 866-611-1979 TX')).toBe('KROGER');
    expect(suggestRulePattern('CHEWY.COM 800-672-4399 FL')).toBe('CHEWY.COM');
    expect(suggestRulePattern('Deposit from Primary Savings XXXXXXX6726')).toBe('Deposit from Primary Savings');
  });

  it('ends at * or # inside a word', () => {
    expect(suggestRulePattern('AMAZON MKTPL*BC80T2Q52 Amzn.com/billWA')).toBe('AMAZON MKTPL');
    expect(suggestRulePattern('WAL-MART #1055 GARLAND TX')).toBe('WAL-MART');
  });

  it('keeps at most four words', () => {
    expect(suggestRulePattern('Withdrawal from ROCKET MORTGAGE LOAN')).toBe('Withdrawal from ROCKET MORTGAGE');
  });

  it('falls back to the description when it starts with a number', () => {
    expect(suggestRulePattern('  7-ELEVEN 1234 ')).toBe('7-ELEVEN 1234');
  });
});

import { describe, it, expect } from 'vitest';
import { accountTypeLabel } from '@/lib/utils/accountType';

describe('accountTypeLabel', () => {
  it('maps legacy free-text values to canonical labels', () => {
    expect(accountTypeLabel('credit')).toBe('Credit card');
    expect(accountTypeLabel('Credit Card')).toBe('Credit card');
    expect(accountTypeLabel('savings')).toBe('Savings');
    expect(accountTypeLabel('checking')).toBe('Checking');
  });

  it('sentence-cases unknown values and defaults blanks to Other', () => {
    expect(accountTypeLabel('bank')).toBe('Bank');
    expect(accountTypeLabel('money market')).toBe('Money market');
    expect(accountTypeLabel('')).toBe('Other');
    expect(accountTypeLabel(null)).toBe('Other');
  });
});

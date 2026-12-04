import { describe, it, expect } from 'vitest';
import { transactionCost, sumTransactionCost, formatMoney, moneyClass, formatTransferAmount } from '@/lib/utils/amount';

describe('transactionCost', () => {
  it('treats a debit as a positive cost', () => {
    expect(transactionCost({ amount: '42.50', isCredit: false })).toBeCloseTo(42.5);
  });

  it('treats a credit (refund) as a negative cost', () => {
    expect(transactionCost({ amount: '42.50', isCredit: true })).toBeCloseTo(-42.5);
  });

  it('ignores an unparseable amount rather than poisoning the total with NaN', () => {
    expect(transactionCost({ amount: '', isCredit: false })).toBe(0);
  });
});

describe('sumTransactionCost', () => {
  it('nets credits against debits', () => {
    expect(sumTransactionCost([
      { amount: '100.00', isCredit: false },
      { amount: '30.00', isCredit: true },
    ])).toBeCloseTo(70);
  });

  it('is zero for an empty set', () => {
    expect(sumTransactionCost([])).toBe(0);
  });
});

describe('formatMoney', () => {
  it('formats with thousands separators', () => {
    expect(formatMoney(12.3)).toBe('$12.30');
    expect(formatMoney(3416.49)).toBe('$3,416.49');
  });

  it('puts the sign ahead of the dollar sign', () => {
    expect(formatMoney(-1078.23)).toBe('−$1,078.23');
    expect(formatMoney(-1234567.5)).toBe('−$1,234,567.50');
  });

  it('adds + only when signed', () => {
    expect(formatMoney(3000, { signed: true })).toBe('+$3,000.00');
    expect(formatMoney(3000)).toBe('$3,000.00');
    expect(formatMoney(0, { signed: true })).toBe('$0.00');
  });

  it('takes direction from isCredit for unsigned magnitudes', () => {
    expect(formatMoney('77.93', { isCredit: false })).toBe('−$77.93');
    expect(formatMoney('77.93', { isCredit: true })).toBe('+$77.93');
  });

  it('accepts numeric strings and tolerates junk', () => {
    expect(formatMoney('1500.00')).toBe('$1,500.00');
    expect(formatMoney('abc')).toBe('$0.00');
  });
});

describe('moneyClass', () => {
  it('maps direction to a color class', () => {
    expect(moneyClass(true)).toBe('money-in');
    expect(moneyClass(false)).toBe('money-out');
  });
});

describe('formatTransferAmount', () => {
  it('renders an unsigned amount with no direction sign', () => {
    expect(formatTransferAmount('4703.73')).toBe('$4,703.73');
    expect(formatTransferAmount(-3000)).toBe('$3,000.00');
  });

  it('renders unparseable input as $0.00', () => {
    expect(formatTransferAmount('abc')).toBe('$0.00');
  });
});

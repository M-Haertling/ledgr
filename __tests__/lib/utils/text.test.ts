import { describe, it, expect } from 'vitest';
import { pluralize } from '@/lib/utils/text';

describe('pluralize', () => {
  it('uses the singular only for exactly one', () => {
    expect(pluralize(1, 'transaction')).toBe('1 transaction');
    expect(pluralize(0, 'transaction')).toBe('0 transactions');
    expect(pluralize(2, 'rule')).toBe('2 rules');
  });

  it('groups thousands', () => {
    expect(pluralize(1234, 'row')).toBe('1,234 rows');
  });

  it('accepts an irregular plural', () => {
    expect(pluralize(3, 'entry', 'entries')).toBe('3 entries');
    expect(pluralize(1, 'entry', 'entries')).toBe('1 entry');
  });
});

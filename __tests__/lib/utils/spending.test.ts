import { describe, it, expect } from 'vitest';
import { splitSpending, groupKey, uncategorizedName, UNCATEGORIZED_IN, UNCATEGORIZED_OUT } from '@/lib/utils/spending';

const row = (key: string, total: number) => ({ key, categoryId: Number(key) || null, name: key, color: null, total });

describe('splitSpending', () => {
  it('puts net-positive groups under spending and net-negative groups under credits', () => {
    const s = splitSpending([row('1', 100), row('2', -500), row('3', 250), row('4', -20), row('5', 0)]);
    expect(s.spendingRows.map((r) => r.key)).toEqual(['3', '1']);
    expect(s.creditRows.map((r) => r.key)).toEqual(['2', '4']);
    expect(s.totalSpending).toBe(350);
    expect(s.totalCredits).toBe(520);
  });

  it('handles no rows', () => {
    expect(splitSpending([])).toEqual({ spendingRows: [], creditRows: [], totalSpending: 0, totalCredits: 0 });
  });
});

describe('groupKey', () => {
  it('uses the id for categorized rows and splits uncategorized by direction', () => {
    expect(groupKey(7, false)).toBe('7');
    expect(groupKey(7, true)).toBe('7');
    expect(groupKey(null, false)).toBe(UNCATEGORIZED_OUT);
    expect(groupKey(null, true)).toBe(UNCATEGORIZED_IN);
  });

  it('names the uncategorized keys', () => {
    expect(uncategorizedName(UNCATEGORIZED_OUT)).toBe('Uncategorized spending');
    expect(uncategorizedName(UNCATEGORIZED_IN)).toBe('Uncategorized income');
    expect(uncategorizedName('7')).toBeNull();
  });
});

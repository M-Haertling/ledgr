import { describe, it, expect } from 'vitest';
import { splitTopN } from '@/lib/utils/topN';

describe('splitTopN', () => {
  const totals = new Map([
    ['a', 10],
    ['b', 50],
    ['c', 30],
    ['d', 5],
  ]);

  it('keeps the largest n, largest first, and lists the rest', () => {
    expect(splitTopN(totals, 2)).toEqual({ top: ['b', 'c'], other: ['a', 'd'] });
  });

  it('folds nothing when there are n or fewer keys', () => {
    expect(splitTopN(totals, 4)).toEqual({ top: ['b', 'c', 'a', 'd'], other: [] });
    expect(splitTopN(totals, 10).other).toEqual([]);
  });

  it('breaks ties by key for a stable order', () => {
    const tied = new Map([['z', 1], ['m', 1], ['a', 1]]);
    expect(splitTopN(tied, 2)).toEqual({ top: ['a', 'm'], other: ['z'] });
  });

  it('handles an empty map', () => {
    expect(splitTopN(new Map(), 3)).toEqual({ top: [], other: [] });
  });
});

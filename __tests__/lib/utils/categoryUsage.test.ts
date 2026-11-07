import { describe, it, expect } from 'vitest';
import { sumUsage, EMPTY_USAGE } from '@/lib/utils/categoryUsage';

describe('sumUsage', () => {
  it('adds every field across categories', () => {
    expect(
      sumUsage([
        { transactionCount: 3, ytdSpend: 120.5, ruleCount: 1 },
        { transactionCount: 2, ytdSpend: -20.5, ruleCount: 2 },
      ]),
    ).toEqual({ transactionCount: 5, ytdSpend: 100, ruleCount: 3 });
  });

  it('is zero for no categories and never mutates the shared empty value', () => {
    expect(sumUsage([])).toEqual(EMPTY_USAGE);
    sumUsage([{ transactionCount: 1, ytdSpend: 1, ruleCount: 1 }]);
    expect(EMPTY_USAGE).toEqual({ transactionCount: 0, ytdSpend: 0, ruleCount: 0 });
  });
});

import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

import { findStaleAccounts, monthRange, percentChange, lastCompleteMonth } from '@/lib/api/dashboard';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('findStaleAccounts', () => {
  const now = day('2026-11-07');

  it('flags accounts at or past the threshold, stalest first', () => {
    const result = findStaleAccounts(
      [
        { id: 1, name: 'Fresh', lastImport: day('2026-11-01') },
        { id: 2, name: 'Old', lastImport: day('2026-04-05') },
        { id: 3, name: 'Borderline', lastImport: day('2026-10-08') },
      ],
      now,
    );
    expect(result.map((r) => r.name)).toEqual(['Old', 'Borderline']);
    expect(result[0].daysAgo).toBe(216);
    expect(result[1].daysAgo).toBe(30);
  });

  it('treats a never-imported account as the stalest', () => {
    const result = findStaleAccounts(
      [
        { id: 1, name: 'Old', lastImport: day('2026-04-05') },
        { id: 2, name: 'Never', lastImport: null },
      ],
      now,
    );
    expect(result.map((r) => r.name)).toEqual(['Never', 'Old']);
    expect(result[0].daysAgo).toBeNull();
  });

  it('returns nothing when all accounts are recent', () => {
    expect(findStaleAccounts([{ id: 1, name: 'A', lastImport: day('2026-11-05') }], now)).toEqual([]);
  });
});

describe('monthRange', () => {
  it('returns the UTC month bounds and the previous month start', () => {
    const r = monthRange(day('2026-04-03'));
    expect(r.start.toISOString()).toBe('2026-04-01T00:00:00.000Z');
    expect(r.next.toISOString()).toBe('2026-05-01T00:00:00.000Z');
    expect(r.prevStart.toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });

  it('rolls over year boundaries', () => {
    const r = monthRange(day('2026-01-15'));
    expect(r.prevStart.toISOString()).toBe('2025-12-01T00:00:00.000Z');
    expect(monthRange(day('2025-12-31')).next.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('percentChange', () => {
  it('computes the change from the previous value', () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
  });

  it('is null without a baseline', () => {
    expect(percentChange(10, 0)).toBeNull();
  });
});

describe('lastCompleteMonth', () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);

  it('uses the previous month when the data stops partway through a month', () => {
    expect(lastCompleteMonth(d('2026-04-03'))).toEqual(d('2026-03-01'));
  });

  it('uses the same month when the data reaches its last day', () => {
    expect(lastCompleteMonth(d('2026-03-31'))).toEqual(d('2026-03-01'));
    expect(lastCompleteMonth(d('2028-02-29'))).toEqual(d('2028-02-01'));
  });

  it('crosses a year boundary', () => {
    expect(lastCompleteMonth(d('2026-01-15'))).toEqual(d('2025-12-01'));
  });
});

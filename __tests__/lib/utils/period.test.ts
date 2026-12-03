import { describe, it, expect } from 'vitest';
import { periodRange, periodFromParams, isPeriod } from '@/lib/utils/period';

// A late-evening UTC time, to catch accidental local-time math.
const today = new Date('2026-03-15T23:30:00Z');

describe('periodRange', () => {
  it('this month runs from the 1st to today', () => {
    expect(periodRange('month', today)).toEqual({ from: '2026-03-01', to: '2026-03-15' });
  });

  it('last month is the whole previous calendar month, across a year boundary too', () => {
    expect(periodRange('prevmonth', today)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('prevmonth', new Date('2026-01-10T00:00:00Z'))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('year to date starts on January 1st', () => {
    expect(periodRange('ytd', today)).toEqual({ from: '2026-01-01', to: '2026-03-15' });
  });

  it('last 12 months starts the day after the same date a year ago', () => {
    expect(periodRange('1year', today)).toEqual({ from: '2025-03-16', to: '2026-03-15' });
  });

  it('all time is unbounded', () => {
    expect(periodRange('all', today)).toEqual({ from: null, to: null });
  });

  it('custom passes the given dates through, blanks as null', () => {
    expect(periodRange('custom', today, { from: '2025-01-01', to: '' })).toEqual({ from: '2025-01-01', to: null });
  });
});

describe('periodFromParams', () => {
  it('prefers an explicit period, then treats bare dates as custom, then falls back', () => {
    expect(periodFromParams({ period: 'ytd', from: '2025-01-01' }, 'all')).toBe('ytd');
    expect(periodFromParams({ from: '2025-01-01' }, 'all')).toBe('custom');
    expect(periodFromParams({ period: 'bogus' }, 'all')).toBe('all');
    expect(periodFromParams({}, 'ytd')).toBe('ytd');
  });
});

describe('isPeriod', () => {
  it('accepts only known periods', () => {
    expect(isPeriod('month')).toBe(true);
    expect(isPeriod('week')).toBe(false);
    expect(isPeriod(undefined)).toBe(false);
  });
});

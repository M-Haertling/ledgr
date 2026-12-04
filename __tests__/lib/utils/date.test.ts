import { describe, it, expect } from 'vitest';
import { parseDateOnly, formatDate, formatRowDate, formatLongDate, formatMonthYear, formatMonth, monthLabelRange } from '@/lib/utils/date';

describe('parseDateOnly', () => {
  it('reads written-out dates but not free text with a number in it', () => {
    expect(parseDateOnly('Jul 1, 2026')?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(parseDateOnly('LAST STATEMENT BAL FROM ACCT ENDING 0362')).toBeNull();
    expect(parseDateOnly('SAMS CLUB #4783 GARLAND TX')).toBeNull();
    expect(parseDateOnly('Posted')).toBeNull();
  });
  it('parses ISO YYYY-MM-DD to UTC midnight of that day', () => {
    expect(parseDateOnly('2026-07-01')?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
  });

  it('parses US M/D/YYYY to UTC midnight of that day', () => {
    expect(parseDateOnly('7/1/2026')?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(parseDateOnly('07/01/2026')?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
  });

  it('ignores any time component, keeping the calendar day', () => {
    expect(parseDateOnly('2026-07-01T13:45:00')?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(parseDateOnly('07/01/2026 13:45')?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
  });

  it('normalizes a Date to UTC midnight of its UTC calendar day', () => {
    expect(parseDateOnly(new Date('2026-07-01T00:00:00.000Z'))?.toISOString())
      .toBe('2026-07-01T00:00:00.000Z');
  });

  it('returns null for blank or invalid input', () => {
    expect(parseDateOnly('')).toBeNull();
    expect(parseDateOnly(null)).toBeNull();
    expect(parseDateOnly('not a date')).toBeNull();
  });
});

describe('formatDate', () => {
  it('renders the stored UTC calendar day without a timezone shift', () => {
    // A date stored at UTC midnight must render as that same day, never the day before.
    expect(formatDate(new Date('2026-07-01T00:00:00.000Z'))).toBe('7/1/2026');
  });

  it('accepts a date string', () => {
    expect(formatDate('2026-07-01')).toBe('7/1/2026');
  });

  it('returns an empty string for nullish or invalid values', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate('nope')).toBe('');
  });
});

describe('formatRowDate / formatLongDate', () => {
  const d = new Date(Date.UTC(2026, 2, 15));
  it('uses numeric style for rows and short-month style for headings', () => {
    expect(formatRowDate(d)).toBe('3/15/2026');
    expect(formatLongDate(d)).toBe('Mar 15, 2026');
  });
});

describe('formatMonthYear / formatMonth', () => {
  it('formats the UTC month regardless of timezone', () => {
    expect(formatMonthYear(new Date('2026-04-01T00:00:00Z'))).toBe('April 2026');
    expect(formatMonth(new Date('2026-03-01T00:00:00Z'))).toBe('March');
    expect(formatMonthYear(null)).toBe('');
  });
});

describe('monthLabelRange', () => {
  it('returns the first and last day of a "Mon YYYY" label', () => {
    expect(monthLabelRange('Mar 2026')).toEqual({ from: '2026-03-01', to: '2026-03-31' });
    expect(monthLabelRange('Feb 2024')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(monthLabelRange('Dec 2025')).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('returns null for anything else', () => {
    expect(monthLabelRange('March 2026')).toBeNull();
    expect(monthLabelRange('')).toBeNull();
  });
});

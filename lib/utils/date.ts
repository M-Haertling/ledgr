/**
 * Date helpers that treat a transaction date as a pure calendar day, not an
 * instant in time. Transaction dates are stored as a `timestamp` at UTC
 * midnight of the intended day; these helpers parse and format in UTC so the
 * calendar day entered on import is exactly the day displayed everywhere,
 * regardless of the server's or the browser's timezone.
 */

/**
 * Parse a date string (from a CSV import, date input, etc.) into a Date fixed
 * at UTC midnight of the calendar day it names. Unlike `new Date(str)`, the
 * result never shifts by a day based on where the code runs.
 *
 * Returns null when the value can't be parsed.
 */
export function parseDateOnly(input: string | Date | null | undefined): Date | null {
  if (input == null) return null;

  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }

  const str = String(input).trim();
  if (!str) return null;

  // ISO: YYYY-MM-DD (optionally followed by time) — take the date part as-is.
  let m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return utcDate(+m[1], +m[2], +m[3]);

  // US: M/D/YYYY or M-D-YYYY (optionally followed by time).
  m = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (m) {
    let year = +m[3];
    if (year < 100) year += 2000;
    return utcDate(year, +m[1], +m[2]);
  }

  // Fallback for written-out dates ("Jul 1, 2026"): let the engine parse it, then
  // keep only its UTC calendar day. Only when the text names a 4-digit year from
  // 1900–2199 that the parse agrees with — engines turn arbitrary text with a
  // trailing number into a date ("…ACCT ENDING 0362" → year 362).
  const year = str.match(/\b(19|20|21)\d{2}\b/);
  if (!year) return null;
  const d = new Date(str);
  if (isNaN(d.getTime())) return null;
  if (d.getFullYear() !== +year[0] && d.getUTCFullYear() !== +year[0]) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function utcDate(year: number, month1: number, day: number): Date | null {
  const d = new Date(Date.UTC(year, month1 - 1, day));
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Format a stored transaction date (or any date-only value) as a short date in
 * UTC, so the rendered day matches the stored calendar day with no timezone
 * shift. Accepts a Date or a date string.
 */
export function formatDate(
  value: Date | string | null | undefined,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (value == null) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
}

/** Date style for row data (tables, pickers, lists): `4/1/2026`. */
export function formatRowDate(value: Date | string | null | undefined): string {
  return formatDate(value);
}

/** Date style for headings, feed entries and prose: `Mar 15, 2026`. */
export function formatLongDate(value: Date | string | null | undefined): string {
  return formatDate(value, { year: 'numeric', month: 'short', day: 'numeric' });
}

/** Month heading: `April 2026`. */
export function formatMonthYear(value: Date | string | null | undefined): string {
  return formatDate(value, { year: 'numeric', month: 'long' });
}

/** Month name alone, for a nearby comparison: `April`. */
export function formatMonth(value: Date | string | null | undefined): string {
  return formatDate(value, { month: 'long' });
}

const MONTH_ABBREVIATIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * First and last day (`YYYY-MM-DD`) of a chart month label like `Mar 2026`
 * (the `Mon YYYY` format the spending queries produce), or null if it isn't one.
 */
export function monthLabelRange(label: string): { from: string; to: string } | null {
  const [mon, year] = label.trim().split(/\s+/);
  const monthIndex = MONTH_ABBREVIATIONS.indexOf(mon);
  const y = parseInt(year);
  if (monthIndex < 0 || isNaN(y)) return null;
  const iso = (d: Date) => d.toISOString().split('T')[0];
  return {
    from: iso(new Date(Date.UTC(y, monthIndex, 1))),
    to: iso(new Date(Date.UTC(y, monthIndex + 1, 0))),
  };
}

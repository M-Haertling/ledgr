/**
 * Named date periods shared by the Transactions and Reports filters. Pure and
 * client-safe. Dates are calendar days (`YYYY-MM-DD`) computed in UTC, matching
 * how transaction dates are stored (UTC midnight; see `date.ts`).
 */

export const PERIODS = ['month', 'prevmonth', 'ytd', '1year', 'all', 'custom'] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  month: 'This month',
  prevmonth: 'Last month',
  ytd: 'Year to date',
  '1year': 'Last 12 months',
  all: 'All time',
  custom: 'Custom',
};

/** A period's bounds; null means unbounded on that side. Both ends are inclusive. */
export type PeriodRange = { from: string | null; to: string | null };

export function isPeriod(value: unknown): value is Period {
  return typeof value === 'string' && (PERIODS as readonly string[]).includes(value);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utcDay = (y: number, m: number, d: number) => iso(new Date(Date.UTC(y, m, d)));

/**
 * The bounds of `period` as of `today`. `custom` returns the given dates as-is
 * (either may be blank); every other period ignores them.
 */
export function periodRange(period: Period, today: Date, custom: { from?: string; to?: string } = {}): PeriodRange {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const d = today.getUTCDate();
  const todayIso = utcDay(y, m, d);
  switch (period) {
    case 'month': return { from: utcDay(y, m, 1), to: todayIso };
    case 'prevmonth': return { from: utcDay(y, m - 1, 1), to: utcDay(y, m, 0) };
    case 'ytd': return { from: utcDay(y, 0, 1), to: todayIso };
    case '1year': return { from: utcDay(y - 1, m, d + 1), to: todayIso };
    case 'all': return { from: null, to: null };
    case 'custom': return { from: custom.from || null, to: custom.to || null };
  }
}

/**
 * The period a filter is in, from its URL params: an explicit `period` wins;
 * otherwise bare from/to dates mean `custom`, and nothing means `fallback`.
 */
export function periodFromParams(
  params: { period?: string | null; from?: string | null; to?: string | null },
  fallback: Period,
): Period {
  if (isPeriod(params.period)) return params.period;
  if (params.from || params.to) return 'custom';
  return fallback;
}

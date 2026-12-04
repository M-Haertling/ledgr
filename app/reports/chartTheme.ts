import { formatMoney } from '@/lib/utils/amount';

/**
 * Shared Recharts styling for the Reports charts. Colors are CSS variables so the
 * charts follow light/dark mode (Recharts' defaults are a white tooltip and grey
 * ticks, which disappear on the dark background).
 */
export const AXIS_TICK = { fill: 'var(--text-muted)', fontSize: 12 };

export const GRID_STROKE = 'var(--border)';

export const TOOLTIP_PROPS = {
  wrapperStyle: { zIndex: 100 },
  contentStyle: {
    backgroundColor: 'var(--card-bg)',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    color: 'var(--text)',
  },
  labelStyle: { color: 'var(--text)', fontWeight: 600 },
  formatter: (value: unknown) => formatMoney(Number(value)),
};

/** Y-axis money ticks without trailing cents: `$1,200`. */
export const moneyTick = (v: unknown) => formatMoney(Number(v)).replace(/\.00$/, '');

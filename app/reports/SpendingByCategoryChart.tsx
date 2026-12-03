'use client';

import { useState, useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useRouter } from 'next/navigation';
import { monthLabelRange } from '@/lib/utils/date';
import { AXIS_TICK, GRID_STROKE, TOOLTIP_PROPS, moneyTick } from './chartTheme';

/**
 * One drawn series: `key` is its data column, `drill` the Transactions filters that
 * reproduce it (merged with the month's dates), or null for the folded "Other".
 */
export type ChartSeries = { key: string; name: string; color: string; drill: Record<string, string> | null };

/** A month's row: the label plus one numeric total per category key. */
export type MonthlyCategoryRow = { month: string } & Record<string, string | number>;

export default function SpendingByCategoryChart({
  data,
  categories,
  accountIds = '',
  tagIds = '',
}: {
  data: MonthlyCategoryRow[];
  categories: ChartSeries[];
  accountIds?: string;
  tagIds?: string;
}) {
  const router = useRouter();
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());

  // Every hook must run before the empty-data early return below, or the hook
  // count changes between renders once data arrives and React throws.
  const visibleData = useMemo(() =>
    data.map(row => {
      const filtered: Record<string, string | number> = { month: row.month };
      categories.forEach(cat => {
        // Fill missing months with 0 so sparse categories (e.g. one-off
        // spikes) still render as a continuous line instead of an
        // invisible isolated point.
        if (!hiddenKeys.has(cat.key)) filtered[cat.key] = row[cat.key] ?? 0;
      });
      return filtered;
    }),
    [data, categories, hiddenKeys]
  );

  const toggleCategory = (dataKey: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(dataKey)) next.delete(dataKey);
      else next.add(dataKey);
      return next;
    });
  };

  if (data.length === 0) {
    return <p className="empty-state">No data for this period.</p>;
  }

  const openCategoryMonth = (month: string, drill: ChartSeries['drill']) => {
    const range = monthLabelRange(month);
    if (!drill || !range) return;
    const p = new URLSearchParams({ ...range, ...drill });
    if (accountIds) p.set('accountIds', accountIds);
    if (tagIds) p.set('tagIds', tagIds);
    router.push(`/transactions?${p}`);
  };

  return (
    <div>
      <ResponsiveContainer width="100%" height={400}>
        <LineChart data={visibleData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
          <XAxis dataKey="month" tick={AXIS_TICK} />
          <YAxis width={64} tickFormatter={moneyTick} tick={AXIS_TICK} />
          <Tooltip {...TOOLTIP_PROPS} />
          {categories.map((cat) => {
            if (hiddenKeys.has(cat.key)) return null;
            return (
              <Line
                key={cat.key}
                dataKey={cat.key}
                stroke={cat.color}
                name={cat.name}
                dot={false}
                activeDot={{ r: 5, className: 'chart-clickable' }}
                onClick={(d) => openCategoryMonth((d as unknown as { month: string }).month, cat.drill)}
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
      <div className="chart-legend">
        {categories.map((cat) => {
          const hidden = hiddenKeys.has(cat.key);
          return (
            <button
              key={cat.key}
              type="button"
              className={`chart-legend-item${hidden ? ' is-hidden' : ''}`}
              aria-pressed={!hidden}
              title={hidden ? `Show ${cat.name}` : `Hide ${cat.name}`}
              onClick={() => toggleCategory(cat.key)}
            >
              <span className="chart-legend-swatch" style={{ backgroundColor: cat.color }} />
              {cat.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

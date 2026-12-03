'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { useRouter } from 'next/navigation';
import { monthLabelRange } from '@/lib/utils/date';
import { AXIS_TICK, GRID_STROKE, TOOLTIP_PROPS, moneyTick } from './chartTheme';

type DataPoint = { month: string; income: number; expenses: number };

export default function SpendingIncomeChart({
  data,
  accountIds = '',
  categoryIds = '',
  tagIds = '',
}: {
  data: DataPoint[];
  accountIds?: string;
  categoryIds?: string;
  tagIds?: string;
}) {
  const router = useRouter();
  if (data.length === 0) {
    return <p className="empty-state">No data for this period.</p>;
  }

  const openMonth = (month: string, type?: 'credit' | 'debit') => {
    const range = monthLabelRange(month);
    if (!range) return;
    const p = new URLSearchParams(range);
    if (type) p.set('type', type);
    if (accountIds) p.set('accountIds', accountIds);
    if (categoryIds) p.set('categoryIds', categoryIds);
    if (tagIds) p.set('tagIds', tagIds);
    router.push(`/transactions?${p}`);
  };

  return (
    <div className="chart-container">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
          <XAxis dataKey="month" tick={AXIS_TICK} />
          <YAxis width={64} tickFormatter={moneyTick} tick={AXIS_TICK} />
          <Tooltip {...TOOLTIP_PROPS} cursor={{ fill: 'var(--surface-muted)' }} />
          <Legend itemSorter={null} wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="income"
            name="Income & credits"
            fill="var(--money-in)"
            radius={[3, 3, 0, 0]}
            className="chart-clickable"
            onClick={(d) => openMonth((d as unknown as { month: string }).month, 'credit')}
          />
          <Bar
            dataKey="expenses"
            name="Spending"
            fill="var(--money-out)"
            radius={[3, 3, 0, 0]}
            className="chart-clickable"
            onClick={(d) => openMonth((d as unknown as { month: string }).month, 'debit')}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

import { formatMoney } from '@/lib/utils/amount';

/**
 * Budget progress: a bar plus "$421.77 of $1,500.00 — $1,078.23 left" (or "over").
 * Spending is neutral against a budget, so the bar uses status colors, never the
 * red/green money-direction colors. Server-component safe.
 */
export default function BudgetBar({ spent, budget }: { spent: number; budget: number | null }) {
  if (budget == null || budget <= 0) {
    return <div className="budget-text">{formatMoney(spent)} spent · no budget</div>;
  }
  const over = spent > budget;
  const pct = Math.max(0, Math.min(100, (spent / budget) * 100));
  return (
    <div>
      <div
        className="budget-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={Math.max(0, spent)}
      >
        <div className={`budget-bar-fill${over ? ' over' : ''}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="budget-text">
        {formatMoney(spent)} of {formatMoney(budget)} —{' '}
        <span style={{ color: over ? 'var(--status-over)' : 'var(--status-ok)', fontWeight: 600 }}>
          {over ? `${formatMoney(spent - budget)} over` : `${formatMoney(budget - spent)} left`}
        </span>
      </div>
    </div>
  );
}

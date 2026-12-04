import Link from 'next/link';
import CategoryDot from '@/app/components/CategoryDot';
import { AccountDot } from '@/app/components/AccountDot';

/**
 * One row of a Reports breakdown list: name (with an optional color dot),
 * optional share %, the value, and an optional share bar. The whole row links
 * to the matching Transactions view (same tab, like every drill-down). Server-component safe.
 */
export default function BreakdownRow({
  href,
  name,
  value,
  valueClassName,
  dotColor,
  share,
  barColor = 'var(--primary)',
  mark = 'category',
}: {
  href: string;
  name: string;
  value: React.ReactNode;
  valueClassName?: string;
  /** The row's color mark (null = neutral); omit for no mark. */
  dotColor?: string | null;
  /** Which mark `dotColor` draws: a round category dot (default) or a square account mark. */
  mark?: 'category' | 'account';
  /** 0–100; shows the percentage and the bar when set. */
  share?: number;
  barColor?: string;
}) {
  return (
    <Link className="breakdown-row" href={href}>
      <div className="breakdown-row-head">
        <span className="breakdown-row-name">
          {dotColor !== undefined && (mark === 'account' ? <AccountDot color={dotColor} /> : <CategoryDot color={dotColor} />)}
          {name}
        </span>
        <span>
          {share != null && <span className="breakdown-row-share">{share.toFixed(0)}%</span>}
          <span className={`font-semibold${valueClassName ? ` ${valueClassName}` : ''}`}>{value}</span>
        </span>
      </div>
      {share != null && (
        <div className="breakdown-bar"><div style={{ width: `${share}%`, backgroundColor: barColor }} /></div>
      )}
    </Link>
  );
}

import CategoryDot from '@/app/components/CategoryDot';

/**
 * One row of a Reports breakdown list: name (with an optional color dot),
 * optional share %, the value, and an optional share bar. The whole row links
 * to the matching Transactions view in a new tab. Server-component safe.
 */
export default function BreakdownRow({
  href,
  name,
  value,
  valueClassName,
  dotColor,
  share,
  barColor = 'var(--primary)',
}: {
  href: string;
  name: string;
  value: React.ReactNode;
  valueClassName?: string;
  /** Pass for category/group rows (null = neutral dot); omit for rows without a color (accounts). */
  dotColor?: string | null;
  /** 0–100; shows the percentage and the bar when set. */
  share?: number;
  barColor?: string;
}) {
  return (
    <a className="breakdown-row" href={href} target="_blank" rel="noopener noreferrer">
      <div className="breakdown-row-head">
        <span className="breakdown-row-name">
          {dotColor !== undefined && <CategoryDot color={dotColor} />}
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
    </a>
  );
}

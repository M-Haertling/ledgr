import { formatMoney, formatTransferAmount, moneyClass } from '@/lib/utils/amount';

/**
 * One transaction's amount, rendered by the shared color rule: red `−$x` for money
 * out, green `+$x` for money in, and a neutral `⇄ $x` for transfers (money moving
 * between your own accounts is neither). Server-component safe.
 */
export default function TxAmount({
  amount,
  isCredit,
  type,
  className = '',
  style,
}: {
  amount: string | number;
  isCredit: boolean;
  type?: string | null;
  className?: string;
  style?: React.CSSProperties;
}) {
  if (type === 'transfer') {
    return (
      <span
        className={`money-transfer ${className}`.trim()}
        style={style}
        title={isCredit ? 'Transfer into this account' : 'Transfer out of this account'}
      >
        <span aria-hidden="true">⇄ </span>
        {formatTransferAmount(amount)}
      </span>
    );
  }
  return (
    <span className={`${moneyClass(isCredit)} ${className}`.trim()} style={style}>
      {formatMoney(amount, { isCredit })}
    </span>
  );
}

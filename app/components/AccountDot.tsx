import { NEUTRAL_CATEGORY_COLOR } from './CategoryDot';

/**
 * An account's color mark: a small rounded square, so it never reads as a
 * (round) category dot. Neutral when the account has no color. Server-component safe.
 */
export function AccountDot({ color }: { color?: string | null }) {
  return <span className="account-dot" aria-hidden="true" style={{ background: color || NEUTRAL_CATEGORY_COLOR }} />;
}

/**
 * An account named with its dot, ellipsised to fit (full name on hover). Use it
 * everywhere an account is shown in a row, list or picker.
 */
export default function AccountName({
  account,
  className,
}: {
  account: { name: string; color?: string | null };
  className?: string;
}) {
  return (
    <span className={`account-chip${className ? ` ${className}` : ''}`} title={account.name}>
      <AccountDot color={account.color} />
      <span>{account.name}</span>
    </span>
  );
}

/** Canonical account types offered in the add/edit forms. */
export const ACCOUNT_TYPES = ['Checking', 'Savings', 'Credit card', 'Investment', 'Other'] as const;

const ALIASES: Record<string, string> = {
  checking: 'Checking',
  savings: 'Savings',
  credit: 'Credit card',
  'credit card': 'Credit card',
  creditcard: 'Credit card',
  investment: 'Investment',
  other: 'Other',
};

/**
 * Display label for an account type. Older rows hold free-text values
 * ("credit", "savings", "bank", "Credit Card"); map the known ones to the
 * canonical labels and sentence-case anything else.
 */
export function accountTypeLabel(type: string | null | undefined): string {
  const t = (type ?? '').trim();
  if (!t) return 'Other';
  const known = ALIASES[t.toLowerCase()];
  if (known) return known;
  const lower = t.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

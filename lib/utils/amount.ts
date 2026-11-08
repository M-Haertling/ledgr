/**
 * Transaction amounts are stored as unsigned magnitudes; `isCredit` carries the
 * direction (a refund is a credit with a positive `amount`). Anything that adds
 * transactions up has to apply that sign itself, or refunds inflate the total
 * instead of reducing it.
 */
export type SignedAmount = { amount: string; isCredit: boolean };

/** One transaction's contribution to a cost total: debits add, credits subtract. */
export function transactionCost(t: SignedAmount): number {
  const amount = parseFloat(t.amount);
  if (Number.isNaN(amount)) return 0;
  return t.isCredit ? -amount : amount;
}

/** Net cost of a set of transactions, with credits (refunds) netted out. */
export function sumTransactionCost(transactions: SignedAmount[]): number {
  return transactions.reduce((sum, t) => sum + transactionCost(t), 0);
}

export type FormatMoneyOptions = {
  /** Prefix positive values with `+` (negatives always get `−`). */
  signed?: boolean;
  /**
   * Treat `amount` as an unsigned magnitude and take the direction from the
   * transaction: credit (money in) renders `+$x`, debit (money out) `−$x`.
   * Overrides `signed`.
   */
  isCredit?: boolean;
};

const MINUS = '−';

/**
 * The one money formatter: `$1,234.50`, with the sign ahead of the `$`
 * (`−$1,078.23`, U+2212). Pass a signed number, or an unsigned magnitude plus
 * `isCredit` to show a transaction's direction. Accepts the numeric strings
 * the DB returns; unparseable input renders as `$0.00`.
 */
export function formatMoney(amount: number | string, options: FormatMoneyOptions = {}): string {
  const n = typeof amount === 'string' ? parseFloat(amount) : amount;
  const value = Number.isFinite(n) ? n : 0;
  const text = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  let sign = '';
  if (options.isCredit !== undefined) {
    sign = options.isCredit ? '+' : MINUS;
  } else if (text !== '0.00') {
    sign = value < 0 ? MINUS : options.signed ? '+' : '';
  }
  return `${sign}$${text}`;
}

/**
 * A transfer moves money between your own accounts, so it is neither income nor
 * spending: show the unsigned amount (`$4,703.73`) in neutral text, never `+`/`−`.
 */
export function formatTransferAmount(amount: number | string): string {
  const n = typeof amount === 'string' ? parseFloat(amount) : amount;
  return formatMoney(Number.isFinite(n) ? Math.abs(n) : 0);
}

/** CSS class for a transaction's direction color: red = money out, green = money in. */
export function moneyClass(isCredit: boolean): string {
  return isCredit ? 'money-in' : 'money-out';
}

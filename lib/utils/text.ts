/**
 * `pluralize(1, 'transaction')` → "1 transaction"; `pluralize(1234, 'rule')` →
 * "1,234 rules". Pass `plural` for irregular words (`pluralize(n, 'entry', 'entries')`).
 * The one place counts are formatted with their noun — don't hand-roll `n === 1 ? '' : 's'`.
 */
export function pluralize(n: number, singular: string, plural = `${singular}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? singular : plural}`;
}

/**
 * Split keyed totals into the `n` largest and everything else, so a chart can
 * draw the top series and fold the long tail into one "Other" series.
 *
 * Keys are returned largest-first (ties broken by key so the result is stable).
 * When there are `n` or fewer keys, `other` is empty and nothing is folded.
 */
export function splitTopN(totals: Map<string, number>, n: number): { top: string[]; other: string[] } {
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    top: ranked.slice(0, n).map(([k]) => k),
    other: ranked.slice(n).map(([k]) => k),
  };
}

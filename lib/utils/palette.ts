/**
 * The swatches offered by the color picker for categories and accounts.
 * Client- and server-safe (no React).
 */
export const PALETTE = [
  { color: '#6366f1', name: 'Indigo' },
  { color: '#3b82f6', name: 'Blue' },
  { color: '#0ea5e9', name: 'Sky' },
  { color: '#06b6d4', name: 'Cyan' },
  { color: '#14b8a6', name: 'Teal' },
  { color: '#10b981', name: 'Emerald' },
  { color: '#22c55e', name: 'Green' },
  { color: '#84cc16', name: 'Lime' },
  { color: '#eab308', name: 'Yellow' },
  { color: '#f59e0b', name: 'Amber' },
  { color: '#f97316', name: 'Orange' },
  { color: '#ef4444', name: 'Red' },
  { color: '#f43f5e', name: 'Rose' },
  { color: '#ec4899', name: 'Pink' },
  { color: '#a855f7', name: 'Purple' },
  { color: '#8b5cf6', name: 'Violet' },
  { color: '#64748b', name: 'Slate' },
  { color: '#78716c', name: 'Stone' },
];

/** The first palette color nobody uses yet (case-insensitive); cycles once all are taken. */
export function pickNextColor(usedColors: (string | null)[]): string {
  const used = new Set(usedColors.filter(Boolean).map(c => c!.toLowerCase()));
  const next = PALETTE.find(p => !used.has(p.color.toLowerCase()));
  return (next ?? PALETTE[usedColors.length % PALETTE.length]).color;
}

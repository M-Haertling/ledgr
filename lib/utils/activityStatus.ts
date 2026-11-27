/**
 * Activity status vocabulary — the one list every activity form, filter and
 * badge uses. Client-safe (no DB imports).
 */
export const ACTIVITY_STATUSES = ['TODO', 'Planning', 'Started', 'Finished'] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

/** Suggestions offered (via `<datalist>`) for an activity's free-text type. */
export const ACTIVITY_TYPE_SUGGESTIONS = [
  'Travel', 'Event', 'Home', 'Vehicle', 'Education', 'Health', 'Entertainment', 'Other',
];

/** CSS class suffix for a status badge (`status-badge status-started`); unknown statuses render neutral. */
export function activityStatusClass(status: string): string {
  const known = (ACTIVITY_STATUSES as readonly string[]).includes(status);
  return known ? `status-${status.toLowerCase()}` : 'status-todo';
}

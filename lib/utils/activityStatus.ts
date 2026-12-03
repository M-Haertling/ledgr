/**
 * Activity status vocabulary — the one list every activity form, filter and
 * badge uses. Client-safe (no DB imports).
 */
export const ACTIVITY_STATUSES = ['To do', 'Planning', 'Started', 'Finished'] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

/** Status a new activity starts in. */
export const DEFAULT_ACTIVITY_STATUS: ActivityStatus = 'To do';

/**
 * Maps the legacy all-caps `TODO` (renamed by migration 0019) to `To do` so old
 * backups and API callers keep working; every other value passes through.
 */
export function normalizeActivityStatus(status: string): string {
  return /^to\s?do$/i.test(status.trim()) ? DEFAULT_ACTIVITY_STATUS : status;
}

/** Suggestions offered (via `<datalist>`) for an activity's free-text type. */
export const ACTIVITY_TYPE_SUGGESTIONS = [
  'Travel', 'Event', 'Home', 'Vehicle', 'Education', 'Health', 'Entertainment', 'Other',
];

/** CSS class suffix for a status badge (`status-badge status-started`); unknown statuses render neutral. */
export function activityStatusClass(status: string): string {
  const known = (ACTIVITY_STATUSES as readonly string[]).includes(status);
  return known ? `status-${status.toLowerCase().replace(/\s+/g, '')}` : 'status-todo';
}

import { describe, it, expect } from 'vitest';
import { ACTIVITY_STATUSES, activityStatusClass } from '@/lib/utils/activityStatus';

describe('activityStatusClass', () => {
  it('maps every known status to its own class', () => {
    expect(ACTIVITY_STATUSES.map(activityStatusClass)).toEqual([
      'status-todo', 'status-planning', 'status-started', 'status-finished',
    ]);
  });

  it('renders unknown or legacy statuses neutral', () => {
    expect(activityStatusClass('Archived')).toBe('status-todo');
    expect(activityStatusClass('')).toBe('status-todo');
  });
});

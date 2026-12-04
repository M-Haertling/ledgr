import { describe, it, expect } from 'vitest';
import { ACTIVITY_STATUSES, activityStatusClass, normalizeActivityStatus } from '@/lib/utils/activityStatus';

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

describe('normalizeActivityStatus', () => {
  it('maps the legacy TODO spellings to "To do"', () => {
    expect(normalizeActivityStatus('TODO')).toBe('To do');
    expect(normalizeActivityStatus('todo')).toBe('To do');
    expect(normalizeActivityStatus(' To Do ')).toBe('To do');
  });

  it('passes every other status through unchanged', () => {
    expect(normalizeActivityStatus('Planning')).toBe('Planning');
    expect(normalizeActivityStatus('Archived')).toBe('Archived');
  });
});

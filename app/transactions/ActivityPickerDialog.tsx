'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  addTransactionsToActivity,
  addTransactionsToUpdate,
  getActivityUpdatesForSelect,
} from '@/lib/actions/activities';
import { formatRowDate } from '@/lib/utils/date';
import { pluralize } from '@/lib/utils/text';
import Modal from '@/app/components/Modal';
import StatusBadge from '@/app/components/StatusBadge';
import { useAction } from '@/app/components/useAction';

type Activity = { id: number; name: string; status: string; type: string | null };
type Update = { id: number; content: string; newStatus: string | null; date: Date };

/**
 * Bulk-link the selected transactions to an activity: pick the activity, then
 * optionally one of its events (updates) to link to instead of the activity itself.
 */
export default function ActivityPickerDialog({
  activities,
  transactionIds,
  onClose,
  onDone,
}: {
  activities: Activity[];
  transactionIds: number[];
  onClose: () => void;
  onDone: () => void;
}) {
  const countLabel = pluralize(transactionIds.length, 'transaction');
  const [activityFilter, setActivityFilter] = useState('');
  const [activity, setActivity] = useState<Activity | null>(null);
  const [updates, setUpdates] = useState<Update[] | null>(null);
  const [selectedUpdateId, setSelectedUpdateId] = useState<number | null>(null);
  const [isSaving, startSaving] = useTransition();
  const run = useAction();

  // Picking (or un-picking) an activity clears its events in the handler below;
  // this only loads the chosen activity's events, ignoring a stale response.
  useEffect(() => {
    if (!activity) return;
    let cancelled = false;
    getActivityUpdatesForSelect(activity.id).then((rows) => { if (!cancelled) setUpdates(rows as Update[]); });
    return () => { cancelled = true; };
  }, [activity]);

  const chooseActivity = (a: Activity | null) => {
    setActivity(a);
    setUpdates(null);
    setSelectedUpdateId(null);
  };

  const filteredActivities = useMemo(() => {
    const q = activityFilter.trim().toLowerCase();
    if (!q) return activities;
    return activities.filter((a) => a.name.toLowerCase().includes(q));
  }, [activities, activityFilter]);

  function handleConfirm() {
    if (!activity || transactionIds.length === 0) return;
    startSaving(async () => {
      const result = await run(
        () => selectedUpdateId
          ? addTransactionsToUpdate(selectedUpdateId, transactionIds)
          : addTransactionsToActivity(activity.id, transactionIds),
        { success: `Added ${countLabel} to ${activity.name}`, error: `Couldn't add to ${activity.name}. Nothing was changed.` },
      );
      if (result.ok) onDone();
    });
  }

  /** A selectable event row; `id` null is "no event — link to the activity itself". */
  const eventItem = (id: number | null, children: React.ReactNode) => {
    const isSelected = selectedUpdateId === id;
    return (
      <button
        key={id ?? 'none'}
        type="button"
        className={`pick-item${isSelected ? ' is-selected' : ''}`}
        aria-pressed={isSelected}
        onClick={() => setSelectedUpdateId(id)}
      >
        <span className="pick-check">{isSelected ? '✓' : ''}</span>
        {children}
      </button>
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Add ${countLabel} to activity`}
      width={560}
      busy={isSaving}
      footer={
        activity ? (
          <>
            <button className="btn btn-secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={handleConfirm} disabled={isSaving}>
              {isSaving ? 'Adding…' : `Add ${countLabel}`}
            </button>
          </>
        ) : undefined
      }
    >
      {!activity ? (
        <>
          <div className="form-group mb-3">
            <input
              type="text"
              className="form-input"
              placeholder="Filter activities…"
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              aria-label="Filter activities"
              autoFocus
            />
          </div>
          {filteredActivities.length === 0 ? (
            <p className="pick-empty">No activities found.</p>
          ) : (
            <div className="pick-list">
              {filteredActivities.map((a) => (
                <button key={a.id} type="button" className="pick-item" onClick={() => chooseActivity(a)}>
                  <span className="pick-main">{a.name}</span>
                  {a.type && <span className="badge">{a.type}</span>}
                  <StatusBadge status={a.status} />
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex gap-2 items-center mb-3">
            <button className="btn btn-secondary btn-sm" onClick={() => chooseActivity(null)} disabled={isSaving}>
              ← Back
            </button>
            <strong>{activity.name}</strong>
          </div>

          <p className="form-hint mb-2">
            Optionally link to a specific event within this activity, or leave unselected to link directly to the activity.
          </p>

          <div className="pick-list">
            {eventItem(null, <span className="pick-main text-muted"><em>No event — link directly to activity</em></span>)}
            {updates === null ? (
              <p className="pick-empty">Loading events…</p>
            ) : updates.length === 0 ? (
              <p className="pick-empty">No events on this activity yet.</p>
            ) : (
              updates.map((u) => eventItem(u.id, (
                <>
                  <span className="pick-date">{formatRowDate(u.date)}</span>
                  <span className="pick-main">{u.content}</span>
                </>
              )))
            )}
          </div>
        </>
      )}
    </Modal>
  );
}

'use client';

import { useState, useTransition } from 'react';
import { updateActivity } from '@/lib/actions/activities';
import ActivityFields from './ActivityFields';
import Icon from '@/app/components/Icon';
import { useAction } from '@/app/components/useAction';

type Activity = {
  id: number;
  name: string;
  description: string | null;
  status: string;
  type: string | null;
  budget: string | null;
};

/** The activity card's corner "Edit" button, expanding in place into the activity fields. */
export default function EditActivityForm({ activity }: { activity: Activity }) {
  const [editing, setEditing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const run = useAction();

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="icon-btn card-corner-action"
        title="Edit"
        aria-label={`Edit ${activity.name}`}
      >
        <Icon name="edit" />
      </button>
    );
  }

  return (
    <form
      className="mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(async () => {
          const result = await run(() => updateActivity(activity.id, formData), { error: "Couldn't save the activity. Nothing was changed." });
          if (result.ok) setEditing(false);
        });
      }}
    >
      <ActivityFields idPrefix={`edit-activity-${activity.id}`} defaults={activity} autoFocus />
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={isPending}>
          {isPending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

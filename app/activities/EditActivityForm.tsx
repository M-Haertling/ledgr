'use client';

import { useState, useTransition } from 'react';
import { updateActivity } from '@/lib/actions/activities';
import ActivityFields from './ActivityFields';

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

  if (!editing) {
    return (
      <button onClick={() => setEditing(true)} className="btn btn-secondary btn-sm card-corner-action">
        Edit
      </button>
    );
  }

  return (
    <form
      className="mt-4"
      action={(formData) => {
        startTransition(async () => {
          await updateActivity(activity.id, formData);
          setEditing(false);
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

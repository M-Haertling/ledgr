'use client';

import { useTransition, useRef, useState } from 'react';
import { addActivityUpdate } from '@/lib/actions/activities';
import StatusChangeSelect from './StatusChangeSelect';
import { useAction } from '@/app/components/useAction';

/**
 * Add an update at the top of the timeline. Collapsed it is one line ("Add an
 * update…"); focusing it opens the date, status change and submit controls, so
 * it doesn't push the timeline down until it's used.
 */
export default function AddUpdateForm({ activityId }: { activityId: number }) {
  const today = new Date().toISOString().split('T')[0];
  const [isPending, startTransition] = useTransition();
  const run = useAction();
  const [expanded, setExpanded] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      const result = await run(() => addActivityUpdate(activityId, formData), { error: "Couldn't add the update. Nothing was changed." });
      if (!result.ok) return;
      formRef.current?.reset();
      // Reset date to today after clearing
      const dateInput = formRef.current?.querySelector<HTMLInputElement>('input[name="date"]');
      if (dateInput) dateInput.value = today;
      setExpanded(false);
    });
  }

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); handleSubmit(new FormData(e.currentTarget)); }} className={`add-update${expanded ? ' is-expanded' : ''}`}>
      <label className="sr-only" htmlFor="add-update-content">Update content</label>
      <textarea
        id="add-update-content"
        name="content"
        className="form-input"
        rows={expanded ? 3 : 1}
        placeholder="Add an update: what happened or was done…"
        required
        onFocus={() => setExpanded(true)}
      />
      {/* Kept mounted (hidden) while collapsed so the defaults always submit */}
      <div className="add-update-controls" hidden={!expanded}>
        <div className="form-group form-group-inline">
          <label className="form-label" htmlFor="add-update-date">Date</label>
          <input id="add-update-date" type="date" name="date" defaultValue={today} className="form-input" required />
        </div>
        <StatusChangeSelect id="add-update-status" />
        <div className="add-update-buttons">
          <button type="button" className="btn btn-secondary" onClick={() => { formRef.current?.reset(); setExpanded(false); }} disabled={isPending}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isPending}>
            {isPending ? 'Adding…' : 'Add update'}
          </button>
        </div>
      </div>
    </form>
  );
}

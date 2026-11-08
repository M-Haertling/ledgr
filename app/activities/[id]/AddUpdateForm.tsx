'use client';

import { useTransition, useRef, useState } from 'react';
import { addActivityUpdate } from '@/lib/actions/activities';

const STATUS_OPTIONS = ['', 'TODO', 'Planning', 'Started', 'Finished'];

/**
 * Add an update at the top of the timeline. Collapsed it is one line ("Add an
 * update…"); focusing it opens the date, status change and submit controls, so
 * it doesn't push the timeline down until it's used.
 */
export default function AddUpdateForm({ activityId }: { activityId: number }) {
  const today = new Date().toISOString().split('T')[0];
  const [isPending, startTransition] = useTransition();
  const [expanded, setExpanded] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await addActivityUpdate(activityId, formData);
      formRef.current?.reset();
      // Reset date to today after clearing
      const dateInput = formRef.current?.querySelector<HTMLInputElement>('input[name="date"]');
      if (dateInput) dateInput.value = today;
      setExpanded(false);
    });
  }

  return (
    <form ref={formRef} action={handleSubmit} className={`add-update${expanded ? ' is-expanded' : ''}`}>
      <label className="sr-only" htmlFor="add-update-content">Update content</label>
      <textarea
        id="add-update-content"
        name="content"
        className="form-input"
        rows={expanded ? 3 : 1}
        placeholder="Add an update: what happened or was done…"
        required
        style={{ resize: expanded ? 'vertical' : 'none' }}
        onFocus={() => setExpanded(true)}
      />
      {/* Kept mounted (hidden) while collapsed so the defaults always submit */}
      <div className="add-update-controls" hidden={!expanded}>
        <div className="form-group" style={{ flex: '0 1 160px', marginBottom: 0 }}>
          <label className="form-label" htmlFor="add-update-date">Date</label>
          <input id="add-update-date" type="date" name="date" defaultValue={today} className="form-input" required />
        </div>
        <div className="form-group" style={{ flex: '0 1 180px', marginBottom: 0 }}>
          <label className="form-label" htmlFor="add-update-status">Change status to</label>
          <select id="add-update-status" name="newStatus" className="form-select">
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s || '— no change —'}</option>
            ))}
          </select>
        </div>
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

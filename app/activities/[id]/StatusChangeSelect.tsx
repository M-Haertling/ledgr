import { ACTIVITY_STATUSES } from '@/lib/utils/activityStatus';

/** The "Change status to" select on an activity update (blank = no change). Server-component safe. */
export default function StatusChangeSelect({ id, defaultValue }: { id: string; defaultValue?: string | null }) {
  return (
    <div className="form-group form-group-inline">
      <label className="form-label" htmlFor={id}>Change status to</label>
      <select id={id} name="newStatus" defaultValue={defaultValue ?? ''} className="form-select">
        <option value="">— no change —</option>
        {ACTIVITY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
    </div>
  );
}

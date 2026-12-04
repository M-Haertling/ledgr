import { ACTIVITY_STATUSES, ACTIVITY_TYPE_SUGGESTIONS, DEFAULT_ACTIVITY_STATUS } from '@/lib/utils/activityStatus';

export type ActivityFieldValues = {
  name?: string;
  description?: string | null;
  status?: string;
  type?: string | null;
  budget?: string | null;
};

/**
 * The name / description / status / type / budget inputs shared by the
 * "New activity" dialog and the inline edit form. `idPrefix` keeps label/input
 * ids unique when both are on screen. Server-component safe.
 */
export default function ActivityFields({
  idPrefix,
  defaults = {},
  autoFocus,
}: {
  idPrefix: string;
  defaults?: ActivityFieldValues;
  autoFocus?: boolean;
}) {
  const id = (field: string) => `${idPrefix}-${field}`;
  return (
    <div className="activity-fields">
      <div className="form-group activity-field-name">
        <label htmlFor={id('name')} className="form-label">Name</label>
        <input
          type="text"
          id={id('name')}
          name="name"
          defaultValue={defaults.name}
          className="form-input"
          placeholder="e.g. Summer Vacation 2026"
          required
          autoFocus={autoFocus}
        />
      </div>
      <div className="form-group activity-field-description">
        <label htmlFor={id('description')} className="form-label">Description</label>
        <textarea
          id={id('description')}
          name="description"
          defaultValue={defaults.description ?? ''}
          className="form-input"
          placeholder="Optional description"
          rows={3}
        />
      </div>
      <div className="form-group">
        <label htmlFor={id('status')} className="form-label">Status</label>
        <select id={id('status')} name="status" defaultValue={defaults.status ?? DEFAULT_ACTIVITY_STATUS} className="form-select">
          {ACTIVITY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor={id('type')} className="form-label">Type</label>
        <input
          type="text"
          id={id('type')}
          name="type"
          defaultValue={defaults.type ?? ''}
          className="form-input"
          placeholder="e.g. Travel"
          list={id('type-suggestions')}
        />
        <datalist id={id('type-suggestions')}>
          {ACTIVITY_TYPE_SUGGESTIONS.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>
      <div className="form-group">
        <label htmlFor={id('budget')} className="form-label">Budget</label>
        <input
          type="number"
          id={id('budget')}
          name="budget"
          defaultValue={defaults.budget ?? ''}
          className="form-input"
          placeholder="Optional"
          min="0"
          step="0.01"
        />
      </div>
    </div>
  );
}

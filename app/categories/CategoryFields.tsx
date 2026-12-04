import ColorPicker from '@/app/components/ColorPicker';
import { pickNextColor } from '@/lib/utils/palette';

type ParentOption = { id: number; name: string; isGroup?: boolean };

/** The New-category dialog's fields: name, optional group, and color (defaults to the next unused one). */
export default function CategoryFields({
  usedColors,
  parentOptions,
}: {
  usedColors: (string | null)[];
  parentOptions: ParentOption[];
}) {
  const groups = parentOptions.filter(p => p.isGroup);
  const others = parentOptions.filter(p => !p.isGroup);
  return (
    <>
      <div className="form-group">
        <label htmlFor="name" className="form-label">Category name</label>
        <input type="text" id="name" name="name" className="form-input" placeholder="e.g. Groceries" required />
      </div>
      {parentOptions.length > 0 && (
        <div className="form-group">
          <label htmlFor="parentId" className="form-label">Group (optional)</label>
          <select id="parentId" name="parentId" className="form-select">
            <option value="">No group</option>
            {groups.length > 0 && (
              <optgroup label="Existing groups">
                {groups.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            )}
            {others.length > 0 && (
              <optgroup label="Other categories">
                {others.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            )}
          </select>
        </div>
      )}
      <div className="form-group">
        <span className="form-label">Color</span>
        <ColorPicker name="color" value={pickNextColor(usedColors)} />
      </div>
    </>
  );
}

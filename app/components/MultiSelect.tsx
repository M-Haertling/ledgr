'use client';

import { useState, useRef, useEffect } from 'react';
import CategoryDot from '@/app/components/CategoryDot';
import { AccountDot } from '@/app/components/AccountDot';

export type MultiSelectOption = {
  id: number | string;
  name: string;
  /** Category and account options pass a color (null when unset) to get a mark; others omit it. */
  color?: string | null;
  /** Draw `color` as a square account mark instead of a round category dot. */
  isAccount?: boolean;
  isParent?: boolean;
  indent?: boolean;
};

/**
 * Filter dropdown with checkboxes. Controlled and instant: every toggle calls
 * `onChange` with the new id list — there is no Apply button, matching the
 * app's "filters apply as they change" rule. Used by the Transactions,
 * Reports and Activities filters.
 */
export default function MultiSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: MultiSelectOption[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div className="multi-select" ref={ref}>
      <button
        type="button"
        className={`btn btn-secondary btn-sm${value.length > 0 ? ' is-active' : ''}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        {label}{value.length > 0 ? ` (${value.length})` : ''} ▾
      </button>
      {open && (
        <div className="multi-select-panel">
          {options.length === 0 ? (
            <p className="multi-select-empty">No options</p>
          ) : (
            options.map((opt) => (
              <label
                key={opt.id}
                className={`multi-select-option${opt.indent ? ' is-indented' : ''}${opt.isParent ? ' is-parent' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={value.includes(String(opt.id))}
                  onChange={() => toggle(String(opt.id))}
                />
                {opt.color !== undefined && (opt.isAccount ? <AccountDot color={opt.color} /> : <CategoryDot color={opt.color} />)}
                {opt.name}
              </label>
            ))
          )}
          {value.length > 0 && (
            <button type="button" className="multi-select-clear" onClick={() => onChange([])}>
              Clear {label.toLowerCase()}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

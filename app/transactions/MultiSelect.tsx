'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import CategoryDot from '@/app/components/CategoryDot';

type Option = {
  id: number | string;
  name: string;
  color?: string | null;
  isParent?: boolean;
  indent?: boolean;
};

export default function MultiSelect({
  paramName,
  label,
  options,
  selected,
  basePath = '/transactions',
  value,
  onChange,
}: {
  paramName: string;
  label: string;
  options: Option[];
  selected: string[];
  basePath?: string;
  value?: string[];
  onChange?: (ids: string[]) => void;
}) {
  const controlled = typeof onChange !== 'undefined';
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set(value ?? selected));
  const router = useRouter();
  const searchParams = useSearchParams();
  const ref = useRef<HTMLDivElement>(null);

  // Re-sync from props when the selection changes outside (URL change, Clear).
  // Done during render, keyed on the joined ids, instead of in an effect.
  const incomingKey = (value ?? selected).join(',');
  const [syncedKey, setSyncedKey] = useState(incomingKey);
  if (incomingKey !== syncedKey) {
    setSyncedKey(incomingKey);
    setChecked(new Set(value ?? selected));
  }

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setChecked(next);
    if (controlled) onChange!(Array.from(next));
  };

  const apply = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('page');
    if (checked.size === 0) {
      params.delete(paramName);
    } else {
      params.set(paramName, Array.from(checked).join(','));
    }
    router.push(`${basePath}?${params.toString()}`);
    setOpen(false);
  };

  const clear = () => {
    setChecked(new Set());
    const params = new URLSearchParams(searchParams.toString());
    params.delete(paramName);
    params.delete('page');
    router.push(`${basePath}?${params.toString()}`);
    setOpen(false);
  };

  const activeCount = controlled ? checked.size : selected.length;

  return (
    <div className="multi-select" ref={ref}>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => setOpen(!open)}
        style={activeCount > 0 ? { borderColor: 'var(--primary)', color: 'var(--primary)' } : undefined}
      >
        {label}{activeCount > 0 ? ` (${activeCount})` : ''} ▾
      </button>
      {open && (
        <div className="multi-select-panel">
          {options.length === 0 ? (
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', padding: '0.25rem' }}>No options</p>
          ) : (
            options.map(opt => (
              <label
                key={opt.id}
                className="multi-select-option"
                style={{
                  paddingLeft: opt.indent ? '1.5rem' : undefined,
                  fontWeight: opt.isParent ? 600 : undefined,
                }}
              >
                <input
                  type="checkbox"
                  checked={checked.has(String(opt.id))}
                  onChange={() => toggle(String(opt.id))}
                />
                {/* Category options carry a color field (null when unset); accounts and tags don't. */}
                {opt.color !== undefined && <CategoryDot color={opt.color} />}
                {opt.name}
              </label>
            ))
          )}
          {!controlled && (
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
              <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={apply}>Apply</button>
              <button type="button" className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={clear}>Clear</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

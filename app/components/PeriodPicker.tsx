'use client';

import { useEffect, useRef, useState } from 'react';
import { PERIODS, PERIOD_LABELS, type Period } from '@/lib/utils/period';
import { formatLongDate } from '@/lib/utils/date';

export type PeriodValue = { period: Period; from: string; to: string };

/**
 * "Period ▾" filter button with the shared presets (lib/utils/period.ts). A preset
 * applies at once and closes the menu; Custom shows From/To dates that apply as
 * they change. Highlighted when the period differs from the page's default.
 */
export default function PeriodPicker({
  value,
  defaultPeriod,
  onChange,
}: {
  value: PeriodValue;
  defaultPeriod: Period;
  onChange: (next: PeriodValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const label = value.period === 'custom'
    ? `${value.from ? formatLongDate(value.from) : 'Any time'} – ${value.to ? formatLongDate(value.to) : 'today'}`
    : PERIOD_LABELS[value.period];

  const choose = (period: Period) => {
    if (period === 'custom') {
      onChange({ period, from: value.from, to: value.to });
      return; // stay open so the dates can be entered
    }
    onChange({ period, from: '', to: '' });
    setOpen(false);
  };

  return (
    <div className="multi-select" ref={ref}>
      <button
        type="button"
        className={`btn btn-secondary btn-sm${value.period !== defaultPeriod ? ' is-active' : ''}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {label} ▾
      </button>
      {open && (
        <div className="multi-select-panel period-panel" role="menu">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="menuitemradio"
              aria-checked={value.period === p}
              className={`period-option${value.period === p ? ' is-selected' : ''}`}
              onClick={() => choose(p)}
            >
              <span className="pick-check">{value.period === p ? '✓' : ''}</span>
              {PERIOD_LABELS[p]}{p === 'custom' ? '…' : ''}
            </button>
          ))}
          {value.period === 'custom' && (
            <div className="period-custom">
              <label className="form-label" htmlFor="period-from">From</label>
              <input
                id="period-from"
                type="date"
                className="form-input"
                value={value.from}
                max={value.to || undefined}
                onChange={(e) => onChange({ ...value, from: e.target.value })}
              />
              <label className="form-label" htmlFor="period-to">To</label>
              <input
                id="period-to"
                type="date"
                className="form-input"
                value={value.to}
                min={value.from || undefined}
                onChange={(e) => onChange({ ...value, to: e.target.value })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

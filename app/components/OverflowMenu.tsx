'use client';

import { useEffect, useRef, useState } from 'react';

/** A "⋯" button that opens a small menu of secondary actions (pass them as children). */
export default function OverflowMenu({
  children,
  label = 'More actions',
}: {
  children: React.ReactNode;
  label?: string;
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

  return (
    <div className="overflow-menu" ref={ref}>
      <button
        type="button"
        className="btn btn-secondary"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={() => setOpen((o) => !o)}
      >
        ⋯
      </button>
      {open && (
        // Close after the click has finished: closing synchronously unmounts the item
        // before the browser runs its default action (e.g. a form submit).
        <div className="overflow-menu-panel" role="menu" onClick={() => setTimeout(() => setOpen(false), 0)}>
          {children}
        </div>
      )}
    </div>
  );
}

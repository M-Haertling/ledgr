'use client';

import { useState, useTransition } from 'react';
import Modal from './Modal';
import { useAction } from './useAction';

/**
 * Header "+ New X" button that opens a Modal around a create form. `children`
 * are the form's fields; the dialog owns the `<form>` and its submit button,
 * runs `action` through `useAction`, and closes only when it succeeds (a
 * failure shows an error toast and keeps what was typed). The page revalidates
 * on its own, so the new row appears without extra wiring.
 */
export default function NewItemDialog({
  label,
  title,
  action,
  submitLabel,
  itemName,
  width = 480,
  children,
}: {
  label: string;
  title: string;
  action: (formData: FormData) => Promise<void>;
  submitLabel: string;
  /** Lowercase noun for the toasts, e.g. "account". */
  itemName: string;
  width?: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const run = useAction();

  return (
    <>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        + {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} width={width} busy={isPending}>
        <form
          className="dialog-form"
          // onSubmit rather than a form `action`: React resets a form after its
          // action runs, which would wipe what was typed when the save fails.
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            startTransition(async () => {
              const result = await run(() => action(formData), {
                success: `Added ${itemName}`,
                error: `Couldn't add the ${itemName}. Nothing was saved — try again.`,
              });
              if (result.ok) setOpen(false);
            });
          }}
        >
          {children}
          <div className="dialog-form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={isPending}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isPending}>
              {isPending ? 'Saving…' : submitLabel}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

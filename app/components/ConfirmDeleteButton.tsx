'use client';

import { useRef, useState } from 'react';
import { useAction } from './useAction';

type FormAction = (formData: FormData) => Promise<void> | void;

/**
 * Click-twice confirm button. With `action` it submits a form, run through
 * `useAction` so a failure shows `errorMessage` as a toast instead of crashing
 * the page; with `onClick` the caller handles errors.
 *
 * An icon button (`className` contains `icon-btn`) keeps its icon while it waits
 * for the second click: the icon turns red and jiggles, and the tooltip and
 * accessible name come from `confirmLabel` ("Delete 3 transactions?" → "Click
 * again to delete 3 transactions"), so the button never changes size. Text buttons swap their label for `confirmLabel`.
 */
export default function ConfirmDeleteButton({
  action,
  onClick,
  className = 'btn btn-danger btn-sm',
  style,
  label = 'Delete',
  confirmLabel = 'Confirm',
  title,
  disabled,
  errorMessage = "Couldn't delete it. Nothing was changed.",
}: {
  action?: FormAction;
  onClick?: () => Promise<void> | void;
  className?: string;
  style?: React.CSSProperties;
  label?: React.ReactNode;
  confirmLabel?: React.ReactNode;
  title?: string;
  disabled?: boolean;
  /** Toast shown when the form `action` fails. */
  errorMessage?: string;
}) {
  const run = useAction();
  const [confirming, setConfirming] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const enterConfirming = () => {
    setConfirming(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setConfirming(false), 3000);
  };

  const isIcon = className.split(/\s+/).includes('icon-btn');
  const buttonClass = `${className}${confirming ? ' btn-confirm-pending' : ''}`;
  const shown = confirming && !isIcon ? confirmLabel : label;
  const buttonTitle = confirming && isIcon ? confirmHint(confirmLabel) : title;
  const ariaLabel = isIcon ? buttonTitle ?? 'Delete' : undefined;

  if (onClick) {
    return (
      <button
        type="button"
        className={buttonClass}
        style={style}
        title={buttonTitle}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (!confirming) {
            enterConfirming();
          } else {
            clearTimeout(timerRef.current);
            setConfirming(false);
            onClick();
          }
        }}
      >
        {shown}
      </button>
    );
  }

  return (
    <form action={action && (async (formData) => { await run(() => Promise.resolve(action(formData)), { error: errorMessage }); })}>
      <button
        type="submit"
        className={buttonClass}
        style={style}
        title={buttonTitle}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={(e) => {
          if (!confirming) {
            e.preventDefault();
            enterConfirming();
          } else {
            clearTimeout(timerRef.current);
          }
        }}
      >
        {shown}
      </button>
    </form>
  );
}

/** "Delete 3 transactions?" → "Click again to delete 3 transactions". */
function confirmHint(confirmLabel: React.ReactNode): string {
  if (typeof confirmLabel !== 'string' || !confirmLabel.trim()) return 'Click again to confirm';
  const action = confirmLabel.trim().replace(/\?$/, '');
  return `Click again to ${action.charAt(0).toLowerCase()}${action.slice(1)}`;
}

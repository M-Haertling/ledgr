'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';

type ToastKind = 'success' | 'error' | 'info';
/** A button on a toast, e.g. Undo. Clicking it dismisses the toast, then runs `onClick`. */
export type ToastAction = { label: string; onClick: () => void };
type ToastItem = { id: number; kind: ToastKind; message: string; actions: ToastAction[] };
type ShowToast = (message: string, kind?: ToastKind, options?: { actions?: ToastAction[] }) => void;

const ToastContext = createContext<ShowToast | null>(null);

/** How long a toast stays up: longer for errors, and longest when it offers an action. */
const durationMs = (kind: ToastKind, hasActions: boolean) => (hasActions ? 9000 : kind === 'error' ? 7000 : 4000);

/** Bottom-right stack of short-lived status messages. Mounted once in the root layout; use `useToast()` or `useAction()` anywhere. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts(ts => ts.filter(t => t.id !== id));
  }, []);

  const show = useCallback<ShowToast>((message, kind = 'success', options = {}) => {
    const id = ++nextId.current;
    const actions = options.actions ?? [];
    setToasts(ts => [...ts, { id, kind, message, actions }]);
    setTimeout(() => dismiss(id), durationMs(kind, actions.length > 0));
  }, [dismiss]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <span>{t.message}</span>
            {t.actions.length > 0 && (
              <span className="toast-actions">
                {t.actions.map(a => (
                  <button
                    key={a.label}
                    type="button"
                    className="toast-action"
                    onClick={() => { dismiss(t.id); a.onClick(); }}
                  >
                    {a.label}
                  </button>
                ))}
              </span>
            )}
            <button type="button" className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss">×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast must be used inside <ToastProvider>');
  return show;
}

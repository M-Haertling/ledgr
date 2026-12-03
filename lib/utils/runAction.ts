/**
 * Running a mutation (usually a server action) and reporting the outcome.
 * Pure and client-safe; `useAction` in `app/components/useAction.ts` binds it to
 * the app's toasts.
 */

export type ToastFn = (message: string, kind?: 'success' | 'error' | 'info') => void;

export type ActionOptions<T> = {
  /** Shown as a success toast; a function receives the action's result. Omit for no success toast. */
  success?: string | ((result: T) => string);
  /** Shown as an error toast when the action throws. Server errors are redacted in production, so this is the message people see. */
  error?: string;
};

export type ActionResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

export const DEFAULT_ACTION_ERROR = 'Something went wrong. Nothing was changed — try again.';

/** Run `fn`, toast its outcome, and never throw: failures come back as `{ ok: false }`. */
export async function runAction<T>(
  fn: () => Promise<T>,
  toast: ToastFn,
  options: ActionOptions<T> = {},
): Promise<ActionResult<T>> {
  try {
    const value = await fn();
    if (options.success) {
      toast(typeof options.success === 'function' ? options.success(value) : options.success, 'success');
    }
    return { ok: true, value };
  } catch (error) {
    console.error(error);
    toast(options.error ?? DEFAULT_ACTION_ERROR, 'error');
    return { ok: false, error };
  }
}

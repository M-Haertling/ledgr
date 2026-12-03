'use client';

import { useCallback } from 'react';
import { useToast } from './Toast';
import { runAction, type ActionOptions, type ActionResult } from '@/lib/utils/runAction';

/**
 * Returns `run(fn, { success?, error? })`: runs a mutation, shows a toast when it
 * fails (and on success when asked), and resolves to `{ ok, value }` instead of
 * throwing. Use it for every client-side call to a server action.
 */
export function useAction() {
  const toast = useToast();
  return useCallback(
    <T,>(fn: () => Promise<T>, options?: ActionOptions<T>): Promise<ActionResult<T>> =>
      runAction(fn, toast, options),
    [toast],
  );
}

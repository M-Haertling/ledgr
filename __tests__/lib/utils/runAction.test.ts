import { describe, it, expect, vi } from 'vitest';
import { runAction, DEFAULT_ACTION_ERROR } from '@/lib/utils/runAction';

describe('runAction', () => {
  it('returns the value and stays quiet without a success message', async () => {
    const toast = vi.fn();
    expect(await runAction(async () => 42, toast)).toEqual({ ok: true, value: 42 });
    expect(toast).not.toHaveBeenCalled();
  });

  it('toasts a success message, which may use the result', async () => {
    const toast = vi.fn();
    await runAction(async () => 3, toast, { success: (n) => `Linked ${n}` });
    expect(toast).toHaveBeenCalledWith('Linked 3', 'success');
  });

  it('catches a failure, toasts the given error, and does not throw', async () => {
    const toast = vi.fn();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await runAction(async () => { throw new Error('boom'); }, toast, { error: "Couldn't save" });
    expect(result.ok).toBe(false);
    expect(toast).toHaveBeenCalledWith("Couldn't save", 'error');
    spy.mockRestore();
  });

  it('falls back to a default error message', async () => {
    const toast = vi.fn();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await runAction(() => Promise.reject(new Error('x')), toast);
    expect(toast).toHaveBeenCalledWith(DEFAULT_ACTION_ERROR, 'error');
    spy.mockRestore();
  });
});

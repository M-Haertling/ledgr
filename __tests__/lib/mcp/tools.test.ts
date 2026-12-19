import { describe, it, expect, vi, beforeEach } from 'vitest';

const insertValues = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/db', () => ({ db: { insert: vi.fn(() => ({ values: insertValues })), select: vi.fn() } }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/mcp/readOnlySql', () => ({ runReadOnly: vi.fn(), MAX_ROWS: 500, STATEMENT_TIMEOUT_MS: 15000 }));
vi.mock('@/lib/actions/rules', () => ({
  saveRule: vi.fn().mockResolvedValue({ ok: false, error: 'Enter a pattern to match.' }),
  deleteRule: vi.fn(), runRule: vi.fn(), applyRulesToAll: vi.fn(), applyRulesToUncategorized: vi.fn(),
  previewRule: vi.fn().mockResolvedValue({ matchCount: 2, wouldChange: 1, samples: [] }),
}));

import { ALL_TOOLS, serverInfoFor, toolsFor } from '@/lib/mcp/tools';

const names = (scope: 'read' | 'edit' | 'admin') => toolsFor({ name: 't', scope }).map((t) => t.name);

describe('toolsFor', () => {
  beforeEach(() => insertValues.mockClear());

  it('gives each scope its tools, nested', () => {
    const read = names('read');
    const edit = names('edit');
    const admin = names('admin');
    expect(read).toEqual(['guide', 'query', 'spending', 'transactions', 'activities', 'transfer_candidates', 'preview_rule']);
    expect(edit).toEqual(expect.arrayContaining([
      ...read, 'set_category', 'tag_transactions', 'set_notes', 'link_activity', 'mark_transfer', 'save_activity',
      'delete_activity', 'save_rule', 'apply_rules', 'save_category', 'delete_tag', 'split_transaction',
    ]));
    // The house chat never touches accounts, uploads, or adds and deletes transactions.
    expect(admin.filter((n) => !edit.includes(n)).sort()).toEqual(
      ['add_transaction', 'delete_account', 'delete_transaction', 'delete_upload', 'save_account'],
    );
    expect(admin).toHaveLength(ALL_TOOLS.length);
  });

  it('has unique tool names', () => {
    expect(new Set(ALL_TOOLS.map((t) => t.name)).size).toBe(ALL_TOOLS.length);
  });

  it('logs a write, including a failed one, with the caller name', async () => {
    const saveRule = toolsFor({ name: 'remote-agent', scope: 'admin' }).find((t) => t.name === 'save_rule')!;
    await expect(saveRule.run({ pattern: 'x', category_id: 1 })).rejects.toThrow('Enter a pattern to match.');
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({ caller: 'remote-agent', tool: 'save_rule', ok: false }));
  });

  it('does not log reads', async () => {
    const preview = toolsFor({ name: 'house-chat', scope: 'edit' }).find((t) => t.name === 'preview_rule')!;
    expect(JSON.parse(await preview.run({ pattern: 'COSTCO*' }))).toMatchObject({ matchCount: 2 });
    expect(insertValues).not.toHaveBeenCalled();
  });

  it('rejects bad arguments before touching data', async () => {
    const setCategory = toolsFor({ name: 'h', scope: 'edit' }).find((t) => t.name === 'set_category')!;
    await expect(setCategory.run({ transaction_ids: [], category_id: 3 })).rejects.toThrow();
  });

  it('tells the caller its scope', () => {
    expect(serverInfoFor({ name: 'x', scope: 'read' }).instructions).toContain('Read-only');
    expect(serverInfoFor({ name: 'x', scope: 'admin' }).instructions).toContain('full access');
    expect(serverInfoFor({ name: 'x', scope: 'edit' }).instructions).toContain('Not accounts');
  });
});

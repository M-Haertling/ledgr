/**
 * The MCP tools that change data. Each goes through the same actions the UI uses (`lib/actions`, `lib/api`), never
 * raw SQL, so rules, linked tags, splits and transfers behave as they do in the app. `edit` (the house chat) is
 * everything except accounts, uploads and adding or deleting transactions (owner decision 2026-12-18); those are
 * `admin` (the full remote agent). The route logs every call to `mcp_changes` (see `toolsFor` in `tools.ts`).
 */
import { z } from 'zod';
import { eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { accounts, activities, activityUpdates, categories, tags, transactions } from '@/lib/db/schema';
import {
  addTransaction, bulkMarkAsTransfer, bulkSetCategory, linkTransferPairs, restoreTransactionCategories,
  revertTransactionFromTransfer, splitTransaction, unsplitTransaction, updateTransactionNotes,
} from '@/lib/actions/transactions';
import { attachTagToCategory, createTagDirect, deleteTag, detachTagFromCategory, updateTag } from '@/lib/actions/tags';
import {
  addTransactionsToActivity, addTransactionsToUpdate, deleteActivity,
  deleteActivityUpdate, removeTransactionFromActivity, updateActivity,
} from '@/lib/actions/activities';
import { applyRulesToAll, applyRulesToUncategorized, deleteRule, previewRule, runRule, saveRule } from '@/lib/actions/rules';
import { deleteCategory, updateCategory } from '@/lib/actions/categories';
import { deleteAccount, updateAccount } from '@/lib/actions/accounts';
import { assertParentDepth } from '@/lib/api/categories';
import { syncActivityStatus } from '@/lib/api/activities';
import { addTagToTransactions, removeTagFromTransactions } from '@/lib/api/bulkTransactions';
import { parseDateOnly } from '@/lib/utils/date';
import { deleteUpload } from '@/lib/actions/uploads';
import { deleteTransaction } from '@/lib/api/transactions';
import { ACTIVITY_STATUSES, DEFAULT_ACTIVITY_STATUS } from '@/lib/utils/activityStatus';
import { revalidatePath } from 'next/cache';
import type { McpTool } from '@/lib/mcp/protocol';
import type { McpScope } from '@/lib/mcp/auth';

export type ScopedTool = McpTool & {
  scope: McpScope;
  /** Changes data: logged to mcp_changes. */
  writes?: boolean;
};

/** Plain JSON Schema (draft 2020-12) for a zod object, without the `$schema` key some clients don't want. */
export function schemaOf(s: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(s) as Record<string, unknown>;
  return rest;
}

const json = (v: unknown) => JSON.stringify(v);
const id = z.number().int().positive();
const ids = z.array(id).min(1).max(1000);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, '#rrggbb');

function tool<S extends z.ZodType>(
  scope: McpScope,
  name: string,
  description: string,
  args: S,
  run: (a: z.infer<S>) => Promise<unknown>,
  writes = true,
): ScopedTool {
  return {
    scope,
    writes,
    name,
    description,
    inputSchema: schemaOf(args),
    run: async (raw) => {
      const result = await run(args.parse(raw));
      return typeof result === 'string' ? result : json(result);
    },
  };
}

async function mustExist(table: typeof categories | typeof activities | typeof tags | typeof activityUpdates, rowId: number, what: string) {
  const [row] = await db.select({ id: table.id }).from(table).where(eq(table.id, rowId));
  if (!row) throw new Error(`No ${what} with id ${rowId}`);
}

/** Ids from `wanted` that are not transactions. */
async function missingTransactions(wanted: number[]): Promise<number[]> {
  const found = new Set((await db.select({ id: transactions.id }).from(transactions).where(inArray(transactions.id, wanted))).map((r) => r.id));
  return wanted.filter((t) => !found.has(t));
}

async function requireTransactions(wanted: number[]) {
  const missing = await missingTransactions(wanted);
  if (missing.length) throw new Error(`No transaction with id ${missing.join(', ')}`);
}

function formOf(values: Record<string, string | number | null | undefined>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) if (v !== null && v !== undefined) f.set(k, String(v));
  return f;
}

// ── edit: changes to transactions ─────────────────────────────────────

const EDIT_TOOLS: ScopedTool[] = [
  tool('edit', 'set_category',
    'Categorize transactions (or clear with category_id null). Adds the category\'s linked tags, like the app. Transfers and split parents are skipped (categorize a split\'s line items instead). Returns {changed:[{id, categoryId: the previous one}], skipped}; pass changed to restore_categories to undo.',
    z.object({ transaction_ids: ids, category_id: id.nullable() }),
    async ({ transaction_ids, category_id }) => {
      if (category_id !== null) await mustExist(categories, category_id, 'category');
      await requireTransactions(transaction_ids);
      return bulkSetCategory(transaction_ids, category_id);
    }),

  tool('edit', 'restore_categories',
    'Undo set_category: put each transaction\'s previous category back (the changed list it returned). Tags it added stay.',
    z.object({ previous: z.array(z.object({ id, categoryId: id.nullable() })).min(1).max(1000) }),
    async ({ previous }) => ({ restored: await restoreTransactionCategories(previous) })),

  tool('edit', 'tag_transactions',
    'Add a tag to transactions, or take it off with remove: true. Name the tag by tag_id, or by tag_name (created if no tag has that name).',
    z.object({ transaction_ids: ids, tag_id: id.optional(), tag_name: z.string().trim().min(1).optional(), remove: z.boolean().default(false) }),
    async ({ transaction_ids, tag_id, tag_name, remove }) => {
      let tagId = tag_id;
      if (!tagId && tag_name) {
        const [existing] = await db.select({ id: tags.id }).from(tags).where(eq(tags.name, tag_name));
        tagId = existing?.id ?? (remove ? undefined : (await createTagDirect(tag_name)).id);
        if (!tagId) throw new Error(`No tag named ${tag_name}`);
      }
      if (!tagId) throw new Error('Give tag_id or tag_name');
      await mustExist(tags, tagId, 'tag');
      await requireTransactions(transaction_ids);
      const result = remove
        ? { tagId, removed: await removeTagFromTransactions(transaction_ids, tagId) }
        : { tagId, ...(await addTagToTransactions(transaction_ids, tagId)) };
      revalidatePath('/transactions');
      return result;
    }),

  tool('edit', 'set_notes',
    'Set a transaction\'s notes (null or "" clears them). Returns the previous notes.',
    z.object({ transaction_id: id, notes: z.string().nullable() }),
    async ({ transaction_id, notes }) => {
      const [tx] = await db.select({ notes: transactions.notes }).from(transactions).where(eq(transactions.id, transaction_id));
      if (!tx) throw new Error(`No transaction with id ${transaction_id}`);
      await updateTransactionNotes(transaction_id, notes?.trim() || null);
      return { transaction_id, previousNotes: tx.notes };
    }),

  tool('edit', 'link_activity',
    'Attach transactions to an activity (a project, trip or event; they count toward its budget), or detach them with remove: true.',
    z.object({ activity_id: id, transaction_ids: ids, remove: z.boolean().default(false) }),
    async ({ activity_id, transaction_ids, remove }) => {
      await mustExist(activities, activity_id, 'activity');
      if (remove) {
        for (const t of transaction_ids) await removeTransactionFromActivity(activity_id, t);
        return { activity_id, detached: transaction_ids };
      }
      await requireTransactions(transaction_ids);
      await addTransactionsToActivity(activity_id, transaction_ids);
      return { activity_id, attached: transaction_ids };
    }),

  tool('edit', 'mark_transfer',
    'Mark transactions as transfers between your own accounts (card payments, moves to savings): category cleared, left out of spending. ' +
    'Or link the two legs of transfers with pairs: [[out_id, in_id], ...] (same amount, opposite direction, different accounts, within 5 days; ' +
    'find them with transfer_candidates). Returns what changed; undo with unmark_transfer.',
    z.object({ transaction_ids: ids.optional(), pairs: z.array(z.tuple([id, id])).min(1).max(500).optional() }),
    async ({ transaction_ids, pairs }) => {
      if (pairs) {
        await linkTransferPairs(pairs);
        const flat = pairs.flat();
        const now = new Map((await db.select({ id: transactions.id, pair: transactions.transferPairId }).from(transactions)
          .where(inArray(transactions.id, flat))).map((r) => [r.id, r.pair]));
        const linked = pairs.filter(([a, b]) => now.get(a) === b && now.get(b) === a);
        const notLinked = pairs.filter((p) => !linked.includes(p));
        return {
          linked,
          notLinked,
          ...(notLinked.length && { why: 'A pair links only with the same amount, opposite directions, different accounts, at most 5 days apart, and neither leg already paired, split or a line item.' }),
        };
      }
      if (!transaction_ids) throw new Error('Give transaction_ids or pair');
      await requireTransactions(transaction_ids);
      return bulkMarkAsTransfer(transaction_ids);
    }),

  tool('edit', 'unmark_transfer',
    'Turn a transfer back into an ordinary transaction (and its linked other leg too). Its category stays empty: set one with set_category.',
    z.object({ transaction_id: id }),
    async ({ transaction_id }) => {
      await requireTransactions([transaction_id]);
      await revertTransactionFromTransfer(transaction_id);
      return { transaction_id, reverted: true };
    }),
];

// ── read: no changes, so anyone may use it ─────────────────────────────────────

const READ_TOOLS: ScopedTool[] = [
  tool('read', 'preview_rule',
    'What a rule pattern would match right now, without saving anything: {matchCount, wouldChange, samples}. Patterns match the description case-insensitively; * is a wildcard.',
    z.object({ pattern: z.string().min(1), account_id: id.nullable().default(null), category_id: id.nullable().default(null) }),
    async ({ pattern, account_id, category_id }) => previewRule({ pattern, accountId: account_id, categoryId: category_id }),
    false),
];

// ── edit: organizing (rules, activities, categories, tags, splits) ─────────────────────────────────────────────────────

const ActivityFields = z.object({
  id: id.optional().describe('Omit to create a new activity.'),
  name: z.string().trim().min(1).optional().describe('Required when creating.'),
  description: z.string().nullable().optional(),
  status: z.enum(ACTIVITY_STATUSES).optional(),
  type: z.string().nullable().optional().describe('Free text, e.g. Travel, Home, Vehicle, Event.'),
  budget: z.number().nonnegative().nullable().optional(),
});

const ORGANIZE_TOOLS: ScopedTool[] = [
  tool('edit', 'save_rule',
    'Create (no id) or replace (id) an automation rule: transactions whose description matches pattern (case-insensitive, * wildcard), optionally only in account_id, get category_id and tag_ids. Higher priority wins. run: true also applies it to existing transactions now. Try preview_rule first.',
    z.object({
      id: id.optional(), pattern: z.string().min(1), category_id: id, account_id: id.nullable().default(null),
      priority: z.number().int().default(0), rule_type: z.string().nullable().default(null), tag_ids: z.array(id).default([]),
      run: z.boolean().default(false),
    }),
    async (a) => {
      const r = await saveRule({
        id: a.id, pattern: a.pattern, categoryId: a.category_id, accountId: a.account_id,
        priority: a.priority, ruleType: a.rule_type, tagIds: a.tag_ids, run: a.run,
      });
      if (!r.ok) throw new Error(r.error);
      return r;
    }),

  tool('edit', 'delete_rule', 'Delete an automation rule. Transactions it already categorized keep their category.',
    z.object({ id }), async ({ id: ruleId }) => { await deleteRule(ruleId); return { deleted: ruleId }; }),

  tool('edit', 'apply_rules',
    'Run automation rules over existing transactions: rule_id runs one rule on everything it matches; otherwise scope uncategorized (default) or all (re-categorizes everything rules match). Returns how many changed.',
    z.object({ rule_id: id.optional(), scope: z.enum(['uncategorized', 'all']).default('uncategorized') }),
    async ({ rule_id, scope }) => ({
      changed: rule_id ? await runRule(rule_id) : scope === 'all' ? await applyRulesToAll() : await applyRulesToUncategorized(),
    })),

  tool('edit', 'save_activity',
    'Create (no id) or update (id) an activity: a project, trip or event with an optional budget. On update, fields left out keep their value; null clears.',
    ActivityFields,
    async (a) => {
      if (!a.id) {
        if (!a.name) throw new Error('name is required to create an activity');
        const [created] = await db.insert(activities).values({
          name: a.name, description: a.description || null, status: a.status ?? DEFAULT_ACTIVITY_STATUS,
          type: a.type || null, budget: a.budget == null ? null : a.budget.toString(),
        }).returning({ id: activities.id });
        revalidatePath('/activities');
        return { created: created.id };
      }
      const [cur] = await db.select().from(activities).where(eq(activities.id, a.id));
      if (!cur) throw new Error(`No activity with id ${a.id}`);
      const pick = <T,>(v: T | undefined, old: T) => (v === undefined ? old : v);
      await updateActivity(a.id, formOf({
        name: a.name ?? cur.name,
        description: pick(a.description, cur.description),
        status: a.status ?? cur.status,
        type: pick(a.type, cur.type),
        budget: pick(a.budget === null ? null : a.budget?.toString(), cur.budget),
      }));
      return { updated: a.id, previous: { name: cur.name, description: cur.description, status: cur.status, type: cur.type, budget: cur.budget } };
    }),

  tool('edit', 'delete_activity', 'Delete an activity with its updates and transaction links (the transactions themselves stay).',
    z.object({ id }),
    async ({ id: aid }) => { await mustExist(activities, aid, 'activity'); await deleteActivity(aid, new FormData()); return { deleted: aid }; }),

  tool('edit', 'add_activity_update',
    'Add a dated update (a note on progress) to an activity, optionally moving its status and linking transactions to the update.',
    z.object({ activity_id: id, content: z.string().trim().min(1), date, new_status: z.enum(ACTIVITY_STATUSES).optional(), transaction_ids: z.array(id).default([]) }),
    async ({ activity_id, content, date: d, new_status, transaction_ids }) => {
      await mustExist(activities, activity_id, 'activity');
      if (transaction_ids.length) await requireTransactions(transaction_ids);
      const [u] = await db.insert(activityUpdates)
        .values({ activityId: activity_id, content, newStatus: new_status ?? null, date: parseDateOnly(d)! })
        .returning({ id: activityUpdates.id });
      await syncActivityStatus(activity_id);
      if (transaction_ids.length) await addTransactionsToUpdate(u.id, transaction_ids);
      revalidatePath('/activities');
      revalidatePath(`/activities/${activity_id}`);
      return { activity_id, update_id: u.id };
    }),

  tool('edit', 'delete_activity_update', 'Delete one activity update (its transaction links go with it).',
    z.object({ id }),
    async ({ id: uid }) => {
      const [u] = await db.select({ activityId: activityUpdates.activityId }).from(activityUpdates).where(eq(activityUpdates.id, uid));
      if (!u) throw new Error(`No activity update with id ${uid}`);
      await deleteActivityUpdate(uid, u.activityId, new FormData());
      return { deleted: uid };
    }),

  tool('edit', 'save_category',
    'Create (no id) or update (id) a category. parent_id makes it a child of a group (one level deep). On update, fields left out keep their value.',
    z.object({ id: id.optional(), name: z.string().trim().min(1).optional(), color: color.nullable().optional(), parent_id: id.nullable().optional() }),
    async (a) => {
      if (!a.id) {
        if (!a.name) throw new Error('name is required to create a category');
        if (a.parent_id) await assertParentDepth(a.parent_id);
        const [created] = await db.insert(categories)
          .values({ name: a.name, color: a.color ?? null, parentId: a.parent_id ?? null })
          .returning({ id: categories.id });
        revalidatePath('/categories');
        return { created: created.id };
      }
      const [cur] = await db.select().from(categories).where(eq(categories.id, a.id));
      if (!cur) throw new Error(`No category with id ${a.id}`);
      await updateCategory(a.id, formOf({
        name: a.name ?? cur.name,
        color: a.color === undefined ? cur.color : a.color,
        parentId: a.parent_id === undefined ? cur.parentId : a.parent_id,
      }));
      return { updated: a.id, previous: { name: cur.name, color: cur.color, parentId: cur.parentId } };
    }),

  tool('edit', 'delete_category',
    'Delete a category: its transactions become uncategorized, its rules and tag links are deleted, its children become top-level.',
    z.object({ id }),
    async ({ id: cid }) => { await mustExist(categories, cid, 'category'); await deleteCategory(cid, new FormData()); return { deleted: cid }; }),

  tool('edit', 'save_tag', 'Create (no id) or rename (id) a tag.',
    z.object({ id: id.optional(), name: z.string().trim().min(1) }),
    async ({ id: tid, name }) => {
      if (!tid) return { created: true, ...(await createTagDirect(name)) };
      await mustExist(tags, tid, 'tag');
      await updateTag(tid, formOf({ name }));
      return { updated: tid };
    }),

  tool('edit', 'delete_tag', 'Delete a tag and take it off every transaction, category and rule.',
    z.object({ id }),
    async ({ id: tid }) => { await mustExist(tags, tid, 'tag'); await deleteTag(tid, new FormData()); return { deleted: tid }; }),

  tool('edit', 'link_tag_category',
    'Link a tag to a category so every transaction in it gets the tag (existing ones too), or unlink with unlink: true (remove_from_transactions also takes the tag off that category\'s transactions).',
    z.object({ tag_id: id, category_id: id, unlink: z.boolean().default(false), remove_from_transactions: z.boolean().default(false) }),
    async ({ tag_id, category_id, unlink, remove_from_transactions }) => {
      await mustExist(tags, tag_id, 'tag');
      await mustExist(categories, category_id, 'category');
      return unlink
        ? { unlinked: true, tagsRemoved: await detachTagFromCategory(tag_id, category_id, remove_from_transactions) }
        : { linked: true, transactionsTagged: await attachTagToCategory(tag_id, category_id) };
    }),

  tool('edit', 'split_transaction',
    'Itemize a transaction into line items that add up to its amount (at least two; each with its own category). Re-splitting replaces the line items. Reports count the items, not the parent.',
    z.object({
      transaction_id: id,
      items: z.array(z.object({ amount: z.number().positive(), description: z.string().default(''), category_id: id.nullable().default(null), notes: z.string().nullable().default(null) })).min(2),
    }),
    async ({ transaction_id, items }) => {
      await splitTransaction(transaction_id, items.map((i) => ({ amount: i.amount, description: i.description, categoryId: i.category_id, notes: i.notes })));
      return { split: transaction_id, items: items.length };
    }),

  tool('edit', 'unsplit_transaction', 'Remove a transaction\'s line items and make it an ordinary, categorizable row again.',
    z.object({ transaction_id: id }),
    async ({ transaction_id }) => { await requireTransactions([transaction_id]); await unsplitTransaction(transaction_id); return { unsplit: transaction_id }; }),

];

// ── admin: accounts, uploads, adding and deleting transactions ─────────────────

const ADMIN_TOOLS: ScopedTool[] = [
  tool('admin', 'add_transaction',
    'Enter a transaction by hand (cash, or one missing from a bank export). amount is positive; is_credit true for money in.',
    z.object({ account_id: id, date, description: z.string().trim().min(1), amount: z.number().positive(), is_credit: z.boolean(), category_id: id.nullable().default(null), notes: z.string().nullable().default(null) }),
    async (a) => {
      await addTransaction({ accountId: a.account_id, date: a.date, description: a.description, amount: a.amount, isCredit: a.is_credit, categoryId: a.category_id, notes: a.notes });
      return { added: true };
    }),

  tool('admin', 'delete_transaction',
    'Delete one transaction (its tags too; a linked transfer leg goes back to ordinary). Re-uploading the bank file would import it again.',
    z.object({ id }),
    async ({ id: tid }) => {
      if (!(await deleteTransaction(tid))) throw new Error(`No transaction with id ${tid}`);
      revalidatePath('/transactions');
      return { deleted: tid };
    }),

  tool('admin', 'save_account',
    'Create (no id) or update (id) an account. type is e.g. checking, savings, credit_card.',
    z.object({ id: id.optional(), name: z.string().trim().min(1), type: z.string().trim().min(1), color: color.optional() }),
    async ({ id: aid, name, type, color: c }) => {
      if (aid) { await updateAccount(aid, formOf({ name, type, color: c })); return { updated: aid }; }
      const [created] = await db.insert(accounts).values({ name, type, color: c ?? null }).returning({ id: accounts.id });
      revalidatePath('/accounts');
      return { created: created.id };
    }),

  tool('admin', 'delete_account', 'Delete an account. Fails while it still has transactions.',
    z.object({ id }),
    async ({ id: aid }) => { await deleteAccount(aid, new FormData()); return { deleted: aid }; }),

  tool('admin', 'delete_upload', 'Delete a CSV upload and every transaction it imported. Returns how many transactions were removed.',
    z.object({ id }),
    async ({ id: uid }) => ({ deleted: uid, transactionsRemoved: await deleteUpload(uid) })),
];

export const WRITE_TOOLS: ScopedTool[] = [...READ_TOOLS, ...EDIT_TOOLS, ...ORGANIZE_TOOLS, ...ADMIN_TOOLS];

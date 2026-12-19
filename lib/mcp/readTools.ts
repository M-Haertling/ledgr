/**
 * Read tools that describe the data the way the app shows it, so agents don't have to rebuild the joins in SQL:
 * `transactions` (find and describe in one call: category, tags, notes, transfer partner, split line items and
 * linked activities), `activities` (the list, or one activity with its updates, transactions and budget) and
 * `transfer_candidates` (possible other legs of a transfer). Scope `read`: every caller gets them.
 */
import { z } from 'zod';
import { and, asc, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { db } from '@/lib/db';
import { activities, activityTransactions, activityUpdates, activityUpdateTransactions, transactions } from '@/lib/db/schema';
import { buildTransactionFilters } from '@/lib/api/transactionFilters';
import { mapTransaction } from '@/lib/api/transactions';
import { activityDateRange, mergeActivityTransactions } from '@/lib/api/activities';
import { findTransferPairs } from '@/lib/api/transferMatching';
import { findTransferCandidates } from '@/lib/actions/transactions';
import { parseDateOnly } from '@/lib/utils/date';
import { ACTIVITY_STATUSES } from '@/lib/utils/activityStatus';
import { schemaOf, type ScopedTool } from '@/lib/mcp/writeTools';
import { activityPath, appUrl, transactionsPath } from '@/lib/mcp/links';

const id = z.number().int().positive();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');
const day = (d: Date | string) => new Date(d).toISOString().slice(0, 10);
const round2 = (n: number) => Math.round(n * 100) / 100;

function readTool<S extends z.ZodType>(name: string, description: string, args: S, run: (a: z.infer<S>) => Promise<unknown>): ScopedTool {
  return {
    scope: 'read',
    name,
    description,
    inputSchema: schemaOf(args),
    run: async (raw) => JSON.stringify(await run(args.parse(raw))),
  };
}

export type TransactionActivityLink = { id: number; name: string; status: string; via: 'direct' | 'update'; updateId?: number };

/** The activities each transaction is linked to, directly or through an activity update. */
export async function loadTransactionActivities(txIds: number[]): Promise<Map<number, TransactionActivityLink[]>> {
  const out = new Map<number, TransactionActivityLink[]>();
  if (txIds.length === 0) return out;
  const add = (txId: number, link: TransactionActivityLink) => out.set(txId, [...(out.get(txId) ?? []), link]);
  const direct = await db
    .select({ txId: activityTransactions.transactionId, id: activities.id, name: activities.name, status: activities.status })
    .from(activityTransactions)
    .innerJoin(activities, eq(activities.id, activityTransactions.activityId))
    .where(inArray(activityTransactions.transactionId, txIds));
  for (const r of direct) add(r.txId, { id: r.id, name: r.name, status: r.status, via: 'direct' });
  const viaUpdate = await db
    .select({ txId: activityUpdateTransactions.transactionId, updateId: activityUpdates.id, id: activities.id, name: activities.name, status: activities.status })
    .from(activityUpdateTransactions)
    .innerJoin(activityUpdates, eq(activityUpdates.id, activityUpdateTransactions.updateId))
    .innerJoin(activities, eq(activities.id, activityUpdates.activityId))
    .where(inArray(activityUpdateTransactions.transactionId, txIds));
  for (const r of viaUpdate) add(r.txId, { id: r.id, name: r.name, status: r.status, via: 'update', updateId: r.updateId });
  return out;
}

/** Transaction ids linked to an activity either way (a subquery for WHERE id IN (...)). */
const activityTransactionIds = (activityId: number) => sql`(
  SELECT transaction_id FROM activity_transactions WHERE activity_id = ${activityId}
  UNION
  SELECT aut.transaction_id FROM activity_update_transactions aut
  JOIN activity_updates u ON u.id = aut.update_id WHERE u.activity_id = ${activityId}
)`;

const TransactionsArgs = z.object({
  ids: z.array(id).max(200).optional().describe('These transactions (line items included); the filters are ignored.'),
  search: z.string().optional().describe('Text in the description or notes; * is a wildcard.'),
  from: date.optional(),
  to: date.optional().describe('Inclusive.'),
  account_ids: z.array(id).optional(),
  category_ids: z.array(id).optional().describe('Split line items in these categories come through (with parentTransactionId set).'),
  tag_ids: z.array(id).optional(),
  uncategorized: z.boolean().optional().describe('Only rows that still need a category (not transfers).'),
  type: z.enum(['debit', 'credit', 'transfer']).optional(),
  activity_id: id.optional().describe('Only transactions linked to this activity (directly or through an update).'),
  limit: z.number().int().min(1).max(200).default(50),
});

const ActivitiesArgs = z.object({
  id: id.optional().describe('One activity in full: its updates, every linked transaction, spent vs budget. Omit for the list.'),
  status: z.enum(ACTIVITY_STATUSES).optional().describe('List only activities with this status.'),
});

export const READ_TOOLS_EXTRA: ScopedTool[] = [
  readTool('transactions',
    'Find transactions and describe them fully in one call: account, category, tags (and tags inherited from a split parent), notes, ' +
    'transfer partner, split line items, and linked activities (with how each is linked). Pass ids, or filters (newest first). ' +
    'Returns {total, returned, transactions}. amount is unsigned: isCredit true is money in.',
    TransactionsArgs,
    async (a) => {
      let where: SQL | undefined;
      if (a.ids?.length) {
        where = inArray(transactions.id, a.ids);
      } else {
        const from = a.from ? parseDateOnly(a.from) ?? undefined : undefined;
        const to = a.to ? parseDateOnly(a.to) ?? undefined : undefined;
        const filters = buildTransactionFilters({
          accountIds: a.account_ids, categoryIds: a.category_ids, tagIds: a.tag_ids, search: a.search,
          uncategorized: a.uncategorized, type: a.type, from, to, matchChildrenWhenFiltered: true,
        });
        if (a.activity_id) filters.push(sql`${transactions.id} IN ${activityTransactionIds(a.activity_id)}`);
        where = filters.length ? and(...filters) : undefined;
      }
      const [{ total }] = await db.select({ total: count() }).from(transactions).where(where);
      const rows = await db.query.transactions.findMany({
        where,
        orderBy: [desc(transactions.date), desc(transactions.id)],
        limit: a.limit,
        with: {
          account: true,
          category: true,
          transactionTags: { with: { tag: true } },
          splitParent: { with: { transactionTags: { with: { tag: true } } } },
          splitChildren: { with: { category: true }, orderBy: [asc(transactions.id)] },
          transferPair: { with: { account: true } },
        },
      });
      const links = await loadTransactionActivities(rows.map((r) => r.id));
      return {
        total: Number(total),
        returned: rows.length,
        url: rows.length ? appUrl(transactionsPath(rows.map((r) => r.id))) : undefined,
        transactions: rows.map((r) => {
          const { createdAt: _c, account, category, ...base } = mapTransaction(r);
          return {
            ...base,
            date: day(r.date),
            account: account && { id: account.id, name: account.name },
            category: category && { id: category.id, name: category.name },
            transferPair: r.transferPair
              ? { id: r.transferPair.id, account: r.transferPair.account.name, date: day(r.transferPair.date), description: r.transferPair.description }
              : null,
            lineItems: r.isSplit
              ? r.splitChildren.map((c) => ({ id: c.id, description: c.description, amount: c.amount, category: c.category && { id: c.category.id, name: c.category.name }, notes: c.notes }))
              : undefined,
            activities: links.get(r.id) ?? [],
            url: appUrl(transactionsPath([r.id])),
          };
        }),
      };
    }),

  readTool('activities',
    'Activities (projects, trips, events). Without id: every activity with status, type, budget, spent, remaining, start/finish dates and counts. ' +
    'With id: that activity in full: description, its updates newest first (date, content, status change, linked transaction ids), ' +
    'every linked transaction (deduplicated, with how it is linked) and spent vs budget. Spent nets refunds, as the app does.',
    ActivitiesArgs,
    async ({ id: activityId, status }) => {
      const all = await db.query.activities.findMany({
        where: activityId ? eq(activities.id, activityId) : status ? eq(activities.status, status) : undefined,
        orderBy: [desc(activities.createdAt)],
        with: {
          updates: {
            orderBy: [desc(activityUpdates.date), desc(activityUpdates.id)],
            with: { updateTransactions: { with: { transaction: { with: { account: true, category: true } } } } },
          },
          activityTransactions: { with: { transaction: { with: { account: true, category: true } } } },
        },
      });
      if (activityId && all.length === 0) throw new Error(`No activity with id ${activityId}`);
      const summarize = (a: (typeof all)[number]) => {
        const merged = mergeActivityTransactions(
          a.updates.flatMap((u) => u.updateTransactions.map((ut) => ut.transaction)),
          a.activityTransactions.map((at) => at.transaction),
        );
        const { startDate, endDate } = activityDateRange(a.updates);
        const budget = a.budget ? parseFloat(a.budget) : null;
        return {
          merged,
          summary: {
            id: a.id, name: a.name, status: a.status, type: a.type, budget,
            spent: round2(merged.totalCost),
            remaining: budget === null ? null : round2(budget - merged.totalCost),
            startDate: startDate && day(startDate), endDate: endDate && day(endDate),
            updates: a.updates.length, transactions: merged.transactions.length,
            url: appUrl(activityPath(a.id)),
          },
        };
      };
      if (!activityId) return all.map((a) => ({ ...summarize(a).summary, description: a.description }));
      const a = all[0];
      const { merged, summary } = summarize(a);
      return {
        ...summary,
        description: a.description,
        createdAt: day(a.createdAt),
        updateLog: a.updates.map((u) => ({
          id: u.id, date: day(u.date), content: u.content, newStatus: u.newStatus,
          transactionIds: u.updateTransactions.map((ut) => ut.transactionId),
        })),
        linkedTransactions: merged.transactions.map(({ transaction: t, direct }) => ({
          id: t.id, date: day(t.date), description: t.description, amount: t.amount, isCredit: t.isCredit,
          account: t.account.name, category: t.category?.name ?? null, via: direct ? 'direct' : 'update',
        })),
      };
    }),

  readTool('transfer_candidates',
    'Find the other leg of transfers (card payments, moves between accounts): same amount, opposite direction, a different account, within a few days. ' +
    'With transaction_id: possible partners for that one, closest date first. Without: likely pairs across all unlinked transactions ' +
    '(pairs: one clear match each; ambiguous: several candidates; unpaired: marked as transfers with no partner found, often because ' +
    'the other account is not imported). Link reviewed pairs with mark_transfer.',
    z.object({ transaction_id: id.optional(), limit: z.number().int().min(1).max(200).default(50) }),
    async ({ transaction_id, limit }) => {
      const leg = (r: { id: number; date: Date; description: string; amount: string; isCredit: boolean; accountName?: string; account?: { name: string } }) =>
        ({ id: r.id, date: day(r.date), description: r.description, amount: r.amount, isCredit: r.isCredit, account: r.accountName ?? r.account?.name });
      if (transaction_id) {
        const { source, candidates } = await findTransferCandidates(transaction_id);
        if (!source) throw new Error(`No transaction with id ${transaction_id}`);
        return { source: leg(source), candidates: candidates.slice(0, limit).map((c) => ({ ...leg(c), daysApart: c.daysApart })) };
      }
      const report = await findTransferPairs();
      return {
        counts: { pairs: report.pairs.length, ambiguous: report.ambiguous.length, unpaired: report.unpaired.length },
        pairs: report.pairs.slice(0, limit).map((p) => ({ out: leg(p.out), in: leg(p.in), daysApart: p.daysApart, url: appUrl(transactionsPath([p.out.id, p.in.id])) })),
        ambiguous: report.ambiguous.slice(0, limit).map((x) => ({ ...leg(x.row), candidates: x.candidates })),
        unpaired: report.unpaired.slice(0, limit).map(leg),
      };
    }),
];

/**
 * The tools the accounting app offers agents over MCP (`app/api/mcp/route.ts`). Everyone gets the read tools: the
 * guide, one SQL query through the read-only login, and spending by the app's own definition so totals match Reports.
 * Callers with an `edit` or `admin` token (lib/mcp/auth.ts) also get the tools in `writeTools.ts`; `toolsFor` picks
 * a caller's tools and logs every change to `mcp_changes`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { getGroupSpending, getMonthlyGroupSpending } from '@/lib/api/spending';
import { splitSpending } from '@/lib/utils/spending';
import { parseDateOnly } from '@/lib/utils/date';
import { runReadOnly, MAX_ROWS, STATEMENT_TIMEOUT_MS } from '@/lib/mcp/readOnlySql';
import { db } from '@/lib/db';
import { mcpChanges } from '@/lib/db/schema';
import { scopeAllows, type McpCaller } from '@/lib/mcp/auth';
import { WRITE_TOOLS, schemaOf, type ScopedTool } from '@/lib/mcp/writeTools';
import { READ_TOOLS_EXTRA } from '@/lib/mcp/readTools';
import { withLink } from '@/lib/mcp/links';
import type { McpServerInfo, McpTool } from '@/lib/mcp/protocol';

const BASE_INSTRUCTIONS =
  "Michael's accounting app: bank and card transactions imported from CSV, categorized, with budgets for activities. " +
  'Use `transactions` to find and describe transactions, `activities` for projects and trips, and `spending` for totals ' +
  '(they match the app). For anything else, call `guide` once before writing SQL with `query`. ' +
  'Results carry `url` links into the app (when it has a public address): give them to Michael as links.';

/** Server info for a caller: what they may do is part of the instructions. */
export function serverInfoFor(caller: McpCaller): McpServerInfo {
  const scope = {
    read: ' Read-only for you.',
    edit: ' You may also change data: categories, tags, notes, transfers, activities and their updates, rules, splits. ' +
      'Not accounts, uploads, or adding and deleting transactions. Look things up with `transactions` and `activities` first, ' +
      'preview rules before saving them, and say what you changed, with the `url` the result gives when there is one. Every change is logged with your name.',
    admin: ' You have full access, accounts, uploads and adding or deleting transactions included. ' +
      'Look things up with `transactions` and `activities` first, preview rules before saving them, and say what you changed, with the `url` the result gives when there is one. Every change is logged with your name.',
  }[caller.scope];
  return { name: 'accounting', version: '1.1.0', instructions: BASE_INSTRUCTIONS + scope };
}

/** For the read-only default caller (tests, docs). */
export const SERVER_INFO: McpServerInfo = serverInfoFor({ name: 'anonymous', scope: 'read' });

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The guide file, then the live columns and each account's import status. */
export async function buildGuide(): Promise<string> {
  const doc = await fs.readFile(path.join(process.cwd(), 'docs', 'data.md'), 'utf8').catch(() => '(docs/data.md is missing)');
  const cols = await runReadOnly(
    `SELECT table_name, string_agg(column_name || ' ' || data_type, ', ' ORDER BY ordinal_position) AS columns
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name NOT LIKE '\\_\\_%'
     GROUP BY table_name ORDER BY table_name`,
  );
  const accounts = await runReadOnly(
    `SELECT a.id, a.name, a.type,
            (SELECT max(u.file_max_date)::date FROM uploads u WHERE u.account_id = a.id) AS data_through,
            (SELECT max(t.date)::date FROM transactions t WHERE t.account_id = a.id) AS newest_transaction,
            (SELECT count(*) FROM transactions t WHERE t.account_id = a.id) AS transactions
     FROM accounts a ORDER BY a.name`,
  );
  const fmt = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v == null ? '—' : String(v));
  return [
    doc.trim(),
    '## Live schema (public tables)',
    ...cols.rows.map((r) => `- ${r.table_name}(${r.columns})`),
    '## Accounts and how current they are',
    ...accounts.rows.map(
      (r) => `- ${r.id} ${r.name} (${r.type}): data through ${fmt(r.data_through)}, newest transaction ${fmt(r.newest_transaction)}, ${r.transactions} transactions`,
    ),
  ].join('\n\n');
}

const QueryArgs = z.object({
  sql: z.string().describe('One read-only PostgreSQL statement (SELECT or WITH ... SELECT).'),
});

const SpendingArgs = z.object({
  from: z.string().describe('First day, YYYY-MM-DD.'),
  to: z.string().describe('Last day, YYYY-MM-DD (inclusive).'),
  by: z.enum(['group', 'category']).default('group').describe('Roll categories into their group (as Reports does by default) or keep each category.'),
  monthly: z.boolean().default(false).describe('One row per month and group instead of totals for the period.'),
  account_ids: z.array(z.number().int()).optional().describe('Only these accounts (ids from the guide).'),
});

const READ_TOOLS: ScopedTool[] = [
  {
    scope: 'read',
    name: 'guide',
    description: 'How the accounting data works: what the tables mean, the spending rule, example queries, the live column list, and how current each account is. Call once before writing SQL.',
    inputSchema: schemaOf(z.object({})),
    run: buildGuide,
  },
  {
    scope: 'read',
    name: 'query',
    description: `Run one read-only SQL query (PostgreSQL) on the accounting database. Read the guide first. At most ${MAX_ROWS} rows; ${STATEMENT_TIMEOUT_MS / 1000} s limit. Returns JSON {columns, rows, rowCount, truncated}.`,
    inputSchema: schemaOf(QueryArgs),
    run: async (args) => {
      const { sql } = QueryArgs.parse(args);
      return JSON.stringify(await runReadOnly(sql));
    },
  },
  {
    scope: 'read',
    name: 'spending',
    description: 'Spending and income & credits for a period by the app\'s own definition (transfers and split parents left out, refunds net against their category), the same numbers as Reports. Totals per group or category, or per month.',
    inputSchema: schemaOf(SpendingArgs),
    run: async (args) => {
      const a = SpendingArgs.parse(args);
      const from = parseDateOnly(a.from);
      const toDay = parseDateOnly(a.to);
      if (!from || !toDay) throw new Error('from and to must be dates (YYYY-MM-DD)');
      const filters = {
        from,
        to: new Date(toDay.getTime() + 86_400_000 - 1),
        groupBy: a.by === 'group' ? ('parent' as const) : ('category' as const),
        accountIds: a.account_ids,
      };
      if (a.monthly) {
        const rows = await getMonthlyGroupSpending(filters);
        return JSON.stringify(rows.map((r) => ({ month: r.month, name: r.name, net: round2(r.total) })));
      }
      const split = splitSpending(await getGroupSpending(filters));
      return JSON.stringify({
        from: a.from,
        to: a.to,
        totalSpending: round2(split.totalSpending),
        totalCredits: round2(split.totalCredits),
        net: round2(split.totalSpending - split.totalCredits),
        spending: split.spendingRows.map((r) => ({ name: r.name, total: round2(r.total) })),
        credits: split.creditRows.map((r) => ({ name: r.name, total: round2(-r.total) })),
      });
    },
  },
];

/** Every tool, each with the scope it needs. */
export const ALL_TOOLS: ScopedTool[] = [...READ_TOOLS, ...READ_TOOLS_EXTRA, ...WRITE_TOOLS];

/** The read-only tools (what a caller without a token gets). */
export const TOOLS: McpTool[] = toolsFor({ name: 'anonymous', scope: 'read' }, false);

const MAX_LOGGED_RESULT = 20_000;

/** Records one change; a failure to log never hides the change's own result. */
async function logChange(caller: McpCaller, tool: string, args: Record<string, unknown>, ok: boolean, result: string) {
  try {
    await db.insert(mcpChanges).values({ caller: caller.name, tool, args, ok, result: result.slice(0, MAX_LOGGED_RESULT) });
  } catch (e) {
    console.error('mcp_changes: could not log', tool, 'by', caller.name, e);
  }
}

/** The tools this caller's scope allows; those that change data are logged to mcp_changes. */
export function toolsFor(caller: McpCaller, log = true): McpTool[] {
  return ALL_TOOLS.filter((t) => scopeAllows(caller.scope, t.scope)).map(({ name, description, inputSchema, run, writes }) => ({
    name,
    description,
    inputSchema,
    run: !writes || !log ? run : async (args) => {
      try {
        const result = withLink(name, args, await run(args));
        await logChange(caller, name, args, true, result);
        return result;
      } catch (e) {
        await logChange(caller, name, args, false, e instanceof Error ? e.message : String(e));
        throw e;
      }
    },
  }));
}

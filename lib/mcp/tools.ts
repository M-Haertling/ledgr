/**
 * The tools the accounting app offers agents over MCP (`app/api/mcp/route.ts`). Read-only: the guide, one SQL
 * query through the read-only login, and spending by the app's own definition so totals match Reports.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { getGroupSpending, getMonthlyGroupSpending } from '@/lib/api/spending';
import { splitSpending } from '@/lib/utils/spending';
import { parseDateOnly } from '@/lib/utils/date';
import { runReadOnly, MAX_ROWS, STATEMENT_TIMEOUT_MS } from '@/lib/mcp/readOnlySql';
import type { McpServerInfo, McpTool } from '@/lib/mcp/protocol';

export const SERVER_INFO: McpServerInfo = {
  name: 'accounting',
  version: '1.0.0',
  instructions:
    "Michael's accounting app: bank and card transactions imported from CSV, categorized, with budgets for activities. " +
    'Read-only. Call `guide` once before writing SQL: it explains the tables, the spending rule and how current each account is. ' +
    'Use `spending` for totals so they match the app.',
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Plain JSON Schema (draft 2020-12) for a zod object, without the `$schema` key some clients don't want. */
function schemaOf(s: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(s) as Record<string, unknown>;
  return rest;
}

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

export const TOOLS: McpTool[] = [
  {
    name: 'guide',
    description: 'How the accounting data works: what the tables mean, the spending rule, example queries, the live column list, and how current each account is. Call once before writing SQL.',
    inputSchema: schemaOf(z.object({})),
    run: buildGuide,
  },
  {
    name: 'query',
    description: `Run one read-only SQL query (PostgreSQL) on the accounting database. Read the guide first. At most ${MAX_ROWS} rows; ${STATEMENT_TIMEOUT_MS / 1000} s limit. Returns JSON {columns, rows, rowCount, truncated}.`,
    inputSchema: schemaOf(QueryArgs),
    run: async (args) => {
      const { sql } = QueryArgs.parse(args);
      return JSON.stringify(await runReadOnly(sql));
    },
  },
  {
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

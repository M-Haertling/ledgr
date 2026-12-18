/**
 * One read-only SQL statement for agents. `checkReadOnlySql` is pure (and only a first line of defence);
 * the real guarantee is the database role in MCP_DATABASE_URL (`house_agent`: SELECT only, sessions read-only)
 * plus a READ ONLY transaction that is always rolled back.
 */
import { Pool } from 'pg';

export const MAX_ROWS = 500;
export const STATEMENT_TIMEOUT_MS = 15_000;

/** Strips comments and quoted text, then requires a single SELECT / WITH / VALUES / TABLE / EXPLAIN statement. */
export function checkReadOnlySql(sql: string): string | null {
  const bare = sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""')
    .trim()
    .replace(/;\s*$/, '');
  if (!bare) return 'Empty query';
  if (bare.includes(';')) return 'Only one statement per query';
  if (!/^(select|with|values|table|explain)\b/i.test(bare)) return 'Only SELECT (or WITH ... SELECT) queries are allowed';
  return null;
}

let pool: Pool | null = null;
function getPool(): Pool {
  const url = process.env.MCP_DATABASE_URL;
  if (!url) throw new Error('The read-only database login is not configured (MCP_DATABASE_URL).');
  pool ??= new Pool({ connectionString: url, max: 3 });
  return pool;
}

export type QueryResult = { columns: string[]; rows: Record<string, unknown>[]; rowCount: number; truncated: boolean };

export async function runReadOnly(sql: string, params: unknown[] = []): Promise<QueryResult> {
  const problem = checkReadOnlySql(sql);
  if (problem) throw new Error(problem);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN READ ONLY');
    await client.query(`SET LOCAL statement_timeout = ${STATEMENT_TIMEOUT_MS}`);
    // Parameterized (extended protocol): Postgres refuses more than one statement here as well.
    const res = await client.query({ text: sql, values: params });
    const rows = (res.rows ?? []) as Record<string, unknown>[];
    return {
      columns: (res.fields ?? []).map((f) => f.name),
      rows: rows.slice(0, MAX_ROWS),
      rowCount: rows.length,
      truncated: rows.length > MAX_ROWS,
    };
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    client.release();
  }
}

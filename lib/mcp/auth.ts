/**
 * Who is calling the MCP endpoint and what they may do. Pure and runtime-agnostic (used by `proxy.ts` and the route).
 *
 * Each agent gets its own token in `MCP_TOKENS`, comma-separated `name:scope:token` entries, e.g.
 * `house-chat:edit:abc…,remote-agent:admin:def…`, and sends `Authorization: Bearer <token>`.
 * Scopes nest: `read` (guide, query, spending) < `edit` (everyday changes to transactions) < `admin` (everything).
 * A caller without a token (the app's Basic auth login, or no auth at all) gets `read`, as before tokens existed.
 */
import { basicAuthFromEnv, constantTimeEqual, isAuthorized } from '@/lib/utils/basicAuth';

export const MCP_SCOPES = ['read', 'edit', 'admin'] as const;
export type McpScope = (typeof MCP_SCOPES)[number];

export type McpCaller = { name: string; scope: McpScope };
type TokenEntry = McpCaller & { token: string };

const isScope = (s: string): s is McpScope => (MCP_SCOPES as readonly string[]).includes(s);

/** True when a caller with `have` may use a tool that needs `need`. */
export function scopeAllows(have: McpScope, need: McpScope): boolean {
  return MCP_SCOPES.indexOf(have) >= MCP_SCOPES.indexOf(need);
}

/** Parses `MCP_TOKENS`. Malformed entries (unknown scope, empty name or token) are skipped with a warning. */
export function mcpTokensFromEnv(env: Record<string, string | undefined>): TokenEntry[] {
  const out: TokenEntry[] = [];
  for (const raw of (env.MCP_TOKENS ?? '').split(',')) {
    const entry = raw.trim();
    if (!entry) continue;
    const first = entry.indexOf(':');
    const second = entry.indexOf(':', first + 1);
    const name = first > 0 ? entry.slice(0, first).trim() : '';
    const scope = second > first ? entry.slice(first + 1, second).trim() : '';
    const token = second > first ? entry.slice(second + 1).trim() : '';
    if (!name || !token || !isScope(scope)) {
      console.warn(`MCP_TOKENS: skipping a malformed entry${name ? ` for ${name}` : ''} (expected name:read|edit|admin:token)`);
      continue;
    }
    out.push({ name, scope, token });
  }
  return out;
}

/** The bearer token in an Authorization header, or null. */
export function bearerToken(header: string | null | undefined): string | null {
  const m = header ? /^Bearer\s+(\S+)\s*$/i.exec(header) : null;
  return m ? m[1] : null;
}

/** The caller whose token this is, or null. Compares every entry so timing doesn't reveal which one matched. */
export function callerForToken(token: string, entries: TokenEntry[]): McpCaller | null {
  let found: McpCaller | null = null;
  for (const e of entries) {
    if (constantTimeEqual(token, e.token) && !found) found = { name: e.name, scope: e.scope };
  }
  return found;
}

/**
 * Resolves the caller of a request to `/api/mcp`, or null to refuse it (401).
 * A bearer token must match an `MCP_TOKENS` entry. Without one, the app's Basic auth applies and gives `read`.
 */
export function resolveMcpCaller(header: string | null | undefined, env: Record<string, string | undefined>): McpCaller | null {
  const token = bearerToken(header);
  if (token) return callerForToken(token, mcpTokensFromEnv(env));
  const basic = basicAuthFromEnv(env);
  if (!basic) return { name: 'anonymous', scope: 'read' };
  return isAuthorized(header, basic) ? { name: 'basic-auth', scope: 'read' } : null;
}

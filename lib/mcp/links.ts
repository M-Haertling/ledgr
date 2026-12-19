/**
 * Links into the app for MCP results, so an agent can hand Michael a link to what it found or changed. Built on
 * `APP_URL`, the address the app is opened at from his devices (e.g. http://192.168.4.20:3521); unset = no links,
 * because the address the agent reaches the app at (127.0.0.1, host.docker.internal) doesn't work on a phone.
 */

type Json = Record<string, unknown>;

export function appUrl(path: string, env: Record<string, string | undefined> = process.env): string | undefined {
  const base = env.APP_URL?.trim().replace(/\/+$/, '');
  return base ? base + path : undefined;
}

/** The Transactions page showing exactly these transactions (its `ids` filter). */
export const transactionsPath = (ids: number[]) => (ids.length ? `/transactions?ids=${[...new Set(ids)].slice(0, 200).join(',')}` : '/transactions');
export const activityPath = (id: number) => `/activities/${id}`;

const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
const nums = (v: unknown) => (Array.isArray(v) ? v.flat().filter((x): x is number => typeof x === 'number') : []);

/** For each write tool: the app page that shows what it changed, from its arguments and result. */
const WRITE_LINKS: Record<string, (args: Json, result: Json) => string | undefined> = {
  set_category: (a, r) => transactionsPath(Array.isArray(r.changed) && r.changed.length ? (r.changed as { id: number }[]).map((c) => c.id) : nums(a.transaction_ids)),
  restore_categories: (a) => transactionsPath(Array.isArray(a.previous) ? (a.previous as { id: number }[]).map((p) => p.id) : []),
  tag_transactions: (a) => transactionsPath(nums(a.transaction_ids)),
  set_notes: (a) => transactionsPath(nums([a.transaction_id])),
  link_activity: (a) => (num(a.activity_id) ? activityPath(a.activity_id as number) : undefined),
  mark_transfer: (a) => transactionsPath(nums(a.pairs ?? a.transaction_ids)),
  unmark_transfer: (a) => transactionsPath(nums([a.transaction_id])),
  save_activity: (a, r) => { const id = num(r.created) ?? num(a.id); return id ? activityPath(id) : '/activities'; },
  delete_activity: () => '/activities',
  add_activity_update: (a) => activityPath(a.activity_id as number),
  delete_activity_update: () => '/activities',
  save_rule: () => '/automation',
  delete_rule: () => '/automation',
  apply_rules: () => '/automation',
  save_category: () => '/categories',
  delete_category: () => '/categories',
  save_tag: () => '/tags',
  delete_tag: () => '/tags',
  link_tag_category: () => '/tags',
  split_transaction: (a) => transactionsPath(nums([a.transaction_id])),
  unsplit_transaction: (a) => transactionsPath(nums([a.transaction_id])),
  add_transaction: () => '/transactions',
  save_account: () => '/accounts',
  delete_account: () => '/accounts',
  delete_upload: () => '/transactions/upload',
};

/** Adds `url` to a write tool's JSON result when there is a page for it and APP_URL is set. */
export function withLink(tool: string, args: Json, resultText: string, env: Record<string, string | undefined> = process.env): string {
  const linkFor = WRITE_LINKS[tool];
  if (!linkFor) return resultText;
  let result: unknown;
  try { result = JSON.parse(resultText); } catch { return resultText; }
  if (!result || typeof result !== 'object' || Array.isArray(result)) return resultText;
  const path = linkFor(args, result as Json);
  const url = path && appUrl(path, env);
  return url ? JSON.stringify({ ...(result as Json), url }) : resultText;
}

// Pure HTTP Basic auth check used by `proxy.ts`. Runtime-agnostic (no Node
// `Buffer`/`crypto`), so it works whichever runtime the proxy runs on.

export interface BasicAuthCredentials {
  user: string;
  password: string;
}

/** Credentials from the environment, or null when auth is off (either var unset/empty). */
export function basicAuthFromEnv(env: Record<string, string | undefined>): BasicAuthCredentials | null {
  const user = env.BASIC_AUTH_USER;
  const password = env.BASIC_AUTH_PASSWORD;
  if (!user || !password) return null;
  return { user, password };
}

/** Decodes an `Authorization: Basic …` header into user/password, or null if malformed. */
export function parseBasicAuthHeader(header: string | null | undefined): BasicAuthCredentials | null {
  if (!header) return null;
  const match = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header);
  if (!match) return null;
  let decoded: string;
  try {
    const bytes = Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0));
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
  const sep = decoded.indexOf(':');
  if (sep < 0) return null;
  // The user part can't contain ':' (RFC 7617); the password may.
  return { user: decoded.slice(0, sep), password: decoded.slice(sep + 1) };
}

/** Compares strings in time independent of where they first differ. */
export function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** True when the header carries exactly the expected credentials. */
export function isAuthorized(header: string | null | undefined, expected: BasicAuthCredentials): boolean {
  const given = parseBasicAuthHeader(header);
  if (!given) return false;
  // Evaluate both so a wrong user takes as long as a wrong password.
  const userOk = constantTimeEqual(given.user, expected.user);
  const passOk = constantTimeEqual(given.password, expected.password);
  return userOk && passOk;
}

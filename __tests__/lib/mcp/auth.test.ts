import { describe, it, expect, vi } from 'vitest';
import { bearerToken, callerForToken, mcpTokensFromEnv, resolveMcpCaller, scopeAllows } from '@/lib/mcp/auth';

const basic = (user: string, pass: string) => `Basic ${btoa(`${user}:${pass}`)}`;
const env = {
  MCP_TOKENS: 'house-chat:edit:tok-edit, remote-agent:admin:tok:with:colons ,bad:root:x,:read:y,noscope',
  BASIC_AUTH_USER: 'me',
  BASIC_AUTH_PASSWORD: 'pw',
};

describe('mcp auth', () => {
  it('nests scopes read < edit < admin', () => {
    expect(scopeAllows('admin', 'edit')).toBe(true);
    expect(scopeAllows('edit', 'edit')).toBe(true);
    expect(scopeAllows('edit', 'admin')).toBe(false);
    expect(scopeAllows('read', 'edit')).toBe(false);
  });

  it('parses MCP_TOKENS, keeps colons in tokens and skips malformed entries', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(mcpTokensFromEnv(env)).toEqual([
      { name: 'house-chat', scope: 'edit', token: 'tok-edit' },
      { name: 'remote-agent', scope: 'admin', token: 'tok:with:colons' },
    ]);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(mcpTokensFromEnv({})).toEqual([]);
    warn.mockRestore();
  });

  it('reads bearer tokens only', () => {
    expect(bearerToken('Bearer abc')).toBe('abc');
    expect(bearerToken('bearer abc ')).toBe('abc');
    expect(bearerToken(basic('me', 'pw'))).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });

  it('matches a token to its caller', () => {
    const entries = [{ name: 'a', scope: 'edit' as const, token: 'x' }, { name: 'b', scope: 'admin' as const, token: 'y' }];
    expect(callerForToken('y', entries)).toEqual({ name: 'b', scope: 'admin' });
    expect(callerForToken('z', entries)).toBeNull();
  });

  it('resolves callers: token scope, Basic login as read, refuses the rest', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveMcpCaller('Bearer tok-edit', env)).toEqual({ name: 'house-chat', scope: 'edit' });
    expect(resolveMcpCaller('Bearer tok:with:colons', env)).toEqual({ name: 'remote-agent', scope: 'admin' });
    expect(resolveMcpCaller('Bearer wrong', env)).toBeNull();
    expect(resolveMcpCaller(basic('me', 'pw'), env)).toEqual({ name: 'basic-auth', scope: 'read' });
    expect(resolveMcpCaller(basic('me', 'nope'), env)).toBeNull();
    expect(resolveMcpCaller(null, env)).toBeNull();
    // Auth off (no Basic login set): read-only for anyone, a bad token is still refused.
    expect(resolveMcpCaller(null, { MCP_TOKENS: 'a:admin:t' })).toEqual({ name: 'anonymous', scope: 'read' });
    expect(resolveMcpCaller('Bearer nope', { MCP_TOKENS: 'a:admin:t' })).toBeNull();
  });
});

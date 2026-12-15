import { describe, it, expect } from 'vitest';
import {
  basicAuthFromEnv,
  constantTimeEqual,
  isAuthorized,
  parseBasicAuthHeader,
} from '@/lib/utils/basicAuth';

const header = (s: string) =>
  'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(s)));

describe('basicAuthFromEnv', () => {
  it('is off unless both user and password are set', () => {
    expect(basicAuthFromEnv({})).toBeNull();
    expect(basicAuthFromEnv({ BASIC_AUTH_USER: 'me' })).toBeNull();
    expect(basicAuthFromEnv({ BASIC_AUTH_USER: 'me', BASIC_AUTH_PASSWORD: '' })).toBeNull();
    expect(basicAuthFromEnv({ BASIC_AUTH_USER: 'me', BASIC_AUTH_PASSWORD: 'pw' })).toEqual({
      user: 'me',
      password: 'pw',
    });
  });
});

describe('parseBasicAuthHeader', () => {
  it('decodes user and password, keeping colons in the password', () => {
    expect(parseBasicAuthHeader(header('me:a:b'))).toEqual({ user: 'me', password: 'a:b' });
  });

  it('decodes UTF-8 credentials', () => {
    expect(parseBasicAuthHeader(header('jöe:pässwörd'))).toEqual({ user: 'jöe', password: 'pässwörd' });
  });

  it('accepts any casing of the scheme', () => {
    expect(parseBasicAuthHeader('basic ' + btoa('me:pw'))).toEqual({ user: 'me', password: 'pw' });
  });

  it('rejects missing, non-Basic, malformed and colon-less headers', () => {
    expect(parseBasicAuthHeader(null)).toBeNull();
    expect(parseBasicAuthHeader('')).toBeNull();
    expect(parseBasicAuthHeader('Bearer abc')).toBeNull();
    expect(parseBasicAuthHeader('Basic !!!')).toBeNull();
    expect(parseBasicAuthHeader('Basic ' + btoa('nocolon'))).toBeNull();
  });
});

describe('constantTimeEqual', () => {
  it('compares exactly', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
    expect(constantTimeEqual('', '')).toBe(true);
  });
});

describe('isAuthorized', () => {
  const expected = { user: 'me', password: 'secret' };

  it('accepts the right credentials', () => {
    expect(isAuthorized(header('me:secret'), expected)).toBe(true);
  });

  it('rejects a wrong user, wrong password or no header', () => {
    expect(isAuthorized(header('you:secret'), expected)).toBe(false);
    expect(isAuthorized(header('me:wrong'), expected)).toBe(false);
    expect(isAuthorized(header('me:secretx'), expected)).toBe(false);
    expect(isAuthorized(null, expected)).toBe(false);
  });
});

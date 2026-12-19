import { describe, it, expect } from 'vitest';
import { appUrl, transactionsPath, withLink } from '@/lib/mcp/links';

const env = { APP_URL: 'http://192.168.1.5:3521/' };

describe('mcp links', () => {
  it('builds links only when APP_URL is set', () => {
    expect(appUrl('/activities/3', env)).toBe('http://192.168.1.5:3521/activities/3');
    expect(appUrl('/activities/3', {})).toBeUndefined();
  });

  it('links transactions by id, deduplicated', () => {
    expect(transactionsPath([3, 4, 3])).toBe('/transactions?ids=3,4');
    expect(transactionsPath([])).toBe('/transactions');
  });

  it('adds a url to write results', () => {
    const r = JSON.parse(withLink('set_category', { transaction_ids: [1, 2] }, JSON.stringify({ changed: [{ id: 2, categoryId: null }], skipped: 1 }), env));
    expect(r.url).toBe('http://192.168.1.5:3521/transactions?ids=2');
    expect(JSON.parse(withLink('save_activity', { name: 'Trip' }, '{"created":9}', env)).url).toBe('http://192.168.1.5:3521/activities/9');
    expect(JSON.parse(withLink('mark_transfer', { pairs: [[7, 8]] }, '{"linked":[[7,8]],"notLinked":[]}', env)).url).toContain('ids=7,8');
  });

  it('leaves results alone without APP_URL, for unknown tools and for non-JSON', () => {
    expect(withLink('set_notes', { transaction_id: 1 }, '{"a":1}', {})).toBe('{"a":1}');
    expect(withLink('query', {}, '{"a":1}', env)).toBe('{"a":1}');
    expect(withLink('set_notes', { transaction_id: 1 }, 'plain text', env)).toBe('plain text');
  });
});

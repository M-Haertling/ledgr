import { describe, it, expect } from 'vitest';
import { checkReadOnlySql } from '@/lib/mcp/readOnlySql';

describe('checkReadOnlySql', () => {
  it('allows one SELECT or WITH, with or without a trailing semicolon', () => {
    expect(checkReadOnlySql('SELECT 1')).toBeNull();
    expect(checkReadOnlySql('  with x as (select 1) select * from x;  ')).toBeNull();
    expect(checkReadOnlySql("-- note\nSELECT ';' AS semi, \"a;b\" FROM t /* ; */")).toBeNull();
  });

  it('refuses writes, more than one statement and empty input', () => {
    expect(checkReadOnlySql('DELETE FROM transactions')).toMatch(/Only SELECT/);
    expect(checkReadOnlySql('SELECT 1; DROP TABLE accounts')).toMatch(/one statement/);
    expect(checkReadOnlySql('  -- nothing  ')).toBe('Empty query');
  });
});

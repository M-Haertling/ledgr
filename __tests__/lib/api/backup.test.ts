import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: { query: {} } }));

import { tableExports } from '@/lib/api/backup';
import { BACKUP_TABLE_KEYS } from '@/lib/utils/backupTables';

describe('backup table lists', () => {
  it('exports exactly the tables the Backup page lists, in restore order', () => {
    expect(tableExports.map((t) => t.key)).toEqual([...BACKUP_TABLE_KEYS]);
  });
});

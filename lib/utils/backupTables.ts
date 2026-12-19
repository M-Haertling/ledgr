/**
 * Every table the Backup page exports and restores, **in restore (dependency)
 * order**. Client-safe; the one list behind the Backup page's selects, the bulk
 * restore order, and the restore-order hint. `lib/api/backup.ts#tableExports`
 * must list the same keys in the same order (enforced by its test). `key` is
 * the CSV filename stem (`${key}.csv`) and the restore route's table switch.
 *
 * When a table is added to the schema, add it here, to `tableExports`, to the
 * restore route, and to the Admin page's quick-select list.
 */
export const BACKUP_TABLES = [
  { key: 'accounts', label: 'Accounts', description: 'Account names and types' },
  { key: 'uploads', label: 'Uploads', description: 'CSV upload history (restore before Transactions)' },
  { key: 'categories', label: 'Categories', description: 'Category names and colors' },
  { key: 'tags', label: 'Tags', description: 'Tag definitions' },
  { key: 'category_tags', label: 'Category Tags', description: 'Tags auto-applied per category' },
  { key: 'transactions', label: 'Transactions', description: 'All transactions (largest file)' },
  { key: 'transaction_tags', label: 'Transaction Tags', description: 'Tag assignments per transaction' },
  { key: 'rules', label: 'Rules', description: 'Automation rules with tag associations' },
  { key: 'mappings', label: 'Mappings', description: 'CSV upload column mapping templates' },
  { key: 'activities', label: 'Activities', description: 'Activity records (vacations, home projects, events, etc.)' },
  { key: 'activity_updates', label: 'Activity Updates', description: 'Updates and notes per activity' },
  { key: 'activity_update_transactions', label: 'Activity Update Transactions', description: 'Transaction links per activity update' },
  { key: 'activity_transactions', label: 'Activity Transactions', description: 'Transactions linked directly to an activity' },
  { key: 'mcp_changes', label: 'Agent Changes', description: 'Log of changes agents made through the MCP endpoint' },
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];
export const BACKUP_TABLE_KEYS: readonly string[] = BACKUP_TABLES.map((t) => t.key);

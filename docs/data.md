# The accounting data, for agents

What the tables mean and how to count money the way the app does. The MCP endpoint (`/api/mcp`) serves this file
from its `guide` tool, followed by the live column list and each account's import status, so the columns here are
only the ones that need explaining. **Keep this file current:** when a table, column or spending rule changes,
update it in the same change (see `CLAUDE.md`).

## Money

- `transactions.amount` is always positive. `is_credit` says the direction: true = money in (income, refunds,
  payments to a card), false = money out.
- `type` is `debit`, `credit` or `transfer`. A transfer moves money between two of Michael's own accounts (a card
  payment, savings); `transfer_pair_id` links the two legs. **Transfers are never spending or income.**
- **Splits:** a split transaction keeps its row with `is_split = true` and its category cleared; its line items are
  rows with `parent_transaction_id` set, each with its own amount and category, summing to the parent. Count the line
  items, never the parent (`is_split = false` does that), or you count it twice.
- **Spending, the app's one definition** (`lib/api/spending.ts`, used by Reports and the Dashboard):
  rows with `type <> 'transfer' AND is_split = false` in the period; net per group =
  `SUM(CASE WHEN is_credit THEN -amount ELSE amount END)`. A group with a positive net is spending, a negative net is
  income & credits. So a refund in Groceries lowers Groceries. The `spending` tool runs exactly this; prefer it
  for totals so numbers match the app.
- `amount` is `numeric`; cast or round for display. Money shows as `$1,234.50`.

## Dates

- `transactions.date` is a calendar day stored as a timestamp at **UTC midnight**. Compare with dates, e.g.
  `date >= '2026-11-01' AND date < '2026-12-01'`; don't convert time zones.
- An account's data is only as current as its newest import: `uploads.file_max_date` (the last day in the bank file)
  per account. Say so when an answer depends on an account that hasn't been imported lately. The guide lists them.

## Categories and tags

- `categories.parent_id` points to its group (a category with no parent can be a group or stand alone). Reports
  "by group" roll a category into its parent: `COALESCE(parent.name, category.name)`.
- `category_id IS NULL` = uncategorized.
- Tags are free labels (`transaction_tags`). A category can carry tags (`category_tags`) that are added to its
  transactions automatically; split line items inherit their parent's tags for filtering.

## Activities

- `activities`: projects, trips, events with an optional `budget` and `type`; `status` is To do, Planning, Started
  or Finished (kept in step with the newest `activity_updates.new_status`).
- Transactions link to an activity directly (`activity_transactions`) or through one of its updates
  (`activity_update_transactions`). An activity's cost is the **union of both, without duplicates**, credits netting
  out: `SUM(CASE WHEN is_credit THEN -amount ELSE amount END)`.

## Rules and imports

- `categorization_rules`: `pattern` matched against descriptions (`*` wildcard), optional `account_id` scope,
  `priority` (higher wins), `rule_type` = the rule set it belongs to; `rule_tags` adds tags.
- `uploads`: one row per CSV import with counts and the file's date span; `transactions.upload_id` links what it
  imported. `mappings` are saved column-mapping templates (not interesting for questions).

## Changes made by agents

- Agents with an `edit` or `admin` token can change data through the MCP tools (`set_category`, `save_rule`, ...),
  which go through the app's own logic. `mcp_changes` logs every such call: `caller` (the token's name), `tool`,
  `args` (JSON), `ok`, and `result` (what the tool returned, e.g. `set_category`'s previous categories for undo),
  newest by `created_at`. Look here to answer "what did the chat change?" or to undo something.
- Prefer the `transactions` and `activities` tools for lookups: they already join tags, transfer partners, line items
  and activity links (a transaction can be linked to an activity directly or through one of its updates, and both
  count). Use `query` for analysis they don't cover. After a change, look again to confirm it.
- Results carry `url` links into the app when it has a public address; hand them to Michael with what you changed.

## Example queries

Spending by group in November 2026 (same numbers as Reports):

```sql
SELECT COALESCE(p.name, c.name, 'Uncategorized') AS grp,
       SUM(CASE WHEN t.is_credit THEN -t.amount ELSE t.amount END) AS net
FROM transactions t
LEFT JOIN categories c ON c.id = t.category_id
LEFT JOIN categories p ON p.id = c.parent_id
WHERE t.type <> 'transfer' AND t.is_split = false
  AND t.date >= '2026-11-01' AND t.date < '2026-12-01'
GROUP BY 1 ORDER BY 2 DESC;
```

The biggest purchases last month, with account and category:

```sql
SELECT t.date::date, a.name AS account, t.description, t.amount, c.name AS category
FROM transactions t JOIN accounts a ON a.id = t.account_id
LEFT JOIN categories c ON c.id = t.category_id
WHERE t.type <> 'transfer' AND t.is_split = false AND NOT t.is_credit
  AND t.date >= date_trunc('month', now()) - interval '1 month' AND t.date < date_trunc('month', now())
ORDER BY t.amount DESC LIMIT 10;
```

An activity's spending (activity 42; find the id in `activities`):

```sql
WITH linked AS (
  SELECT transaction_id FROM activity_transactions WHERE activity_id = 42
  UNION
  SELECT aut.transaction_id FROM activity_update_transactions aut
  JOIN activity_updates u ON u.id = aut.update_id WHERE u.activity_id = 42
)
SELECT SUM(CASE WHEN t.is_credit THEN -t.amount ELSE t.amount END) AS spent
FROM transactions t JOIN linked l ON l.transaction_id = t.id;
```

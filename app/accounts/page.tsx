export const dynamic = 'force-dynamic';

import { db } from '@/lib/db';
import { accounts } from '@/lib/db/schema';
import { createAccount, deleteAccount, updateAccount } from '@/lib/actions/accounts';
import { desc } from 'drizzle-orm';
import { getAccountSummaries } from '@/lib/api/dashboard';
import SetupTable, { type SetupColumn } from '@/app/components/SetupTable';
import EditAccountForm from './EditAccountForm';
import PageHeader from '@/app/components/PageHeader';
import NewItemDialog from '@/app/components/NewItemDialog';

const COLUMNS: SetupColumn[] = [
  { label: 'Account' },
  { label: 'Transactions', width: '8rem', align: 'right' },
  { label: 'Net of transactions', width: '11rem', align: 'right' },
  { label: 'Last import', width: '9rem' },
  { label: 'Actions', width: '6rem', srOnly: true },
];

export default async function AccountsPage() {
  const [allAccounts, summaries] = await Promise.all([
    db.query.accounts.findMany({ orderBy: [desc(accounts.createdAt)] }),
    getAccountSummaries(),
  ]);
  const summaryById = new Map(summaries.map((s) => [s.id, s]));

  return (
    <div>
      <PageHeader
        title="Accounts"
        count={allAccounts.length}
        actions={
          <NewItemDialog label="New account" title="New account">
            <form action={createAccount} className="dialog-form">
              <div className="form-group">
                <label htmlFor="name" className="form-label">Account Name</label>
                <input type="text" id="name" name="name" className="form-input" placeholder="e.g. Main Checking" required />
              </div>
              <div className="form-group">
                <label htmlFor="type" className="form-label">Account Type</label>
                <select id="type" name="type" className="form-select" required>
                  <option value="Checking">Checking</option>
                  <option value="Savings">Savings</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Investment">Investment</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="dialog-form-actions">
                <button type="submit" className="btn btn-primary">Add account</button>
              </div>
            </form>
          </NewItemDialog>
        }
      />

      {allAccounts.length === 0 ? (
        <div className="card">
          <p className="text-muted">No accounts yet. Use "+ New account" to add one.</p>
        </div>
      ) : (
        <SetupTable columns={COLUMNS}>
          <tbody>
            {allAccounts.map((account) => {
              const s = summaryById.get(account.id);
              return (
                <EditAccountForm
                  key={account.id}
                  account={account}
                  updateAction={updateAccount.bind(null, account.id)}
                  deleteAction={deleteAccount.bind(null, account.id)}
                  transactionCount={s?.transactionCount ?? 0}
                  net={s?.net ?? 0}
                  lastImport={s?.lastImport ?? null}
                  columnCount={COLUMNS.length}
                />
              );
            })}
          </tbody>
        </SetupTable>
      )}
    </div>
  );
}

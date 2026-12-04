export const dynamic = 'force-dynamic';

import { db } from '@/lib/db';
import { accounts } from '@/lib/db/schema';
import { createAccount, deleteAccount, updateAccount } from '@/lib/actions/accounts';
import { asc } from 'drizzle-orm';
import { getAccountSummaries } from '@/lib/api/dashboard';
import SetupTable, { type SetupColumn } from '@/app/components/SetupTable';
import EditAccountForm from './EditAccountForm';
import { ACCOUNT_TYPES } from '@/lib/utils/accountType';
import PageHeader from '@/app/components/PageHeader';
import NewItemDialog from '@/app/components/NewItemDialog';
import ColorPicker from '@/app/components/ColorPicker';
import { pickNextColor } from '@/lib/utils/palette';

const COLUMNS: SetupColumn[] = [
  { label: 'Account' },
  { label: 'Transactions', width: '8rem', align: 'right' },
  { label: 'Net of transactions', width: '11rem', align: 'right' },
  { label: 'Last import', width: '9rem' },
  { label: 'Actions', width: '6rem', srOnly: true },
];

export default async function AccountsPage() {
  const [allAccounts, summaries] = await Promise.all([
    db.query.accounts.findMany({ orderBy: [asc(accounts.name)] }),
    getAccountSummaries(),
  ]);
  const summaryById = new Map(summaries.map((s) => [s.id, s]));

  return (
    <div>
      <PageHeader
        title="Accounts"
        count={allAccounts.length}
        actions={
          <NewItemDialog label="New account" title="New account" action={createAccount} submitLabel="Add account" itemName="account">
            <div className="form-group">
              <label htmlFor="name" className="form-label">Account name</label>
              <input type="text" id="name" name="name" className="form-input" placeholder="e.g. Main Checking" required />
            </div>
            <div className="form-group">
              <label htmlFor="type" className="form-label">Account type</label>
              <select id="type" name="type" className="form-select" required>
                {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="form-group">
              <span className="form-label">Color</span>
              <ColorPicker name="color" value={pickNextColor(allAccounts.map((a) => a.color))} />
            </div>
          </NewItemDialog>
        }
      />

      {allAccounts.length === 0 ? (
        <div className="card empty-state">
          <p>No accounts yet. Add one with the New account button.</p>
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

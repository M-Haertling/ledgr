'use client';

import { useState } from 'react';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import Icon from '@/app/components/Icon';
import { formatRowDate } from '@/lib/utils/date';
import { formatMoney } from '@/lib/utils/amount';
import { ACCOUNT_TYPES, accountTypeLabel } from '@/lib/utils/accountType';

type Account = { id: number; name: string; type: string };

/** One Accounts table row (`<tr>`): name/type, usage numbers, and the shared edit/delete actions. */
export default function EditAccountForm({
  account,
  updateAction,
  deleteAction,
  transactionCount,
  net,
  lastImport,
  columnCount,
}: {
  account: Account;
  updateAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
  transactionCount: number;
  /** Credits − debits over the account's imported transactions (not a bank balance). */
  net: number;
  lastImport: Date | null;
  columnCount: number;
}) {
  const [editing, setEditing] = useState(false);
  const typeLabel = accountTypeLabel(account.type);
  // A legacy type with no canonical match (e.g. "Bank") stays selectable so saving doesn't silently change it.
  const typeOptions: string[] = (ACCOUNT_TYPES as readonly string[]).includes(typeLabel)
    ? [...ACCOUNT_TYPES]
    : [...ACCOUNT_TYPES, typeLabel];

  if (editing) {
    return (
      <tr>
        <td colSpan={columnCount} className="setup-edit-cell">
          <form
            action={async (formData) => {
              await updateAction(formData);
              setEditing(false);
            }}
            className="inline-edit-form"
          >
            <input type="text" name="name" defaultValue={account.name} className="form-input" aria-label="Account name" required autoFocus />
            <select name="type" defaultValue={typeLabel} className="form-select" aria-label="Account type">
              {typeOptions.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button type="submit" className="btn btn-primary btn-sm">Save</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </form>
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td>
        <div className="setup-name">
          <span className="text-ellipsis">{account.name}</span>
          <span className="setup-sub">{typeLabel}</span>
        </div>
      </td>
      <td className="num">{transactionCount === 0 ? <span className="text-muted">—</span> : transactionCount.toLocaleString()}</td>
      <td className={`num ${transactionCount === 0 ? '' : net < 0 ? 'money-out' : 'money-in'}`}>
        {transactionCount === 0 ? <span className="text-muted">—</span> : formatMoney(net, { signed: true })}
      </td>
      <td>{lastImport ? formatRowDate(lastImport) : <span className="text-muted">Never</span>}</td>
      <td>
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setEditing(true)}
            title="Edit"
            aria-label={`Edit ${account.name}`}
          >
            <Icon name="edit" />
          </button>
          <ConfirmDeleteButton
            action={deleteAction}
            className="icon-btn icon-btn-danger"
            label={<Icon name="trash" />}
            confirmLabel="Delete?"
            title="Delete account (click twice)"
          />
        </div>
      </td>
    </tr>
  );
}

'use client';

import { useState, useTransition } from 'react';
import { updateActivityUpdate, deleteActivityUpdate, unlinkTransaction } from '@/lib/actions/activities';
import TransactionPicker from './TransactionPicker';
import StatusChangeSelect from './StatusChangeSelect';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import StatusBadge from '@/app/components/StatusBadge';
import { formatLongDate, formatRowDate } from '@/lib/utils/date';
import Icon from '@/app/components/Icon';
import { sumTransactionCost, formatMoney } from '@/lib/utils/amount';
import TxAmount from '@/app/components/TxAmount';
import { useAction } from '@/app/components/useAction';
import AccountName from '@/app/components/AccountDot';

type Transaction = {
  id: number;
  date: Date;
  description: string;
  amount: string;
  isCredit: boolean;
  type?: string | null;
  account: { name: string; color: string | null };
};

type Update = {
  id: number;
  content: string;
  newStatus: string | null;
  date: Date;
  updateTransactions: { transaction: Transaction }[];
};

/** One update in an activity's timeline: header, content (inline-editable) and its linked transactions. */
export default function UpdateCard({ update, activityId }: { update: Update; activityId: number }) {
  const [editing, setEditing] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [isPending, startTransition] = useTransition();
  const run = useAction();

  const linked = update.updateTransactions.map((ut) => ut.transaction);
  const dateStr = new Date(update.date).toISOString().split('T')[0];

  function handleSave(formData: FormData) {
    startTransition(async () => {
      const result = await run(() => updateActivityUpdate(update.id, activityId, formData), { error: "Couldn't save the update. Nothing was changed." });
      if (result.ok) setEditing(false);
    });
  }

  function handleDelete(formData: FormData) {
    startTransition(async () => {
      await run(() => deleteActivityUpdate(update.id, activityId, formData), { error: "Couldn't delete the update." });
    });
  }

  return (
    <div className="card update-card">
      <div className="update-card-header">
        <div className="update-card-meta">
          <span className="update-card-date">{formatLongDate(update.date)}</span>
          {update.newStatus && <StatusBadge status={update.newStatus} prefix="→" />}
          {linked.length > 0 && <span className="text-muted text-sm">{formatMoney(sumTransactionCost(linked))}</span>}
        </div>
        {!editing && (
          <div className="row-actions">
            <button type="button" className="icon-btn" title="Edit" aria-label="Edit update" onClick={() => setEditing(true)}>
              <Icon name="edit" />
            </button>
            <ConfirmDeleteButton
              action={handleDelete}
              disabled={isPending}
              className="icon-btn icon-btn-danger"
              label={<Icon name="trash" />}
              confirmLabel="Delete?"
              title="Delete (click twice)"
            />
          </div>
        )}
      </div>

      {!editing ? (
        <p className="update-card-content">{update.content}</p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); handleSave(new FormData(e.currentTarget)); }} className="mb-3">
          <div className="form-row">
            <div className="form-group form-group-inline">
              <label className="form-label" htmlFor={`update-${update.id}-date`}>Date</label>
              <input id={`update-${update.id}-date`} type="date" name="date" defaultValue={dateStr} className="form-input" required />
            </div>
            <StatusChangeSelect id={`update-${update.id}-status`} defaultValue={update.newStatus} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor={`update-${update.id}-content`}>Content</label>
            <textarea
              id={`update-${update.id}-content`}
              name="content"
              defaultValue={update.content}
              className="form-input"
              rows={3}
              required
              autoFocus
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={isPending}>
              {isPending ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {linked.length > 0 && (
        <div className="mb-3">
          <p className="section-label">Linked transactions</p>
          <ul className="mini-tx-list">
            {linked.map((transaction) => (
              <li key={transaction.id}>
                <span className="text-muted">{formatRowDate(transaction.date)}</span>
                <span className="mini-tx-desc">{transaction.description}</span>
                <AccountName account={transaction.account} />
                <TxAmount amount={transaction.amount} isCredit={transaction.isCredit} type={transaction.type} className="font-semibold" />
                <ConfirmDeleteButton
                  action={unlinkTransaction.bind(null, update.id, transaction.id)}
                  className="icon-btn icon-btn-danger"
                  label={<Icon name="trash" />}
                  confirmLabel="Remove?"
                  title="Remove from update (click twice)"
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      <button className="btn btn-secondary btn-sm" onClick={() => setShowPicker(true)}>
        Link transactions
      </button>

      {showPicker && (
        <TransactionPicker
          updateId={update.id}
          linkedIds={new Set(linked.map((t) => t.id))}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}

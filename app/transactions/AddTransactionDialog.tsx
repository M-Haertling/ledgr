'use client';

import { useState, useTransition } from 'react';
import Modal from '@/app/components/Modal';
import { addTransaction } from '@/lib/actions/transactions';
import { useAction } from '@/app/components/useAction';

type Account = { id: number; name: string };
type Category = { id: number; name: string; color: string | null };

export default function AddTransactionDialog({
  accounts,
  categories,
}: {
  accounts: Account[];
  categories: Category[];
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const run = useAction();

  const [accountId, setAccountId] = useState(accounts[0]?.id.toString() || '');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [isCredit, setIsCredit] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [notes, setNotes] = useState('');

  const reset = () => {
    setAccountId(accounts[0]?.id.toString() || '');
    setDate(new Date().toISOString().split('T')[0]);
    setDescription('');
    setAmount('');
    setIsCredit(false);
    setCategoryId('');
    setNotes('');
  };

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const amountNum = parseFloat(amount);
    if (!accountId || !date || !description || isNaN(amountNum) || amountNum <= 0) return;

    startTransition(async () => {
      const result = await run(() => addTransaction({
        accountId: parseInt(accountId),
        date,
        description,
        amount: amountNum,
        isCredit,
        categoryId: categoryId ? parseInt(categoryId) : null,
        notes: notes || null,
      }), { success: 'Added transaction', error: "Couldn't add the transaction. Check the fields and try again." });
      if (!result.ok) return;
      reset();
      setOpen(false);
    });
  };

  return (
    <>
      <button className="btn btn-secondary" onClick={() => setOpen(true)}>
        + Add transaction
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Add transaction" width={480} busy={isPending}>
            <form onSubmit={handleSubmit} className="dialog-form">
              <div className="form-group">
                <label className="form-label" htmlFor="add-tx-account">Account</label>
                <select id="add-tx-account" className="form-select" value={accountId} onChange={e => setAccountId(e.target.value)} required>
                  {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="add-tx-date">Date</label>
                <input id="add-tx-date" type="date" className="form-input" value={date} onChange={e => setDate(e.target.value)} required />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="add-tx-description">Description</label>
                <input
                  id="add-tx-description"
                  type="text"
                  className="form-input"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Transaction description"
                  required
                />
              </div>

              <div className="form-grid-amount">
                <div className="form-group">
                  <label className="form-label" htmlFor="add-tx-amount">Amount</label>
                  <input
                    id="add-tx-amount"
                    type="number"
                    className="form-input"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    placeholder="0.00"
                    min="0.01"
                    step="0.01"
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="add-tx-direction">Direction</label>
                  <select id="add-tx-direction" className="form-select" value={isCredit ? 'credit' : 'debit'} onChange={e => setIsCredit(e.target.value === 'credit')}>
                    <option value="debit">Money out</option>
                    <option value="credit">Money in</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="add-tx-category">Category (optional)</label>
                <select id="add-tx-category" className="form-select" value={categoryId} onChange={e => setCategoryId(e.target.value)}>
                  <option value="">Uncategorized</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="add-tx-notes">Notes (optional)</label>
                <textarea
                  id="add-tx-notes"
                  className="form-input"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Optional notes…"
                  rows={3}
                />
              </div>

              <div className="dialog-form-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)} disabled={isPending}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isPending}>
                  {isPending ? 'Saving…' : 'Add transaction'}
                </button>
              </div>
            </form>
      </Modal>
    </>
  );
}

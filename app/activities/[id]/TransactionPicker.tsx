'use client';

import { useState, useTransition, useEffect } from 'react';
import { linkTransaction, unlinkTransaction, getTransactionsForPicker } from '@/lib/actions/activities';
import { formatRowDate } from '@/lib/utils/date';
import TxAmount from '@/app/components/TxAmount';
import Modal from '@/app/components/Modal';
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

/** Modal with live search to link/unlink transactions to one activity update. */
export default function TransactionPicker({
  updateId,
  linkedIds,
  onClose,
}: {
  updateId: number;
  linkedIds: Set<number>;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Transaction[]>([]);
  const [linked, setLinked] = useState<Set<number>>(new Set(linkedIds));
  const [isPending, startTransition] = useTransition();
  const run = useAction();
  // True until the first search (run on open) returns; typing sets it again.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(async () => {
      const result = await run(() => getTransactionsForPicker(search), { error: "Couldn't search transactions." });
      if (result.ok) setResults(result.value as Transaction[]);
      setLoading(false);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, run]);

  function toggle(transactionId: number) {
    startTransition(async () => {
      if (linked.has(transactionId)) {
        const result = await run(() => unlinkTransaction(updateId, transactionId), { error: "Couldn't unlink the transaction." });
        if (!result.ok) return;
        setLinked((prev) => {
          const next = new Set(prev);
          next.delete(transactionId);
          return next;
        });
      } else {
        const result = await run(() => linkTransaction(updateId, transactionId), { error: "Couldn't link the transaction." });
        if (result.ok) setLinked((prev) => new Set(prev).add(transactionId));
      }
    });
  }

  return (
    <Modal open onClose={onClose} title="Link transactions" width={640}>
      <div className="form-group mb-3">
        <input
          type="text"
          className="form-input"
          placeholder="Search by description…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setLoading(true); }}
          aria-label="Search transactions"
          autoFocus
        />
      </div>

      {loading ? (
        <p className="pick-empty">Loading…</p>
      ) : results.length === 0 ? (
        <p className="pick-empty">No transactions found.</p>
      ) : (
        <div className="pick-list">
          {results.map((tx) => {
            const isLinked = linked.has(tx.id);
            return (
              <button
                key={tx.id}
                type="button"
                className={`pick-item${isLinked ? ' is-selected' : ''}`}
                aria-pressed={isLinked}
                onClick={() => toggle(tx.id)}
                disabled={isPending}
              >
                <span className="pick-check">{isLinked ? '✓' : '+'}</span>
                <span className="pick-date">{formatRowDate(tx.date)}</span>
                <span className="pick-main">{tx.description}</span>
                <AccountName account={tx.account} className="pick-meta" />
                <TxAmount amount={tx.amount} isCredit={tx.isCredit} type={tx.type} className="pick-amount" />
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

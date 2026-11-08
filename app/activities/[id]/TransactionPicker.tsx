'use client';

import { useState, useTransition, useEffect } from 'react';
import { linkTransaction, unlinkTransaction, getTransactionsForPicker } from '@/lib/actions/activities';
import { formatDate } from '@/lib/utils/date';
import { formatMoney, moneyClass } from '@/lib/utils/amount';
import Modal from '@/app/components/Modal';

type Transaction = {
  id: number;
  date: Date;
  description: string;
  amount: string;
  isCredit: boolean;
  account: { name: string };
};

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
  // True until the first search (run on open) returns; typing sets it again.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(async () => {
      const txs = await getTransactionsForPicker(search);
      setResults(txs as Transaction[]);
      setLoading(false);
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  function toggle(transactionId: number) {
    startTransition(async () => {
      if (linked.has(transactionId)) {
        await unlinkTransaction(updateId, transactionId);
        setLinked((prev) => {
          const next = new Set(prev);
          next.delete(transactionId);
          return next;
        });
      } else {
        await linkTransaction(updateId, transactionId);
        setLinked((prev) => new Set(prev).add(transactionId));
      }
    });
  }

  return (
    <Modal open onClose={onClose} title="Link transactions" width={640}>
      <div className="form-group" style={{ marginBottom: '0.75rem' }}>
        <input
          type="text"
          className="form-input"
          placeholder="Search by description…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setLoading(true); }}
          autoFocus
        />
      </div>

      <div>
        {loading ? (
          <p className="text-muted" style={{ padding: '0.5rem' }}>Loading…</p>
        ) : results.length === 0 ? (
          <p className="text-muted" style={{ padding: '0.5rem' }}>No transactions found.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {results.map((tx) => {
              const isLinked = linked.has(tx.id);
              return (
                <button
                  key={tx.id}
                  onClick={() => toggle(tx.id)}
                  disabled={isPending}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.5rem 0.75rem',
                    background: isLinked ? 'rgba(37,99,235,0.08)' : 'var(--bg)',
                    border: isLinked ? '1px solid rgba(37,99,235,0.3)' : '1px solid var(--border)',
                    borderRadius: '0.375rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    width: '100%',
                  }}
                >
                  <span style={{ width: '1.25rem', flexShrink: 0, color: isLinked ? 'var(--primary)' : 'var(--text-muted)', fontWeight: 700 }}>
                    {isLinked ? '✓' : '+'}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', flexShrink: 0, width: '6rem' }}>
                    {formatDate(tx.date)}
                  </span>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.875rem' }}>
                    {tx.description}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                    {tx.account.name}
                  </span>
                  <span className={moneyClass(tx.isCredit)} style={{ fontWeight: 600, flexShrink: 0, fontSize: '0.875rem' }}>
                    {formatMoney(tx.amount, { isCredit: tx.isCredit })}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

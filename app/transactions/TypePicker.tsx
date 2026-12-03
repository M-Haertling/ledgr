'use client';

import { useEffect, useState, useTransition } from 'react';
import {
  findTransferCandidates,
  linkTransferPair,
  setTransactionAsTransfer,
  revertTransactionFromTransfer,
  type TransferCandidate,
} from '@/lib/actions/transactions';
import { formatRowDate } from '@/lib/utils/date';
import TxAmount from '@/app/components/TxAmount';
import Modal from '@/app/components/Modal';
import { useAction } from '@/app/components/useAction';
import AccountName from '@/app/components/AccountDot';

export default function TypePicker({
  transactionId,
  currentType,
  isCredit,
  date,
}: {
  transactionId: number;
  currentType: string;
  isCredit: boolean;
  date: Date;
}) {
  const [type, setType] = useState(currentType);
  // Follow the server's value when it changes underneath us (a bulk action, Undo).
  const [syncedType, setSyncedType] = useState(currentType);
  if (currentType !== syncedType) {
    setSyncedType(currentType);
    setType(currentType);
  }
  const [dialogOpen, setDialogOpen] = useState(false);
  // Reverting unlinks the pair, so it takes a second click to confirm.
  const [armed, setArmed] = useState(false);
  const [candidates, setCandidates] = useState<TransferCandidate[]>([]);
  const [isPending, startTransition] = useTransition();
  const run = useAction();

  const naturalType = isCredit ? 'credit' : 'debit';

  const daysDiff = (a: Date, b: Date) => {
    const msPerDay = 1000 * 60 * 60 * 24;
    return Math.abs(Math.round((new Date(a).setHours(0,0,0,0) - new Date(b).setHours(0,0,0,0)) / msPerDay));
  };

  /** Same-day candidates are the likeliest partner; within 3 days, plausible. */
  const rowHighlight = (candidateDate: Date) => {
    const diff = daysDiff(candidateDate, date);
    if (diff === 0) return 'match-exact';
    if (diff <= 3) return 'match-near';
    return undefined;
  };

  const handleChange = (newType: string) => {
    if (newType === type) return;

    if (newType === 'transfer') {
      startTransition(async () => {
        const result = await run(() => findTransferCandidates(transactionId), { error: "Couldn't look for the other side of this transfer." });
        if (!result.ok) return;
        setCandidates(result.value);
        setDialogOpen(true);
      });
    } else if (type === 'transfer') {
      // Reverting from transfer
      startTransition(async () => {
        const result = await run(() => revertTransactionFromTransfer(transactionId), { error: "Couldn't make it a regular transaction." });
        if (result.ok) setType(naturalType);
      });
    }
  };

  const handleLinkCandidate = (candidateId: number) => {
    startTransition(async () => {
      const result = await run(() => linkTransferPair(transactionId, candidateId), { success: 'Linked the transfer pair', error: "Couldn't link the pair. Nothing was changed." });
      if (!result.ok) return;
      setType('transfer');
      setDialogOpen(false);
    });
  };

  const handleConvertWithoutLink = () => {
    startTransition(async () => {
      const result = await run(() => setTransactionAsTransfer(transactionId), { error: "Couldn't mark it as a transfer." });
      if (!result.ok) return;
      setType('transfer');
      setDialogOpen(false);
    });
  };

  const handleCancel = () => {
    setDialogOpen(false);
  };

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const isTransfer = type === 'transfer';

  const handleClick = () => {
    if (!isTransfer) { handleChange('transfer'); return; }
    if (!armed) { setArmed(true); return; }
    setArmed(false);
    handleChange(naturalType);
  };

  return (
    <>
      {/* A two-state toggle: the label shows the current type, and hover/focus swaps it
          for the action. Both labels share one grid cell so the width never changes. */}
      <button
        type="button"
        className={`inline-edit type-toggle${isTransfer ? ' chip-transfer' : ' inline-edit-quiet'}${armed ? ' is-armed' : ''}`}
        onClick={handleClick}
        onBlur={() => setArmed(false)}
        disabled={isPending}
        title={isTransfer ? 'Convert back to a regular transaction (unlinks its pair)' : 'Mark as transfer'}
      >
        <span className="type-toggle-current">{isTransfer ? 'Transfer' : 'Regular'}</span>
        <span className="type-toggle-action" aria-hidden="true">
          {armed ? 'Confirm?' : isTransfer ? 'Make regular' : 'Make transfer'}
        </span>
      </button>

      <Modal
        open={dialogOpen}
        onClose={handleCancel}
        title="Link transfer"
        width={680}
        busy={isPending}
        footer={
          <>
            <button className="btn btn-secondary" onClick={handleCancel} disabled={isPending}>
              Cancel
            </button>
            <button className="btn btn-secondary" onClick={handleConvertWithoutLink} disabled={isPending}>
              Convert without linking
            </button>
          </>
        }
      >
        <p className="form-hint mb-4">
          Select a matching transaction to link as the other side of this transfer, or convert without linking.
        </p>

        {candidates.length === 0 ? (
          <p className="pick-empty">No matching transactions found with the same amount and opposite direction.</p>
        ) : (
          <div className="table-container">
            <table className="table table-compact">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Account</th>
                  <th className="num">Amount</th>
                  <th><span className="sr-only">Link</span></th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <tr key={c.id} className={rowHighlight(c.date)}>
                    <td className="nowrap">{formatRowDate(c.date)}</td>
                    <td className="cell-ellipsis">{c.description}</td>
                    <td className="nowrap"><AccountName account={c.account} /></td>
                    <td className="num font-semibold">
                      <TxAmount amount={c.amount} isCredit={c.isCredit} />
                    </td>
                    <td className="num">
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={isPending}
                        onClick={() => handleLinkCandidate(c.id)}
                      >
                        Link
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </>
  );
}

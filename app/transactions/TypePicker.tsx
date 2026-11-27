'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import {
  findTransferCandidates,
  linkTransferPair,
  setTransactionAsTransfer,
  revertTransactionFromTransfer,
  type TransferCandidate,
} from '@/lib/actions/transactions';
import { formatDate } from '@/lib/utils/date';
import TxAmount from '@/app/components/TxAmount';
import Modal from '@/app/components/Modal';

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
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [candidates, setCandidates] = useState<TransferCandidate[]>([]);
  const [isPending, startTransition] = useTransition();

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
        const results = await findTransferCandidates(transactionId);
        setCandidates(results);
        setDialogOpen(true);
      });
    } else if (type === 'transfer') {
      // Reverting from transfer
      startTransition(async () => {
        await revertTransactionFromTransfer(transactionId);
        setType(naturalType);
      });
    }
  };

  const handleLinkCandidate = (candidateId: number) => {
    startTransition(async () => {
      await linkTransferPair(transactionId, candidateId);
      setType('transfer');
      setDialogOpen(false);
    });
  };

  const handleConvertWithoutLink = () => {
    startTransition(async () => {
      await setTransactionAsTransfer(transactionId);
      setType('transfer');
      setDialogOpen(false);
    });
  };

  const handleCancel = () => {
    setDialogOpen(false);
  };

  const selectRef = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (!editing) return;
    selectRef.current?.focus();
    try { selectRef.current?.showPicker?.(); } catch { /* needs a user gesture in some browsers */ }
  }, [editing]);

  return (
    <>
      {/* The button keeps holding the cell's size while the select is overlaid on it,
          so opening the dropdown doesn't widen the column. */}
      <span className={`inline-swap${editing ? ' is-editing' : ''}`}>
        <button
          type="button"
          className={`inline-edit${type === 'transfer' ? ' chip-transfer' : ' inline-edit-quiet'}`}
          onClick={() => setEditing(true)}
          onFocus={() => setEditing(true)}
          disabled={isPending}
          title={type === 'transfer' ? 'Transfer — click to change' : 'Mark as transfer'}
          tabIndex={editing ? -1 : undefined}
          aria-hidden={editing || undefined}
        >
          {type === 'transfer' ? 'Transfer' : 'Regular'}
        </button>
        {editing && (
          <select
            ref={selectRef}
            className="form-select form-select-inline"
            value={type}
            disabled={isPending}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false); }}
            onChange={(e) => { setEditing(false); handleChange(e.target.value); }}
          >
            {/* Direction is shown by the amount's sign and color; this only converts to/from Transfer. */}
            <option value={naturalType}>Regular</option>
            <option value="transfer">Transfer</option>
          </select>
        )}
      </span>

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
                    <td className="nowrap">{formatDate(c.date)}</td>
                    <td className="cell-ellipsis">{c.description}</td>
                    <td className="nowrap"><span className="badge">{c.account.name}</span></td>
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

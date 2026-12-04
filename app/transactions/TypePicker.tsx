'use client';

import { useEffect, useState, useTransition } from 'react';
import {
  findTransferCandidates,
  linkTransferPair,
  setTransactionAsTransfer,
  revertTransactionFromTransfer,
  type TransferCandidates,
} from '@/lib/actions/transactions';
import { formatRowDate } from '@/lib/utils/date';
import { pluralize } from '@/lib/utils/text';
import { TRANSFER_MATCH_DAYS } from '@/lib/utils/transferMatching';
import TxAmount from '@/app/components/TxAmount';
import Modal from '@/app/components/Modal';
import { useAction } from '@/app/components/useAction';
import AccountName from '@/app/components/AccountDot';

const EMPTY: TransferCandidates = { source: null, candidates: [] };

function daysApartLabel(days: number) {
  return days === 0 ? 'Same day' : `${pluralize(days, 'day')} apart`;
}

export default function TypePicker({
  transactionId,
  currentType,
  isCredit,
}: {
  transactionId: number;
  currentType: string;
  isCredit: boolean;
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
  const [found, setFound] = useState<TransferCandidates>(EMPTY);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();
  const run = useAction();

  const naturalType = isCredit ? 'credit' : 'debit';
  const { source, candidates } = found;
  // Candidates outside the matching window are rarely the real partner; list them
  // apart so the likely ones stand out.
  const likely = candidates.filter((c) => c.daysApart <= TRANSFER_MATCH_DAYS);
  const unlikely = candidates.filter((c) => c.daysApart > TRANSFER_MATCH_DAYS);

  const openDialog = () => {
    startTransition(async () => {
      const result = await run(() => findTransferCandidates(transactionId), { error: "Couldn't look for the other side of this transfer." });
      if (!result.ok) return;
      setFound(result.value);
      // Preselect the partner only when there's exactly one plausible choice.
      const near = result.value.candidates.filter((c) => c.daysApart <= TRANSFER_MATCH_DAYS);
      setSelectedId(near.length === 1 ? near[0].id : null);
      setDialogOpen(true);
    });
  };

  const revert = () => {
    startTransition(async () => {
      const result = await run(() => revertTransactionFromTransfer(transactionId), { error: "Couldn't make it a regular transaction." });
      if (result.ok) setType(naturalType);
    });
  };

  const handleLink = (candidateId: number | null) => {
    if (candidateId == null || isPending) return;
    startTransition(async () => {
      const result = await run(() => linkTransferPair(transactionId, candidateId), { success: 'Linked the transfer pair', error: "Couldn't link the pair. Nothing was changed." });
      if (!result.ok) return;
      setType('transfer');
      setDialogOpen(false);
    });
  };

  const handleConvertWithoutLink = () => {
    startTransition(async () => {
      const result = await run(() => setTransactionAsTransfer(transactionId), { success: 'Marked as an unlinked transfer', error: "Couldn't mark it as a transfer." });
      if (!result.ok) return;
      setType('transfer');
      setDialogOpen(false);
    });
  };

  const handleCancel = () => setDialogOpen(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const isTransfer = type === 'transfer';

  const handleClick = () => {
    if (!isTransfer) { openDialog(); return; }
    if (!armed) { setArmed(true); return; }
    setArmed(false);
    revert();
  };

  const candidateList = (list: TransferCandidates['candidates']) => (
    <div className="pick-list" role="radiogroup" aria-label="Other side of the transfer">
      {list.map((c) => {
        const isSelected = c.id === selectedId;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            className={`pick-item${isSelected ? ' is-selected' : ''}`}
            onClick={() => setSelectedId(isSelected ? null : c.id)}
            onDoubleClick={() => handleLink(c.id)}
            disabled={isPending}
          >
            <span className="pick-check">{isSelected ? '✓' : ''}</span>
            <span className="pick-body">
              <span className="pick-title" title={c.description}>{c.description}</span>
              <span className="pick-sub">
                {formatRowDate(c.date)} · <AccountName account={c.account} />
              </span>
            </span>
            <span className={`badge${c.daysApart <= TRANSFER_MATCH_DAYS ? ' badge-match' : ''}`}>
              {daysApartLabel(c.daysApart)}
            </span>
            <TxAmount amount={c.amount} isCredit={c.isCredit} className="pick-amount" />
          </button>
        );
      })}
    </div>
  );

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
        title="Mark as transfer"
        width={640}
        busy={isPending}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={handleCancel} disabled={isPending}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleConvertWithoutLink}
              disabled={isPending}
              title="Mark this transaction as a transfer without pairing it — for example when the other account isn't imported"
            >
              Don&apos;t link
            </button>
            <button type="button" className="btn btn-primary" onClick={() => handleLink(selectedId)}disabled={isPending || selectedId == null}>
              Link transfer
            </button>
          </>
        }
      >
        {source && (
          <div className="transfer-source mb-4">
            <span className="section-label">This transaction</span>
            <div className="pick-item is-static">
              <span className="pick-body">
                <span className="pick-title" title={source.description}>{source.description}</span>
                <span className="pick-sub">
                  {formatRowDate(source.date)} · <AccountName account={source.account} />
                </span>
              </span>
              <TxAmount amount={source.amount} isCredit={source.isCredit} className="pick-amount" />
            </div>
          </div>
        )}

        <span className="section-label">Other side of the transfer</span>
        {candidates.length === 0 ? (
          <p className="pick-empty">
            No {source?.isCredit ? 'debit' : 'credit'} of the same amount in another account. If that account isn&apos;t imported, choose Don&apos;t link.
          </p>
        ) : (
          <>
            <p className="form-hint mt-1 mb-2">
              Same amount, opposite direction, in another account — closest date first.
            </p>
            {likely.length > 0 ? candidateList(likely) : (
              <p className="pick-empty">Nothing within {pluralize(TRANSFER_MATCH_DAYS, 'day')}.</p>
            )}
            {unlikely.length > 0 && (
              <details className="transfer-more mt-2" open={likely.length === 0}>
                <summary className="form-hint">
                  {pluralize(unlikely.length, 'more match', 'more matches')} over {pluralize(TRANSFER_MATCH_DAYS, 'day')} apart
                </summary>
                <div className="mt-2">{candidateList(unlikely)}</div>
              </details>
            )}
          </>
        )}
      </Modal>
    </>
  );
}

'use client';

import Icon from '@/app/components/Icon';
import { useState, useTransition } from 'react';
import { formatRowDate } from '@/lib/utils/date';
import TxAmount from '@/app/components/TxAmount';
import Modal from '@/app/components/Modal';
import DetailField from '@/app/components/DetailField';

type PairedTransaction = {
  id: number;
  date: Date;
  description: string;
  amount: string;
  isCredit: boolean;
  account: { name: string };
};

/**
 * Third Actions-column slot for transfer rows. Transfers can't be split, so the
 * scissors slot is repurposed to view the linked transfer pair — keeping every
 * row at three aligned action icons. When a transfer has no linked pair the slot
 * renders an empty placeholder of the same footprint so alignment is preserved.
 */
export default function TransferLinkPicker({
  transactionId,
  transferPairId,
  date,
  description,
  amount,
  isCredit,
  accountName,
}: {
  transactionId: number;
  transferPairId: number | null;
  date: Date;
  description: string;
  amount: string;
  isCredit: boolean;
  accountName: string;
}) {
  const [pairDialogOpen, setPairDialogOpen] = useState(false);
  const [pairTransaction, setPairTransaction] = useState<PairedTransaction | null>(null);
  const [isPending, startTransition] = useTransition();

  // Unlinked transfer: reserve the slot so note/tag stay aligned with other rows.
  if (!transferPairId) {
    return <span className="tx-icon-btn" aria-hidden="true" />;
  }

  const handleViewPair = () => {
    startTransition(async () => {
      try {
        const response = await fetch(`/api/transactions/${transferPairId}`);
        if (response.ok) {
          const data = await response.json();
          setPairTransaction(data);
          setPairDialogOpen(true);
        }
      } catch (error) {
        console.error('Failed to fetch paired transaction:', error);
      }
    });
  };

  return (
    <>
      <button
        className="tx-icon-btn is-on"
        onClick={handleViewPair}
        disabled={isPending}
        title={`View linked transfer (ID: ${transferPairId})`}
      >
        <Icon name="link" />
      </button>

      <Modal
        open={pairDialogOpen && !!pairTransaction}
        onClose={() => setPairDialogOpen(false)}
        title="Linked transfer pair"
        width={640}
        footer={
          <button className="btn btn-secondary" onClick={() => setPairDialogOpen(false)}>
            Close
          </button>
        }
      >
        {pairTransaction && (
          <div className="detail-grid">
            <TransferLegPanel
              heading="Current"
              leg={{ id: transactionId, date, description, amount, isCredit, account: { name: accountName } }}
            />
            <TransferLegPanel heading="Paired" leg={pairTransaction} />
          </div>
        )}
      </Modal>
    </>
  );
}

/** One side of a transfer pair, as a labelled detail panel. */
function TransferLegPanel({ heading, leg }: { heading: string; leg: PairedTransaction }) {
  return (
    <div className="detail-panel">
      <div className="detail-panel-heading">{heading}</div>
      <DetailField label="Date">{formatRowDate(leg.date)}</DetailField>
      <DetailField label="Description">{leg.description}</DetailField>
      <DetailField label="Amount">
        <TxAmount amount={leg.amount} isCredit={leg.isCredit} type="transfer" /> {leg.isCredit ? 'in' : 'out'}
      </DetailField>
      <DetailField label="Account">{leg.account.name}</DetailField>
      <DetailField label="ID"><code className="text-muted">#{leg.id}</code></DetailField>
    </div>
  );
}

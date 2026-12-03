'use client';

import Icon from '@/app/components/Icon';
import Modal from '@/app/components/Modal';
import { useState, useTransition } from 'react';
import { updateTransactionNotes } from '@/lib/actions/transactions';
import { useAction } from '@/app/components/useAction';

export default function NotePicker({
  transactionId,
  currentNotes,
}: {
  transactionId: number;
  currentNotes: string | null;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notes, setNotes] = useState(currentNotes || '');
  const [isPending, startTransition] = useTransition();
  const run = useAction();

  const handleSave = () => {
    startTransition(async () => {
      const result = await run(() => updateTransactionNotes(transactionId, notes || null), { error: "Couldn't save the note." });
      if (result.ok) setDialogOpen(false);
    });
  };

  const hasNotes = !!currentNotes && currentNotes.trim().length > 0;

  return (
    <>
      <button
        className={`tx-icon-btn${hasNotes ? ' is-on' : ''}`}
        onClick={() => setDialogOpen(true)}
        disabled={isPending}
        title={hasNotes ? `Note: ${currentNotes}` : 'Add note'}
        aria-label={hasNotes ? 'Edit note' : 'Add note'}
      >
        <Icon name="note" filled={hasNotes} />
      </button>

      <Modal
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Transaction note"
        width={500}
        busy={isPending}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setDialogOpen(false)} disabled={isPending}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={handleSave} disabled={isPending}>
              Save
            </button>
          </>
        }
      >
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Add notes for this transaction…"
          aria-label="Note"
          className="form-input note-textarea"
          disabled={isPending}
        />
      </Modal>
    </>
  );
}

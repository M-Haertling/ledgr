'use client';

import { useEffect, useState, useTransition } from 'react';
import Modal from '@/app/components/Modal';
import AccountName from '@/app/components/AccountDot';
import TxAmount from '@/app/components/TxAmount';
import { formatRowDate } from '@/lib/utils/date';
import { findTransferPairs, linkTransferPairs } from '@/lib/actions/transactions';
import type { TransferMatchRow } from '@/lib/utils/transferMatching';
import type { TransferPairsReport } from '@/lib/api/transferMatching';
import { pluralize } from '@/lib/utils/text';

const pairKey = (outId: number, inId: number) => `${outId}:${inId}`;

function Leg({ row, label }: { row: TransferMatchRow; label: string }) {
  return (
    <div className="transfer-leg">
      <div className="transfer-leg-label">{label} · <AccountName account={{ name: row.accountName, color: row.accountColor }} /></div>
      <div className="transfer-leg-desc" title={row.description}>{row.description}</div>
      <div className="transfer-leg-meta">{formatRowDate(row.date)}</div>
    </div>
  );
}

/**
 * Review likely transfer pairs (e.g. a card payment's debit from checking and its
 * credit on the card) and link the checked ones, so they stop counting as
 * spending and income. Only unambiguous matches are offered; rows with several
 * possible partners are listed for linking one at a time from the Type column.
 */
export default function FindTransfersDialog({
  onClose,
  onLinked,
}: {
  onClose: () => void;
  onLinked: (count: number) => void;
}) {
  const [result, setResult] = useState<TransferPairsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    let cancelled = false;
    findTransferPairs()
      .then((r) => {
        if (cancelled) return;
        setResult(r);
        setChecked(new Set(r.pairs.map((p) => pairKey(p.out.id, p.in.id))));
      })
      .catch(() => { if (!cancelled) setError('Could not look for transfer pairs.'); });
    return () => { cancelled = true; };
  }, []);

  const toggle = (key: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const link = () =>
    startSaving(async () => {
      const pairs = (result?.pairs ?? [])
        .filter((p) => checked.has(pairKey(p.out.id, p.in.id)))
        .map((p): [number, number] => [p.out.id, p.in.id]);
      try {
        const linked = await linkTransferPairs(pairs);
        onLinked(linked);
        onClose();
      } catch {
        setError('Linking failed. Nothing was changed.');
      }
    });

  return (
    <Modal
      open
      onClose={onClose}
      title="Find transfer pairs"
      width={720}
      busy={saving}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={link} disabled={saving || checked.size === 0}>
            {saving ? 'Linking…' : `Link ${pluralize(checked.size, 'pair')}`}
          </button>
        </>
      }
    >
      <p className="form-hint mb-4">
        Money moved between your own accounts, such as a card payment, isn&apos;t spending or income. Each pair below is a debit and
        a credit of the same amount in two accounts within a few days, not yet linked to each other. Linking marks both as one
        transfer and clears their category.
      </p>

      {error && <p className="form-error mb-3" role="alert">{error}</p>}
      {!result && !error && <p className="text-muted">Looking for pairs…</p>}

      {result && result.pairs.length === 0 && (
        <p>No unlinked transfer pairs found.</p>
      )}

      {result && result.pairs.length > 0 && (
        <ul className="transfer-pair-list">
          {result.pairs.map((p) => {
            const key = pairKey(p.out.id, p.in.id);
            return (
              <li key={key}>
                <label className="transfer-pair">
                  <input type="checkbox" checked={checked.has(key)} onChange={() => toggle(key)} />
                  <Leg row={p.out} label="From" />
                  <span className="transfer-pair-amount">
                    <TxAmount amount={p.out.amount} isCredit={false} type="transfer" />
                    {p.daysApart > 0 && <span className="transfer-leg-meta">{pluralize(p.daysApart, 'day')} apart</span>}
                  </span>
                  <Leg row={p.in} label="To" />
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {result && result.unpaired.length > 0 && (
        <details className="mt-4">
          <summary className="text-muted">
            {pluralize(result.unpaired.length, 'transfer')} with no linked partner
          </summary>
          <p className="form-hint">
            These are already marked as transfers, so they don&apos;t count as spending or income, but their other leg wasn&apos;t
            found, usually because that account&apos;s statement for those dates isn&apos;t imported. Importing it lets them be paired here.
          </p>
          <ul className="transfer-ambiguous-list">
            {result.unpaired.map((row) => (
              <li key={row.id}>
                <span className="transfer-leg-meta">{formatRowDate(row.date)}</span>
                <span className="transfer-leg-desc" title={row.description}>{row.description}</span>
                <AccountName account={{ name: row.accountName, color: row.accountColor }} className="transfer-leg-meta" />
                <TxAmount amount={row.amount} isCredit={row.isCredit} type="transfer" />
                <span className="transfer-leg-meta">{row.isCredit ? 'in' : 'out'}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {result && result.ambiguous.length > 0 && (
        <details className="mt-4">
          <summary className="text-muted">
            {pluralize(result.ambiguous.length, 'row')} with more than one possible match
          </summary>
          <p className="form-hint">
            Link these one at a time: click the row&apos;s Type cell and choose Transfer to pick its partner.
          </p>
          <ul className="transfer-ambiguous-list">
            {result.ambiguous.map(({ row, candidates }) => (
              <li key={row.id}>
                <span className="transfer-leg-meta">{formatRowDate(row.date)}</span>
                <span className="transfer-leg-desc" title={row.description}>{row.description}</span>
                <AccountName account={{ name: row.accountName, color: row.accountColor }} className="transfer-leg-meta" />
                <TxAmount amount={row.amount} isCredit={row.isCredit} />
                <span className="transfer-leg-meta">{pluralize(candidates, 'match', 'matches')}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Modal>
  );
}

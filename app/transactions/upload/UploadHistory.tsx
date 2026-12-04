'use client';

import { Fragment, useState, useTransition } from 'react';
import Link from 'next/link';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import Icon from '@/app/components/Icon';
import { deleteUpload } from '@/lib/actions/uploads';
import { formatRowDate } from '@/lib/utils/date';
import { formatMoney } from '@/lib/utils/amount';
import { pluralize } from '@/lib/utils/text';
import DetailField from '@/app/components/DetailField';
import { useAction } from '@/app/components/useAction';
import AccountName from '@/app/components/AccountDot';

export type UploadRow = {
  id: number;
  accountName: string;
  accountColor: string | null;
  fileName: string | null;
  templateName: string | null;
  isLegacy: boolean;
  /** ISO timestamp; rendered in the viewer's local time. */
  uploadedAt: string;
  rowCount: number;
  importedCount: number;
  skippedCount: number;
  failedCount: number;
  transactionCount: number;
  fileMinDate: string | null;
  fileMaxDate: string | null;
  minDate: string | null;
  maxDate: string | null;
  debitTotal: number;
  creditTotal: number;
  transferCount: number;
  uncategorizedCount: number;
};

const COLUMN_COUNT = 9;

function dateRange(min: string | null, max: string | null) {
  if (!min || !max) return null;
  const a = formatRowDate(min);
  const b = formatRowDate(max);
  return a === b ? a : `${a} – ${b}`;
}

export default function UploadHistory({ uploads }: { uploads: UploadRow[] }) {
  const [isPending, startTransition] = useTransition();
  const run = useAction();
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const toggle = (id: number) =>
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const handleDelete = (id: number) => {
    setDeletingId(id);
    startTransition(async () => {
      await run(() => deleteUpload(id), { success: 'Deleted the upload and its transactions', error: "Couldn't delete the upload. Nothing was changed." });
      setDeletingId(null);
    });
  };

  if (uploads.length === 0) {
    return <div className="card empty-state"><p>No uploads yet.</p></div>;
  }

  return (
    <div className="table-container">
      <table className="table table-uploads">
        <thead>
          <tr>
            <th className="col-expand"><span className="sr-only">Details</span></th>
            <th>Uploaded</th>
            <th>Account</th>
            <th>File</th>
            <th title="Earliest – latest date of every row in the CSV, including rows skipped as duplicates">
              File dates
            </th>
            <th title="Earliest – latest date of the transactions this upload actually added (after dedup)">
              Imported dates
            </th>
            <th className="num">Transactions</th>
            <th className="num">Uncategorized</th>
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {uploads.map(u => {
            const uploaded = new Date(u.uploadedAt);
            const viewHref = `/transactions?uploadId=${u.id}`;
            const removedSince = u.importedCount - u.transactionCount;
            const isOpen = expanded.has(u.id);
            const fileRange = dateRange(u.fileMinDate, u.fileMaxDate);
            const importedRange = dateRange(u.minDate, u.maxDate);
            return (
              <Fragment key={u.id}>
                <tr
                  className={[isOpen && 'upload-row-open', deletingId === u.id && 'is-busy'].filter(Boolean).join(' ') || undefined}
                >
                  <td>
                    <button
                      type="button"
                      className="upload-expand-btn"
                      onClick={() => toggle(u.id)}
                      aria-expanded={isOpen}
                      aria-label={isOpen ? 'Hide details' : 'Show details'}
                      title={isOpen ? 'Hide details' : 'Show details'}
                    >
                      {isOpen ? '▾' : '▸'}
                    </button>
                  </td>
                  <td className="nowrap" suppressHydrationWarning>
                    {u.isLegacy
                      ? uploaded.toLocaleDateString()
                      : uploaded.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                  </td>
                  <td><AccountName account={{ name: u.accountName, color: u.accountColor }} /></td>
                  <td className="wrap">
                    {u.isLegacy ? (
                      <span
                        className="badge"
                        title="Recorded before upload tracking existed — grouped by account and entry date, so manually added transactions from that day are included."
                      >
                        Legacy
                      </span>
                    ) : (
                      <span className="break-all">{u.fileName ?? <em>unknown</em>}</span>
                    )}
                  </td>
                  <td className="wrap">{fileRange ?? <span className="text-muted">—</span>}</td>
                  <td className="wrap">
                    {importedRange ?? <span className="text-muted">{u.isLegacy ? '—' : 'nothing new'}</span>}
                  </td>
                  <td className="num">
                    {u.transactionCount > 0 ? (
                      <Link href={viewHref}>{u.transactionCount.toLocaleString()}</Link>
                    ) : (
                      0
                    )}
                  </td>
                  <td className="num">
                    {u.uncategorizedCount > 0 ? (
                      <Link href={`${viewHref}&uncategorized=true`}>{u.uncategorizedCount.toLocaleString()}</Link>
                    ) : (
                      0
                    )}
                  </td>
                  <td>
                    <ConfirmDeleteButton
                      onClick={() => handleDelete(u.id)}
                      disabled={isPending}
                      className="icon-btn icon-btn-danger"
                      label={<Icon name="trash" />}
                      confirmLabel={u.transactionCount > 0 ? `Delete ${pluralize(u.transactionCount, 'transaction')}?` : 'Remove?'}
                      title="Permanently delete this upload and every transaction it imported"
                    />
                  </td>
                </tr>
                {isOpen && (
                  <tr className="upload-detail-row">
                    <td colSpan={COLUMN_COUNT}>
                      <div className="upload-details">
                        <DetailField label="CSV rows">
                          {u.isLegacy ? (
                            <span className="text-muted">not recorded</span>
                          ) : (
                            <>
                              {u.rowCount} total · {u.importedCount} new · {u.skippedCount} duplicate ·{' '}
                              <span className={u.failedCount > 0 ? 'text-danger' : undefined}>
                                {u.failedCount} failed
                              </span>
                            </>
                          )}
                        </DetailField>
                        <DetailField label="Money out">{formatMoney(u.debitTotal)}</DetailField>
                        <DetailField label="Money in">{formatMoney(u.creditTotal)}</DetailField>
                        <DetailField label="Transfers">{u.transferCount}</DetailField>
                        {removedSince > 0 && (
                          <DetailField label="Deleted since upload">{removedSince}</DetailField>
                        )}
                        <DetailField label="Template">
                          {u.templateName ?? <span className="text-muted">none</span>}
                        </DetailField>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

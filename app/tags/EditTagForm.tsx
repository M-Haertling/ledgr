'use client';

import { useState } from 'react';
import Link from 'next/link';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import { useAction } from '@/app/components/useAction';
import Icon from '@/app/components/Icon';

type Tag = { id: number; name: string };

/** One Tags table row (`<tr>`): name, linked categories (passed as children), usage, and the shared edit/delete actions. */
export default function EditTagForm({
  tag,
  updateAction,
  deleteAction,
  transactionCount,
  columnCount,
  children,
}: {
  tag: Tag;
  updateAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
  transactionCount: number;
  columnCount: number;
  /** The linked-categories cell content. */
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const run = useAction();

  if (editing) {
    return (
      <tr>
        <td colSpan={columnCount} className="setup-edit-cell">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const result = await run(() => updateAction(formData), { error: "Couldn't save the tag. Nothing was changed." });
              if (result.ok) setEditing(false);
            }}
            className="inline-edit-form"
          >
            <input type="text" name="name" defaultValue={tag.name} className="form-input" aria-label="Tag name" required autoFocus />
            <button type="submit" className="btn btn-primary btn-sm">Save</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </form>
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td><div className="setup-name">#{tag.name}</div></td>
      <td className="wrap">{children}</td>
      <td className="num">
        {transactionCount === 0
          ? <span className="text-muted">—</span>
          : <Link href={`/transactions?tagIds=${tag.id}`} title={`View transactions tagged #${tag.name}`}>{transactionCount.toLocaleString()}</Link>}
      </td>
      <td>
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setEditing(true)}
            title="Edit"
            aria-label={`Edit ${tag.name}`}
          >
            <Icon name="edit" />
          </button>
          <ConfirmDeleteButton
            action={deleteAction}
            className="icon-btn icon-btn-danger"
            label={<Icon name="trash" />}
            confirmLabel="Delete?"
            title="Delete (click twice)"
          />
        </div>
      </td>
    </tr>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import ColorPicker from '@/app/components/ColorPicker';
import { PALETTE } from '@/lib/utils/palette';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import { useAction } from '@/app/components/useAction';
import Icon from '@/app/components/Icon';
import { formatMoney } from '@/lib/utils/amount';
import type { CategoryUsage } from '@/lib/utils/categoryUsage';
import CategoryDot from '@/app/components/CategoryDot';

type Category = { id: number; name: string; color: string | null; parentId?: number | null };
type ParentOption = { id: number; name: string; isGroup?: boolean };

/**
 * One Categories table row (`<tr>`): color, name, usage numbers and the shared
 * edit/delete actions. A parent row (`collapsible`) also carries the group toggle.
 */
export default function EditCategoryForm({
  category,
  parentOptions,
  updateAction,
  deleteAction,
  usage,
  columnCount,
  indent = false,
  collapsible,
}: {
  category: Category;
  parentOptions: ParentOption[];
  updateAction: (formData: FormData) => Promise<void>;
  deleteAction: (formData: FormData) => Promise<void>;
  usage: CategoryUsage;
  columnCount: number;
  /** Child of a group: indent the name. */
  indent?: boolean;
  /** Parent of a group: show a caret that collapses the child rows. */
  collapsible?: { collapsed: boolean; childCount: number; onToggle: () => void };
}) {
  const [editing, setEditing] = useState(false);
  const run = useAction();
  const [color, setColor] = useState(category.color || PALETTE[0].color);

  if (editing) {
    return (
      <tr>
        <td colSpan={columnCount} className="setup-edit-cell">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const formData = new FormData(e.currentTarget);
              const result = await run(() => updateAction(formData), { error: "Couldn't save the category. Nothing was changed." });
              if (result.ok) setEditing(false);
            }}
            className="inline-edit-form"
          >
            <input type="text" name="name" defaultValue={category.name} className="form-input" aria-label="Category name" required autoFocus />
            {parentOptions.length > 0 && (
              <select name="parentId" className="form-select" aria-label="Group" defaultValue={category.parentId ?? ''}>
                <option value="">No group</option>
                {(() => {
                  const opts = parentOptions.filter(p => p.id !== category.id);
                  const groups = opts.filter(p => p.isGroup);
                  const others = opts.filter(p => !p.isGroup);
                  return (
                    <>
                      {groups.length > 0 && (
                        <optgroup label="Existing groups">
                          {groups.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </optgroup>
                      )}
                      {others.length > 0 && (
                        <optgroup label="Other categories">
                          {others.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </optgroup>
                      )}
                    </>
                  );
                })()}
              </select>
            )}
            <ColorPicker name="color" value={color} onChange={setColor} />
            <button type="submit" className="btn btn-primary btn-sm">Save</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </form>
        </td>
      </tr>
    );
  }

  const rolledUp = collapsible ? ` (includes ${collapsible.childCount} in this group)` : '';
  return (
    <tr className={collapsible ? 'setup-parent-row' : undefined}>
      <td className={indent ? 'setup-indent' : undefined}>
        <div className="setup-name">
          {collapsible && (
            <button
              type="button"
              className="setup-group-toggle"
              onClick={collapsible.onToggle}
              aria-expanded={!collapsible.collapsed}
              aria-label={`${collapsible.collapsed ? 'Expand' : 'Collapse'} ${category.name}`}
            >
              <span className="setup-group-caret">{collapsible.collapsed ? '▸' : '▾'}</span>
            </button>
          )}
          <CategoryDot color={category.color} />
          <span className="text-ellipsis">{category.name}</span>
          {collapsible && <span className="setup-group-count">{collapsible.childCount}</span>}
        </div>
      </td>
      <td className="num" title={`Transactions${rolledUp}`}>
        {usage.transactionCount === 0
          ? <span className="text-muted">—</span>
          : <Link href={`/transactions?categoryIds=${category.id}`}>{usage.transactionCount.toLocaleString()}</Link>}
      </td>
      <td className="num" title={`Net spend this year${rolledUp}`}>
        {usage.ytdSpend === 0
          ? <span className="text-muted">—</span>
          : <Link href={`/transactions?categoryIds=${category.id}&period=ytd`} className="num-link">{formatMoney(usage.ytdSpend)}</Link>}
      </td>
      <td className="num" title={`Rules that assign this category${rolledUp}`}>
        {usage.ruleCount === 0 ? <span className="text-muted">—</span> : usage.ruleCount}
      </td>
      <td>
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setEditing(true)}
            title="Edit"
            aria-label={`Edit ${category.name}`}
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

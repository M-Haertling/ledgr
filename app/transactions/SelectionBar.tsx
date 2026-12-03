'use client';

import { useState, useTransition } from 'react';
import Modal from '@/app/components/Modal';
import { useAction } from '@/app/components/useAction';
import { useToast } from '@/app/components/Toast';
import CategorySelectOptions from '@/app/automation/CategorySelectOptions';
import {
  bulkSetCategory,
  restoreTransactionCategories,
  bulkAddTag,
  bulkRemoveTag,
  bulkMarkAsTransfer,
  undoMarkAsTransfer,
} from '@/lib/actions/transactions';
import { pluralize } from '@/lib/utils/text';
import { useMakeRule, type RuleDialogData } from './MakeRuleContext';

type SelectedRow = { id: number; description: string; categoryId: number | null; type: string; isSplit: boolean };

/** " · 2 skipped (transfers or split parents)" when anything was skipped. */
const skippedNote = (n: number, why: string) => (n > 0 ? ` · ${pluralize(n, 'row')} skipped (${why})` : '');

/**
 * The sticky bar shown while rows are selected: bulk Set category, Add tag and
 * Mark as transfer (each reports what it changed and skipped, with Undo), Make
 * a rule for a single selected row, and Add to activity.
 */
export default function SelectionBar({
  rows,
  ruleData,
  onAddToActivity,
  onClear,
}: {
  /** The selected rows on this page. */
  rows: SelectedRow[];
  ruleData: RuleDialogData;
  onAddToActivity: () => void;
  onClear: () => void;
}) {
  const run = useAction();
  const toast = useToast();
  const makeRule = useMakeRule();
  const [dialog, setDialog] = useState<'category' | 'tag' | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [tagId, setTagId] = useState('');
  const [isPending, startTransition] = useTransition();
  const ids = rows.map((r) => r.id);
  const single = rows.length === 1 ? rows[0] : null;

  const applyCategory = () => startTransition(async () => {
    const next = categoryId ? parseInt(categoryId) : null;
    const name = ruleData.categoryOptions.find((c) => c.id === next)?.name;
    const result = await run(() => bulkSetCategory(ids, next), { error: "Couldn't set the category. Nothing was changed." });
    if (!result.ok) return;
    const { changed, skipped } = result.value;
    setDialog(null);
    onClear();
    toast(
      `${name ? `Set ${name} on` : 'Cleared the category on'} ${pluralize(changed.length, 'transaction')}${skippedNote(skipped, 'transfers or split parents')}`,
      'success',
      changed.length > 0
        ? { actions: [{ label: 'Undo', onClick: () => { void run(() => restoreTransactionCategories(changed), { success: 'Categories restored', error: "Couldn't undo the change." }); } }] }
        : undefined,
    );
  });

  const applyTag = () => startTransition(async () => {
    const id = parseInt(tagId);
    const name = ruleData.tags.find((t) => t.id === id)?.name;
    const result = await run(() => bulkAddTag(ids, id), { error: `Couldn't add #${name}. Nothing was changed.` });
    if (!result.ok) return;
    const { added, alreadyTagged } = result.value;
    setDialog(null);
    onClear();
    toast(
      `Added #${name} to ${pluralize(added.length, 'transaction')}${alreadyTagged > 0 ? ` · ${alreadyTagged} already had it` : ''}`,
      'success',
      added.length > 0
        ? { actions: [{ label: 'Undo', onClick: () => { void run(() => bulkRemoveTag(added, id), { success: `Removed #${name} again`, error: "Couldn't undo the change." }); } }] }
        : undefined,
    );
  });

  const markTransfers = () => startTransition(async () => {
    const result = await run(() => bulkMarkAsTransfer(ids), { error: "Couldn't mark them as transfers. Nothing was changed." });
    if (!result.ok) return;
    const { changed, skipped } = result.value;
    onClear();
    toast(
      `${pluralize(changed.length, 'transaction')} marked as transfer${skippedNote(skipped, 'already transfers or split')}. Link the other sides with Find transfer pairs (⋯ menu).`,
      'success',
      changed.length > 0
        ? { actions: [{ label: 'Undo', onClick: () => { void run(() => undoMarkAsTransfer(changed), { success: 'Transfers changed back', error: "Couldn't undo the change." }); } }] }
        : undefined,
    );
  });

  // The dialogs are siblings of the sticky bar, not children: the bar is its own
  // stacking context, which would trap their backdrops under the nav bar.
  return (
    <>
    <div className="selection-bar">
      <span className="font-semibold">
        {rows.length} selected <span className="text-muted text-sm">(this page)</span>
      </span>
      <span className="flex-1" />
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setCategoryId(''); setDialog('category'); }} disabled={isPending}>
        Set category…
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setTagId(''); setDialog('tag'); }} disabled={isPending || ruleData.tags.length === 0}
        title={ruleData.tags.length === 0 ? 'Create a tag first (Tags page or a row’s tag button)' : undefined}>
        Add tag…
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={markTransfers} disabled={isPending}>
        Mark as transfer
      </button>
      {single && makeRule && single.type !== 'transfer' && !single.isSplit && (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => makeRule({ description: single.description, categoryId: single.categoryId })}
          disabled={isPending}
        >
          Make a rule…
        </button>
      )}
      <button type="button" className="btn btn-primary btn-sm" onClick={onAddToActivity} disabled={isPending}>
        Add to activity…
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onClear} disabled={isPending}>
        Clear
      </button>
    </div>

      <Modal
        open={dialog === 'category'}
        onClose={() => setDialog(null)}
        title={`Set category on ${pluralize(rows.length, 'transaction')}`}
        width={440}
        busy={isPending}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)} disabled={isPending}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={applyCategory} disabled={isPending}>
              {isPending ? 'Saving…' : categoryId ? 'Set category' : 'Clear category'}
            </button>
          </>
        }
      >
        <label className="form-label" htmlFor="bulk-category">Category</label>
        <select id="bulk-category" className="form-select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Uncategorized</option>
          <CategorySelectOptions options={ruleData.categoryOptions} />
        </select>
        <p className="form-hint mt-2">Transfers and split parents are skipped. The category&apos;s auto-tags are added too.</p>
      </Modal>

      <Modal
        open={dialog === 'tag'}
        onClose={() => setDialog(null)}
        title={`Add a tag to ${pluralize(rows.length, 'transaction')}`}
        width={440}
        busy={isPending}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)} disabled={isPending}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={applyTag} disabled={isPending || !tagId}>
              {isPending ? 'Saving…' : 'Add tag'}
            </button>
          </>
        }
      >
        <label className="form-label" htmlFor="bulk-tag">Tag</label>
        <select id="bulk-tag" className="form-select" value={tagId} onChange={(e) => setTagId(e.target.value)}>
          <option value="">Choose a tag…</option>
          {ruleData.tags.map((t) => <option key={t.id} value={t.id}>#{t.name}</option>)}
        </select>
      </Modal>
    </>
  );
}

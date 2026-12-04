'use client';

import { useEffect, useRef, useState } from 'react';
import { updateTransactionCategory } from '@/lib/actions/transactions';
import CategoryDot from '@/app/components/CategoryDot';
import { useAction } from '@/app/components/useAction';
import { useToast } from '@/app/components/Toast';
import { useMakeRule } from './MakeRuleContext';

type Category = { id: number; name: string; color: string | null; parentId?: number | null; parentName?: string | null };

function groupByParent(cats: Category[]): { parentName: string | null; items: Category[] }[] {
  const groups = new Map<string, { parentName: string | null; items: Category[] }>();
  for (const cat of cats) {
    const key = cat.parentName ?? '';
    if (!groups.has(key)) groups.set(key, { parentName: cat.parentName ?? null, items: [] });
    groups.get(key)!.items.push(cat);
  }
  const result = Array.from(groups.values());
  result.sort((a, b) => {
    if (a.parentName === null && b.parentName !== null) return 1;
    if (a.parentName !== null && b.parentName === null) return -1;
    return (a.parentName ?? '').localeCompare(b.parentName ?? '');
  });
  return result;
}

export default function CategoryPicker({
  transactionId,
  description,
  currentCategoryId,
  categories,
  suggestedCategoryIds = [],
  transactionType,
  isSplit = false,
}: {
  transactionId: number;
  /** Used to suggest a rule pattern from the change's toast. */
  description: string;
  currentCategoryId: number | null;
  categories: Category[];
  suggestedCategoryIds?: number[];
  transactionType: string;
  isSplit?: boolean;
}) {
  if (transactionType === 'transfer') return <span className="inline-static">— N/A (transfer) —</span>;
  if (isSplit) return <span className="inline-static">— Split —</span>;

  return (
    <CategoryEditor
      transactionId={transactionId}
      description={description}
      currentCategoryId={currentCategoryId}
      categories={categories}
      suggestedCategoryIds={suggestedCategoryIds}
    />
  );
}

/**
 * Plain text (or an accent "Uncategorized" chip) that turns into a dropdown when
 * clicked (Enter/Space too — it's a button). Not on focus, so tabbing through the
 * table doesn't open a dropdown on every row.
 */
function CategoryEditor({
  transactionId,
  description,
  currentCategoryId,
  categories,
  suggestedCategoryIds,
}: {
  transactionId: number;
  description: string;
  currentCategoryId: number | null;
  categories: Category[];
  suggestedCategoryIds: number[];
}) {
  const toast = useToast();
  const makeRule = useMakeRule();
  const [editing, setEditing] = useState(false);
  const run = useAction();
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (!editing) return;
    selectRef.current?.focus();
    try { selectRef.current?.showPicker?.(); } catch { /* needs a user gesture in some browsers */ }
  }, [editing]);

  const current = categories.find(c => c.id === currentCategoryId);

  // The button stays rendered (hidden while editing) so it keeps holding the cell's
  // size; the select is overlaid on it instead of replacing it, so opening the
  // dropdown doesn't widen the column.
  const button = (
    <button
      type="button"
      className={`inline-edit${current ? '' : ' chip-accent'}`}
      onClick={() => setEditing(true)}
      title="Change category"
      tabIndex={editing ? -1 : undefined}
      aria-hidden={editing || undefined}
    >
      {current ? (
        <>
          <CategoryDot color={current.color} />
          {current.name}
        </>
      ) : 'Uncategorized'}
    </button>
  );

  if (!editing) return <span className="inline-swap">{button}</span>;

  const suggested = suggestedCategoryIds
    .map(id => categories.find(c => c.id === id))
    .filter((c): c is Category => !!c);
  const suggestedIds = new Set(suggestedCategoryIds);
  const rest = categories.filter(c => !suggestedIds.has(c.id));
  const grouped = groupByParent(rest);

  const renderGroup = (items: Category[], label: string) => (
    <optgroup key={label} label={label}>
      {items.map(cat => (
        <option key={cat.id} value={cat.id}>{cat.name}</option>
      ))}
    </optgroup>
  );

  return (
    <span className="inline-swap is-editing">
      {button}
      <select
        ref={selectRef}
        className="form-select form-select-inline"
        value={currentCategoryId ?? ''}
        onBlur={() => setEditing(false)}
        onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false); }}
        onChange={async (e) => {
          const val = e.target.value;
          setEditing(false);
          const previous = currentCategoryId;
          const next = val ? parseInt(val) : null;
          const result = await run(() => updateTransactionCategory(transactionId, next), {
            error: "Couldn't change the category. Nothing was changed.",
          });
          if (!result.ok) return;
          const name = categories.find(c => c.id === next)?.name;
          toast(name ? `Categorized as ${name}` : 'Category cleared', 'success', {
            actions: [
              {
                label: 'Undo',
                onClick: () => { void run(() => updateTransactionCategory(transactionId, previous), { success: 'Category change undone', error: "Couldn't undo the change." }); },
              },
              ...(makeRule && next != null
                ? [{ label: 'Make a rule', onClick: () => makeRule({ description, categoryId: next }) }]
                : []),
            ],
          });
        }}
      >
        <option value="">Uncategorized</option>
        {suggested.length > 0 && (
          <optgroup label="Suggested">
            {suggested.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </optgroup>
        )}
        {grouped.map(group =>
          group.parentName
            ? renderGroup(group.items, group.parentName)
            : group.items.length > 0
              ? renderGroup(group.items, suggested.length > 0 ? 'All categories' : 'Ungrouped')
              : null
        )}
      </select>
    </span>
  );
}

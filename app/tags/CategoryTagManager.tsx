'use client';

import CategoryDot from '@/app/components/CategoryDot';
import Modal from '@/app/components/Modal';
import { useAction } from '@/app/components/useAction';
import { useEffect, useRef, useState } from 'react';
import { attachTagToCategory, countTaggedInCategory, detachTagFromCategory } from '@/lib/actions/tags';
import { pluralize } from '@/lib/utils/text';

type Category = { id: number; name: string; color: string | null };

/**
 * A tag's auto-tag categories: dot + name chips with remove buttons, and a
 * "+ Link category" menu. Linking also tags the category's existing
 * transactions; unlinking asks whether to take the tag back off them.
 */
export default function CategoryTagManager({
  tagId,
  tagName,
  allCategories,
  linkedCategoryIds,
}: {
  tagId: number;
  tagName: string;
  allCategories: Category[];
  linkedCategoryIds: number[];
}) {
  const run = useAction();
  const [linked, setLinked] = useState<number[]>(linkedCategoryIds);
  const [pending, setPending] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // The panel is position: fixed (the table container scrolls and would clip an absolute one).
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  // Unlink confirmation: the category and how many of its transactions carry the tag.
  const [confirm, setConfirm] = useState<{ category: Category; tagged: number } | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    const close = () => setMenuOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menuOpen]);

  const unlinkedCategories = allCategories.filter(c => !linked.includes(c.id));

  async function handleAttach(category: Category) {
    setPending(category.id);
    const result = await run(() => attachTagToCategory(tagId, category.id), {
      success: (n) => n > 0
        ? `Linked ${category.name} and tagged ${pluralize(n, 'transaction')} with #${tagName}`
        : `Linked ${category.name}`,
      error: `Couldn't link ${category.name}.`,
    });
    if (result.ok) setLinked(prev => [...prev, category.id]);
    setPending(null);
  }

  /** Unlink; when the category's transactions carry the tag, ask what to do with it first. */
  async function requestDetach(category: Category) {
    setPending(category.id);
    const result = await run(() => countTaggedInCategory(tagId, category.id), { error: `Couldn't unlink ${category.name}.` });
    setPending(null);
    if (!result.ok) return;
    if (result.value === 0) await detach(category, false);
    else setConfirm({ category, tagged: result.value });
  }

  async function detach(category: Category, removeFromTransactions: boolean) {
    setPending(category.id);
    const result = await run(() => detachTagFromCategory(tagId, category.id, removeFromTransactions), {
      success: (removed) => removed > 0
        ? `Unlinked ${category.name} and removed #${tagName} from ${pluralize(removed, 'transaction')}`
        : `Unlinked ${category.name}`,
      error: `Couldn't unlink ${category.name}. Nothing was changed.`,
    });
    if (result.ok) setLinked(prev => prev.filter(id => id !== category.id));
    setPending(null);
    setConfirm(null);
  }

  return (
    <div className="flex flex-wrap gap-2 items-center">
      {linked.map(cid => {
        const cat = allCategories.find(c => c.id === cid);
        if (!cat) return null;
        return (
          <span key={cid} className="tag-badge category-chip">
            <CategoryDot color={cat.color} />
            {cat.name}
            <button
              type="button"
              className="tag-badge-remove"
              onClick={() => requestDetach(cat)}
              disabled={pending === cid}
              aria-label={`Unlink ${cat.name}`}
              title="Remove category link"
            >
              ×
            </button>
          </span>
        );
      })}
      {unlinkedCategories.length > 0 && (
        <div className="link-menu" ref={menuRef}>
          <button
            type="button"
            className="filter-chip"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setMenuPos({ left: r.left, top: r.bottom + 4 });
              setMenuOpen(o => !o);
            }}
          >
            + Link category
          </button>
          {menuOpen && menuPos && (
            <div className="link-menu-panel" role="menu" style={{ left: menuPos.left, top: menuPos.top }}>
              <p className="link-menu-hint">Also tags the category&apos;s existing transactions.</p>
              {unlinkedCategories.map(c => (
                <button
                  key={c.id}
                  type="button"
                  role="menuitem"
                  className="overflow-menu-item category-chip-option"
                  onClick={() => { setMenuOpen(false); handleAttach(c); }}
                >
                  <CategoryDot color={c.color} />
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {linked.length === 0 && unlinkedCategories.length === 0 && (
        <span className="form-hint">No categories available</span>
      )}

      <Modal
        open={confirm != null}
        onClose={() => setConfirm(null)}
        title={confirm ? `Unlink ${confirm.category.name}` : ''}
        width={540}
        busy={pending != null}
        footer={confirm && (
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)} disabled={pending != null}>
              Cancel
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => detach(confirm.category, false)} disabled={pending != null}>
              Keep tags
            </button>
            <button type="button" className="btn btn-danger" onClick={() => detach(confirm.category, true)} disabled={pending != null}>
              Remove tags
            </button>
          </>
        )}
      >
        {confirm && (
          <p>
            {pluralize(confirm.tagged, 'transaction')} in <strong>{confirm.category.name}</strong> {confirm.tagged === 1 ? 'has' : 'have'}{' '}
            <strong>#{tagName}</strong>. Linking added it to them, but some may have been tagged by hand or by a rule.
            Remove it from all {pluralize(confirm.tagged, 'transaction')}, or keep the tags and only stop tagging new ones?
          </p>
        )}
      </Modal>
    </div>
  );
}

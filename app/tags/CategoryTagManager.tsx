'use client';

import CategoryDot from '@/app/components/CategoryDot';
import { useEffect, useRef, useState } from 'react';
import { attachTagToCategory, detachTagFromCategory } from '@/lib/actions/tags';

type Category = { id: number; name: string; color: string | null };

/** A tag's auto-tag categories: dot + name chips with remove buttons, and a "+ Link category" menu. */
export default function CategoryTagManager({
  tagId,
  allCategories,
  linkedCategoryIds,
}: {
  tagId: number;
  allCategories: Category[];
  linkedCategoryIds: number[];
}) {
  const [linked, setLinked] = useState<number[]>(linkedCategoryIds);
  const [pending, setPending] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // The panel is position: fixed (the table container scrolls and would clip an absolute one).
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);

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

  async function handleAttach(categoryId: number) {
    setPending(categoryId);
    await attachTagToCategory(tagId, categoryId);
    setLinked(prev => [...prev, categoryId]);
    setPending(null);
  }

  async function handleDetach(categoryId: number) {
    setPending(categoryId);
    await detachTagFromCategory(tagId, categoryId);
    setLinked(prev => prev.filter(id => id !== categoryId));
    setPending(null);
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
              onClick={() => handleDetach(cid)}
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
              {unlinkedCategories.map(c => (
                <button
                  key={c.id}
                  type="button"
                  role="menuitem"
                  className="overflow-menu-item category-chip-option"
                  onClick={() => { setMenuOpen(false); handleAttach(c.id); }}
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
    </div>
  );
}

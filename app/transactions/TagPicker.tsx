'use client';

import Icon from '@/app/components/Icon';
import Modal from '@/app/components/Modal';
import { useAction } from '@/app/components/useAction';
import { useState } from 'react';
import { attachTag, detachTag, createTagDirect } from '@/lib/actions/tags';

type Tag = { id: number; name: string };
/** A tag as attached to a transaction, via the join row. */
type AttachedTag = { tagId: number; tag: Tag };

export default function TagPicker({
  transactionId,
  allTags,
  currentTags,
  inheritedTags = [],
}: {
  transactionId: number;
  allTags: Tag[];
  currentTags: AttachedTag[];
  /**
   * Tags on this row's split parent. A line item effectively inherits them for
   * filtering, so they're shown here read-only — they're edited on the parent.
   */
  inheritedTags?: AttachedTag[];
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tags, setTags] = useState<AttachedTag[]>(currentTags);
  // Follow the server's tags when they change underneath us (a bulk action, Undo).
  const incomingKey = currentTags.map(t => t.tagId).sort((a, b) => a - b).join(',');
  const [syncedKey, setSyncedKey] = useState(incomingKey);
  if (incomingKey !== syncedKey) {
    setSyncedKey(incomingKey);
    setTags(currentTags);
  }
  const [knownTags, setKnownTags] = useState<Tag[]>(allTags);
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState(false);
  const run = useAction();

  // Inherited tags already applied directly would render twice.
  const inheritedOnly = inheritedTags.filter(
    it => !tags.some(ct => ct.tagId === it.tagId),
  );
  const hasTags = tags.length > 0 || inheritedOnly.length > 0;

  const availableTags = knownTags.filter(
    tag =>
      !tags.some(ct => ct.tagId === tag.id) &&
      tag.name.toLowerCase().includes(search.toLowerCase())
  );

  const exactMatch = knownTags.some(
    tag => tag.name.toLowerCase() === search.trim().toLowerCase()
  );

  const handleAttach = async (tag: Tag) => {
    setPending(true);
    const result = await run(() => attachTag(transactionId, tag.id), { error: `Couldn't add #${tag.name}.` });
    if (result.ok) {
      setTags(prev => [...prev, { tagId: tag.id, tag }]);
      setSearch('');
    }
    setPending(false);
  };

  const handleDetach = async (tagId: number) => {
    setPending(true);
    const result = await run(() => detachTag(transactionId, tagId), { error: "Couldn't remove the tag." });
    if (result.ok) setTags(prev => prev.filter(ct => ct.tagId !== tagId));
    setPending(false);
  };

  const handleCreate = async () => {
    const name = search.trim();
    if (!name) return;
    setPending(true);
    const result = await run(async () => {
      const tag = await createTagDirect(name);
      await attachTag(transactionId, tag.id);
      return tag;
    }, { error: `Couldn't create #${name}.` });
    if (result.ok) {
      const tag = result.value;
      setKnownTags(prev => [...prev, tag]);
      setTags(prev => [...prev, { tagId: tag.id, tag }]);
      setSearch('');
    }
    setPending(false);
  };

  return (
    <>
      <button
        className={`tx-icon-btn${hasTags ? ' is-on' : ''}`}
        onClick={() => setDialogOpen(true)}
        aria-label={hasTags ? 'Edit tags' : 'Add tags'}
        title={
          hasTags
            ? `Tags: ${[
                ...tags.map(ct => ct.tag.name),
                ...inheritedOnly.map(it => `${it.tag.name} (inherited)`),
              ].join(', ')}`
            : 'Add tags'
        }
      >
        <Icon name="tag" filled={hasTags} />
      </button>

      <Modal
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Transaction tags"
        width={420}
        footer={
          <button className="btn btn-secondary" onClick={() => setDialogOpen(false)}>
            Close
          </button>
        }
      >
        <div className="dialog-section">
          <p className="section-label">Applied</p>
          {tags.length === 0 ? (
            <p className="form-hint">No tags applied.</p>
          ) : (
            <div className="chip-row">
              {tags.map(ct => (
                <span key={ct.tagId} className="tag-badge">
                  #{ct.tag.name}
                  <button
                    type="button"
                    className="tag-badge-remove"
                    onClick={() => handleDetach(ct.tagId)}
                    disabled={pending}
                    aria-label={`Remove #${ct.tag.name}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {inheritedOnly.length > 0 && (
          <div className="dialog-section">
            <p className="section-label">Inherited from split parent</p>
            <div className="chip-row">
              {inheritedOnly.map(it => (
                <span
                  key={`inherited-${it.tagId}`}
                  className="tag-badge is-inherited"
                  title="Applied to the parent transaction — edit it there"
                >
                  #{it.tag.name}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="dialog-section">
          <label className="section-label" htmlFor={`tag-search-${transactionId}`}>Add tag</label>
          <input
            id={`tag-search-${transactionId}`}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (availableTags.length === 1) handleAttach(availableTags[0]);
                else if (availableTags.length === 0 && search.trim() && !exactMatch) handleCreate();
              }
            }}
            placeholder="Search or create tag…"
            disabled={pending}
            className="form-input mb-2"
          />
          {(availableTags.length > 0 || (search.trim() && !exactMatch)) && (
            <div className="option-list">
              {availableTags.map(tag => (
                <button key={tag.id} type="button" className="option-list-item" onClick={() => handleAttach(tag)} disabled={pending}>
                  #{tag.name}
                </button>
              ))}
              {search.trim() && !exactMatch && (
                <button type="button" className="option-list-item is-create" onClick={handleCreate} disabled={pending}>
                  + Create &ldquo;{search.trim()}&rdquo;
                </button>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}

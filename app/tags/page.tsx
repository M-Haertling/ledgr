export const dynamic = 'force-dynamic';

import { db } from '@/lib/db';
import { tags, categories, categoryTags } from '@/lib/db/schema';
import { createTag, deleteTag, updateTag } from '@/lib/actions/tags';
import { desc } from 'drizzle-orm';
import EditTagForm from './EditTagForm';
import PageHeader from '@/app/components/PageHeader';
import NewItemDialog from '@/app/components/NewItemDialog';
import CategoryTagManager from './CategoryTagManager';
import SetupTable, { type SetupColumn } from '@/app/components/SetupTable';
import { getTagUsage } from '@/lib/api/usage';

const COLUMNS: SetupColumn[] = [
  { label: 'Tag', width: '12rem' },
  { label: 'Auto-tag categories' },
  { label: 'Transactions', width: '8rem', align: 'right' },
  { label: 'Actions', width: '6rem', srOnly: true },
];

export default async function TagsPage() {
  const [allTags, allCategories, allCategoryTags, tagUsage] = await Promise.all([
    db.query.tags.findMany({ orderBy: [desc(tags.createdAt)] }),
    db.select().from(categories).orderBy(categories.name),
    db.select().from(categoryTags),
    getTagUsage(),
  ]);

  // Build a map of tagId -> categoryIds
  const tagCategoryMap = new Map<number, number[]>();
  for (const ct of allCategoryTags) {
    const existing = tagCategoryMap.get(ct.tagId) ?? [];
    existing.push(ct.categoryId);
    tagCategoryMap.set(ct.tagId, existing);
  }

  return (
    <div>
      <PageHeader
        title="Tags"
        count={allTags.length}
        actions={
          <NewItemDialog label="New tag" title="New tag">
            <form action={createTag} className="dialog-form">
              <div className="form-group">
                <label htmlFor="name" className="form-label">Tag Name</label>
                <input type="text" id="name" name="name" className="form-input" placeholder="e.g. Personal, Business, Vacation" required />
              </div>
              <div className="dialog-form-actions">
                <button type="submit" className="btn btn-primary">Add tag</button>
              </div>
            </form>
          </NewItemDialog>
        }
      />

      {allTags.length === 0 ? (
        <div className="card">
          <p className="text-muted">No tags yet. Add one with the New tag button.</p>
        </div>
      ) : (
        <SetupTable columns={COLUMNS}>
          <tbody>
            {allTags.map((tag) => (
              <EditTagForm
                key={tag.id}
                tag={tag}
                updateAction={updateTag.bind(null, tag.id)}
                deleteAction={deleteTag.bind(null, tag.id)}
                transactionCount={tagUsage.get(tag.id) ?? 0}
                columnCount={COLUMNS.length}
              >
                <CategoryTagManager
                  tagId={tag.id}
                  allCategories={allCategories}
                  linkedCategoryIds={tagCategoryMap.get(tag.id) ?? []}
                />
              </EditTagForm>
            ))}
          </tbody>
        </SetupTable>
      )}
    </div>
  );
}

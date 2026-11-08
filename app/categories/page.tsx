export const dynamic = 'force-dynamic';

import { db } from '@/lib/db';
import { categories } from '@/lib/db/schema';
import { createCategory } from '@/lib/actions/categories';
import { asc } from 'drizzle-orm';
import CategoriesTable from './CategoriesTable';
import { getCategoryUsage } from '@/lib/api/usage';
import AddCategoryForm from './AddCategoryForm';
import PageHeader from '@/app/components/PageHeader';
import NewItemDialog from '@/app/components/NewItemDialog';

export default async function CategoriesPage() {
  const allCategories = await db.query.categories.findMany({
    orderBy: [asc(categories.name)],
    with: { children: true },
  });

  const usage = await getCategoryUsage();
  const usedColors = allCategories.map(c => c.color);
  const rootCategories = allCategories.filter(c => c.parentId === null);
  const parentOptions = rootCategories.map(c => ({ id: c.id, name: c.name, isGroup: c.children.length > 0 }));

  const parents = rootCategories.filter(c => c.children.length > 0);
  const orphans = rootCategories.filter(c => c.children.length === 0);

  return (
    <div>
      <PageHeader
        title="Categories"
        count={allCategories.length}
        actions={
          <NewItemDialog label="New category" title="New category" width={520}>
            <AddCategoryForm
              createAction={createCategory}
              usedColors={usedColors}
              parentOptions={parentOptions}
            />
          </NewItemDialog>
        }
      />

      {allCategories.length === 0 ? (
        <div className="card">
          <p className="text-muted">No categories yet. Add one with the New category button.</p>
        </div>
      ) : (
        <CategoriesTable
          parents={parents}
          orphans={orphans}
          parentOptions={parentOptions}
          usage={Object.fromEntries(usage)}
        />
      )}
    </div>
  );
}

'use client';

import { useState } from 'react';
import SetupTable, { type SetupColumn } from '@/app/components/SetupTable';
import { deleteCategory, updateCategory } from '@/lib/actions/categories';
import { sumUsage, type CategoryUsage } from '@/lib/utils/categoryUsage';
import EditCategoryForm from './EditCategoryForm';

type Category = { id: number; name: string; color: string | null; parentId: number | null };
type ParentOption = { id: number; name: string; isGroup: boolean };
export type CategoryGroup = Category & { children: Category[] };

const COLUMNS: SetupColumn[] = [
  { label: 'Category' },
  { label: 'Transactions', width: '8rem', align: 'right' },
  { label: 'Spent this year', width: '9.5rem', align: 'right' },
  { label: 'Rules', width: '5rem', align: 'right' },
  { label: 'Actions', width: '6rem', srOnly: true },
];

const NONE: CategoryUsage = { transactionCount: 0, ytdSpend: 0, ruleCount: 0 };

/** Categories as one compact table: collapsible parent groups, then ungrouped categories. */
export default function CategoriesTable({
  parents,
  orphans,
  parentOptions,
  usage,
}: {
  parents: CategoryGroup[];
  orphans: Category[];
  parentOptions: ParentOption[];
  /** categoryId → usage (a plain object so it can cross the server/client boundary). */
  usage: Record<number, CategoryUsage>;
}) {
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const toggle = (id: number) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const u = (id: number) => usage[id] ?? NONE;
  const row = (c: Category, extra: { indent?: boolean; usage?: CategoryUsage; options: ParentOption[]; collapsible?: Parameters<typeof EditCategoryForm>[0]['collapsible'] }) => (
    <EditCategoryForm
      key={c.id}
      category={c}
      parentOptions={extra.options}
      updateAction={updateCategory.bind(null, c.id)}
      deleteAction={deleteCategory.bind(null, c.id)}
      usage={extra.usage ?? u(c.id)}
      columnCount={COLUMNS.length}
      indent={extra.indent}
      collapsible={extra.collapsible}
    />
  );

  return (
    <SetupTable columns={COLUMNS}>
      <tbody>
        {parents.map((parent) => {
          const isCollapsed = collapsed.has(parent.id);
          const groupUsage = sumUsage([u(parent.id), ...parent.children.map((c) => u(c.id))]);
          return [
            row(parent, {
              options: [],
              usage: groupUsage,
              collapsible: { collapsed: isCollapsed, childCount: parent.children.length, onToggle: () => toggle(parent.id) },
            }),
            ...(isCollapsed ? [] : parent.children.map((child) => row(child, { options: parentOptions, indent: true }))),
          ];
        })}
        {orphans.length > 0 && parents.length > 0 && (
          <tr className="setup-group-row">
            <td colSpan={COLUMNS.length}>
              <span className="setup-group-toggle is-muted" style={{ cursor: 'default' }}>
                Ungrouped <span className="setup-group-count">{orphans.length}</span>
              </span>
            </td>
          </tr>
        )}
        {orphans.map((c) => row(c, { options: parentOptions }))}
      </tbody>
    </SetupTable>
  );
}

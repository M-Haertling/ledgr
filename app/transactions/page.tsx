export const dynamic = 'force-dynamic';

import { db } from '@/lib/db';
import { transactions, categories, uploads, categorizationRules } from '@/lib/db/schema';
import { desc, asc, and, eq, isNotNull, sql, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import Link from 'next/link';
import TransactionsTable from './TransactionsTable';
import FiltersClient from './FiltersClient';
import AddTransactionDialog from './AddTransactionDialog';
import TransactionsMenu from './TransactionsMenu';
import { expandCategoryIds } from '@/lib/utils/categories';
import { buildCategoryOptions } from '@/lib/utils/categoryOptions';
import { buildTransactionFilters } from '@/lib/api/transactionFilters';
import { getTransactionTotals } from '@/lib/api/transactionTotals';
import { formatMoney, moneyClass } from '@/lib/utils/amount';
import { pluralize } from '@/lib/utils/text';
import PageHeader from '@/app/components/PageHeader';
import { getActivitiesForSelect } from '@/lib/actions/activities';
import { periodFromParams, periodRange } from '@/lib/utils/period';

const PAGE_SIZE = 50;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;

  // Multi-value filters
  const accountIds = params.accountIds ? (params.accountIds as string).split(',').map(Number).filter(Boolean) : [];
  const rawCategoryIds = params.categoryIds ? (params.categoryIds as string).split(',').map(Number).filter(Boolean) : [];
  const tagIds = params.tagIds ? (params.tagIds as string).split(',').map(Number).filter(Boolean) : [];

  // Other filters
  const search = params.search as string | undefined;
  const uncategorized = params.uncategorized === 'true';
  const typeFilter = params.type as string | undefined;
  // A named period is resolved here, so a bookmarked "This month" stays current;
  // bare from/to dates (links from Reports and the Dashboard) are a custom period.
  const customFrom = (params.from as string) || '';
  const customTo = (params.to as string) || '';
  const period = periodFromParams({ period: params.period as string, from: customFrom, to: customTo }, 'all');
  const range = periodRange(period, new Date(), { from: customFrom, to: customTo });
  const from = range.from ? new Date(range.from) : undefined;
  const to = range.to ? new Date(range.to) : undefined;
  const uploadId = params.uploadId ? parseInt(params.uploadId as string) || undefined : undefined;
  // Exactly these transactions: the links the MCP endpoint gives agents (lib/mcp/links.ts).
  const ids = params.ids ? (params.ids as string).split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];

  // Sorting
  const sortCol = (params.sortCol as string) || 'date';
  const sortDir = (params.sortDir as string) || 'desc';

  // Pagination
  const page = params.page ? parseInt(params.page as string) : 0;

  const allCategories = await db.query.categories.findMany({
    orderBy: [asc(categories.name)],
    with: { parent: { columns: { id: true, name: true } } },
  });

  const enrichedCategories = allCategories.map(({ parent, ...c }) => ({
    ...c,
    parentName: parent?.name ?? null,
  }));

  // Expand any parent IDs to include their children
  const categoryIds = expandCategoryIds(rawCategoryIds, enrichedCategories);

  // Build filters
  const filters = buildTransactionFilters({
    accountIds,
    categoryIds,
    tagIds,
    search,
    uncategorized,
    type: typeFilter,
    from,
    to,
    uploadId,
    ids,
    // Filtering by category/tag should surface split line items, since a split
    // parent's own category is cleared and only its children carry the category.
    matchChildrenWhenFiltered: true,
  });

  const whereClause = filters.length > 0 ? and(...filters) : undefined;

  // Sort order
  const sortMap: Record<string, PgColumn | SQL> = {
    date: transactions.date,
    entryDate: transactions.createdAt,
    description: transactions.description,
    amount: sql`CAST(${transactions.amount} AS NUMERIC)`,
  };
  const sortField = sortMap[sortCol] || transactions.date;
  const orderBy = sortDir === 'asc' ? asc(sortField) : desc(sortField);

  // Totals across every page of the current filter (same WHERE, so split rows aren't double-counted)
  const totals = await getTransactionTotals(whereClause);
  const total = totals.count;

  const totalPages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);

  const allTransactions = await db.query.transactions.findMany({
    with: {
      account: true,
      category: true,
      transactionTags: {
        with: { tag: true }
      },
      splitChildren: { columns: { id: true } },
      // Present only on split line items; lets the row show which parent it came
      // from and the parent tags it effectively inherits.
      splitParent: {
        columns: { id: true, description: true, amount: true },
        with: { transactionTags: { with: { tag: true } } },
      },
    },
    where: whereClause,
    // Tie-break on id so rows sharing a date (or amount) keep their order across edits and pages.
    orderBy: [orderBy, sortDir === 'asc' ? asc(transactions.id) : desc(transactions.id)],
    limit: PAGE_SIZE,
    offset: safePage * PAGE_SIZE,
  });

  const allAccounts = await db.query.accounts.findMany();
  const uploadInfo = uploadId
    ? await db.query.uploads.findFirst({ where: eq(uploads.id, uploadId), with: { account: { columns: { name: true } } } })
        .then(u => u && { fileName: u.fileName, accountName: u.account.name })
    : undefined;
  const allTags = await db.query.tags.findMany();
  const allActivities = await getActivitiesForSelect();

  const categorizedHistory = await db
    .select({ description: transactions.description, categoryId: transactions.categoryId })
    .from(transactions)
    .where(isNotNull(transactions.categoryId));

  const categoryOptions = buildCategoryOptions(enrichedCategories);
  const ruleTypes = (await db.selectDistinct({ ruleType: categorizationRules.ruleType }).from(categorizationRules))
    .map((r) => r.ruleType)
    .filter((t): t is string => !!t)
    .sort((a, b) => a.localeCompare(b));
  const ruleData = {
    categoryOptions,
    accounts: allAccounts.map(a => ({ id: a.id, name: a.name })).sort((a, b) => a.name.localeCompare(b.name)),
    tags: allTags.map(t => ({ id: t.id, name: t.name })).sort((a, b) => a.name.localeCompare(b.name)),
    ruleTypes,
  };

  return (
    <div>
      <PageHeader
        title="Transactions"
        actions={
          <>
            <AddTransactionDialog accounts={allAccounts} categories={enrichedCategories} />
            <Link href="/transactions/upload" className="btn btn-primary">
              Upload CSV
            </Link>
            <TransactionsMenu />
          </>
        }
      />

      {uploadId && (() => {
        const clearParams = new URLSearchParams();
        for (const [k, v] of Object.entries(params)) {
          if (k !== 'uploadId' && k !== 'page' && typeof v === 'string') clearParams.set(k, v);
        }
        const qs = clearParams.toString();
        return (
          <div className="card card-banner mb-4">
            <span>
              Showing transactions from upload #{uploadId}
              {uploadInfo && <> — {uploadInfo.fileName ?? 'legacy upload'} ({uploadInfo.accountName})</>}
            </span>
            <span className="flex gap-2">
              <Link href="/transactions/upload" className="btn btn-secondary btn-sm">Upload history</Link>
              <Link href={`/transactions${qs ? `?${qs}` : ''}`} className="btn btn-secondary btn-sm">Clear</Link>
            </span>
          </div>
        );
      })()}

      <FiltersClient
        initialSearch={search || ''}
        initialPeriod={period}
        initialFrom={period === 'custom' ? customFrom : ''}
        initialTo={period === 'custom' ? customTo : ''}
        initialType={typeFilter || ''}
        initialUncategorized={uncategorized}
        initialAccountIds={accountIds.map(String)}
        initialCategoryIds={rawCategoryIds.map(String)}
        initialTagIds={tagIds.map(String)}
        sortCol={sortCol}
        sortDir={sortDir}
        uploadId={uploadId}
        accounts={allAccounts.map(a => ({ id: a.id, name: a.name, color: a.color }))}
        categoryOptions={categoryOptions}
        tags={allTags.map(t => ({ id: t.id, name: t.name }))}
      />

      <div className="totals-bar" aria-label="Totals for the current filter">
        <span><strong>{pluralize(totals.count, 'transaction')}</strong></span>
        <span>Out <strong className="money-out">{formatMoney(-totals.moneyOut)}</strong></span>
        <span>In <strong className="money-in">{formatMoney(totals.moneyIn, { signed: true })}</strong></span>
        <span>Net <strong className={moneyClass(totals.net >= 0)}>{formatMoney(totals.net, { signed: true })}</strong></span>
        {totals.transferCount > 0 && (
          <span className="text-muted">{pluralize(totals.transferCount, 'transfer')} not counted</span>
        )}
      </div>

      <TransactionsTable
        transactions={allTransactions}
        categories={enrichedCategories}
        allTags={allTags}
        activities={allActivities}
        categorizedHistory={categorizedHistory as { description: string; categoryId: number }[]}
        currentPage={safePage}
        totalPages={totalPages}
        sortCol={sortCol}
        sortDir={sortDir}
        ruleData={ruleData}
      />
    </div>
  );
}

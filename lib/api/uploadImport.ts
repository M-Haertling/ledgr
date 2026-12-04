import { db } from '@/lib/db';
import { categories, mappings, transactions, transactionTags, uploads } from '@/lib/db/schema';
import { and, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { loadRuleEngine, ruleMatchesTransaction, tagsForApplication, type RuleEngine } from '@/lib/api/rules';
import {
  buildTemplateConfig,
  dedupKey,
  fileOccurrences,
  looksLikeBalanceLine,
  parseUploadRows,
  readTemplateConfig,
  type ParsedRow,
  type UploadMapping,
} from '@/lib/utils/uploadParsing';

function sameMapping(a: UploadMapping, b: UploadMapping): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof UploadMapping>;
  return [...keys].every(k => a[k] === b[k]);
}

/** `db` or the handle inside `db.transaction`, so planning can run in the import's transaction. */
type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type UploadInput = {
  accountId: number;
  csvRows: string[][];
  mapping: UploadMapping;
  hasHeader: boolean;
};

export type PlannedRowStatus = 'new' | 'duplicate' | 'failed';

/** One CSV row as the upload check shows it. */
export type PlannedRow = {
  rowNumber: number;
  status: PlannedRowStatus;
  /** Why a failed row can't be imported. */
  reason?: string;
  /** The raw cells, for failed rows (nothing parsed to show instead). */
  cells?: string[];
  date?: string;
  description?: string;
  amount?: number;
  isCredit?: boolean;
  category?: { id: number; name: string; color: string | null } | null;
  /** How many identical rows (same date, description, amount, direction) the file has, when more than one. */
  repeatedInFile?: number;
  /** Looks like a balance line the bank added (e.g. a replaced card's carried-over balance), not a purchase. */
  balanceLine?: boolean;
};

export type UploadPlan = {
  rows: PlannedRow[];
  summary: { total: number; new: number; duplicate: number; failed: number; flagged: number };
};

type Internal = PlannedRow & { key?: string; parsed?: Extract<ParsedRow, { ok: true }>; tagIds?: number[] };

/**
 * Work out what importing a file would do, without writing anything: each row's
 * parsed values, the category a rule (or the file) would give it, and whether
 * it's new, already imported, or invalid. A row is "already imported" when the
 * account already holds at least as many identical rows as this row's position
 * among identical rows in the file, so a file with two identical charges matches
 * two existing ones, not one.
 */
async function planRows(exec: Executor, input: UploadInput, engine: RuleEngine): Promise<{ rows: Internal[]; nextOccurrence: Map<string, number> }> {
  const parsed = parseUploadRows(input.csvRows, input.mapping, input.hasHeader);
  const occ = fileOccurrences(parsed);
  const ok = parsed.filter((r): r is Extract<ParsedRow, { ok: true }> => r.ok);

  // Existing top-level rows for this account over the file's date span.
  const existingCount = new Map<string, number>();
  const nextOccurrence = new Map<string, number>();
  if (ok.length > 0) {
    const dates = ok.map(r => r.date).sort();
    const existing = await exec
      .select({
        date: sql<string>`to_char(${transactions.date}, 'YYYY-MM-DD')`,
        description: transactions.description,
        amount: transactions.amount,
        isCredit: transactions.isCredit,
        occurrence: transactions.occurrence,
      })
      .from(transactions)
      .where(and(
        eq(transactions.accountId, input.accountId),
        isNull(transactions.parentTransactionId),
        gte(transactions.date, new Date(`${dates[0]}T00:00:00Z`)),
        lte(transactions.date, new Date(`${dates[dates.length - 1]}T00:00:00Z`)),
      ));
    for (const e of existing) {
      const key = dedupKey(e);
      existingCount.set(key, (existingCount.get(key) ?? 0) + 1);
      nextOccurrence.set(key, Math.max(nextOccurrence.get(key) ?? 0, e.occurrence + 1));
    }
  }

  const cats = await exec.select({ id: categories.id, name: categories.name, color: categories.color }).from(categories);
  const catById = new Map(cats.map(c => [c.id, c]));
  const catByName = new Map(cats.map(c => [c.name, c]));

  const rows: Internal[] = parsed.map((r, i) => {
    if (!r.ok) return { rowNumber: r.rowNumber, status: 'failed', reason: r.reason, cells: r.cells };
    const key = dedupKey(r);
    // The file's own category wins when it names an existing category; otherwise the first matching rule.
    const fromFile = r.csvCategory ? catByName.get(r.csvCategory) ?? null : null;
    const rule = engine.rules.find(rule => ruleMatchesTransaction(rule, r.description, input.accountId)) ?? null;
    const categoryId = fromFile?.id ?? rule?.categoryId ?? null;
    return {
      rowNumber: r.rowNumber,
      status: occ[i].occurrence < (existingCount.get(key) ?? 0) ? 'duplicate' : 'new',
      date: r.date,
      description: r.description,
      amount: r.amount,
      isCredit: r.isCredit,
      category: categoryId != null ? catById.get(categoryId) ?? null : null,
      repeatedInFile: occ[i].inFile > 1 ? occ[i].inFile : undefined,
      balanceLine: looksLikeBalanceLine(r.description) || undefined,
      key,
      parsed: r,
      tagIds: tagsForApplication(engine, rule, categoryId),
    };
  });
  return { rows, nextOccurrence };
}

function summarize(rows: PlannedRow[]): UploadPlan['summary'] {
  return {
    total: rows.length,
    new: rows.filter(r => r.status === 'new').length,
    duplicate: rows.filter(r => r.status === 'duplicate').length,
    failed: rows.filter(r => r.status === 'failed').length,
    flagged: rows.filter(r => r.status !== 'failed' && (r.repeatedInFile || r.balanceLine)).length,
  };
}

/** The upload check: what importing this file would do. Writes nothing. */
export async function planUpload(input: UploadInput): Promise<UploadPlan> {
  const { rows } = await planRows(db, input, await loadRuleEngine());
  const clean: PlannedRow[] = rows.map(({ key: _k, parsed: _p, tagIds: _t, ...row }) => row);
  return { rows: clean, summary: summarize(clean) };
}

export type ImportResult = {
  uploadId: number;
  imported: number;
  /** Rows not imported: already in the account, or left out in the check. */
  skipped: number;
  failed: number;
  failedRows: { rowNumber: number; row: string[]; reason: string }[];
};

/**
 * Import a file in one database transaction: the upload record, its rows and
 * their tags all land together, or (on any error) none of them do.
 *
 * `include` lists the CSV row numbers to import, as chosen in the upload check;
 * a listed duplicate is imported as another copy. Without it, every new row is
 * imported (the behavior for API callers that skip the check).
 */
export async function importUpload(input: UploadInput & {
  include?: number[];
  fileName?: string | null;
  templateName?: string | null;
  saveTemplate?: boolean;
}): Promise<ImportResult> {
  const engine = await loadRuleEngine();
  const include = input.include ? new Set(input.include) : null;
  const templateName = input.templateName?.trim() || null;

  return db.transaction(async (tx) => {
    const headerRow = input.hasHeader ? input.csvRows[0] ?? null : null;
    if (input.saveTemplate && templateName) {
      const config = buildTemplateConfig(input.mapping, headerRow);
      await tx.insert(mappings).values({ accountId: input.accountId, name: templateName, config })
        .onConflictDoUpdate({ target: [mappings.accountId, mappings.name], set: { config } });
    } else if (templateName && headerRow) {
      // A template saved before header names were remembered learns them the first
      // time it's used unchanged, so from then on it matches columns by name.
      const [existing] = await tx.select({ id: mappings.id, config: mappings.config }).from(mappings)
        .where(and(eq(mappings.accountId, input.accountId), eq(mappings.name, templateName)));
      const saved = existing ? readTemplateConfig(existing.config) : null;
      if (saved && !saved.headers && sameMapping(saved.mapping, input.mapping)) {
        await tx.update(mappings).set({ config: buildTemplateConfig(input.mapping, headerRow) }).where(eq(mappings.id, existing.id));
      }
    }

    const { rows, nextOccurrence } = await planRows(tx, input, engine);
    const chosen = rows.filter(r => r.parsed && (include ? include.has(r.rowNumber) : r.status === 'new'));

    const [upload] = await tx.insert(uploads).values({
      accountId: input.accountId,
      fileName: input.fileName?.trim() || null,
      templateName,
    }).returning({ id: uploads.id });

    // Each chosen row takes the next free copy number for its key, so a second
    // identical charge (or a duplicate imported on purpose) never collides.
    const values = chosen.map(r => {
      const occurrence = nextOccurrence.get(r.key!) ?? 0;
      nextOccurrence.set(r.key!, occurrence + 1);
      const p = r.parsed!;
      return {
        accountId: input.accountId,
        date: new Date(`${p.date}T00:00:00Z`),
        description: p.description,
        amount: p.amount.toFixed(2),
        isCredit: p.isCredit,
        type: p.isCredit ? 'credit' : 'debit',
        categoryId: r.category?.id ?? null,
        uploadId: upload.id,
        occurrence,
      };
    });

    let imported = 0;
    const tagRows: { transactionId: number; tagId: number }[] = [];
    for (let i = 0; i < values.length; i += 500) {
      const batch = values.slice(i, i + 500);
      // A concurrent upload of the same rows loses quietly on the dedup index.
      const inserted = await tx.insert(transactions).values(batch).onConflictDoNothing()
        .returning({ id: transactions.id, occurrence: transactions.occurrence, description: transactions.description, date: transactions.date, amount: transactions.amount, isCredit: transactions.isCredit });
      imported += inserted.length;
      const byKey = new Map(batch.map((v, j) => [`${v.occurrence}|${v.date.toISOString()}|${v.amount}|${v.isCredit}|${v.description}`, chosen[i + j]]));
      for (const t of inserted) {
        const source = byKey.get(`${t.occurrence}|${t.date.toISOString()}|${Number(t.amount).toFixed(2)}|${t.isCredit}|${t.description}`);
        for (const tagId of new Set(source?.tagIds ?? [])) tagRows.push({ transactionId: t.id, tagId });
      }
    }
    for (let i = 0; i < tagRows.length; i += 1000) {
      await tx.insert(transactionTags).values(tagRows.slice(i, i + 1000)).onConflictDoNothing();
    }

    const failedRows = rows.filter(r => r.status === 'failed')
      .map(r => ({ rowNumber: r.rowNumber, row: r.cells ?? [], reason: r.reason ?? 'Invalid row' }));
    const okDates = rows.filter(r => r.parsed).map(r => r.parsed!.date).sort();
    await tx.update(uploads).set({
      rowCount: rows.length,
      importedCount: imported,
      skippedCount: rows.length - failedRows.length - imported,
      failedCount: failedRows.length,
      fileMinDate: okDates.length ? new Date(`${okDates[0]}T00:00:00Z`) : null,
      fileMaxDate: okDates.length ? new Date(`${okDates[okDates.length - 1]}T00:00:00Z`) : null,
    }).where(eq(uploads.id, upload.id));

    return { uploadId: upload.id, imported, skipped: rows.length - failedRows.length - imported, failed: failedRows.length, failedRows };
  });
}

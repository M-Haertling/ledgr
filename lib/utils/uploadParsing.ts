/**
 * Pure CSV-upload parsing shared by the upload check (dry run) and the import,
 * so what the check shows is exactly what gets imported. Client- and server-safe.
 */
import { parseDateOnly } from './date';

export type UploadField = 'date' | 'description' | 'amount' | 'isCredit' | 'category' | 'credit' | 'debit';
/** Field → CSV column index. */
export type UploadMapping = Partial<Record<UploadField, number>>;

type RowBase = { rowNumber: number; cells: string[] };
export type ParsedRow =
  | (RowBase & {
      ok: true;
      /** Calendar day, `YYYY-MM-DD`. */
      date: string;
      description: string;
      /** Unsigned magnitude; `isCredit` carries the direction. */
      amount: number;
      isCredit: boolean;
      /** The CSV's own category cell, when that column is mapped and filled. */
      csvCategory: string | null;
    })
  | (RowBase & { ok: false; reason: string });

/**
 * Parse a money cell: `$1,234.50`, `-$ 2,021.24`, `(12.34)` and `12.34-` are all
 * understood; parentheses and a trailing minus mean negative. NaN when no number.
 */
export function parseAmount(raw: string | undefined | null): number {
  if (raw == null) return NaN;
  let s = String(raw).trim();
  if (!s) return NaN;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/-\s*$/.test(s) && !/^-/.test(s)) { negative = true; s = s.replace(/-\s*$/, ''); }
  const n = parseFloat(s.replace(/[^0-9.-]+/g, ''));
  if (isNaN(n)) return NaN;
  return negative ? -Math.abs(n) : n;
}

const CREDIT_WORDS = new Set(['credit', 'cr', 'y', 'yes', 'true']);
const DEBIT_WORDS = new Set(['debit', 'dr', 'n', 'no', 'false']);

/**
 * Turn CSV rows into upload rows. Blank rows are dropped (not failures);
 * `rowNumber` is the 1-based line in the file, counting the header.
 */
export function parseUploadRows(csvRows: string[][], mapping: UploadMapping, hasHeader: boolean): ParsedRow[] {
  const dataRows = hasHeader ? csvRows.slice(1) : csvRows;
  const split = mapping.credit !== undefined || mapping.debit !== undefined;
  const out: ParsedRow[] = [];

  dataRows.forEach((cells, i) => {
    if (cells.every(c => !c || !c.trim())) return;
    const rowNumber = i + (hasHeader ? 2 : 1);
    const fail = (reason: string) => out.push({ rowNumber, cells, ok: false, reason });

    const dateStr = mapping.date !== undefined ? cells[mapping.date] : undefined;
    // The description is kept exactly as the bank wrote it: it is part of the
    // duplicate key, so trimming it would stop matching rows imported earlier.
    const description = mapping.description !== undefined ? cells[mapping.description] : undefined;
    if (!dateStr || !description) return fail('Missing date or description');

    const date = parseDateOnly(dateStr);
    if (!date) return fail(`Invalid date: "${dateStr}"`);

    let amount: number;
    let isCredit: boolean;
    if (split) {
      const credit = mapping.credit !== undefined ? parseAmount(cells[mapping.credit]) : NaN;
      const debit = mapping.debit !== undefined ? parseAmount(cells[mapping.debit]) : NaN;
      // A value in the credit column is money in, whatever its sign (some banks
      // write credits as negatives); otherwise the debit column is money out.
      if (!isNaN(credit) && credit !== 0) { amount = credit; isCredit = true; }
      else { amount = debit; isCredit = false; }
    } else {
      const amountStr = mapping.amount !== undefined ? cells[mapping.amount] : undefined;
      if (!amountStr || !amountStr.trim()) return fail('Missing amount');
      amount = parseAmount(amountStr);
      isCredit = amount > 0;
      if (mapping.isCredit !== undefined) {
        const word = (cells[mapping.isCredit] ?? '').trim().toLowerCase();
        if (CREDIT_WORDS.has(word)) isCredit = true;
        else if (DEBIT_WORDS.has(word)) isCredit = false;
      }
    }
    if (isNaN(amount) || amount === 0) return fail('Invalid or zero amount');

    const categoryCell = mapping.category !== undefined ? cells[mapping.category]?.trim() : '';
    out.push({
      rowNumber,
      cells,
      ok: true,
      date: date.toISOString().slice(0, 10),
      description,
      amount: Math.round(Math.abs(amount) * 100) / 100,
      isCredit,
      csvCategory: categoryCell || null,
    });
  });

  return out;
}

/**
 * The duplicate key: account-independent part of what makes two rows "the same
 * transaction". Direction is included, so a same-day purchase and refund of the
 * same amount are different transactions.
 */
export function dedupKey(row: { date: string; description: string; amount: number | string; isCredit: boolean }): string {
  const cents = Math.round(Math.abs(Number(row.amount)) * 100);
  return `${row.date}|${cents}|${row.isCredit ? 'in' : 'out'}|${row.description}`;
}

/**
 * For each parsed row (in file order), its occurrence among identical rows in
 * the same file (0 for the first) and how many identical rows the file has.
 * Failed rows get `occurrence: -1, inFile: 0`.
 */
export function fileOccurrences(rows: ParsedRow[]): { occurrence: number; inFile: number }[] {
  const totals = new Map<string, number>();
  for (const r of rows) if (r.ok) totals.set(dedupKey(r), (totals.get(dedupKey(r)) ?? 0) + 1);
  const seen = new Map<string, number>();
  return rows.map(r => {
    if (!r.ok) return { occurrence: -1, inFile: 0 };
    const key = dedupKey(r);
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    return { occurrence, inFile: totals.get(key) ?? 1 };
  });
}

/**
 * Lines a bank adds that aren't purchases — for example the balance carried over
 * when a card is replaced ("LAST STATEMENT BAL FROM ACCT ENDING 0362"). Flagged
 * in the upload check so they can be excluded or marked as transfers.
 */
export function looksLikeBalanceLine(description: string): boolean {
  return /\b(statement bal(ance)?|previous bal(ance)?|beginning bal(ance)?|ending bal(ance)?|balance (transfer|forward))\b/i
    .test(description);
}

// ---------------------------------------------------------------------------
// Upload templates
// ---------------------------------------------------------------------------

/** What a template stores: column indices plus, when the file had a header, each mapped column's header name. */
export type TemplateConfig = { mapping: UploadMapping; headers?: Partial<Record<UploadField, string>> };

/** Read a stored template config; older templates are a flat field → index map. */
export function readTemplateConfig(config: unknown): TemplateConfig {
  if (config && typeof config === 'object' && 'mapping' in config) {
    const c = config as TemplateConfig;
    return { mapping: { ...c.mapping }, headers: c.headers ? { ...c.headers } : undefined };
  }
  const mapping: UploadMapping = {};
  if (config && typeof config === 'object') {
    for (const [k, v] of Object.entries(config as Record<string, unknown>)) {
      if (typeof v === 'number') mapping[k as UploadField] = v;
    }
  }
  return { mapping };
}

/** Build the config saved with a template, remembering header names when there is a header row. */
export function buildTemplateConfig(mapping: UploadMapping, headerRow: string[] | null): TemplateConfig {
  if (!headerRow) return { mapping: { ...mapping } };
  const headers: Partial<Record<UploadField, string>> = {};
  for (const [field, idx] of Object.entries(mapping) as [UploadField, number][]) {
    const name = headerRow[idx]?.trim();
    if (name) headers[field] = name;
  }
  return { mapping: { ...mapping }, headers };
}

/**
 * Apply a template to a file: each field goes to the column whose header matches
 * the saved name (case-insensitive), so a bank reordering or adding columns
 * doesn't shift the mapping. Fields whose header is gone are left unmapped and
 * listed in `missing`. Templates without header names keep their indices.
 */
export function applyTemplate(template: TemplateConfig, headerRow: string[] | null): { mapping: UploadMapping; missing: string[] } {
  if (!template.headers || !headerRow) return { mapping: { ...template.mapping }, missing: [] };
  const index = new Map(headerRow.map((h, i) => [h.trim().toLowerCase(), i] as const));
  const mapping: UploadMapping = {};
  const missing: string[] = [];
  for (const [field, savedIdx] of Object.entries(template.mapping) as [UploadField, number][]) {
    const name = template.headers[field];
    if (!name) { mapping[field] = savedIdx; continue; }
    const idx = index.get(name.trim().toLowerCase());
    if (idx === undefined) missing.push(name);
    else mapping[field] = idx;
  }
  return { mapping, missing };
}

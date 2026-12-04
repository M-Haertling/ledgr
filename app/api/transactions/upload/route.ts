import { NextResponse } from 'next/server';
import { importUpload, planUpload } from '@/lib/api/uploadImport';
import type { UploadField, UploadMapping } from '@/lib/utils/uploadParsing';

const FIELDS: UploadField[] = ['date', 'description', 'amount', 'isCredit', 'category', 'credit', 'debit'];

/** Keep only known fields with whole-number column indices. */
function readMapping(raw: unknown): UploadMapping | null {
  if (!raw || typeof raw !== 'object') return null;
  const mapping: UploadMapping = {};
  for (const field of FIELDS) {
    const v = (raw as Record<string, unknown>)[field];
    if (v === undefined || v === null || v === '') continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) return null;
    mapping[field] = n;
  }
  return mapping;
}

/**
 * Upload a parsed CSV for one account.
 *
 * With `dryRun: true` nothing is written: the response is the upload check
 * (every row's parsed values, category, and New / Duplicate / Failed status).
 * Otherwise the rows are imported in one transaction — `include` (CSV row
 * numbers, from the check) picks which; without it every new row is imported.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const accountId = parseInt(body.accountId);
    const mapping = readMapping(body.mapping);
    const csvRows = body.csvData;
    if (!accountId || !mapping || !Array.isArray(csvRows)) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    const include = Array.isArray(body.include)
      ? body.include.map(Number).filter((n: number) => Number.isInteger(n))
      : undefined;
    const input = { accountId, csvRows: csvRows as string[][], mapping, hasHeader: body.hasHeader !== false };

    if (body.dryRun) {
      return NextResponse.json(await planUpload(input));
    }

    const result = await importUpload({
      ...input,
      include,
      fileName: typeof body.fileName === 'string' ? body.fileName : null,
      templateName: typeof body.templateName === 'string' ? body.templateName : null,
      saveTemplate: !!body.saveTemplate,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'The upload failed and nothing was imported.' }, { status: 500 });
  }
}

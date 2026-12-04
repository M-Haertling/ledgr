import { describe, it, expect } from 'vitest';
import {
  parseAmount,
  parseUploadRows,
  dedupKey,
  fileOccurrences,
  looksLikeBalanceLine,
  readTemplateConfig,
  buildTemplateConfig,
  applyTemplate,
  type ParsedRow,
} from '@/lib/utils/uploadParsing';

const ok = (rows: ParsedRow[]) => rows.filter((r): r is Extract<ParsedRow, { ok: true }> => r.ok);

describe('parseAmount', () => {
  it('reads plain, currency and thousands-separated values', () => {
    expect(parseAmount('12.34')).toBe(12.34);
    expect(parseAmount('$1,234.50')).toBe(1234.5);
    expect(parseAmount('-$ 2,021.24')).toBe(-2021.24);
  });
  it('treats parentheses and a trailing minus as negative', () => {
    expect(parseAmount('(12.34)')).toBe(-12.34);
    expect(parseAmount('($1,000.00)')).toBe(-1000);
    expect(parseAmount('45.00-')).toBe(-45);
  });
  it('returns NaN for blanks and text', () => {
    expect(parseAmount('')).toBeNaN();
    expect(parseAmount(undefined)).toBeNaN();
    expect(parseAmount('n/a')).toBeNaN();
  });
});

describe('parseUploadRows — bank formats', () => {
  it('credit union: positive amount + Debit/Credit type column, 2-digit years, quoted commas already split', () => {
    const csv = [
      ['Account Number', 'Transaction Description', 'Transaction Date', 'Transaction Type', 'Transaction Amount', 'Balance'],
      ['1655', 'Withdrawal from FRONTIER BILL PAY', '12/01/26', 'Debit', '49.99', '4766'],
      ['1655', 'Monthly Interest Paid', '11/30/26', 'Credit', '0.4', '4815.99'],
      ['1655', 'Zelle money sent to SHOP, LLC', '11/18/26', 'Debit', '82.33', '4857.85'],
    ];
    const rows = ok(parseUploadRows(csv, { description: 1, date: 2, isCredit: 3, amount: 4 }, true));
    expect(rows.map(r => [r.date, r.amount, r.isCredit])).toEqual([
      ['2026-12-01', 49.99, false],
      ['2026-11-30', 0.4, true],
      ['2026-11-18', 82.33, false],
    ]);
    expect(rows[2].description).toBe('Zelle money sent to SHOP, LLC');
  });

  it('card with separate Debit and Credit columns', () => {
    const csv = [
      ['Transaction Date', 'Posted Date', 'Card No.', 'Description', 'Category', 'Debit', 'Credit'],
      ['2026-12-02', '2026-12-03', '2952', 'TOLL AUTOCHARGE', 'Other', '40.00', ''],
      ['2026-11-25', '2026-11-27', '2952', 'SHOE STORE', 'Health Care', '', '142.85'],
    ];
    const rows = ok(parseUploadRows(csv, { date: 0, description: 3, debit: 5, credit: 6 }, true));
    expect(rows.map(r => [r.amount, r.isCredit])).toEqual([[40, false], [142.85, true]]);
  });

  it('card with one signed column: negative is money out', () => {
    const csv = [
      ['DATE', 'DESCRIPTION', 'AMOUNT', 'CHECK #', 'STATUS'],
      ['11/30/2026', 'GROCERY #0557', '-40.31', '', 'Posted'],
      ['11/24/2026', 'CASH BACK REDEMPTION', '50.00', '', 'Posted'],
    ];
    const rows = ok(parseUploadRows(csv, { date: 0, description: 1, amount: 2 }, true));
    expect(rows.map(r => [r.amount, r.isCredit])).toEqual([[40.31, false], [50, true]]);
  });

  it('Debit/Credit columns where credits are written as negatives', () => {
    const csv = [
      ['Status', 'Date', 'Description', 'Debit', 'Credit', 'Member Name'],
      ['Cleared', '11/29/2026', 'SUPERCENTER', '31.61', '', 'A'],
      ['Cleared', '11/21/2026', 'RETURN', '', '-86.59', 'A'],
    ];
    const rows = ok(parseUploadRows(csv, { date: 1, description: 2, debit: 3, credit: 4 }, true));
    expect(rows.map(r => [r.amount, r.isCredit])).toEqual([[31.61, false], [86.59, true]]);
  });
});

describe('parseUploadRows — failures and numbering', () => {
  it('numbers rows by file line, skips blank rows, and reports failures', () => {
    const csv = [
      ['Date', 'Description', 'Amount'],
      ['01/02/2026', 'A', '-1.00'],
      ['', '', ''],
      ['not a date', 'B', '-2.00'],
      ['01/03/2026', '', '-3.00'],
      ['01/04/2026', 'D', '0'],
      ['01/05/2026', 'E', ''],
    ];
    const rows = parseUploadRows(csv, { date: 0, description: 1, amount: 2 }, true);
    expect(rows.map(r => [r.rowNumber, r.ok ? 'ok' : r.reason])).toEqual([
      [2, 'ok'],
      [4, 'Invalid date: "not a date"'],
      [5, 'Missing date or description'],
      [6, 'Invalid or zero amount'],
      [7, 'Missing amount'],
    ]);
  });

  it('numbers from line 1 without a header', () => {
    const rows = parseUploadRows([['01/02/2026', 'A', '-1']], { date: 0, description: 1, amount: 2 }, false);
    expect(rows[0].rowNumber).toBe(1);
  });

  it('keeps the description exactly as written (it is part of the duplicate key)', () => {
    const rows = ok(parseUploadRows([['01/02/2026', 'SHOP  ', '-1']], { date: 0, description: 1, amount: 2 }, false));
    expect(rows[0].description).toBe('SHOP  ');
  });
});

describe('dedupKey and fileOccurrences', () => {
  it('includes direction, so a purchase and its same-day refund differ', () => {
    const base = { date: '2026-05-05', description: 'STORE', amount: 50 };
    expect(dedupKey({ ...base, isCredit: false })).not.toBe(dedupKey({ ...base, isCredit: true }));
    expect(dedupKey({ ...base, isCredit: false })).toBe(dedupKey({ ...base, amount: '50.00', isCredit: false }));
  });

  it('numbers identical rows within a file', () => {
    const csv = [
      ['05/05/2026', 'AIRLINE BAG FEE', '-50.00'],
      ['05/05/2026', 'COFFEE', '-5.00'],
      ['05/05/2026', 'AIRLINE BAG FEE', '-50.00'],
      ['bad', 'X', '-1'],
    ];
    const rows = parseUploadRows(csv, { date: 0, description: 1, amount: 2 }, false);
    expect(fileOccurrences(rows)).toEqual([
      { occurrence: 0, inFile: 2 },
      { occurrence: 0, inFile: 1 },
      { occurrence: 1, inFile: 2 },
      { occurrence: -1, inFile: 0 },
    ]);
  });
});

describe('looksLikeBalanceLine', () => {
  it('flags carried-over balance lines', () => {
    expect(looksLikeBalanceLine('LAST STATEMENT BAL FROM ACCT ENDING 0362')).toBe(true);
    expect(looksLikeBalanceLine('Previous balance')).toBe(true);
    expect(looksLikeBalanceLine('BALANCE TRANSFER')).toBe(true);
  });
  it('leaves purchases and payments alone', () => {
    expect(looksLikeBalanceLine('ONLINE ACH PAYMENT THANK YOU')).toBe(false);
    expect(looksLikeBalanceLine('BALANCE YOGA STUDIO')).toBe(false);
  });
});

describe('upload templates', () => {
  it('reads old flat templates as positional mappings', () => {
    expect(readTemplateConfig({ date: 0, description: 2, amount: 3 })).toEqual({ mapping: { date: 0, description: 2, amount: 3 } });
  });

  it('saves header names and re-finds columns after the bank reorders them', () => {
    const config = buildTemplateConfig({ date: 0, description: 1, amount: 2 }, ['Date', 'Description', 'Amount']);
    expect(readTemplateConfig(config)).toEqual(config);
    const applied = applyTemplate(config, ['Status', 'Amount', 'date', 'Description']);
    expect(applied).toEqual({ mapping: { date: 2, description: 3, amount: 1 }, missing: [] });
  });

  it('reports saved columns the file no longer has, and leaves them unmapped', () => {
    const config = buildTemplateConfig({ date: 0, description: 1, amount: 2 }, ['Date', 'Description', 'Amount']);
    expect(applyTemplate(config, ['Date', 'Description', 'Debit'])).toEqual({ mapping: { date: 0, description: 1 }, missing: ['Amount'] });
  });

  it('falls back to positions without a header row', () => {
    const config = buildTemplateConfig({ date: 0, amount: 2 }, ['Date', 'x', 'Amount']);
    expect(applyTemplate(config, null).mapping).toEqual({ date: 0, amount: 2 });
  });
});

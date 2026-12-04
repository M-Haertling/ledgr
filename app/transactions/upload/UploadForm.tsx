'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { deleteTemplate } from '@/lib/actions/mappings';
import { parseCsvRows, repairSplitAmounts } from '@/lib/utils/csv';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import Icon from '@/app/components/Icon';
import { useAction } from '@/app/components/useAction';
import UploadCheck, { defaultInclude } from './UploadCheck';
import type { UploadPlan } from '@/lib/api/uploadImport';
import { applyTemplate, buildTemplateConfig, readTemplateConfig, type TemplateConfig } from '@/lib/utils/uploadParsing';
import { pluralize } from '@/lib/utils/text';

type AmountMode = 'single' | 'split';
type FailedRow = { rowNumber: number; row: string[]; reason: string };
type UploadResult = { uploadId?: number; imported: number; skipped: number; failed: number; failedRows: FailedRow[] };

type Account = { id: number; name: string };
/** A saved column-mapping template; `config` maps column name → CSV index. */
type Template = { id: number; accountId: number; name: string; config: unknown };

export default function UploadForm({ accounts, templates: initialTemplates }: { accounts: Account[], templates: Template[] }) {
  const router = useRouter();
  const run = useAction();
  const [templates, setTemplates] = useState(initialTemplates);
  const [file, setFile] = useState<File | null>(null);
  const [accountId, setAccountId] = useState<string>(accounts[0]?.id.toString() || '');
  const [csvData, setCsvData] = useState<string[][] | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [templateName, setTemplateName] = useState<string>('');
  const [saveTemplate, setSaveTemplate] = useState<boolean>(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [amountMode, setAmountMode] = useState<AmountMode>('single');
  const [hasHeader, setHasHeader] = useState<boolean>(true);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // The upload check (dry run): what importing would do, and which rows to import.
  const [plan, setPlan] = useState<UploadPlan | null>(null);
  const [include, setInclude] = useState<Set<number>>(new Set());
  const [checking, setChecking] = useState(false);
  // Saved columns (from a template or the last upload) this file's header doesn't have.
  const [templateMissing, setTemplateMissing] = useState<string[]>([]);
  const templateRef = useRef<TemplateConfig | null>(null);
  // The mapping remembered from the last visit, with its header names, so it is
  // matched to a new file by column name rather than position.
  const rememberedRef = useRef<TemplateConfig | null>(null);

  // Any change to the file or mapping makes the check stale.
  useEffect(() => { setPlan(null); }, [csvData, mapping, accountId, hasHeader, amountMode]);
  // The result summary sits below a long mapping form; bring it into view when it arrives.
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [result]);

  // Persist form state to localStorage to survive page refresh
  useEffect(() => {
    const saved = localStorage.getItem('uploadFormState');
    if (saved) {
      try {
        const state = JSON.parse(saved);
        const restoredAccount = state.accountId || accounts[0]?.id.toString() || '';
        setAccountId(restoredAccount);
        setMapping(state.mapping || {});
        setAmountMode(state.amountMode || 'single');
        setTemplateName(state.templateName || '');
        setHasHeader(state.hasHeader !== undefined ? state.hasHeader : true);
        rememberedRef.current = state.mapping ? { mapping: state.mapping, headers: state.headers } : null;
        selectDefaultTemplate(restoredAccount, null, state.hasHeader !== false);
      } catch {
        // Ignore JSON parse errors
      }
    }
    // Restore once on mount; `accounts` is only the fallback for a missing saved account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the form whenever it changes (after the restore above), so a refresh keeps
  // it. Saving here, not in each handler, means the saved copy is never one change behind.
  const skipFirstSave = useRef(true);
  useEffect(() => {
    if (skipFirstSave.current) { skipFirstSave.current = false; return; }
    try {
      const { headers } = buildTemplateConfig(mapping, csvData && hasHeader ? csvData[0] ?? null : null);
      localStorage.setItem('uploadFormState', JSON.stringify({ accountId, mapping, headers, amountMode, templateName, hasHeader }));
    } catch { /* storage unavailable */ }
  }, [accountId, mapping, amountMode, templateName, hasHeader, csvData]);

  const clearFormState = () => {
    localStorage.removeItem('uploadFormState');
  };

  const accountTemplates = templates.filter(t => t.accountId.toString() === accountId);

  /**
   * Map the file's columns from a template: by header name when the template
   * remembers them (so a bank reordering columns doesn't shift anything), else
   * by position. Saved columns missing from this file are listed as a warning.
   */
  const applyTemplateTo = (config: TemplateConfig, rows: string[][] | null, header: boolean) => {
    const { mapping: next, missing } = applyTemplate(config, rows && header ? rows[0] : null);
    setMapping(next);
    setTemplateMissing(missing);
    setAmountMode(next.credit !== undefined || next.debit !== undefined || config.mapping.credit !== undefined || config.mapping.debit !== undefined ? 'split' : 'single');
  };

  /** Choose a saved template and apply its column mapping (to `rows`, the file if one is loaded). */
  const chooseTemplate = (id: string, rows: string[][] | null = csvData, header = hasHeader) => {
    setSelectedTemplateId(id);
    const template = templates.find(t => t.id.toString() === id);
    if (!template) { templateRef.current = null; setTemplateMissing([]); return; }
    const config = readTemplateConfig(template.config);
    templateRef.current = config;
    applyTemplateTo(config, rows, header);
    setTemplateName(template.name);
  };

  /**
   * An account with exactly one template gets it automatically, so switching
   * accounts never carries another bank's column positions across. With none or
   * several, the template choice is cleared for the user to make.
   */
  const selectDefaultTemplate = (accId: string, rows: string[][] | null, header: boolean) => {
    const list = templates.filter(t => t.accountId.toString() === accId);
    if (list.length === 1) { chooseTemplate(list[0].id.toString(), rows, header); return; }
    setSelectedTemplateId('');
    templateRef.current = null;
    setTemplateMissing([]);
  };

  const handleDeleteTemplate = async (templateId: number) => {
    const result = await run(() => deleteTemplate(templateId), { success: 'Deleted the template', error: "Couldn't delete the template." });
    if (!result.ok) return;
    setTemplates(templates.filter(t => t.id !== templateId));
    setSelectedTemplateId('');
    templateRef.current = null;
    setTemplateMissing([]);
    clearFormState();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);

      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        const rows = repairSplitAmounts(parseCsvRows(text).filter(row => row.length > 1));
        setCsvData(rows);
        setResult(null);
        // A template chosen before the file was picked is matched against its header
        // now; without one, the remembered mapping is matched by header name, so the
        // last bank's column positions are never applied to a different file.
        if (templateRef.current) applyTemplateTo(templateRef.current, rows, hasHeader);
        else if (rememberedRef.current?.headers) applyTemplateTo(rememberedRef.current, rows, hasHeader);
      };
      reader.readAsText(selectedFile);
    }
  };

  const singleFields = [
    { name: 'date', label: 'Date', required: true },
    { name: 'description', label: 'Description', required: true },
    { name: 'amount', label: 'Amount', required: true },
    { name: 'isCredit', label: 'Is credit (optional)', required: false },
    { name: 'category', label: 'Category (optional)', required: false },
  ];

  const splitFields = [
    { name: 'date', label: 'Date', required: true },
    { name: 'description', label: 'Description', required: true },
    { name: 'credit', label: 'Credit amount (optional)', required: false },
    { name: 'debit', label: 'Debit amount (optional)', required: false },
    { name: 'category', label: 'Category (optional)', required: false },
  ];

  const activeFields = amountMode === 'single' ? singleFields : splitFields;

  // When hasHeader is true, csvData[0] is headers; when false, all rows are data.
  const columnLabels = csvData
    ? csvData[0].map((col, idx) => (hasHeader ? col || `Column ${idx + 1}` : `Column ${idx + 1}`))
    : [];
  const sampleRow = csvData ? (hasHeader ? csvData[1] : csvData[0]) : null;
  const previewDataRows = csvData ? (hasHeader ? csvData.slice(1, 4) : csvData.slice(0, 3)) : [];

  const getAmountDisplay = (row: string[]) => {
    if (amountMode === 'split') {
      const credit = mapping.credit !== undefined ? row[mapping.credit] : null;
      const debit = mapping.debit !== undefined ? row[mapping.debit] : null;
      return credit || debit || '';
    }
    return mapping.amount !== undefined ? row[mapping.amount] : '';
  };

  /** Run the upload check: parse every row server-side and compare with the account, writing nothing. */
  const handleCheck = async () => {
    if (!file || !accountId || !csvData) return;
    setChecking(true);
    setUploadError(null);
    try {
      const response = await fetch('/api/transactions/upload', {
        method: 'POST',
        body: JSON.stringify({ accountId, csvData, mapping, hasHeader, dryRun: true }),
      });
      if (!response.ok) {
        setUploadError("Couldn't check the file. Check the column mapping, then try again.");
        return;
      }
      const data: UploadPlan = await response.json();
      setPlan(data);
      setInclude(defaultInclude(data));
    } catch {
      setUploadError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file || !accountId || !csvData) return;
    if (!plan) { await handleCheck(); return; }

    setUploading(true);
    setResult(null);
    setUploadError(null);
    try {
      const response = await fetch('/api/transactions/upload', {
        method: 'POST',
        body: JSON.stringify({
          accountId,
          csvData,
          mapping,
          templateName,
          saveTemplate,
          hasHeader,
          fileName: file.name,
          include: [...include],
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setResult({ uploadId: data.uploadId, imported: data.imported, skipped: data.skipped, failed: data.failed, failedRows: data.failedRows ?? [] });
        setPlan(null);
        clearFormState();
        router.refresh(); // refresh the upload history below the form
      } else {
        setUploadError('The upload failed and nothing was imported. Check the file and column mapping, then try again.');
      }
    } catch {
      setUploadError("Couldn't reach the server, so nothing was imported. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="card">
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="upload-account">Account</label>
          <select
            id="upload-account"
            className="form-select"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              selectDefaultTemplate(e.target.value, csvData, hasHeader);
            }}
            required
          >
            {accounts.map(acc => (
              <option key={acc.id} value={acc.id}>{acc.name}</option>
            ))}
          </select>
        </div>

        {accountTemplates.length > 0 && (
          <div className="form-group">
            <label className="form-label" htmlFor="upload-template">Load saved template (optional)</label>
            <div className="flex gap-2 items-center">
              <select
                id="upload-template"
                className="form-select"
                value={selectedTemplateId}
                onChange={(e) => chooseTemplate(e.target.value)}
              >
                <option value="">— Select template —</option>
                {accountTemplates.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              {selectedTemplateId && (
                <ConfirmDeleteButton
                  className="icon-btn icon-btn-danger"
                  label={<Icon name="trash" />}
                  confirmLabel="Delete?"
                  title="Delete this template (click twice)"
                  onClick={() => {
                    const template = accountTemplates.find(t => t.id.toString() === selectedTemplateId);
                    if (template) handleDeleteTemplate(template.id);
                  }}
                />
              )}
            </div>
          </div>
        )}

        <div className="form-group">
          <label className="form-label" htmlFor="upload-file">CSV file</label>
          <input
            id="upload-file"
            type="file"
            accept=".csv"
            className="form-input"
            onChange={handleFileChange}
            required
          />
          <label className="check-label mt-2">
            <input
              type="checkbox"
              checked={hasHeader}
              onChange={(e) => {
                setHasHeader(e.target.checked);
              }}
            />
            CSV has a header row
          </label>
        </div>

        {csvData && (
          <div className="mt-4">
            <h3 className="section-title">Map CSV columns</h3>

            <div className="form-group">
              <span className="form-label">Amount format</span>
              <div className="flex gap-4">
                <label className="check-label">
                  <input
                    type="radio"
                    name="amountMode"
                    value="single"
                    checked={amountMode === 'single'}
                    onChange={() => {
                      setAmountMode('single');
                      const { credit, debit, ...rest } = mapping;
                      setMapping(rest);
                    }}
                  />
                  Single amount column
                </label>
                <label className="check-label">
                  <input
                    type="radio"
                    name="amountMode"
                    value="split"
                    checked={amountMode === 'split'}
                    onChange={() => {
                      setAmountMode('split');
                      const { amount, isCredit, ...rest } = mapping;
                      setMapping(rest);
                    }}
                  />
                  Separate credit &amp; debit columns
                </label>
              </div>
              {amountMode === 'split' && (
                <p className="form-hint mt-1">
                  A value in the credit column makes the row money in; a value in the debit column makes it money out.
                </p>
              )}
            </div>

            <p className="form-hint mb-4">Select which CSV column corresponds to each field.</p>
            {templateMissing.length > 0 && (
              <p className="form-error mb-4" role="alert">
                This file has no {templateMissing.map(n => `"${n}"`).join(', ')} column, so {templateMissing.length === 1 ? 'that field is' : 'those fields are'} unmapped. Pick the right column below.
              </p>
            )}

            {activeFields.map(field => (
              <div key={field.name} className="form-group">
                <label className="form-label" htmlFor={`map-${field.name}`}>{field.label}</label>
                <select
                  id={`map-${field.name}`}
                  className="form-select"
                  value={mapping[field.name] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') {
                      const { [field.name]: _, ...rest } = mapping;
                      setMapping(rest);
                    } else {
                      setMapping({ ...mapping, [field.name]: parseInt(val) });
                    }
                  }}
                  required={field.required}
                >
                  <option value="">Select column</option>
                  {columnLabels.map((label, idx) => (
                    <option key={idx} value={idx}>{label}</option>
                  ))}
                </select>
                {mapping[field.name] !== undefined && sampleRow && (
                  <p className="form-hint mt-1">
                    Sample: <strong>{sampleRow[mapping[field.name]] || '(empty)'}</strong>
                  </p>
                )}
              </div>
            ))}

            <div className="card card-inset mb-4 mt-4">
              <div className="form-group mb-2">
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={saveTemplate}
                    onChange={(e) => setSaveTemplate(e.target.checked)}
                  />
                  Save as template
                </label>
              </div>

              {saveTemplate && (
                <div className="form-group mb-0">
                  <label className="form-label" htmlFor="upload-template-name">Template name</label>
                  <input
                    id="upload-template-name"
                    type="text"
                    className="form-input"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="e.g. Chase Statement"
                    required={saveTemplate}
                  />
                </div>
              )}
            </div>

            <div className="mt-4">
              <h4 className="section-label">Input preview</h4>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      {columnLabels.map((label, idx) => (
                        <th key={idx}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewDataRows.map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) => (
                          <td key={j}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {plan && !result && (
              <div className="mt-4">
                <h4 className="section-label">Check before importing</h4>
                <UploadCheck plan={plan} include={include} onChange={setInclude} />
              </div>
            )}

            {result ? (
              <div ref={resultRef} className="card card-inset mt-4" role="status">
                <div className="stat-row mb-4">
                  <div className="stat">
                    <div className="stat-value text-success">{result.imported.toLocaleString()}</div>
                    <div className="stat-label">Imported</div>
                  </div>
                  <div className="stat">
                    <div className="stat-value text-muted">{result.skipped.toLocaleString()}</div>
                    <div className="stat-label">Skipped</div>
                  </div>
                  <div className="stat">
                    <div className={`stat-value ${result.failed > 0 ? 'text-danger' : 'text-muted'}`}>{result.failed.toLocaleString()}</div>
                    <div className="stat-label">Failed (invalid rows)</div>
                  </div>
                </div>

                {result.failedRows.length > 0 && (
                  <div className="mt-4 mb-4">
                    <h4 className="section-label text-danger">Failed rows</h4>
                    <div className="table-container">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Row</th>
                            <th>Date</th>
                            <th>Description</th>
                            <th>Amount</th>
                            <th>Reason</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.failedRows.map((fr, i) => (
                            <tr key={i}>
                              <td>{fr.rowNumber}</td>
                              <td>{mapping.date !== undefined ? fr.row[mapping.date] || '(empty)' : '(unmapped)'}</td>
                              <td>{mapping.description !== undefined ? fr.row[mapping.description] || '(empty)' : '(unmapped)'}</td>
                              <td>{getAmountDisplay(fr.row) || '(empty)'}</td>
                              <td className="text-danger">{fr.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  <a
                    href={result.uploadId ? `/transactions?uploadId=${result.uploadId}` : '/transactions'}
                    className="btn btn-primary w-full"
                  >
                    View imported transactions
                  </a>
                  <button
                    type="button"
                    className="btn btn-secondary w-full"
                    onClick={() => {
                      setResult(null);
                      setUploadError(null);
                      setFile(null);
                      setCsvData(null);
                    }}
                  >
                    Upload another
                  </button>
                </div>
              </div>
            ) : (
              <>
                {uploadError && <p className="form-error mt-4" role="alert">{uploadError}</p>}
                {plan ? (
                  <button type="submit" className="btn btn-primary mt-4 w-full" disabled={uploading || include.size === 0}>
                    {uploading ? 'Importing…' : include.size === 0 ? 'Nothing selected to import' : `Import ${pluralize(include.size, 'transaction')}`}
                  </button>
                ) : (
                  <button type="submit" className="btn btn-primary mt-4 w-full" disabled={checking}>
                    {checking ? 'Checking…' : 'Check file'}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

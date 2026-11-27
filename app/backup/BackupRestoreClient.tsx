'use client';

import { useState } from 'react';
import { BACKUP_TABLES, BACKUP_TABLE_KEYS } from '@/lib/utils/backupTables';

const tables = BACKUP_TABLES;
const RESTORE_ORDER_HINT = BACKUP_TABLES.map((t) => t.label).join(' → ');

export default function BackupRestoreClient() {
  const [exportTable, setExportTable] = useState<string>(tables[0].key);
  const [restoreTable, setRestoreTable] = useState<string>(tables[0].key);
  const [restoreResult, setRestoreResult] = useState<{ inserted: number; skipped: number } | { error: string } | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);

  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkResults, setBulkResults] = useState<{ key: string; label: string; inserted: number; skipped: number }[] | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const handleRestore = async (file: File) => {
    setRestoreLoading(true);
    setRestoreResult(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`/api/restore?table=${restoreTable}`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      setRestoreResult(data);
    } catch {
      setRestoreResult({ error: 'Upload failed' });
    } finally {
      setRestoreLoading(false);
    }
  };

  const handleBulkRestore = async (files: FileList) => {
    const fileMap: Record<string, File> = {};
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const name = file.name.replace(/\.csv$/i, '').toLowerCase();
      if (BACKUP_TABLE_KEYS.includes(name)) fileMap[name] = file;
    }

    const found = BACKUP_TABLE_KEYS.filter(k => fileMap[k]);
    if (found.length === 0) {
      setBulkError(`No matching CSV files found. Expected filenames like: ${BACKUP_TABLE_KEYS.map(k => k + '.csv').join(', ')}`);
      return;
    }

    setBulkLoading(true);
    setBulkResults(null);
    setBulkError(null);

    const summary: { key: string; label: string; inserted: number; skipped: number }[] = [];

    for (const key of BACKUP_TABLE_KEYS) {
      const file = fileMap[key];
      if (!file) continue;
      const label = tables.find(t => t.key === key)?.label ?? key;

      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await fetch(`/api/restore?table=${key}`, { method: 'POST', body: formData });
        const data = await res.json();
        if ('error' in data) {
          setBulkError(`Error restoring ${label}: ${data.error}`);
          setBulkLoading(false);
          return;
        }
        summary.push({ key, label, inserted: data.inserted, skipped: data.skipped });
      } catch {
        setBulkError(`Failed to restore ${label}`);
        setBulkLoading(false);
        return;
      }
    }

    setBulkResults(summary);
    setBulkLoading(false);
  };

  return (
    <>
      {/* Individual export */}
      <div className="card mb-4">
        <h2 className="card-title">Export one table</h2>
        <p className="list-item-subtitle mb-4">
          Download a single table as a CSV file.
        </p>
        <div className="flex gap-2 items-center flex-wrap">
          <select
            value={exportTable}
            onChange={e => setExportTable(e.target.value)}
            className="form-select"
          >
            {tables.map(t => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>
          <a
            href={`/api/backup?table=${exportTable}`}
            download
            className="btn btn-secondary"
          >
            Download CSV
          </a>
        </div>
      </div>

      {/* Bulk restore */}
      <div className="card mb-4">
        <h2 className="card-title">Bulk restore</h2>
        <p className="list-item-subtitle mb-4">
          Select a directory containing CSV files exported from this app. Files are matched by name
          and restored in dependency order automatically.
        </p>
        <div className="flex gap-2 items-center flex-wrap">
          <label className={`btn btn-primary${bulkLoading ? ' is-disabled' : ''}`}>
            {bulkLoading ? 'Restoring…' : 'Select Directory'}
            <input
              type="file"
              accept=".csv"
              hidden
              disabled={bulkLoading}
              {...({ webkitdirectory: '', multiple: true } as React.InputHTMLAttributes<HTMLInputElement>)}
              onChange={e => {
                if (e.target.files && e.target.files.length > 0) {
                  handleBulkRestore(e.target.files);
                }
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {bulkError && (
          <p className="form-error mt-3">{bulkError}</p>
        )}
        {bulkResults && (
          <div className="mt-3">
            {bulkResults.map(r => (
              <div key={r.key} className="form-success">
                {r.label}: {r.inserted} imported, {r.skipped} skipped
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Individual restore */}
      <div className="card">
        <h2 className="card-title">Restore one table</h2>
        <p className="list-item-subtitle mb-4">
          Upload a single CSV file to restore one table. Existing records (same ID) are skipped.
          Restore in order: {RESTORE_ORDER_HINT}.
        </p>
        <div className="flex gap-2 items-center flex-wrap mb-3">
          <select
            value={restoreTable}
            onChange={e => { setRestoreTable(e.target.value); setRestoreResult(null); }}
            className="form-select"
          >
            {tables.map(t => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>
          <label className={`btn btn-secondary${restoreLoading ? ' is-disabled' : ''}`}>
            {restoreLoading ? 'Restoring…' : 'Upload CSV'}
            <input
              type="file"
              accept=".csv"
              hidden
              disabled={restoreLoading}
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) handleRestore(file);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {restoreResult && !('error' in restoreResult) && (
          <p className="form-success">
            {restoreResult.inserted} imported, {restoreResult.skipped} skipped
          </p>
        )}
        {restoreResult && 'error' in restoreResult && (
          <p className="form-error">{restoreResult.error}</p>
        )}
      </div>
    </>
  );
}

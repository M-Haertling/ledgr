'use client';

import { useState } from 'react';
import { errorMessage } from '@/lib/utils/errors';
import { pluralize } from '@/lib/utils/text';

/** An ad-hoc SQL result row — columns depend entirely on the query. */
type SqlRow = Record<string, unknown>;

type ExecutionResult = {
  success: boolean;
  rows?: SqlRow[];
  rowCount?: number;
  error?: string;
};

const QUICK_TABLES = [
  'transactions',
  'accounts',
  'categories',
  'tags',
  'transaction_tags',
  'category_tags',
  'categorization_rules',
  'rule_tags',
  'mappings',
  'uploads',
  'activities',
  'activity_updates',
  'activity_update_transactions',
  'activity_transactions',
  'mcp_changes',
  'drizzle.__drizzle_migrations',
];

export default function SqlEditor() {
  const [query, setQuery] = useState('SELECT * FROM transactions LIMIT 10;');
  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [loading, setLoading] = useState(false);

  const executeQuery = async () => {
    setLoading(true);
    setResult(null);
    try {
      const response = await fetch('/api/admin/sql', {
        method: 'POST',
        body: JSON.stringify({ query }),
      });

      const data = await response.json();
      setResult(data);
    } catch (error: unknown) {
      setResult({
        success: false,
        error: errorMessage(error, 'Network error'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      executeQuery();
    }
  };

  return (
    <div>
      <div className="card mb-4">
        <div className="mb-3">
          <p className="form-label mb-2">Quick select</p>
          <div className="flex gap-2 flex-wrap">
            {QUICK_TABLES.map((table) => (
              <button
                key={table}
                onClick={() => setQuery(`SELECT * FROM ${table} LIMIT 50;`)}
                className="btn btn-secondary btn-sm"
              >
                {table}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2 mb-2 items-center">
          <label className="form-label mb-0" htmlFor="sql-query">SQL query</label>
          <span className="form-hint">(Ctrl+Enter to execute)</span>
        </div>
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          id="sql-query"
          className="form-input code-input mb-4"
          placeholder="Enter SQL query..."
        />
        <button
          onClick={executeQuery}
          disabled={loading}
          className="btn btn-primary"
        >
          {loading ? 'Executing…' : 'Execute query'}
        </button>
      </div>

      {result && (
        <div className="card">
          {result.success ? (
            <>
              <p className="mb-4">
                <strong>{pluralize(result.rowCount ?? 0, 'row')}</strong> returned
              </p>

              {result.rows && result.rows.length > 0 && (
                <>
                  <div className="table-container">
                    <table className="table table-compact">
                      <thead>
                        <tr>
                          {Object.keys(result.rows[0]).map((key) => (
                            <th key={key}>{key}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.rows.map((row, i) => (
                          <tr key={i}>
                            {Object.keys(row).map((key) => (
                              <td
                                key={`${i}-${key}`}
                                className="cell-ellipsis"
                                title={String(row[key])}
                              >
                                {row[key] === null ? (
                                  <em className="text-muted">NULL</em>
                                ) : (
                                  String(row[key])
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="alert alert-error" role="alert">
              <strong>Error</strong>
              <code>{result.error}</code>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

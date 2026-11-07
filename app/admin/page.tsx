export const dynamic = 'force-dynamic';

import SqlEditor from './SqlEditor';
import PageHeader from '@/app/components/PageHeader';

export default function AdminPage() {
  return (
    <div>
      <PageHeader title="Admin" subtitle="Run SQL directly against the database." />

      <div className="card mb-4" style={{ backgroundColor: 'rgba(239, 68, 68, 0.05)', borderLeft: '4px solid var(--danger)' }}>
        <div style={{ color: 'var(--danger)', fontWeight: 600, marginBottom: '0.5rem' }}>
          ⚠️ Warning
        </div>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          You can execute any SQL query directly against the database. Be careful — queries here can modify or delete data permanently. Always backup before making schema changes.
        </p>
      </div>

      <SqlEditor />
    </div>
  );
}

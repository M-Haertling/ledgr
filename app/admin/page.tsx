export const dynamic = 'force-dynamic';

import SqlEditor from './SqlEditor';
import PageHeader from '@/app/components/PageHeader';

export default function AdminPage() {
  return (
    <div>
      <PageHeader title="Admin" subtitle="Run SQL directly against the database." />

      <div className="alert alert-warning mb-4" role="note">
        <strong>Warning</strong>
        <p>
          You can execute any SQL query directly against the database. Be careful — queries here can modify or delete data permanently. Always backup before making schema changes.
        </p>
      </div>

      <SqlEditor />
    </div>
  );
}

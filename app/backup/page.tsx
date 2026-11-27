export const dynamic = 'force-dynamic';

import BackupRestoreClient from './BackupRestoreClient';
import PageHeader from '@/app/components/PageHeader';
import { BACKUP_TABLES } from '@/lib/utils/backupTables';

export default function BackupRestorePage() {
  return (
    <div>
      <PageHeader title="Backup" subtitle="Export every table as CSV, or restore from a previous export." />
      <div className="page-narrow">

      {/* Bulk export */}
      <div className="card mb-4">
        <h2 className="card-title">Bulk export</h2>
        <p className="list-item-subtitle mb-4">
          Download all {BACKUP_TABLES.length} tables as a single ZIP file with standard CSV filenames, ready to restore
          on any instance.
        </p>
        <a href="/api/backup/bulk" download className="btn btn-primary">
          Download all (ZIP)
        </a>
      </div>

      <BackupRestoreClient />
      </div>
    </div>
  );
}

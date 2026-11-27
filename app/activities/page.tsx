export const dynamic = 'force-dynamic';

import { db } from '@/lib/db';
import { activities } from '@/lib/db/schema';
import { createActivity } from '@/lib/actions/activities';
import { desc } from 'drizzle-orm';
import ActivitiesTable from './ActivitiesTable';
import ActivityFields from './ActivityFields';
import PageHeader from '@/app/components/PageHeader';
import NewItemDialog from '@/app/components/NewItemDialog';
import { activityDateRange, mergeActivityTransactions } from '@/lib/api/activities';

export default async function ActivitiesPage() {
  const allActivities = await db.query.activities.findMany({
    orderBy: [desc(activities.createdAt)],
    with: {
      updates: {
        with: {
          updateTransactions: {
            with: { transaction: true },
          },
        },
      },
      activityTransactions: {
        with: { transaction: true },
      },
    },
  });

  const activityRows = allActivities.map((activity) => {
    // Total = deduplicated union of update-linked and directly-linked transactions
    const { totalCost } = mergeActivityTransactions(
      activity.updates.flatMap((u) => u.updateTransactions.map((ut) => ut.transaction)),
      activity.activityTransactions.map((at) => at.transaction),
    );
    const { startDate, endDate } = activityDateRange(activity.updates);

    return {
      id: activity.id,
      name: activity.name,
      description: activity.description,
      status: activity.status,
      type: activity.type,
      budget: activity.budget ? parseFloat(activity.budget) : null,
      updateCount: activity.updates.length,
      totalCost,
      startDate: startDate?.toISOString() ?? null,
      endDate: endDate?.toISOString() ?? null,
    };
  });

  return (
    <div>
      <PageHeader
        title="Activities"
        count={activityRows.length}
        actions={
          <NewItemDialog label="New activity" title="New activity" width={520}>
            <form action={createActivity} className="dialog-form">
              <ActivityFields idPrefix="new-activity" />
              <div className="dialog-form-actions">
                <button type="submit" className="btn btn-primary">Add activity</button>
              </div>
            </form>
          </NewItemDialog>
        }
      />

      <ActivitiesTable activities={activityRows} />
    </div>
  );
}

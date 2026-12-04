export const dynamic = 'force-dynamic';

import { db } from '@/lib/db';
import { activities, activityUpdates, activityTransactions } from '@/lib/db/schema';
import { eq, desc } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import PageHeader from '@/app/components/PageHeader';
import EditActivityForm from '../EditActivityForm';
import AddUpdateForm from './AddUpdateForm';
import UpdateCard from './UpdateCard';
import { removeTransactionFromActivity } from '@/lib/actions/activities';
import ConfirmDeleteButton from '@/app/components/ConfirmDeleteButton';
import { activityDateRange, mergeActivityTransactions } from '@/lib/api/activities';
import { formatMoney } from '@/lib/utils/amount';
import TxAmount from '@/app/components/TxAmount';
import Icon from '@/app/components/Icon';
import AccountName from '@/app/components/AccountDot';
import BudgetBar from '@/app/components/BudgetBar';
import StatusBadge from '@/app/components/StatusBadge';
import { formatLongDate, formatRowDate } from '@/lib/utils/date';
import { pluralize } from '@/lib/utils/text';

export default async function ActivityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const activityId = parseInt(id);

  const activity = await db.query.activities.findFirst({
    where: eq(activities.id, activityId),
  });

  if (!activity) notFound();

  const updates = await db.query.activityUpdates.findMany({
    where: eq(activityUpdates.activityId, activityId),
    orderBy: [desc(activityUpdates.date)],
    with: {
      updateTransactions: {
        with: {
          transaction: {
            with: { account: true },
          },
        },
      },
    },
  });

  const directLinks = await db.query.activityTransactions.findMany({
    where: eq(activityTransactions.activityId, activityId),
    with: {
      transaction: {
        with: { account: true },
      },
    },
  });

  // Deduplicated union of update-linked and directly-linked transactions.
  // `direct` rows can be unlinked here; update-only links are managed in their card.
  const { transactions: uniqueTransactions, totalCost } = mergeActivityTransactions(
    updates.flatMap((u) => u.updateTransactions.map((ut) => ut.transaction)),
    directLinks.map((dl) => dl.transaction),
  );
  const { startDate, endDate } = activityDateRange(updates);

  return (
    <div>
      <PageHeader
        breadcrumb={{ href: '/activities', label: 'Activities' }}
        title={
          <span className="activity-title">
            {activity.name}
            <StatusBadge status={activity.status} />
            {activity.type && <span className="badge">{activity.type}</span>}
          </span>
        }
        subtitle={activity.description || undefined}
      />

      {/* Budget and dates; Edit sits in the card's corner and expands in place */}
      <div className="card card-has-corner mb-4">
        <div className="activity-meta">
          <span>{pluralize(updates.length, 'update')}</span>
          {startDate && <span>Started: <strong>{formatLongDate(startDate)}</strong></span>}
          {endDate && <span>Finished: <strong>{formatLongDate(endDate)}</strong></span>}
        </div>
        <div className="activity-budget">
          <BudgetBar spent={totalCost} budget={activity.budget ? parseFloat(activity.budget) : null} />
        </div>
        <EditActivityForm activity={activity} />
      </div>

      <h2 className="section-title">
        Updates {updates.length > 0 && <span className="section-title-count">({updates.length})</span>}
      </h2>

      {/* Add update: top of the timeline */}
      <div className="card mb-4">
        <AddUpdateForm activityId={activityId} />
      </div>

      {updates.length === 0 ? (
        <div className="card empty-state mb-4">
          <p>No updates yet. Add one above.</p>
        </div>
      ) : (
        <div className="update-feed">
          {updates.map((update) => (
            <UpdateCard key={update.id} update={update} activityId={activityId} />
          ))}
        </div>
      )}

      {uniqueTransactions.length > 0 && (
        <div className="card mb-4">
          <h2 className="card-title">
            All linked transactions <span className="section-title-count">({uniqueTransactions.length})</span>
          </h2>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Account</th>
                  <th>Source</th>
                  <th className="num">Amount</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {uniqueTransactions.map(({ transaction, direct }) => (
                  <tr key={transaction.id}>
                    <td className="nowrap text-muted">{formatRowDate(transaction.date)}</td>
                    <td>{transaction.description}</td>
                    <td><AccountName account={transaction.account} /></td>
                    <td><span className="badge">{direct ? 'Direct' : 'Update'}</span></td>
                    <td className="num">
                      <TxAmount amount={transaction.amount} isCredit={transaction.isCredit} type={transaction.type} />
                    </td>
                    <td>
                      {direct && (
                        <div className="row-actions">
                          <ConfirmDeleteButton
                            action={removeTransactionFromActivity.bind(null, activityId, transaction.id)}
                            className="icon-btn icon-btn-danger"
                            label={<Icon name="trash" />}
                            confirmLabel="Remove?"
                            title="Remove from activity (click twice)"
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="table-total-row">
                  <td colSpan={4}>Total</td>
                  <td className="num">{formatMoney(totalCost)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

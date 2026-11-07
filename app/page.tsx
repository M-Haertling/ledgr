export const dynamic = 'force-dynamic';

import Link from 'next/link';
import PageHeader from '@/app/components/PageHeader';
import BudgetBar from '@/app/components/BudgetBar';
import { formatMoney, moneyClass } from '@/lib/utils/amount';
import { formatLongDate, formatRowDate } from '@/lib/utils/date';
import {
  findStaleAccounts,
  percentChange,
  getSpendingSummary,
  getAccountSummaries,
  getUncategorizedCount,
  getActiveActivities,
  getRecentTransactions,
} from '@/lib/api/dashboard';

const monthName = (d: Date) => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const shortMonth = (d: Date) => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });

export default async function Home() {
  const now = new Date();
  const [spending, accountSummaries, uncategorized, activeActivities, recent] = await Promise.all([
    getSpendingSummary(),
    getAccountSummaries(),
    getUncategorizedCount(),
    getActiveActivities(),
    getRecentTransactions(10),
  ]);

  const staleAccounts = findStaleAccounts(accountSummaries, now);
  const overBudget = activeActivities.filter((a) => a.budget != null && a.spent > a.budget);
  const attentionCount = (uncategorized > 0 ? 1 : 0) + staleAccounts.length + overBudget.length;

  const change = spending.month ? percentChange(spending.spent, spending.prevSpent) : null;
  const isCurrentMonth =
    spending.month != null &&
    spending.month.getUTCFullYear() === now.getUTCFullYear() &&
    spending.month.getUTCMonth() === now.getUTCMonth();

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="What needs your attention, and where your money went."
        actions={<Link href="/transactions/upload" className="btn btn-primary">Upload CSV</Link>}
      />

      <div className="card mb-4">
        <h2 className="card-title">Needs attention</h2>
        {attentionCount === 0 ? (
          <p className="text-muted">Nothing needs attention — everything is categorized and up to date.</p>
        ) : (
          <ul className="attention-list">
            {uncategorized > 0 && (
              <li>
                <span>
                  <strong>{uncategorized.toLocaleString()}</strong> transaction{uncategorized === 1 ? '' : 's'} need a category
                </span>
                <Link href="/transactions?uncategorized=true">Review →</Link>
              </li>
            )}
            {staleAccounts.map((a) => (
              <li key={a.id}>
                <span>
                  <strong>{a.name}</strong>{' '}
                  {a.lastImport
                    ? <>last imported {formatLongDate(a.lastImport)} <span className="text-muted">({a.daysAgo} days ago)</span></>
                    : 'has never been imported'}
                </span>
                <Link href="/transactions/upload">Upload →</Link>
              </li>
            ))}
            {overBudget.map((a) => (
              <li key={a.id}>
                <span>
                  <strong>{a.name}</strong> is{' '}
                  <span style={{ color: 'var(--status-over)', fontWeight: 600 }}>{formatMoney(a.spent - (a.budget ?? 0))} over budget</span>
                </span>
                <Link href={`/activities/${a.id}`}>View →</Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="dashboard-grid mb-4">
        <div className="card">
          <div className="list-item-subtitle">
            {spending.month ? `Spent in ${monthName(spending.month)}` : 'Spending'}
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{formatMoney(spending.spent)}</div>
          {spending.month && spending.prevMonth && (
            <div className="list-item-subtitle">
              {formatMoney(spending.prevSpent)} in {shortMonth(spending.prevMonth)}
              {change != null && <> · {change >= 0 ? '+' : '−'}{Math.abs(change).toFixed(0)}%</>}
            </div>
          )}
          {spending.month && !isCurrentMonth && spending.lastTransactionDate && (
            <div className="list-item-subtitle" style={{ marginTop: '0.25rem' }}>
              Most recent month with data — newest transaction is {formatRowDate(spending.lastTransactionDate)}.
            </div>
          )}
          {!spending.month && <p className="text-muted">No spending recorded yet.</p>}
        </div>

        <div className="card">
          <h2 className="card-title" style={{ marginBottom: '0.25rem' }}>Accounts</h2>
          <div className="list-item-subtitle" style={{ marginBottom: '0.5rem' }}>Net of imported transactions (credits − debits)</div>
          {accountSummaries.length === 0 ? (
            <p className="text-muted">No accounts yet.</p>
          ) : (
            <ul className="account-net-list">
              {accountSummaries.map((a) => (
                <li key={a.id}>
                  <Link href={`/transactions?accountIds=${a.id}`}>{a.name}</Link>
                  <span className={a.net < 0 ? 'money-out' : 'money-in'} style={{ fontWeight: 600 }}>
                    {formatMoney(a.net, { signed: true })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="flex justify-between items-center mb-4">
          <h2 className="card-title" style={{ margin: 0 }}>Recent transactions</h2>
          <Link href="/transactions">View all →</Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-muted">No transactions yet.</p>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Account</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id}>
                    <td className="text-muted">{formatRowDate(t.date)}</td>
                    <td>{t.description}</td>
                    <td className="text-muted">{t.account.name}</td>
                    <td>
                      {t.category
                        ? t.category.name
                        : t.type === 'transfer'
                          ? <span className="text-muted">Transfer</span>
                          : t.isSplit
                            ? <span className="text-muted">Split</span>
                            : <span className="text-muted">Uncategorized</span>}
                    </td>
                    <td className={moneyClass(t.isCredit)} style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatMoney(t.amount, { isCredit: t.isCredit })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="flex justify-between items-center mb-4">
          <h2 className="card-title" style={{ margin: 0 }}>Active activities</h2>
          <Link href="/activities">View all →</Link>
        </div>
        {activeActivities.length === 0 ? (
          <p className="text-muted">No activities in progress.</p>
        ) : (
          <div className="activity-progress-list">
            {activeActivities.map((a) => (
              <div key={a.id}>
                <div className="flex justify-between items-center" style={{ marginBottom: '0.25rem' }}>
                  <Link href={`/activities/${a.id}`} style={{ fontWeight: 600 }}>{a.name}</Link>
                  <span className="badge">{a.status}</span>
                </div>
                <BudgetBar spent={a.spent} budget={a.budget} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

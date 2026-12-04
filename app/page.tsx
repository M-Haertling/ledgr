export const dynamic = 'force-dynamic';

import Link from 'next/link';
import PageHeader from '@/app/components/PageHeader';
import BudgetBar from '@/app/components/BudgetBar';
import { formatMoney, moneyClass } from '@/lib/utils/amount';
import { pluralize } from '@/lib/utils/text';
import StatusBadge from '@/app/components/StatusBadge';
import TxAmount from '@/app/components/TxAmount';
import CategoryDot from '@/app/components/CategoryDot';
import AccountName, { AccountDot } from '@/app/components/AccountDot';
import { formatLongDate, formatRowDate, formatMonth, formatMonthYear } from '@/lib/utils/date';
import {
  findStaleAccounts,
  percentChange,
  getSpendingSummary,
  getAccountSummaries,
  getUncategorizedCount,
  getActiveActivities,
  getRecentTransactions,
  getUnlinkedTransferCount,
  type StaleAccount,
} from '@/lib/api/dashboard';

/** Stale accounts that share a last-import day collapse into one attention row. */
function groupByLastImport(accounts: StaleAccount[]): StaleAccount[][] {
  const groups = new Map<string, StaleAccount[]>();
  for (const a of accounts) {
    const k = a.lastImport ? formatRowDate(a.lastImport) : 'never';
    const list = groups.get(k);
    if (list) list.push(a);
    else groups.set(k, [a]);
  }
  return [...groups.values()];
}

export default async function Home() {
  const now = new Date();
  const [spending, accountSummaries, uncategorized, activeActivities, recent, unlinkedTransfers] = await Promise.all([
    getSpendingSummary(),
    getAccountSummaries(),
    getUncategorizedCount(),
    getActiveActivities(),
    getRecentTransactions(10),
    getUnlinkedTransferCount(),
  ]);

  const staleGroups = groupByLastImport(findStaleAccounts(accountSummaries, now));
  const overBudget = activeActivities.filter((a) => a.budget != null && a.spent > a.budget);
  const attentionCount = (uncategorized > 0 ? 1 : 0) + (unlinkedTransfers > 0 ? 1 : 0) + staleGroups.length + overBudget.length;

  const change = spending.month ? percentChange(spending.spent, spending.prevSpent) : null;
  // The card shows the last complete month; say so when newer (partial) data exists.
  const hasNewerData =
    spending.month != null &&
    spending.lastTransactionDate != null &&
    spending.lastTransactionDate.getTime() >= new Date(Date.UTC(spending.month.getUTCFullYear(), spending.month.getUTCMonth() + 1, 1)).getTime();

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
          <p className="empty-state">Nothing needs attention — everything is categorized and up to date.</p>
        ) : (
          <ul className="attention-list">
            {uncategorized > 0 && (
              <li>
                <span>
                  <strong>{pluralize(uncategorized, 'transaction')}</strong> without a category
                </span>
                <Link href="/transactions?uncategorized=true">Review →</Link>
              </li>
            )}
            {unlinkedTransfers > 0 && (
              <li>
                <span>
                  <strong>{pluralize(unlinkedTransfers, 'likely transfer pair')}</strong> (such as card payments) not linked yet
                </span>
                <Link href="/transactions?findTransfers=1">Review →</Link>
              </li>
            )}
            {staleGroups.map((group) => {
              const first = group[0];
              const when = first.lastImport
                ? <>last imported {formatLongDate(first.lastImport)} <span className="text-muted">({pluralize(first.daysAgo ?? 0, 'day')} ago)</span></>
                : 'never imported';
              return (
                <li key={first.id}>
                  <span>
                    {group.length === 1 ? (
                      <><strong>{first.name}</strong> {first.lastImport ? when : 'has never been imported'}</>
                    ) : (
                      <>
                        <strong>{pluralize(group.length, 'account')}</strong> {when}
                        <span className="attention-detail">{group.map((a) => a.name).join(' · ')}</span>
                      </>
                    )}
                  </span>
                  <Link href="/transactions/upload">Upload →</Link>
                </li>
              );
            })}
            {overBudget.map((a) => (
              <li key={a.id}>
                <span>
                  <strong>{a.name}</strong> is{' '}
                  <span className="status-over">{formatMoney(a.spent - (a.budget ?? 0))} over budget</span>
                </span>
                <Link href={`/activities/${a.id}`}>View →</Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="dashboard-grid mb-4">
        <div className="card">
          <h2 className="card-title">
            {spending.month ? `Spent in ${formatMonthYear(spending.month)}` : 'Spending'}
          </h2>
          <div className="stat-value">{formatMoney(spending.spent)}</div>
          {spending.month && spending.prevMonth && (
            <div className="form-hint">
              {formatMoney(spending.prevSpent)} in {formatMonth(spending.prevMonth)}
              {change != null && <> · {change >= 0 ? '+' : '−'}{Math.abs(change).toFixed(0)}%</>}
            </div>
          )}
          {spending.month && spending.lastTransactionDate && (
            <div className="form-hint mt-1">
              Last complete month{hasNewerData && <> — newest transaction is {formatRowDate(spending.lastTransactionDate)}</>}.
              Net of refunds; transfers excluded.
            </div>
          )}
          {!spending.month && <p className="empty-state">No spending recorded yet.</p>}
        </div>

        <div className="card">
          <h2 className="card-title mb-1">Accounts</h2>
          <div className="form-hint mb-2">Net of imported transactions (credits − debits)</div>
          {accountSummaries.length === 0 ? (
            <p className="empty-state">No accounts yet.</p>
          ) : (
            <ul className="account-net-list">
              {accountSummaries.map((a) => (
                <li key={a.id}>
                  <Link href={`/transactions?accountIds=${a.id}`} className="category-label"><AccountDot color={a.color} />{a.name}</Link>
                  <span className={`${moneyClass(a.net >= 0)} font-semibold`}>
                    {formatMoney(a.net, { signed: true })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <h2 className="card-title">Recent transactions</h2>
          <Link href="/transactions">View all →</Link>
        </div>
        {recent.length === 0 ? (
          <p className="empty-state">No transactions yet.</p>
        ) : (
          <div className="table-container">
            <table className="table table-stack">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Account</th>
                  <th>Category</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id}>
                    <td className="c-date text-muted">{formatRowDate(t.date)}</td>
                    <td className="c-desc"><div className="c-desc-text">{t.description}</div></td>
                    <td className="c-account"><AccountName account={t.account} /></td>
                    <td className="c-category">
                      {t.category
                        ? <span className="category-label"><CategoryDot color={t.category.color} />{t.category.name}</span>
                        : t.type === 'transfer'
                          ? <span className="text-muted">Transfer</span>
                          : t.isSplit
                            ? <span className="text-muted">Split</span>
                            : <span className="chip-accent">Uncategorized</span>}
                    </td>
                    <td className="c-amount num font-semibold">
                      <TxAmount amount={t.amount} isCredit={t.isCredit} type={t.type} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Active activities</h2>
          <Link href="/activities">View all →</Link>
        </div>
        {activeActivities.length === 0 ? (
          <p className="empty-state">No activities in progress.</p>
        ) : (
          <div className="activity-progress-list">
            {activeActivities.map((a) => (
              <div key={a.id}>
                <div className="flex justify-between items-center mb-1">
                  <Link href={`/activities/${a.id}`} className="font-semibold">{a.name}</Link>
                  <StatusBadge status={a.status} />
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

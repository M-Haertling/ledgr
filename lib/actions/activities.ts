'use server';

import { db } from '@/lib/db';
import { activities, activityUpdates, activityUpdateTransactions, activityTransactions } from '@/lib/db/schema';
import { eq, and, asc, desc } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { syncActivityStatus } from '@/lib/api/activities';
import { DEFAULT_ACTIVITY_STATUS } from '@/lib/utils/activityStatus';

export async function createActivity(formData: FormData) {
  const name = formData.get('name') as string;
  const description = formData.get('description') as string | null;
  const status = (formData.get('status') as string) || DEFAULT_ACTIVITY_STATUS;
  const type = (formData.get('type') as string) || null;
  const budgetRaw = formData.get('budget') as string | null;
  const budget = budgetRaw ? budgetRaw : null;

  if (!name) throw new Error('Name is required');

  await db.insert(activities).values({ name, description: description || null, status, type: type || null, budget });
  revalidatePath('/activities');
}

export async function updateActivity(id: number, formData: FormData) {
  const name = formData.get('name') as string;
  const description = formData.get('description') as string | null;
  const status = formData.get('status') as string;
  const type = (formData.get('type') as string) || null;
  const budgetRaw = formData.get('budget') as string | null;
  const budget = budgetRaw ? budgetRaw : null;

  if (!name) throw new Error('Name is required');

  await db.update(activities).set({ name, description: description || null, status, type: type || null, budget }).where(eq(activities.id, id));
  revalidatePath('/activities');
  revalidatePath(`/activities/${id}`);
}

export async function deleteActivity(id: number, _formData: FormData) {
  await db.delete(activities).where(eq(activities.id, id));
  revalidatePath('/activities');
}

export async function addActivityUpdate(activityId: number, formData: FormData) {
  const content = formData.get('content') as string;
  const newStatus = (formData.get('newStatus') as string) || null;
  const dateStr = formData.get('date') as string;

  if (!content) throw new Error('Content is required');
  if (!dateStr) throw new Error('Date is required');

  const date = new Date(dateStr);

  await db.insert(activityUpdates).values({
    activityId,
    content,
    newStatus: newStatus || null,
    date,
  });

  await syncActivityStatus(activityId);

  revalidatePath('/activities');
  revalidatePath(`/activities/${activityId}`);
}

export async function updateActivityUpdate(id: number, activityId: number, formData: FormData) {
  const content = formData.get('content') as string;
  const newStatus = (formData.get('newStatus') as string) || null;
  const dateStr = formData.get('date') as string;

  if (!content) throw new Error('Content is required');
  if (!dateStr) throw new Error('Date is required');

  const date = new Date(dateStr);

  await db.update(activityUpdates)
    .set({ content, newStatus: newStatus || null, date })
    .where(eq(activityUpdates.id, id));

  await syncActivityStatus(activityId);

  revalidatePath('/activities');
  revalidatePath(`/activities/${activityId}`);
}

export async function deleteActivityUpdate(id: number, activityId: number, _formData: FormData) {
  await db.delete(activityUpdates).where(eq(activityUpdates.id, id));
  await syncActivityStatus(activityId);
  revalidatePath('/activities');
  revalidatePath(`/activities/${activityId}`);
}

export async function linkTransaction(updateId: number, transactionId: number) {
  await db.insert(activityUpdateTransactions)
    .values({ updateId, transactionId })
    .onConflictDoNothing();

  const update = await db.query.activityUpdates.findFirst({
    where: eq(activityUpdates.id, updateId),
  });
  if (update) revalidatePath(`/activities/${update.activityId}`);
}

export async function unlinkTransaction(updateId: number, transactionId: number) {
  await db.delete(activityUpdateTransactions).where(
    and(
      eq(activityUpdateTransactions.updateId, updateId),
      eq(activityUpdateTransactions.transactionId, transactionId),
    )
  );

  const update = await db.query.activityUpdates.findFirst({
    where: eq(activityUpdates.id, updateId),
  });
  if (update) revalidatePath(`/activities/${update.activityId}`);
}

// --- Direct activity <-> transaction links (no update required) ---

export async function addTransactionsToActivity(activityId: number, transactionIds: number[]) {
  if (!activityId) throw new Error('Activity is required');
  const ids = [...new Set(transactionIds)].filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) return;

  await db.insert(activityTransactions)
    .values(ids.map((transactionId) => ({ activityId, transactionId })))
    .onConflictDoNothing();

  revalidatePath('/activities');
  revalidatePath(`/activities/${activityId}`);
  revalidatePath('/transactions');
}

export async function addTransactionsToUpdate(updateId: number, transactionIds: number[]) {
  if (!updateId) throw new Error('Update is required');
  const ids = [...new Set(transactionIds)].filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) return;

  await db.insert(activityUpdateTransactions)
    .values(ids.map((transactionId) => ({ updateId, transactionId })))
    .onConflictDoNothing();

  const update = await db.query.activityUpdates.findFirst({
    where: eq(activityUpdates.id, updateId),
  });
  revalidatePath('/activities');
  if (update) revalidatePath(`/activities/${update.activityId}`);
  revalidatePath('/transactions');
}

export async function removeTransactionFromActivity(activityId: number, transactionId: number) {
  await db.delete(activityTransactions).where(
    and(
      eq(activityTransactions.activityId, activityId),
      eq(activityTransactions.transactionId, transactionId),
    )
  );
  revalidatePath('/activities');
  revalidatePath(`/activities/${activityId}`);
}

export async function getActivitiesForSelect() {
  return db.query.activities.findMany({
    columns: { id: true, name: true, status: true, type: true },
    orderBy: [asc(activities.name)],
  });
}

export async function getActivityUpdatesForSelect(activityId: number) {
  return db.query.activityUpdates.findMany({
    where: eq(activityUpdates.activityId, activityId),
    columns: { id: true, content: true, newStatus: true, date: true },
    orderBy: [desc(activityUpdates.date)],
  });
}

export async function getTransactionsForPicker(search: string) {
  const { transactions } = await import('@/lib/db/schema');
  const { ilike, desc } = await import('drizzle-orm');

  const results = await db.query.transactions.findMany({
    where: search
      ? ilike(transactions.description, `%${search}%`)
      : undefined,
    orderBy: [desc(transactions.date)],
    limit: 50,
    with: {
      account: true,
    },
  });
  return results;
}

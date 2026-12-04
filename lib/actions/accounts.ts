'use server';

import { db } from '@/lib/db';
import { accounts } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';

/** A submitted `#rrggbb` color, or null when absent or malformed. */
function readColor(formData: FormData): string | null {
  const color = formData.get('color');
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : null;
}

export async function createAccount(formData: FormData) {
  const name = formData.get('name') as string;
  const type = formData.get('type') as string;
  const color = readColor(formData);

  if (!name || !type) {
    throw new Error('Name and type are required');
  }

  await db.insert(accounts).values({ name, type, color });

  revalidatePath('/accounts');
}

export async function updateAccount(id: number, formData: FormData) {
  const name = formData.get('name') as string;
  const type = formData.get('type') as string;
  const color = readColor(formData);

  if (!name || !type) {
    throw new Error('Name and type are required');
  }

  await db.update(accounts)
    .set({ name, type, ...(color ? { color } : {}) })
    .where(eq(accounts.id, id));

  revalidatePath('/accounts');
}

export async function deleteAccount(id: number, _formData: FormData) {
  await db.delete(accounts).where(eq(accounts.id, id));
  revalidatePath('/accounts');
}

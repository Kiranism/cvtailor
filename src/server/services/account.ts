import { nanoid } from 'nanoid';
import { db } from '@/server/db';
import { accounts } from '@/server/db/schema';

type AuthUser = { id: string; email?: string | null };

/**
 * Return the app `accounts` row for a Better Auth user, creating it if needed.
 *
 * Normally the row is created at sign-up by the Better Auth
 * `databaseHooks.user.create.after` hook (src/lib/auth.ts). This is also called
 * on authenticated entry points as a self-heal for users whose row is missing
 * (hook failure, DB reset), so they never hit a 401/404 for it. Idempotent:
 * `externalId` is unique, so concurrent first requests can't create duplicates.
 */
export async function ensureAccount(user: AuthUser) {
  const existing = await db.query.accounts.findFirst({
    where: (accounts, { eq }) => eq(accounts.externalId, user.id)
  });
  if (existing) return existing;

  await db
    .insert(accounts)
    .values({ id: nanoid(), externalId: user.id, email: user.email ?? '' })
    .onConflictDoNothing({ target: accounts.externalId });

  const created = await db.query.accounts.findFirst({
    where: (accounts, { eq }) => eq(accounts.externalId, user.id)
  });
  if (!created) {
    throw new Error(`Failed to create app account for user ${user.id}`);
  }
  return created;
}

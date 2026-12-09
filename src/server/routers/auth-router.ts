import { nanoid } from 'nanoid';
import { auth } from '@/lib/auth';
import { db } from '../db';
import { accounts } from '../db/schema';
import { j, publicProcedure } from '../jstack';

export const authRouter = j.router({
  // Public on purpose: this is the ONLY place an app `accounts` row is created,
  // and it must be reachable before that row exists (right after first login,
  // when the private auth middleware would otherwise reject the request).
  getDatabaseSyncStatus: publicProcedure.query(async ({ c }) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });

    if (!session) {
      return c.json({ isSynced: false });
    }

    const account = await db.query.accounts.findFirst({
      where: (accounts, { eq }) => eq(accounts.externalId, session.user.id)
    });

    if (!account) {
      const [newAccount] = await db
        .insert(accounts)
        .values({
          id: nanoid(),
          externalId: session.user.id,
          email: session.user.email
        })
        .returning();

      return c.json({
        isSynced: true,
        account: newAccount
      });
    }

    return c.json({
      isSynced: true,
      account
    });
  })
});

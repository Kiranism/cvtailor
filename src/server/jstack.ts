import { jstack } from 'jstack';
import { HTTPException } from 'hono/http-exception';
import { nanoid } from 'nanoid';
import { auth } from '@/lib/auth';
import { db } from './db';
import { accounts } from './db/schema';

interface Env {
  Bindings: { DATABASE_URL: string };
}

export const j = jstack.init<Env>();

// Auth middleware for protected routes.
// Identity comes ONLY from the verified Better Auth session. A previous
// `Authorization: Bearer <account_id>` path was removed: account IDs are
// non-secret nanoids returned to clients, so accepting one as a credential
// allowed full account impersonation. A real API-key feature must use hashed
// keys in a dedicated table (tracked in the backlog), not the account id.
const authMiddleware = j.middleware(async ({ c, next }) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (!session) {
    throw new HTTPException(401, { message: 'Unauthorized' });
  }

  const authUserId = session.user.id;

  let user = await db.query.accounts.findFirst({
    where: (accounts, { eq }) => eq(accounts.externalId, authUserId)
  });

  // Self-heal: a verified Better Auth user without a DB account yet (never routed
  // through /welcome, or the DB was reset) gets one created here instead of a
  // 401. Idempotent via the unique externalId.
  if (!user) {
    await db
      .insert(accounts)
      .values({
        id: nanoid(),
        externalId: authUserId,
        email: session.user.email ?? ''
      })
      .onConflictDoNothing({ target: accounts.externalId });

    user = await db.query.accounts.findFirst({
      where: (accounts, { eq }) => eq(accounts.externalId, authUserId)
    });
  }

  if (!user) {
    throw new HTTPException(401, { message: 'Unauthorized' });
  }

  return next({ user });
});

export const publicProcedure = j.procedure;
export const privateProcedure = publicProcedure.use(authMiddleware);

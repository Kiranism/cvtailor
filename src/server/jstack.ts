import { jstack } from 'jstack';
import { HTTPException } from 'hono/http-exception';
import { auth } from '@/lib/auth';
import { ensureAccount } from './services/account';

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

  // App `accounts` row for this user; created at sign-up, self-healed here if
  // missing (e.g. the DB was reset).
  const user = await ensureAccount(session.user);

  return next({ user });
});

export const publicProcedure = j.procedure;
export const privateProcedure = publicProcedure.use(authMiddleware);

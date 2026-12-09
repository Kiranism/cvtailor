import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { db } from '@/server/db';
import { ensureAccount } from '@/server/services/account';

/**
 * Better Auth server instance.
 *
 * Identity source for the whole app. Replaces Clerk. Google is the only
 * configured provider. The app keeps its own `accounts` table (see
 * `src/server/db/schema/accounts.ts`); a Better Auth `user.id` is stored there
 * as `externalId` and everything else (resumes, profiles) continues to key off
 * `accounts.id`. The `accounts` row is created at sign-up by the
 * `user.create.after` hook below, with `ensureAccount` as a self-heal on
 * authenticated entry points.
 *
 * Env:
 *  - BETTER_AUTH_SECRET  (required, min 32 chars)
 *  - BETTER_AUTH_URL     (base URL, e.g. http://localhost:3000)
 *  - GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
 */
export const auth = betterAuth({
  appName: 'CVTailor',
  database: drizzleAdapter(db, {
    provider: 'pg'
  }),
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string
    }
  },
  databaseHooks: {
    user: {
      create: {
        // Create the app's own `accounts` row alongside the Better Auth user,
        // so sign-in can land straight on the dashboard. Errors are logged, not
        // thrown: failing here would abort the sign-in, and `ensureAccount`
        // recreates a missing row on the first authenticated request anyway.
        after: async (user) => {
          try {
            await ensureAccount(user);
          } catch (error) {
            console.error('Failed to create app account at sign-up:', error);
          }
        }
      }
    }
  },
  // Must stay last: lets Better Auth set cookies from Next.js server actions.
  plugins: [nextCookies()]
});

export type Session = typeof auth.$Infer.Session;

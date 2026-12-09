import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { db } from '@/server/db';

/**
 * Better Auth server instance.
 *
 * Identity source for the whole app. Replaces Clerk. Google is the only
 * configured provider. The app keeps its own `accounts` table (see
 * `src/server/db/schema/accounts.ts`); a Better Auth `user.id` is stored there
 * as `externalId` and everything else (resumes, profiles) continues to key off
 * `accounts.id`. The `accounts` row is created on first login by
 * `src/app/(auth)/welcome/page.tsx` (and self-healed by the jStack auth
 * middleware in `src/server/jstack.ts`).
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
  // Must stay last: lets Better Auth set cookies from Next.js server actions.
  plugins: [nextCookies()]
});

export type Session = typeof auth.$Infer.Session;

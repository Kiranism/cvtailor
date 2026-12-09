import { headers } from 'next/headers';
import { auth } from './auth';

/**
 * Read the verified Better Auth session inside Server Components, Route
 * Handlers, and Server Actions. Returns `null` when unauthenticated.
 *
 * Server-only by construction: `next/headers` throws if imported into a
 * Client Component, so this module can never be bundled for the browser.
 */
export async function getServerSession() {
  return auth.api.getSession({ headers: await headers() });
}

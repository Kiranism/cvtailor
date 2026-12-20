import { AppRouter } from '@/server';
import { createClient } from 'jstack';

/**
 * Your type-safe API client
 * @see https://jstack.app/docs/backend/api-client
 *
 * In the browser the API is always same-origin, so use the page's own origin:
 * this works on any port and on every deployment (production, Vercel preview
 * URLs) without relying on NEXT_PUBLIC_API_URL being set correctly at build
 * time. On the server there is no origin, so fall back to the env var.
 */
const baseUrl =
  typeof window !== 'undefined'
    ? `${window.location.origin}/api`
    : process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

export const client = createClient<AppRouter>({ baseUrl });

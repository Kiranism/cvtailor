import { createAuthClient } from 'better-auth/react';

/**
 * Client-side Better Auth instance. baseURL defaults to the current origin,
 * so no config is needed for same-origin usage.
 */
export const authClient = createAuthClient();

export const { signIn, signOut, useSession } = authClient;

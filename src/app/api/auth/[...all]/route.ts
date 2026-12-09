import { auth } from '@/lib/auth';
import { toNextJsHandler } from 'better-auth/next-js';

// Better Auth mounts all of its endpoints under /api/auth/*.
// This is more specific than the jStack catch-all at /api/[[...route]],
// so Next.js routes /api/auth/* here and everything else to jStack.
export const { GET, POST } = toNextJsHandler(auth.handler);

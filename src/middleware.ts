import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

// Public, unauthenticated routes. `/` is the marketing landing page.
const PUBLIC_PREFIXES = ['/sign-in'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Let API routes handle their own auth:
  //  - /api/auth/* -> Better Auth endpoints (incl. the OAuth callback)
  //  - /api/*      -> jStack routers (privateProcedure returns 401 itself)
  if (pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  if (
    pathname === '/' ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return NextResponse.next();
  }

  // Optimistic check: only the presence of the session cookie (no DB
  // round-trip). Real verification happens in Server Components and the
  // jStack auth middleware via `auth.api.getSession`.
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    return NextResponse.redirect(new URL('/sign-in', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)'
  ]
};

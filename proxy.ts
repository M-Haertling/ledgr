import { NextResponse, type NextRequest } from 'next/server';
import { basicAuthFromEnv, isAuthorized } from '@/lib/utils/basicAuth';

// HTTP Basic auth for the whole app (pages, server actions, /api, /api-docs).
// Enabled only when BASIC_AUTH_USER and BASIC_AUTH_PASSWORD are both set;
// read per request, so changing them needs a restart, not a rebuild.
export function proxy(req: NextRequest) {
  const expected = basicAuthFromEnv(process.env);
  if (!expected) return NextResponse.next();

  if (isAuthorized(req.headers.get('authorization'), expected)) {
    return NextResponse.next();
  }

  return new NextResponse('Authentication required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="accounting", charset="UTF-8"' },
  });
}

export const config = {
  // Everything except Next's static build assets.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

import { NextRequest, NextResponse } from 'next/server';
import { adminLoginUrl } from './lib/admin-destination';

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.replace(/\/$/, '') === '/admin/connexion') return NextResponse.next();

  const redirectToLogin = (reason: 'expired' | 'required') =>
    NextResponse.redirect(new URL(adminLoginUrl(pathname + search, reason), request.url), {
      headers: { 'Cache-Control': 'no-store' },
    });
  const token = request.cookies.get('yemma_admin_session')?.value;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return redirectToLogin('required');

  try {
    const upstream = new URL(process.env.ADMIN_API_ORIGIN || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000');
    const response = await fetch(new URL('/api/v1/admin/auth/me', upstream), {
      headers: { Cookie: 'yemma_admin_session=' + token },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401) return redirectToLogin('expired');
    if (response.ok) return NextResponse.next({ headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    // Fail closed on a proxy or API outage.
  }
  return new NextResponse('Le service administrateur est indisponible. Rechargez la page pour réessayer.', {
    status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const config = { matcher: ['/admin/:path*'] };

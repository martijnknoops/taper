import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { ORDER_COOKIE_MAX_AGE, isOrderNumber, orderCookieName } from '@/lib/orders/access';

/**
 * Proxy (formerly "middleware").
 * - /beheer: keeps the Supabase login session fresh. It does NOT decide who gets access: every page, action and route
 *   in /beheer checks that on the server.
 * - /bestelling/<number>?t=...: moves the customer's access code from the URL into an httpOnly cookie for that page only,
 *   then redirects to the clean URL. So the code never reaches browser history, referrers or analytics tags (phase 9).
 * Docs: node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md
 *       https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs
 */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/bestelling/')) return orderAccess(request);
  return refreshSupabaseSession(request);
}

function orderAccess(request: NextRequest) {
  const url = request.nextUrl;
  const token = url.searchParams.get('t');
  const number = url.pathname.split('/')[2] ?? '';
  if (token === null || !isOrderNumber(number)) return NextResponse.next();
  // Client-side (RSC) navigations get no redirect: the page can still read ?t=, and the cookie is set for next time.
  const isRsc = request.headers.get('rsc') === '1' || url.searchParams.has('_rsc');
  let response: NextResponse;
  if (isRsc) response = NextResponse.next();
  else {
    const clean = url.clone();
    clean.searchParams.delete('t');
    response = NextResponse.redirect(clean, 303);
  }
  if (token && token.length <= 100) {
    response.cookies.set(orderCookieName(number), token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: url.protocol === 'https:',
      path: `/bestelling/${number}`,
      maxAge: ORDER_COOKIE_MAX_AGE,
    });
  }
  return response;
}

async function refreshSupabaseSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = { matcher: ['/beheer/:path*', '/bestelling/:path*'] };

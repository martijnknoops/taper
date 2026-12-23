import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { ORDER_COOKIE_MAX_AGE, giftCardCookieName, isOrderNumber, orderCookieName } from '@/lib/orders/access';
import { env } from '@/lib/env';
import { indexingAllowed } from '@/lib/seo';
import { isBlockedInEtalage, isEtalage } from '@/lib/site-mode';

/**
 * Proxy (formerly "middleware").
 * - /beheer: keeps the Supabase login session fresh. It does NOT decide who gets access: every page, action and route
 *   in /beheer checks that on the server.
 * - /bestelling/<number>?t=...: moves the customer's access code from the URL into an httpOnly cookie for that page only,
 *   then redirects to the clean URL. The same for /cadeaubon/<id>?t=... (phase 18). So the code never reaches browser history, referrers or analytics tags (phase 9).
 * - Showcase (SITE_MODE=etalage, phase 10): shop, order, admin, dev and API paths are a 404, and so is
 *   every server action request. The routes themselves refuse as well (lib/site-mode.ts).
 * - /wachtlijst and everything below it (removed in phase 11): permanent redirect (308) to the homepage, in every mode.
 *   Done here instead of in next.config.ts redirects() so the old confirm/unsubscribe tokens in the query are dropped.
 * - /sitemap.xml is a 404 while search engines may not index the site (lib/seo.ts).
 * Docs: node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md
 *       https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs
 */
export async function proxy(request: NextRequest) {
  const e = env();
  const path = request.nextUrl.pathname;
  if (isRemovedWaitlistPath(path)) return NextResponse.redirect(new URL('/', request.url), 308);
  if (path === '/sitemap.xml' && !indexingAllowed(e)) return notFound(request);
  if (isEtalage(e)) {
    if (request.headers.has('next-action')) return new NextResponse('Niet gevonden', { status: 404 });
    if (isBlockedInEtalage(path)) return notFound(request);
    return NextResponse.next();
  }
  // Fake payments: never on a Vercel production deployment (lib/env.ts, mockCheckoutAllowed). The pages refuse too.
  if ((path === '/dev' || path.startsWith('/dev/')) && !e.mockCheckoutAllowed) return notFound(request);
  if (path.startsWith('/bestelling/') || path.startsWith('/cadeaubon/')) return customerAccess(request);
  if (path.startsWith('/beheer')) return refreshSupabaseSession(request);
  return NextResponse.next();
}

/** The waiting list was removed in phase 11; old links (mails, bookmarks) may still be around. */
export function isRemovedWaitlistPath(path: string): boolean {
  return path === '/wachtlijst' || path.startsWith('/wachtlijst/');
}

/** Renders the normal 404 page (with status 404) by rewriting to a path that does not exist. */
function notFound(request: NextRequest) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new NextResponse('Niet gevonden', { status: 404 });
  return NextResponse.rewrite(new URL('/__niet-gevonden', request.url));
}

const GIFT_CARD_ID = /^[0-9a-f-]{36}$/;

function customerAccess(request: NextRequest) {
  const url = request.nextUrl;
  const token = url.searchParams.get('t');
  const [, page, key = ''] = url.pathname.split('/');
  const giftCard = page === 'cadeaubon';
  if (token === null || !(giftCard ? GIFT_CARD_ID.test(key) : isOrderNumber(key))) return NextResponse.next();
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
    response.cookies.set(giftCard ? giftCardCookieName(key) : orderCookieName(key), token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: url.protocol === 'https:',
      path: `/${page}/${key}`,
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

// Everything except build assets and files from public/ (fonts, logos, mood photos, homepage photos).
export const config = { matcher: ['/((?!_next/static|_next/image|fonts/|logo/|sfeer/|hero/|favicon.ico).*)'] };

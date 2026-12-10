import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

/**
 * Proxy (formerly "middleware"): keeps the Supabase login session fresh for /beheer.
 * It does NOT decide who gets access: every page, action and route in /beheer checks that on the server.
 * Docs: node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md
 *       https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs
 */
export async function proxy(request: NextRequest) {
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

export const config = { matcher: ['/beheer/:path*'] };

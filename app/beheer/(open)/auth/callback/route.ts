import { NextResponse } from 'next/server';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { env } from '@/lib/env';
import { supabaseServer } from '@/lib/integrations/auth/live';

/**
 * Callback of the login link. Only a fallback: the main way in is the code by mail on /beheer/login. Exchanges the one-time code for a session cookie (PKCE flow).
 * Docs: https://supabase.com/docs/guides/auth/server-side/nextjs (Auth confirmation / exchangeCodeForSession)
 * Access is still checked on every /beheer page (ADMIN_EMAILS).
 */
export async function GET(req: Request) {
  if (isEtalage()) return etalageNotFound();
  const e = env();
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  if (e.modes.auth === 'live' && code && e.NEXT_PUBLIC_SUPABASE_URL && e.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const sb = await supabaseServer(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_ANON_KEY);
    await sb.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL('/beheer/bestellingen', e.NEXT_PUBLIC_SITE_URL));
}

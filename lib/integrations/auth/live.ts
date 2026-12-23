import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { AuthProvider } from './types';

/**
 * Supabase Auth with a code by mail (6 to 10 digits, set in Supabase), server side (the login link still works as a fallback).
 * Docs: https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs
 *       https://supabase.com/docs/guides/auth/auth-email-passwordless (signInWithOtp, verifyOtp)
 *       https://supabase.com/docs/guides/auth/debugging/error-codes
 * Whether the mail contains a code or a link is decided by the email template in Supabase (docs/lancering.md).
 * getClaims() validates the JWT signature on every call (recommended for protecting pages).
 */
export async function supabaseServer(url: string, anonKey: string) {
  const store = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there. proxy.ts refreshes the session.
        }
      },
    },
  });
}

export function createSupabaseAuth(url: string, anonKey: string): AuthProvider {
  return {
    mode: 'live',
    async currentEmail() {
      const sb = await supabaseServer(url, anonKey);
      const { data, error } = await sb.auth.getClaims();
      if (error || !data?.claims) return null;
      const email = (data.claims as { email?: string }).email;
      return email ? email.toLowerCase() : null;
    },
    async sendCode(email, redirectTo) {
      const sb = await supabaseServer(url, anonKey);
      // shouldCreateUser:false: only existing accounts (created by Martijn in Supabase) can log in.
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } });
      if (error) throw new Error(error.code ?? error.message);
    },
    async verifyCode(email, code) {
      const sb = await supabaseServer(url, anonKey);
      const { data, error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
      if (error) {
        if (error.code === 'over_request_rate_limit' || error.status === 429) return { ok: false, reason: 'rate' };
        if (error.code === 'otp_expired' || error.code === 'validation_failed' || error.status === 403) return { ok: false, reason: 'invalid' };
        console.error('[beheer] inlogcode controleren mislukt', error.code ?? error.status ?? error.name);
        return { ok: false, reason: 'error' };
      }
      const verified = data.session && data.user?.email;
      return verified ? { ok: true, email: verified.toLowerCase() } : { ok: false, reason: 'error' };
    },
    async signOut() {
      const sb = await supabaseServer(url, anonKey);
      await sb.auth.signOut();
    },
  };
}

import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { AuthProvider } from './types';

/**
 * Supabase Auth with magic links, server side.
 * Docs: https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs
 *       https://supabase.com/docs/reference/javascript/auth-signinwithotp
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
    async sendMagicLink(email, redirectTo) {
      const sb = await supabaseServer(url, anonKey);
      // shouldCreateUser:false: only existing accounts (created by Martijn in Supabase) can log in.
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } });
      if (error) throw new Error(error.message);
    },
    async signOut() {
      const sb = await supabaseServer(url, anonKey);
      await sb.auth.signOut();
    },
  };
}

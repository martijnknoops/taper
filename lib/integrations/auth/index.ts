import { env } from '@/lib/env';
import type { AuthProvider } from './types';
import { createSupabaseAuth } from './live';
import { mockAuthProvider } from './mock';

export type { AuthProvider } from './types';

export function authProvider(): AuthProvider {
  const e = env();
  if (e.modes.auth === 'live' && e.NEXT_PUBLIC_SUPABASE_URL && e.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    return createSupabaseAuth(e.NEXT_PUBLIC_SUPABASE_URL, e.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return mockAuthProvider;
}

import { redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { authProvider } from '@/lib/integrations/auth';
import { isEtalage } from '@/lib/site-mode';

/**
 * Access control for /beheer. Checked on the SERVER for every page, server action and route handler.
 * - live (Supabase): logged in AND the e-mail address is in ADMIN_EMAILS. An empty list means nobody.
 * - mock: only the signed dev-login cookie, which only exists locally without Supabase keys (see devLoginAllowed()).
 */
export async function currentAdmin(): Promise<string | null> {
  if (isEtalage()) return null; // no admin area in the showcase
  const provider = authProvider();
  const email = await provider.currentEmail();
  if (!email) return null;
  if (provider.mode === 'live') return env().ADMIN_EMAILS.includes(email) ? email : null;
  return email;
}

/** For pages: sends visitors without access to the login page. */
export async function requireAdmin(): Promise<string> {
  const email = await currentAdmin();
  if (!email) redirect('/beheer/login');
  return email;
}

export class NotAuthorizedError extends Error {
  constructor() {
    super('Geen toegang');
  }
}

/** For server actions and route handlers: throws without access. */
export async function assertAdmin(): Promise<string> {
  const email = await currentAdmin();
  if (!email) throw new NotAuthorizedError();
  return email;
}

export const adminActor = (email: string) => `beheer:${email}`;

import { cookies } from 'next/headers';
import { env, devLoginAllowed } from '@/lib/env';
import { signToken, verifyToken } from '@/lib/security/tokens';
import type { AuthProvider } from './types';

/** The login code of the mock: fixed and shown on the login page. Only works where the dev login is allowed. */
export const DEV_CODE = '123456';

/**
 * Dev login: a single button (or the code step with DEV_CODE), only locally and only without Supabase keys (see devLoginAllowed()).
 * The session is a signed cookie (HMAC), valid for 8 hours.
 */
export const DEV_COOKIE = 'taper_dev_session';
const MAX_AGE = 8 * 3600;

export function devAdminEmail(): string {
  return env().ADMIN_EMAILS[0] ?? 'beheer@taper.local';
}

export async function createDevSession(email = devAdminEmail()): Promise<void> {
  if (!devLoginAllowed()) throw new Error('Dev-login is hier niet toegestaan');
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const payload = `${email}|${exp}`;
  const value = `${Buffer.from(payload).toString('base64url')}.${await signToken(`dev:${payload}`)}`;
  (await cookies()).set(DEV_COOKIE, value, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE, secure: false });
}

export async function readDevSession(value: string | undefined): Promise<string | null> {
  if (!value || !devLoginAllowed()) return null;
  const [b64, sig] = value.split('.');
  if (!b64 || !sig) return null;
  const payload = Buffer.from(b64, 'base64url').toString();
  if (!(await verifyToken(`dev:${payload}`, sig))) return null;
  const [email, exp] = payload.split('|');
  if (!email || !exp || Number(exp) < Date.now() / 1000) return null;
  return email;
}

export const mockAuthProvider: AuthProvider = {
  mode: 'mock',
  async currentEmail() {
    return readDevSession((await cookies()).get(DEV_COOKIE)?.value);
  },
  async sendCode() {
    if (!devLoginAllowed()) throw new Error('Dev-login is hier niet toegestaan');
  },
  async verifyCode(email, code) {
    if (!devLoginAllowed()) return { ok: false, reason: 'error' };
    if (code !== DEV_CODE) return { ok: false, reason: 'invalid' };
    await createDevSession(email);
    return { ok: true, email };
  },
  async signOut() {
    (await cookies()).delete(DEV_COOKIE);
  },
};

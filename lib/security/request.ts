import { headers } from 'next/headers';

/** Best-effort client IP (Vercel sets x-forwarded-for). Only used hashed, for rate limiting. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'onbekend';
}

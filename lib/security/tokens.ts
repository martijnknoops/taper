import fs from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { env } from '@/lib/env';

/**
 * Server secret for HMAC signatures (mock file links, dev-login cookie, hashing visitor keys).
 * Production: APP_SECRET (set by Martijn in Vercel, phase 8). Locally: generated once in .data/app-secret.
 */
const g = globalThis as unknown as { __taperSecret?: Buffer };

function secret(): Buffer {
  if (g.__taperSecret) return g.__taperSecret;
  const fromEnv = process.env.APP_SECRET;
  if (fromEnv && fromEnv.length >= 32) {
    g.__taperSecret = Buffer.from(fromEnv, 'utf8');
    return g.__taperSecret;
  }
  if (env().modes.site === 'etalage') {
    // Showcase: never touch the disk. A per-process secret is enough (nothing is signed that must survive a restart).
    g.__taperSecret = randomBytes(32);
    return g.__taperSecret;
  }
  if (env().platform.vercel) {
    // No disk on Vercel, and a secret per server instance would break signed links between instances (phase 12).
    throw new Error('APP_SECRET ontbreekt of is korter dan 32 tekens.');
  }
  const file = path.join(env().dataDir, 'app-secret');
  try {
    g.__taperSecret = fs.readFileSync(file);
  } catch {
    const s = randomBytes(32);
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, s, { mode: 0o600 });
    } catch {
      // Read-only filesystem: keep it in memory for this process only.
    }
    g.__taperSecret = s;
  }
  return g.__taperSecret!;
}

export async function signToken(payload: string): Promise<string> {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

export async function verifyToken(payload: string, sig: string): Promise<boolean> {
  const expected = Buffer.from(await signToken(payload));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString('base64url');
}

/** One-way, salted hash for rate-limit keys. The raw IP is never stored. */
export function hashKey(value: string): string {
  return createHash('sha256').update(secret()).update(value).digest('base64url').slice(0, 32);
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

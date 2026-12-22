import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '@/lib/env';
import { signToken, verifyToken } from '@/lib/security/tokens';
import type { StorageProvider } from './types';

/** Files in .data/files/. Signed links point to /api/bestanden/<key>?exp=..&sig=.. (HMAC). */
function filesDir() {
  return path.join(env().dataDir, 'files');
}

function safePath(key: string): string {
  if (!/^[a-zA-Z0-9/_.-]+$/.test(key) || key.includes('..')) throw new Error('Ongeldige bestandsnaam');
  return path.join(filesDir(), key);
}

export const mockStorageProvider: StorageProvider = {
  mode: 'mock',
  async put(key, data) {
    // Vercel has no writable disk: print files must go to Supabase Storage there (phase 12).
    if (env().platform.vercel) throw new Error('Geen opslag: zet Supabase Storage in (NEXT_PUBLIC_SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY).');
    const p = safePath(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
  },
  async get(key) {
    try {
      return new Uint8Array(await fs.readFile(safePath(key)));
    } catch {
      return null;
    }
  },
  async signedUrl(key, expiresInSeconds) {
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = await signToken(`file:${key}:${exp}`);
    return `${env().NEXT_PUBLIC_SITE_URL}/api/bestanden/${key}?exp=${exp}&sig=${sig}`;
  },
};

export async function verifyMockFileSignature(key: string, exp: number, sig: string): Promise<boolean> {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  return verifyToken(`file:${key}:${exp}`, sig);
}

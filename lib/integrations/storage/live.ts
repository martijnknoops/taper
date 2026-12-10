import { createClient } from '@supabase/supabase-js';
import type { StorageProvider } from './types';

/**
 * Supabase Storage, private bucket.
 * Docs: https://supabase.com/docs/reference/javascript/storage-from-upload
 *       https://supabase.com/docs/reference/javascript/storage-from-createsignedurl
 * Uses the service role key: server only, never sent to the browser.
 */
export function createSupabaseStorage(url: string, serviceRoleKey: string, bucket: string): StorageProvider {
  const client = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    mode: 'live',
    async put(key, data, contentType) {
      const { error } = await client.storage.from(bucket).upload(key, data, { contentType, upsert: true });
      if (error) throw new Error(`Opslag: ${error.message}`);
    },
    async get(key) {
      const { data, error } = await client.storage.from(bucket).download(key);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async signedUrl(key, expiresInSeconds) {
      const { data, error } = await client.storage.from(bucket).createSignedUrl(key, expiresInSeconds);
      if (error || !data) throw new Error(`Opslag: ${error?.message ?? 'geen link'}`);
      return data.signedUrl;
    },
  };
}

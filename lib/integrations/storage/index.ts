import { env } from '@/lib/env';
import type { StorageProvider } from './types';
import { createSupabaseStorage } from './live';
import { mockStorageProvider } from './mock';

export type { StorageProvider } from './types';

export function storage(): StorageProvider {
  const e = env();
  if (e.modes.storage === 'live' && e.NEXT_PUBLIC_SUPABASE_URL && e.SUPABASE_SERVICE_ROLE_KEY)
    return createSupabaseStorage(e.NEXT_PUBLIC_SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, e.SUPABASE_STORAGE_BUCKET);
  return mockStorageProvider;
}

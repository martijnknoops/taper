import { env } from '@/lib/env';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { mockStorageProvider, verifyMockFileSignature } from '@/lib/integrations/storage/mock';

/** Mock storage only: serves a file from .data/files/ when the signed link is valid and not expired. */
export async function GET(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  if (isEtalage()) return etalageNotFound();
  if (env().modes.storage !== 'mock') return new Response('Niet gevonden', { status: 404 });
  const key = (await ctx.params).key.join('/');
  const url = new URL(req.url);
  const ok = await verifyMockFileSignature(key, Number(url.searchParams.get('exp')), url.searchParams.get('sig') ?? '');
  if (!ok) return new Response('Link ongeldig of verlopen', { status: 403 });
  const data = await mockStorageProvider.get(key);
  if (!data) return new Response('Niet gevonden', { status: 404 });
  return new Response(Buffer.from(data), { headers: { 'Content-Type': key.endsWith('.png') ? 'image/png' : 'application/pdf', 'Cache-Control': 'private, no-store' } });
}

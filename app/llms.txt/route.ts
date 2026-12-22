import { env } from '@/lib/env';
import { llmsText } from '@/lib/llms';
import { indexingAllowed } from '@/lib/seo';

/** /llms.txt (lib/llms.ts). Like the sitemap: only while search engines may index the site, otherwise a 404. */
export const dynamic = 'force-dynamic';

export function GET() {
  if (!indexingAllowed(env())) return new Response('Niet gevonden', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return new Response(llmsText(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

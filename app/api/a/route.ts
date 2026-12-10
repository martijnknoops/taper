import { recordPageView } from '@/lib/analytics/service';

/** Cookieless page counter. Body: the path as plain text. Always 204, sets no cookies. */
export async function POST(req: Request) {
  const text = (await req.text()).slice(0, 200);
  try {
    await recordPageView(text);
  } catch {
    /* never break a page for analytics */
  }
  return new Response(null, { status: 204 });
}

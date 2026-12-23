import { NotAuthorizedError, assertAdmin } from '@/lib/admin/auth';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { getOrder } from '@/lib/orders/service';
import { storage } from '@/lib/integrations/storage';

/** Download the current print file (admins only). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (isEtalage()) return etalageNotFound();
  try {
    await assertAdmin();
  } catch (e) {
    if (e instanceof NotAuthorizedError) return new Response('Geen toegang', { status: 401 });
    throw e;
  }
  const { id } = await ctx.params;
  const order = /^[0-9a-f-]{36}$/.test(id) ? await getOrder(id) : null;
  if (!order?.printFileKey) return new Response('Geen printbestand', { status: 404 });
  const data = await storage().get(order.printFileKey);
  if (!data) return new Response('Bestand niet gevonden', { status: 404 });
  const png = order.printFileKey.endsWith('.png');
  return new Response(Buffer.from(data), {
    headers: {
      'Content-Type': png ? 'image/png' : 'application/pdf',
      'Content-Disposition': `attachment; filename="taper-${order.number}.${png ? 'png' : 'pdf'}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

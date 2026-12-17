import { NotAuthorizedError, assertAdmin } from '@/lib/admin/auth';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';
import { csvResponse, toCsv } from '@/lib/admin/csv';
import { listOrders } from '@/lib/admin/queries';
import { STATUS_LABELS } from '@/lib/orders/status';

export async function GET(req: Request) {
  if (isEtalage()) return etalageNotFound();
  try {
    await assertAdmin();
  } catch (e) {
    if (e instanceof NotAuthorizedError) return new Response('Geen toegang', { status: 401 });
    throw e;
  }
  const p = new URL(req.url).searchParams;
  const rows = await listOrders({ q: p.get('q') ?? undefined, status: p.get('status') ?? undefined, from: p.get('from') ?? undefined, to: p.get('to') ?? undefined }, 100_000);
  const csv = toCsv(
    ['bestelnummer', 'datum', 'status', 'naam', 'e-mail', 'land', 'cadeau', 'subtotaal', 'verzending', 'totaal', 'kortingscode', 'korting', 'cadeaubon', 'betaald met cadeaubon'],
    rows.map((o) => [
      o.number,
      o.createdAt.toISOString(),
      STATUS_LABELS[o.status],
      o.name,
      o.email,
      o.shippingAddress.country,
      o.isGift ? 'ja' : 'nee',
      (o.subtotalCents / 100).toFixed(2).replace('.', ','),
      (o.shippingCents / 100).toFixed(2).replace('.', ','),
      (o.totalCents / 100).toFixed(2).replace('.', ','),
      o.discountCode,
      (o.discountCents / 100).toFixed(2).replace('.', ','),
      o.giftCardCode,
      (o.giftCardCents / 100).toFixed(2).replace('.', ','),
    ]),
  );
  return csvResponse(`taper-bestellingen-${new Date().toISOString().slice(0, 10)}.csv`, csv);
}

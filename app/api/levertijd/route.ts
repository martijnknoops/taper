import { NextResponse } from 'next/server';
import { z } from 'zod';
import { PAPER } from '@/lib/pricing';
import { estimateDelivery } from '@/lib/print/delivery';
import { isPostalCode } from '@/lib/postal-code';
import { rateLimit } from '@/lib/security/rate-limit';
import { clientIp } from '@/lib/security/request';
import { etalageNotFound, isEtalage } from '@/lib/site-mode';

const requestSchema = z
  .object({
    format: z.enum(['30x40', '50x70']),
    paper: z.literal(PAPER),
    frame: z.enum(['geen', 'zwart', 'eiken', 'wit']),
    orientation: z.enum(['staand', 'liggend']),
    country: z.enum(['BE', 'NL']),
    postalCode: z.string().trim().max(10),
    city: z.string().trim().max(80),
  })
  .refine((v) => isPostalCode(v.country, v.postalCode));

/**
 * POST /api/levertijd → { estimate: { from, to } | null } for the checkout. A route handler and not a server action,
 * because the browser runs server actions one after the other: a slow quote would hold up the order button.
 */
export async function POST(req: Request) {
  if (isEtalage()) return etalageNotFound();
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Ongeldige gegevens' }, { status: 400 });
  const limit = await rateLimit('levertijd', await clientIp(), 60, 3600);
  const e = limit.ok ? await estimateDelivery(parsed.data) : null;
  return NextResponse.json({ estimate: e && { from: e.from, to: e.to } });
}

/**
 * Local test data: one order in every status, plus waitlist and contact requests.
 * ONLY for the local PGlite database. Empties the local tables first.
 * All names, addresses and routes are invented.
 */
import { sql } from 'drizzle-orm';
import { closeDb, getDb } from '@/db/client';
import { contactRequests, orderEvents, orderItems, orders, payments, waitlist, type Address } from '@/db/schema';
import { env } from '@/lib/env';
import { nextOrderNumber } from '@/lib/orders/service';
import { ORDER_STATUSES, PAID_STATUSES, type OrderStatus } from '@/lib/orders/status';
import { demoPosterConfig } from '@/lib/poster/demo-config';
import { priceBreakdown, type ProductChoice } from '@/lib/pricing';
import { randomToken } from '@/lib/security/tokens';

/** Plausible history per status (used for the timeline). */
const PATHS: Record<OrderStatus, OrderStatus[]> = {
  concept: ['concept'],
  wacht_op_betaling: ['concept', 'wacht_op_betaling'],
  betaald: ['concept', 'wacht_op_betaling', 'betaald'],
  printbestand_klaar: ['concept', 'wacht_op_betaling', 'betaald', 'printbestand_klaar'],
  bij_drukker_concept: ['concept', 'wacht_op_betaling', 'betaald', 'printbestand_klaar', 'bij_drukker_concept'],
  in_productie: ['concept', 'wacht_op_betaling', 'betaald', 'printbestand_klaar', 'bij_drukker_concept', 'in_productie'],
  verzonden: ['concept', 'wacht_op_betaling', 'betaald', 'printbestand_klaar', 'bij_drukker_concept', 'in_productie', 'verzonden'],
  geleverd: ['concept', 'wacht_op_betaling', 'betaald', 'printbestand_klaar', 'bij_drukker_concept', 'in_productie', 'verzonden', 'geleverd'],
  betaling_mislukt: ['concept', 'wacht_op_betaling', 'betaling_mislukt'],
  verlopen: ['concept', 'wacht_op_betaling', 'verlopen'],
  geannuleerd: ['concept', 'wacht_op_betaling', 'betaald', 'geannuleerd'],
  drukker_onzeker: ['concept', 'wacht_op_betaling', 'betaald', 'printbestand_klaar', 'drukker_onzeker'],
  terugbetaald: ['concept', 'wacht_op_betaling', 'betaald', 'geannuleerd', 'terugbetaald'],
};

const ACTOR: Partial<Record<OrderStatus, string>> = {
  wacht_op_betaling: 'klant',
  betaald: 'mollie-webhook',
  betaling_mislukt: 'mollie-webhook',
  verlopen: 'mollie-webhook',
  printbestand_klaar: 'systeem',
  bij_drukker_concept: 'drukker',
  in_productie: 'drukker',
  verzonden: 'drukker',
  geleverd: 'drukker',
  drukker_onzeker: 'drukker',
  geannuleerd: 'beheer:beheer@taper.local',
  terugbetaald: 'beheer:beheer@taper.local',
};

const PRODUCTS: ProductChoice[] = [
  { format: '30x40', paper: 'mat', frame: 'geen' },
  { format: '50x70', paper: 'mat', frame: 'zwart' },
  { format: '30x40', paper: 'zijdeglans', frame: 'eiken' },
  { format: '50x70', paper: 'zijdeglans', frame: 'geen' },
  { format: '30x40', paper: 'mat', frame: 'wit' },
];

export async function seed() {
  if (env().modes.database !== 'pglite') throw new Error('De seed werkt alleen op de lokale PGlite-database.');
  const db = await getDb();
  await db.execute(
    sql`TRUNCATE orders, order_items, payments, print_jobs, email_log, order_events, waitlist, contact_requests, order_counters, rate_limits, page_views, mock_payments RESTART IDENTITY CASCADE`,
  );

  const base = new Date('2026-11-02T09:00:00Z').getTime();
  let i = 0;
  for (const status of ORDER_STATUSES) {
    i++;
    const product = PRODUCTS[i % PRODUCTS.length]!;
    const country = i % 3 === 0 ? 'NL' : 'BE';
    const price = priceBreakdown(product, country);
    const created = new Date(base + i * 26 * 3600 * 1000);
    const address: Address = {
      name: `Testklant ${i}`,
      street: `Voorbeeldstraat ${i}`,
      postalCode: country === 'BE' ? '3500' : '6211 AB',
      city: country === 'BE' ? 'Hasselt' : 'Maastricht',
      country,
    };
    const isGift = i % 4 === 0;
    const number = await nextOrderNumber(db, created);
    const [order] = await db
      .insert(orders)
      .values({
        number,
        status,
        accessToken: randomToken(),
        email: `testklant${i}@voorbeeld.test`,
        name: address.name,
        billingAddress: address,
        shippingAddress: isGift ? { ...address, name: `Ontvanger ${i}`, street: `Cadeaulaan ${i}` } : address,
        isGift,
        giftMessage: isGift ? 'Proficiat met je eerste halve marathon!' : null,
        giftWrap: false,
        subtotalCents: price.subtotalCents,
        shippingCents: price.shippingCents,
        totalCents: price.totalCents,
        trackingUrl: ['verzonden', 'geleverd'].includes(status) ? 'https://example.test/track/TEST123' : null,
        createdAt: created,
        updatedAt: created,
      })
      .returning();
    const demo = (['half', 'ten', 'ride'] as const)[i % 3]!;
    await db.insert(orderItems).values({
      orderId: order!.id,
      ...product,
      posterConfig: demoPosterConfig(demo, { style: (['basis', 'nachtrit', 'baanronde', 'bospad', 'ochtendloop'] as const)[i % 5]! }),
      unitPriceCents: price.subtotalCents,
    });
    const path = PATHS[status];
    for (let s = 1; s < path.length; s++) {
      await db.insert(orderEvents).values({
        orderId: order!.id,
        type: 'status',
        actor: ACTOR[path[s]!] ?? 'systeem',
        fromStatus: path[s - 1]!,
        toStatus: path[s]!,
        reason: path[s] === 'geannuleerd' ? 'Testdata: klant vroeg om annulering' : null,
        createdAt: new Date(created.getTime() + s * 600_000),
      });
    }
    if (status !== 'concept') {
      const paid = PAID_STATUSES.includes(status) || ['geannuleerd', 'terugbetaald'].includes(status);
      await db.insert(payments).values({
        orderId: order!.id,
        molliePaymentId: `tr_seed_${String(i).padStart(4, '0')}`,
        status: paid ? 'paid' : status === 'betaling_mislukt' ? 'failed' : status === 'verlopen' ? 'expired' : 'open',
        amountCents: price.totalCents,
        paidAt: paid ? new Date(created.getTime() + 1_200_000) : null,
        createdAt: created,
      });
    }
  }

  await db.insert(waitlist).values([
    { email: 'wachtlijst1@voorbeeld.test', source: 'zone-2', consentText: 'seed', confirmToken: randomToken(), unsubscribeToken: randomToken(), confirmedAt: new Date(base) },
    { email: 'wachtlijst2@voorbeeld.test', source: 'home', consentText: 'seed', confirmToken: randomToken(), unsubscribeToken: randomToken() },
    { email: 'wachtlijst3@voorbeeld.test', source: 'footer', consentText: 'seed', confirmToken: randomToken(), unsubscribeToken: randomToken(), confirmedAt: new Date(base), unsubscribedAt: new Date(base + 86400000) },
  ]);
  await db.insert(contactRequests).values({
    name: 'Testorganisator',
    organisation: 'Voorbeeldloop vzw',
    email: 'organisatie@voorbeeld.test',
    message: 'Testbericht: wij organiseren een loop en willen graag een finisherposter.',
  });

  const count = await db.select({ n: sql<number>`count(*)::int` }).from(orders);
  return count[0]!.n;
}

if (process.argv[1]?.endsWith('seed.ts')) {
  seed()
    .then(async (n) => {
      console.log(`Seed klaar: ${n} testbestellingen (één per status), wachtlijst en contactaanvragen.`);
      await closeDb();
    })
    .catch((e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}

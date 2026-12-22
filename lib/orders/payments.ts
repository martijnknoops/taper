import { and, desc, eq } from 'drizzle-orm';
import { assertWinkel } from '@/lib/site-mode';
import { getDb } from '@/db/client';
import { orders, payments } from '@/db/schema';
import { payments as paymentProvider } from '@/lib/integrations/payments';
import { fromMollieAmount } from '@/lib/pricing';
import { processGiftCardPayment } from '@/lib/gift-cards/purchase';
import { logEvent } from './service';
import { MOLLIE_ACTOR } from './status';
import { transition } from './transition';

export type WebhookOutcome = 'onbekend' | 'afwijking' | 'verwerkt' | 'ongewijzigd' | 'genegeerd';

/**
 * Handles a Mollie webhook. The webhook only tells us an id; we NEVER trust it and always fetch the payment
 * from the API, then check amount, currency and metadata.orderId against our own records.
 * Only then may an order become `betaald`. Safe to call any number of times (idempotent).
 * Docs: https://docs.mollie.com/reference/webhooks , https://docs.mollie.com/docs/handling-payment-status
 */
export async function processMolliePayment(molliePaymentId: string): Promise<{ outcome: WebhookOutcome; orderId?: string }> {
  assertWinkel();
  if (!/^tr_[A-Za-z0-9_]{1,64}$/.test(molliePaymentId)) return { outcome: 'onbekend' };
  const db = await getDb();
  const [ours] = await db.select().from(payments).where(eq(payments.molliePaymentId, molliePaymentId));
  if (!ours) return processGiftCardPayment(molliePaymentId); // a gift card being bought, or unknown (phase 18)
  const remote = await paymentProvider().getPayment(molliePaymentId);
  if (!remote) return { outcome: 'onbekend' };

  const [order] = await db.select().from(orders).where(eq(orders.id, ours.orderId));
  if (!order) return { outcome: 'onbekend' };

  const meta = remote.metadata as { orderId?: unknown } | null;
  const amount = fromMollieAmount(remote.amount.value);
  const problems: string[] = [];
  if (!meta || meta.orderId !== order.id) problems.push('metadata.orderId klopt niet');
  if (remote.amount.currency !== 'EUR') problems.push(`valuta ${remote.amount.currency}`);
  if (amount !== ours.amountCents || amount !== order.totalCents) problems.push(`bedrag ${remote.amount.value} verschilt van ${ours.amountCents / 100}`);
  if (problems.length) {
    await logEvent(db, { orderId: order.id, type: 'betaling', actor: MOLLIE_ACTOR, reason: `Afwijking, genegeerd: ${problems.join('; ')}`, data: { molliePaymentId, status: remote.status } });
    console.error(`[mollie] afwijking bij ${order.number}: ${problems.join('; ')}`);
    return { outcome: 'afwijking', orderId: order.id };
  }

  if (ours.status !== remote.status) {
    // Compare-and-set: of two webhooks at the same moment only one records the change.
    const updated = await db
      .update(payments)
      .set({ status: remote.status, paidAt: remote.status === 'paid' ? new Date(remote.paidAt ?? Date.now()) : ours.paidAt, updatedAt: new Date() })
      .where(and(eq(payments.id, ours.id), eq(payments.status, ours.status)))
      .returning({ id: payments.id });
    if (updated.length) await logEvent(db, { orderId: order.id, type: 'betaling', actor: MOLLIE_ACTOR, fromStatus: null, toStatus: null, reason: `Mollie: ${ours.status} → ${remote.status}`, data: { molliePaymentId } });
  }

  // Only the most recent payment may move a failed/expired order; an old one can never undo a newer attempt.
  const [latest] = await db.select().from(payments).where(eq(payments.orderId, order.id)).orderBy(desc(payments.createdAt)).limit(1);
  const isLatest = latest?.id === ours.id;

  const opts = { actorLabel: MOLLIE_ACTOR, data: { molliePaymentId } };
  let changed = false;
  switch (remote.status) {
    case 'paid':
      changed = (await transition(order.id, 'betaald', 'mollie', { ...opts, expectFrom: ['wacht_op_betaling'] })).changed;
      if (!changed && !['wacht_op_betaling'].includes(order.status) && order.status !== 'betaald' && !isPaidLike(order.status)) {
        // Paid, but our order moved on (e.g. an older attempt). A human must look at it: possible double payment.
        await logEvent(db, { orderId: order.id, type: 'betaling', actor: MOLLIE_ACTOR, reason: `Betaald terwijl de bestelling op ${order.status} stond: nakijken in Mollie (mogelijk dubbel betaald).` });
      }
      break;
    case 'failed':
      if (isLatest) changed = (await transition(order.id, 'betaling_mislukt', 'mollie', { ...opts, expectFrom: ['wacht_op_betaling'] })).changed;
      break;
    case 'canceled':
      if (isLatest) changed = (await transition(order.id, 'geannuleerd', 'mollie', { ...opts, reason: 'Betaling stopgezet door de klant', expectFrom: ['wacht_op_betaling'] })).changed;
      break;
    case 'expired':
      if (isLatest) changed = (await transition(order.id, 'verlopen', 'mollie', { ...opts, expectFrom: ['wacht_op_betaling'] })).changed;
      break;
    default:
      return { outcome: 'genegeerd', orderId: order.id };
  }
  return { outcome: changed ? 'verwerkt' : 'ongewijzigd', orderId: order.id };
}

function isPaidLike(s: string) {
  return ['printbestand_klaar', 'wacht_op_bevestiging', 'bij_drukker_concept', 'in_productie', 'verzonden', 'geleverd', 'drukker_onzeker'].includes(s);
}

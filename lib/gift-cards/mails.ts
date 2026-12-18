import { createElement } from 'react';
import { and, eq, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { giftCards, type GiftCard } from '@/db/schema';
import { GiftCardMail, GiftCardPlanned, type GiftCardMailData } from '@/emails/GiftCardMails';
import { sendEmail, siteUrl, type SendResult } from '@/lib/email/send';
import { brusselsDate } from '@/lib/orders/discount';
import { renderGiftCardPdf } from './pdf';

/**
 * The mails of a gift card (phase 18). Every mail goes out at most once (unique key in email_log), so it does not matter
 * how often the webhook or the daily task comes by. Only the button in /beheer uses another key.
 */
export type PaidGiftCard = GiftCard & { code: string; expiresOn: string };
export const isPaidCard = (c: GiftCard): c is PaidGiftCard => c.code !== null && c.expiresOn !== null;

const mailData = (c: PaidGiftCard): GiftCardMailData => ({
  siteUrl: siteUrl(),
  amountCents: c.amountCents,
  buyerName: c.buyerName,
  buyerFirstName: c.buyerFirstName,
  recipientName: c.recipientName,
  recipientFirstName: c.recipientFirstName,
  message: c.message,
  code: c.code,
  expiresOn: c.expiresOn,
});

const recipientOf = (c: GiftCard) => (c.sendTo === 'ontvanger' && c.recipientEmail ? c.recipientEmail : c.buyerEmail);
/** A card for the buyer goes out at once; one for the recipient from the chosen day on. */
const isDue = (c: GiftCard) => c.sendTo === 'koper' || !c.sendOn || c.sendOn <= brusselsDate();

/** The mail with the card (PDF attached), to the recipient or the buyer. */
export async function sendGiftCard(c: PaidGiftCard, resendKey?: string): Promise<SendResult> {
  const res = await sendEmail({
    type: 'cadeaubon',
    to: recipientOf(c),
    subject:
      c.sendTo === 'koper'
        ? `Je cadeaubon van Taper voor ${c.recipientFirstName}`
        : `${c.buyerName} geeft je een cadeaubon van Taper`,
    idempotencyKey: resendKey ?? `cadeaubon:${c.id}:cadeaubon`,
    giftCardId: c.id,
    element: createElement(GiftCardMail, { d: mailData(c), to: c.sendTo }),
    attachments: [
      {
        filename: 'cadeaubon-taper.pdf',
        content: await renderGiftCardPdf(c, siteUrl()),
        contentType: 'application/pdf',
      },
    ],
  });
  if (res.status === 'verzonden' || res.status === 'mock')
    await (await getDb()).update(giftCards).set({ sentAt: new Date() }).where(eq(giftCards.id, c.id));
  return res;
}

/** Tells the buyer when the card goes to the recipient. */
export async function sendPlannedNotice(c: PaidGiftCard, resendKey?: string): Promise<SendResult> {
  return sendEmail({
    type: 'cadeaubon_gepland',
    to: c.buyerEmail,
    subject: `Je cadeaubon van Taper voor ${c.recipientFirstName}`,
    idempotencyKey: resendKey ?? `cadeaubon:${c.id}:cadeaubon_gepland`,
    giftCardId: c.id,
    element: createElement(GiftCardPlanned, {
      d: mailData(c),
      recipientEmail: c.recipientEmail!,
      sendOn: c.sendOn!,
      today: c.sendOn! <= brusselsDate(),
    }),
  });
}

/** Right after the payment. */
export async function sendMailsAfterPayment(c: PaidGiftCard): Promise<void> {
  if (c.sendTo === 'ontvanger') await sendPlannedNotice(c);
  if (isDue(c)) await sendGiftCard(c);
}

/**
 * Sends every card whose day has come and that did not go out yet, also from days the task missed. Run by the daily task
 * (app/api/cron/cadeaubonnen) and by the button in /beheer. A mail that failed is not tried again by itself: that one is
 * marked in /beheer, with a button.
 */
export async function sendDueGiftCards(): Promise<{ sent: number; failed: number }> {
  const db = await getDb();
  const due = await db
    .select()
    .from(giftCards)
    .where(
      and(
        isNotNull(giftCards.code),
        isNull(giftCards.sentAt),
        isNull(giftCards.disabledAt),
        or(isNull(giftCards.sendOn), lte(giftCards.sendOn, brusselsDate())),
      ),
    );
  let sent = 0;
  let failed = 0;
  for (const c of due.filter(isPaidCard)) {
    try {
      const { status } = await sendGiftCard(c);
      if (status === 'verzonden' || status === 'mock') sent++;
      else failed++; // failed now, or earlier ("overgeslagen": its one mail was already tried)
    } catch (e) {
      failed++;
      console.error('[cadeaubon] mail mislukt', e instanceof Error ? e.message : e);
    }
  }
  return { sent, failed };
}

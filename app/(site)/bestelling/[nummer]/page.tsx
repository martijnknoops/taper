import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { orderItems } from '@/db/schema';
import { Poster } from '@/components/poster/Poster';
import { AutoRefresh } from '@/components/checkout/AutoRefresh';
import { retryPaymentAction } from '@/app/actions/checkout';
import { ContactEmail } from '@/components/site/Todo';
import { canPayAgain, findOrderForCustomer } from '@/lib/orders/checkout';
import { deliveryText } from '@/lib/delivery';
import { DISCOUNT_MESSAGES, isDiscountReason } from '@/lib/discount';
import { GIFT_CARD_MESSAGES, formatDay, isGiftCardReason } from '@/lib/gift-card';
import { findGiftCard } from '@/lib/gift-cards/ledger';
import { STATUS_LABELS, isPaidStatus } from '@/lib/orders/status';
import { formatEuro } from '@/lib/pricing';
import { OrderStopNotice } from '@/components/site/SiteNotice';
import { publicSettings } from '@/lib/settings/public';
import { orderStopMessage } from '@/lib/settings/schema';
import { PushEvent } from '@/components/tracking/PushEvent';
import { purchaseEvent } from '@/lib/tracking/datalayer';
import { claimPurchaseEvent } from '@/lib/tracking/service';
import { cookies } from 'next/headers';
import { orderCookieName } from '@/lib/orders/access';
import { isEtalage } from '@/lib/site-mode';

export const metadata: Metadata = { title: 'Je bestelling', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * Thank-you / order page. Shows the status FROM THE DATABASE only: returning from Mollie never counts as paid.
 * Access with the secret token from the redirect URL or the mails.
 */
export default async function BestellingPage({
  params,
  searchParams,
}: {
  params: Promise<{ nummer: string }>;
  searchParams: Promise<{ t?: string; fout?: string }>;
}) {
  if (isEtalage()) notFound();
  const { nummer } = await params;
  const { t, fout } = await searchParams;
  // The access code normally arrives in a cookie: proxy.ts moves it out of the URL (?t=...) so it never reaches
  // browser history, referrers or analytics tags.
  const token = t ?? (await cookies()).get(orderCookieName(nummer))?.value ?? '';
  const order = await findOrderForCustomer(nummer, token);
  if (!order) notFound();
  const db = await getDb();
  const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const s = order.status;
  const discountFault = fout?.replace(/^korting-/, ''); // set by retryPaymentAction
  const giftCardFault = fout?.replace(/^cadeaubon-/, '');
  const giftCard = order.giftCardCode ? await findGiftCard(order.giftCardCode) : null;
  const payAgain = await canPayAgain(order);
  const delivery = s === 'geleverd' ? null : deliveryText(order.deliveryEstimate);
  const { bestelstop } = await publicSettings();
  // `purchase` for the dataLayer: only when the database says paid, and at most once per order.
  const purchase = isPaidStatus(s) ? await claimPurchaseEvent(order.id) : null;

  return (
    <section className="band">
      <div className="wrap grid items-start gap-[clamp(24px,4vw,64px)] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <p className="muted mb-2 text-sm">Bestelling {order.number}</p>
          <div data-testid="bestelstatus" data-status={s}>
            {s === 'wacht_op_betaling' || s === 'concept' ? (
              <>
                <h1 className="text-[clamp(30px,4vw,48px)]">We wachten op je betaling</h1>
                <p className="mt-4 text-lg">
                  Zodra Mollie de betaling bevestigt, zie je dat hier en krijg je een bevestigingsmail. Dat duurt
                  meestal maar enkele seconden.
                </p>
                <AutoRefresh seconds={3} maxTimes={40} />
              </>
            ) : isPaidStatus(s) ? (
              <>
                <h1 className="text-[clamp(30px,4vw,48px)]">Bedankt voor je bestelling</h1>
                <p className="mt-4 text-lg">
                  Je betaling is ontvangen. We sturen een bevestiging naar <strong>{order.email}</strong>. Zodra je
                  poster onderweg is, krijg je de track-en-trace-link.
                </p>
                {delivery && (
                  <p className="font-semibold" data-testid="levertijd">
                    {delivery}
                  </p>
                )}
                <p className="muted">Status: {s === 'wacht_op_bevestiging' ? 'we kijken je poster na voor hij gedrukt wordt' : STATUS_LABELS[s]}</p>
                {purchase && <PushEvent event={purchaseEvent(purchase)} />}
                {order.trackingUrl && (
                  <a className="btn" href={order.trackingUrl} rel="noopener noreferrer" target="_blank">
                    Volg je pakket
                  </a>
                )}
              </>
            ) : payAgain ? (
              <>
                <h1 className="text-[clamp(30px,4vw,48px)]">
                  {s === 'geannuleerd' ? 'Je bestelling is geannuleerd' : s === 'verlopen' ? 'Je betaling is verlopen' : 'Je betaling is niet gelukt'}
                </h1>
                <p className="mt-4 text-lg">
                  {s === 'geannuleerd'
                    ? 'Je hebt de betaling stopgezet. Er is niets aangerekend. Je ontwerp staat nog klaar als je later toch wil bestellen.'
                    : 'Er is niets afgeschreven. Je ontwerp is bewaard; je kan meteen opnieuw betalen.'}
                </p>
                {fout && fout !== 'bestelstop' && (
                  <p role="alert" className="err">
                    {isDiscountReason(discountFault) && fout.startsWith('korting-')
                      ? `${DISCOUNT_MESSAGES[discountFault]} Met deze bestelling kan je dus niet verder. Een nieuwe bestelling aan de gewone prijs kan altijd.`
                      : isGiftCardReason(giftCardFault) && fout.startsWith('cadeaubon-')
                        ? `${GIFT_CARD_MESSAGES[giftCardFault]} Met deze bestelling kan je dus niet verder. Een nieuwe bestelling kan altijd.`
                        : 'Het opnieuw starten van de betaling lukte niet. Probeer het zo meteen nog eens.'}
                  </p>
                )}
                {bestelstop.enabled ? (
                  <OrderStopNotice message={orderStopMessage(bestelstop)} />
                ) : (
                  <form action={retryPaymentAction}>
                    <input type="hidden" name="number" value={order.number} />
                    <input type="hidden" name="token" value={order.accessToken} />
                    <button className="btn" type="submit">
                      Opnieuw betalen ({formatEuro(order.totalCents)})
                    </button>
                  </form>
                )}
              </>
            ) : (
              <>
                <h1 className="text-[clamp(30px,4vw,48px)]">Bestelling {STATUS_LABELS[s].toLowerCase()}</h1>
                <p className="mt-4 text-lg">
                  Vragen over deze bestelling? Mail naar <ContactEmail /> met je bestelnummer.
                </p>
              </>
            )}
          </div>
          {order.discountCode && (
            <dl className="mt-6 grid max-w-[420px] grid-cols-[1fr_auto] gap-x-6 gap-y-1" data-testid="prijs">
              <dt>Volle prijs</dt>
              <dd className="m-0 text-right tabular-nums">{formatEuro(order.totalCents + order.discountCents)}</dd>
              <dt>Kortingscode {order.discountCode}</dt>
              <dd className="m-0 text-right tabular-nums">{formatEuro(-order.discountCents)}</dd>
              <dt className="font-bold">Totaal (incl. btw)</dt>
              <dd className="m-0 text-right font-bold tabular-nums">{formatEuro(order.totalCents)}</dd>
            </dl>
          )}
          {giftCard && (
            <div data-testid="prijs">
              <dl className="mt-6 grid max-w-[420px] grid-cols-[1fr_auto] gap-x-6 gap-y-1">
                <dt>Volle prijs</dt>
                <dd className="m-0 text-right tabular-nums">{formatEuro(order.totalCents + order.giftCardCents)}</dd>
                <dt>Cadeaubon {giftCard.code}</dt>
                <dd className="m-0 text-right tabular-nums">{formatEuro(-order.giftCardCents)}</dd>
                <dt className="font-bold">{isPaidStatus(s) ? 'Zelf betaald' : 'Nog te betalen'} (incl. btw)</dt>
                <dd className="m-0 text-right font-bold tabular-nums">{formatEuro(order.totalCents)}</dd>
              </dl>
              <p className="mt-3" data-testid="restsaldo">
                Saldo op je cadeaubon: {formatEuro(giftCard.balanceCents)}, geldig tot en met {formatDay(giftCard.expiresOn!)}.
              </p>
            </div>
          )}
          <p className="mt-8">
            <Link href="/">Terug naar de homepage</Link>
          </p>
        </div>
        {item && (
          <div className="grid place-items-center rounded-2xl bg-muur p-6">
            <div className="w-[min(100%,320px)]">
              <Poster config={item.posterConfig} format={item.format} frame={item.frame} label="Je poster" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

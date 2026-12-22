import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { retryGiftCardPaymentAction } from '@/app/actions/gift-cards';
import { AutoRefresh } from '@/components/checkout/AutoRefresh';
import { OrderStopNotice } from '@/components/site/SiteNotice';
import { formatDay } from '@/lib/gift-card';
import { canPayGiftCard, findGiftCardForBuyer, giftCardReference } from '@/lib/gift-cards/purchase';
import { giftCardCookieName } from '@/lib/orders/access';
import { brusselsDate } from '@/lib/orders/discount';
import { formatEuro } from '@/lib/pricing';
import { publicSettings } from '@/lib/settings/public';
import { orderStopMessage } from '@/lib/settings/schema';
import { isEtalage } from '@/lib/site-mode';

export const metadata: Metadata = { title: 'Je cadeaubon', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * Where the buyer lands after Mollie (phase 18). Status from the database only, like the order page; the access code is
 * moved from the URL to a cookie by proxy.ts. The code of the card is not shown here: it only goes out by mail.
 */
export default async function CadeaubonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string; fout?: string }>;
}) {
  if (isEtalage()) notFound();
  const { id } = await params;
  const { t, fout } = await searchParams;
  const card = await findGiftCardForBuyer(id, t ?? (await cookies()).get(giftCardCookieName(id))?.value ?? '');
  if (!card) notFound();
  const { bestelstop } = await publicSettings();
  const state = card.code ? 'betaald' : canPayGiftCard(card) ? card.paymentStatus : 'wacht';

  return (
    <section className="band">
      <div className="wrap max-w-[760px]">
        <p className="muted mb-2 text-sm">Cadeaubon {giftCardReference(card)}</p>
        <div data-testid="cadeaubonstatus" data-status={state}>
          {card.code ? (
            <>
              <h1 className="text-[clamp(30px,4vw,48px)]">Bedankt, je cadeaubon is betaald</h1>
              <p className="mt-4 text-lg">
                {card.sendTo === 'koper' ? (
                  <>
                    We mailen de bon als PDF naar <strong>{card.buyerEmail}</strong>. Je kan hem afdrukken of doorsturen
                    naar {card.recipientName}.
                  </>
                ) : card.sendOn! <= brusselsDate() ? (
                  <>
                    We mailen de bon vandaag naar {card.recipientName} (<strong>{card.recipientEmail}</strong>). Zelf
                    krijg je een bevestiging.
                  </>
                ) : (
                  <>
                    We mailen de bon op <strong>{formatDay(card.sendOn!)}</strong> naar {card.recipientName} (
                    <strong>{card.recipientEmail}</strong>). Zelf krijg je nu al een bevestiging.
                  </>
                )}
              </p>
              <p className="font-semibold">
                Waarde {formatEuro(card.amountCents)}, geldig tot en met {formatDay(card.expiresOn!)}.
              </p>
              <p className="muted">Geen mail gekregen? Kijk ook bij je ongewenste mail.</p>
            </>
          ) : state === 'wacht' ? (
            <>
              <h1 className="text-[clamp(30px,4vw,48px)]">We wachten op je betaling</h1>
              <p className="mt-4 text-lg">
                Zodra Mollie de betaling bevestigt, zie je dat hier en vertrekt de mail. Dat duurt meestal maar enkele
                seconden.
              </p>
              <AutoRefresh seconds={3} maxTimes={40} />
            </>
          ) : (
            <>
              <h1 className="text-[clamp(30px,4vw,48px)]">
                {state === 'canceled'
                  ? 'Je hebt de betaling stopgezet'
                  : state === 'expired'
                    ? 'Je betaling is verlopen'
                    : 'Je betaling is niet gelukt'}
              </h1>
              <p className="mt-4 text-lg">
                Er is niets aangerekend en er is geen cadeaubon gemaakt. Je kan meteen opnieuw betalen; je gegevens zijn
                bewaard.
              </p>
              {fout && (
                <p role="alert" className="err">
                  Het opnieuw starten van de betaling lukte niet. Probeer het zo meteen nog eens.
                </p>
              )}
              {bestelstop.enabled ? (
                <OrderStopNotice message={orderStopMessage(bestelstop)} />
              ) : (
                <form action={retryGiftCardPaymentAction}>
                  <input type="hidden" name="id" value={card.id} />
                  <input type="hidden" name="token" value={card.accessToken} />
                  <button className="btn" type="submit">
                    Opnieuw betalen ({formatEuro(card.amountCents)})
                  </button>
                </form>
              )}
            </>
          )}
        </div>
        <p className="mt-8">
          <Link href="/cadeau">Terug naar de cadeaupagina</Link>
        </p>
      </div>
    </section>
  );
}

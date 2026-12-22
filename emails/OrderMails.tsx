import { Button, Link, Section, Text } from '@react-email/components';
import type { Address } from '@/db/schema';
import { fullName, streetLine } from '@/lib/orders/address';
import { formatDay } from '@/lib/gift-card';
import { GIFT_NOTE_AVAILABLE } from '@/lib/gift-note';
import { Layout, button, colors, h1, p, small } from './Layout';

export interface OrderMailData {
  siteUrl: string;
  number: string;
  name: string;
  firstName: string;
  orderUrl: string;
  lines: { label: string; cents: number }[];
  shippingCents: number;
  discount: { code: string; cents: number } | null;
  /** Gift card: what it paid, and the balance now. `used` false = the payment failed, the amount is back on the card. */
  giftCard: { code: string; cents: number; balanceCents: number; expiresOn: string; used: boolean } | null;
  totalCents: number;
  shippingAddress: Address;
  isGift: boolean;
  giftMessage: string | null;
  posterTitle: string;
  /** Expected delivery in words; null = unknown, then the mail says nothing about it. */
  delivery: string | null;
}

const eur = (c: number) => `€ ${Math.floor(c / 100)}${c % 100 ? ',' + String(c % 100).padStart(2, '0') : ''}`;

function Summary({ d }: { d: OrderMailData }) {
  return (
    <Section style={{ border: `1px solid ${colors.rule}`, borderRadius: 10, padding: '12px 16px', margin: '8px 0 18px' }}>
      <Text style={{ ...p, fontWeight: 600, margin: '0 0 6px' }}>Poster &ldquo;{d.posterTitle}&rdquo;</Text>
      {d.lines.map((l) => (
        <Text key={l.label} style={{ ...p, margin: '0 0 4px' }}>
          {l.label}: {eur(l.cents)}
        </Text>
      ))}
      <Text style={{ ...p, margin: '0 0 4px' }}>Verzending: {d.shippingCents ? eur(d.shippingCents) : 'inbegrepen'}</Text>
      {d.discount && (
        <Text style={{ ...p, margin: '0 0 4px' }}>
          Kortingscode {d.discount.code}: -{eur(d.discount.cents)}
        </Text>
      )}
      {d.giftCard && (
        <Text style={{ ...p, margin: '0 0 4px' }}>
          Cadeaubon {d.giftCard.code}: -{eur(d.giftCard.cents)}
        </Text>
      )}
      <Text style={{ ...p, fontWeight: 700, margin: 0 }}>
        {!d.giftCard ? 'Totaal' : d.giftCard.used ? 'Zelf betaald' : 'Nog te betalen'} (incl. btw): {eur(d.totalCents)}
      </Text>
      {d.giftCard && (
        <Text style={{ ...small, margin: '8px 0 0' }}>
          {d.giftCard.used ? 'Resterend saldo op je cadeaubon' : 'Het bedrag staat weer op je cadeaubon. Saldo'}: {eur(d.giftCard.balanceCents)}, geldig tot en met{' '}
          {formatDay(d.giftCard.expiresOn)}.
        </Text>
      )}
    </Section>
  );
}

function AddressBlock({ a }: { a: Address }) {
  return (
    <Text style={p}>
      {fullName(a)}
      <br />
      {streetLine(a)}
      <br />
      {a.postalCode} {a.city}
      <br />
      {a.country === 'BE' ? 'België' : 'Nederland'}
    </Text>
  );
}

/** Mail 1: only after status `betaald`. */
export function OrderConfirmation({ d }: { d: OrderMailData }) {
  return (
    <Layout preview={`Bedankt voor je bestelling ${d.number}`} siteUrl={d.siteUrl}>
      <Text style={h1}>Bedankt, {d.firstName}</Text>
      <Text style={p}>
        We hebben je betaling goed ontvangen. Je bestelling <strong>{d.number}</strong> is bevestigd.
      </Text>
      <Summary d={d} />
      <Text style={{ ...p, fontWeight: 600, margin: '0 0 4px' }}>{d.isGift ? 'We versturen het cadeau naar:' : 'We versturen naar:'}</Text>
      <AddressBlock a={d.shippingAddress} />
      {GIFT_NOTE_AVAILABLE && d.isGift && d.giftMessage && <Text style={p}>Boodschap op het kaartje: &ldquo;{d.giftMessage}&rdquo;</Text>}
      {d.delivery && <Text style={{ ...p, fontWeight: 600 }}>{d.delivery}</Text>}
      <Text style={p}>
        We maken je printbestand klaar en kijken het na voor het naar de drukker gaat. Zodra je poster onderweg is, krijg je een mail met
        de track-en-trace-link.
      </Text>
      <Button href={d.orderUrl} style={button}>
        Bekijk je bestelling
      </Button>
      <Text style={{ ...small, marginTop: 20 }}>
        Je poster wordt speciaal voor jou gemaakt; daarom geldt de gewone bedenktijd van 14 dagen niet. Bij een printfout of beschadiging
        krijg je gratis een nieuwe poster. Vragen? Antwoord gewoon op deze mail.
      </Text>
    </Layout>
  );
}

/** Mail 2: payment failed or expired, with a link to pay again. */
export function PaymentFailed({ d, expired }: { d: OrderMailData; expired: boolean }) {
  return (
    <Layout preview={`Je betaling voor ${d.number} is ${expired ? 'verlopen' : 'niet gelukt'}`} siteUrl={d.siteUrl}>
      <Text style={h1}>{expired ? 'Je betaling is verlopen' : 'Je betaling is niet gelukt'}</Text>
      <Text style={p}>
        Je bestelling <strong>{d.number}</strong> staat klaar, maar we hebben nog geen betaling ontvangen. Er is niets afgeschreven. Wil je
        de poster toch? Dan kan je met de knop opnieuw betalen; je ontwerp blijft bewaard.
      </Text>
      <Summary d={d} />
      <Button href={d.orderUrl} style={button}>
        Opnieuw betalen
      </Button>
      <Text style={{ ...small, marginTop: 20 }}>Hoef je de poster niet meer? Dan hoef je niets te doen.</Text>
    </Layout>
  );
}

/** Mail 2b: the customer stopped the payment. Friendly, no blame, no pressure. */
export function PaymentCanceled({ d }: { d: OrderMailData }) {
  return (
    <Layout preview={`Je bestelling ${d.number} is geannuleerd`} siteUrl={d.siteUrl}>
      <Text style={h1}>Je bestelling is geannuleerd</Text>
      <Text style={p}>
        Je hebt de betaling van bestelling <strong>{d.number}</strong> stopgezet. Geen probleem: er is niets aangerekend. Je ontwerp
        staat nog klaar, dus je kan later altijd verder.
      </Text>
      <Summary d={d} />
      <Button href={d.orderUrl} style={button}>
        Bekijk je ontwerp
      </Button>
      <Text style={{ ...small, marginTop: 20 }}>Hoef je de poster niet meer? Dan hoef je niets te doen.</Text>
    </Layout>
  );
}

/** Mail 3: shipped, with track and trace. */
export function Shipped({ d, trackingUrl }: { d: OrderMailData; trackingUrl: string | null }) {
  return (
    <Layout preview={`Je poster ${d.number} is onderweg`} siteUrl={d.siteUrl}>
      <Text style={h1}>Je poster is onderweg</Text>
      <Text style={p}>
        Goed nieuws: bestelling <strong>{d.number}</strong> is verzonden naar:
      </Text>
      <AddressBlock a={d.shippingAddress} />
      {trackingUrl ? (
        <Button href={trackingUrl} style={button}>
          Volg je pakket
        </Button>
      ) : (
        <Text style={p}>De track-en-trace-link volgt zodra de vervoerder hem doorgeeft.</Text>
      )}
      <Text style={{ ...small, marginTop: 20 }}>
        Is er iets mis met je poster bij aankomst? Antwoord op deze mail met een foto; bij een printfout of beschadiging krijg je gratis
        een nieuwe. <Link href={d.orderUrl}>Bekijk je bestelling</Link>
      </Text>
    </Layout>
  );
}

/** Mail 5a: internal, new paid order. */
export function InternalNewOrder({ d, adminUrl, email }: { d: OrderMailData; adminUrl: string; email: string }) {
  return (
    <Layout preview={`Nieuwe betaalde bestelling ${d.number}`} siteUrl={d.siteUrl}>
      <Text style={h1}>Nieuwe betaalde bestelling {d.number}</Text>
      <Text style={p}>
        Klant: {d.name} ({email})
        {d.isGift ? ' · cadeau' : ''}
      </Text>
      <Summary d={d} />
      <Text style={p}>Het printbestand en de conceptorder worden automatisch klaargezet. Bevestigen bij de drukker doe je zelf in het beheer.</Text>
      <Button href={adminUrl} style={button}>
        Open in het beheer
      </Button>
    </Layout>
  );
}

/** Mail 5b: internal, problem at the printer. Never retried automatically. */
export function InternalPrinterError({ siteUrl, number, error, adminUrl }: { siteUrl: string; number: string; error: string; adminUrl: string }) {
  return (
    <Layout preview={`Probleem bij de drukker voor ${number}`} siteUrl={siteUrl}>
      <Text style={h1}>Probleem bij de drukker: {number}</Text>
      <Text style={p}>
        Een aanroep naar de drukker gaf een fout of kwam niet terug. De bestelling staat op <strong>drukker onzeker</strong>. Er wordt
        niets automatisch opnieuw verstuurd: kijk eerst in het dashboard van de drukker of de order er toch is.
      </Text>
      <Text style={{ ...p, fontFamily: 'monospace', fontSize: 13 }}>{error}</Text>
      <Button href={adminUrl} style={button}>
        Open in het beheer
      </Button>
    </Layout>
  );
}

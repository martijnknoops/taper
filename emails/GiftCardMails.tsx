import { Button, Section, Text } from '@react-email/components';
import { formatDay } from '@/lib/gift-card';
import { formatEuro } from '@/lib/pricing';
import { Layout, button, colors, h1, p, small } from './Layout';

export interface GiftCardMailData {
  siteUrl: string;
  amountCents: number;
  /** Full names (fullName() in lib/orders/address.ts) and first names. Cards from before phase 19 have the whole name
   *  in the first name. */
  buyerName: string;
  buyerFirstName: string;
  recipientName: string;
  recipientFirstName: string;
  message: string | null;
  code: string;
  expiresOn: string;
}

/** The gift card itself, with the PDF attached. To the recipient, or to the buyer who wants to give it in person. */
export function GiftCardMail({ d, to }: { d: GiftCardMailData; to: 'koper' | 'ontvanger' }) {
  const forBuyer = to === 'koper';
  return (
    <Layout
      preview={
        forBuyer ? `Je cadeaubon van ${formatEuro(d.amountCents)}` : `${d.buyerName} geeft je een cadeaubon van Taper`
      }
      siteUrl={d.siteUrl}
    >
      <Text style={h1}>{forBuyer ? 'Je cadeaubon is klaar' : `Dag ${d.recipientFirstName}, een cadeau voor jou`}</Text>
      <Text style={p}>
        {forBuyer
          ? `We hebben je betaling goed ontvangen. De cadeaubon voor ${d.recipientFirstName} zit als PDF bij deze mail: om af te drukken of door te sturen.`
          : `${d.buyerName} geeft je een cadeaubon van Taper. Daarmee maak je een poster van je eigen route, met je cijfers en je verhaal. De bon zit ook als PDF bij deze mail.`}
      </Text>
      {d.message && <Text style={{ ...p, fontStyle: 'italic' }}>&ldquo;{d.message}&rdquo;</Text>}
      <Section
        style={{ border: `1px solid ${colors.rule}`, borderRadius: 10, padding: '12px 16px', margin: '8px 0 18px' }}
      >
        <Text style={{ ...p, margin: '0 0 4px' }}>Waarde: {formatEuro(d.amountCents)}</Text>
        <Text style={{ ...p, margin: '0 0 4px' }}>
          Code: <strong>{d.code}</strong>
        </Text>
        <Text style={{ ...p, fontWeight: 700, margin: 0 }}>Geldig tot en met {formatDay(d.expiresOn)}</Text>
      </Section>
      <Text style={p}>
        Zo gebruik je de bon: maak een poster, klik op &ldquo;Bestellen&rdquo; en vul de code in bij &ldquo;Kortingscode
        of cadeaubon&rdquo;. Kost de poster minder, dan blijft de rest op de bon staan. Kost hij meer, dan betaal je
        alleen het verschil.
      </Text>
      <Button href={`${d.siteUrl}/maak`} style={button}>
        {forBuyer ? 'Bekijk de editor' : 'Maak je poster'}
      </Button>
      <Text style={{ ...small, marginTop: 20 }}>
        Wie de code heeft, kan de bon gebruiken. Bewaar ze dus goed. Vragen? Antwoord gewoon op deze mail.
      </Text>
    </Layout>
  );
}

/** To the buyer when the card goes straight to the recipient. Without the code: that one goes to the recipient only. */
export function GiftCardPlanned({
  d,
  recipientEmail,
  sendOn,
  today,
}: {
  d: GiftCardMailData;
  recipientEmail: string;
  sendOn: string;
  today: boolean;
}) {
  return (
    <Layout preview={`Je cadeaubon voor ${d.recipientFirstName}`} siteUrl={d.siteUrl}>
      <Text style={h1}>Bedankt, {d.buyerFirstName}</Text>
      <Text style={p}>
        We hebben je betaling goed ontvangen.{' '}
        {today ? 'We mailen de cadeaubon vandaag' : `We mailen de cadeaubon op ${formatDay(sendOn)}`} naar{' '}
        {d.recipientName} ({recipientEmail}).
      </Text>
      <Section
        style={{ border: `1px solid ${colors.rule}`, borderRadius: 10, padding: '12px 16px', margin: '8px 0 18px' }}
      >
        <Text style={{ ...p, margin: '0 0 4px' }}>Cadeaubon: {formatEuro(d.amountCents)}</Text>
        {d.message && <Text style={{ ...p, margin: '0 0 4px' }}>Je boodschap: &ldquo;{d.message}&rdquo;</Text>}
        <Text style={{ ...p, fontWeight: 700, margin: 0 }}>Geldig tot en met {formatDay(d.expiresOn)}</Text>
      </Section>
      <Text style={small}>Klopt het e-mailadres niet? Antwoord gewoon op deze mail.</Text>
    </Layout>
  );
}

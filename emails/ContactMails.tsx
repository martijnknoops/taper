import { Text } from '@react-email/components';
import { Layout, h1, p, small } from './Layout';

export interface ContactMailData {
  siteUrl: string;
  /** Full name, see fullName() in lib/orders/address.ts. */
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  /** In words, as chosen in the form. */
  subject: string;
  /** '' = not filled in. */
  orderNumber: string;
  organisation: string;
  message: string;
}

function Request({ d, withSender }: { d: ContactMailData; withSender: boolean }) {
  const rows = [
    ...(withSender
      ? [
          ['Voornaam', d.firstName],
          ['Familienaam', d.lastName],
          ['E-mail', d.email],
        ]
      : []),
    ['Onderwerp', d.subject],
    ['Bestelnummer', d.orderNumber],
    ['Wedstrijd of club', d.organisation],
  ].filter(([, v]) => v);
  return (
    <>
      <Text style={p}>
        {rows.map(([label, value], i) => (
          <span key={label}>
            {i > 0 && <br />}
            <strong>{label}:</strong> {value}
          </span>
        ))}
      </Text>
      <Text style={{ ...p, whiteSpace: 'pre-wrap' }}>{d.message}</Text>
    </>
  );
}

/** To ADMIN_NOTIFY_EMAIL, with the sender as Reply-To. */
export function ContactInternal({ adminUrl, ...d }: ContactMailData & { adminUrl: string }) {
  return (
    <Layout preview={`${d.subject}: ${d.name}`} siteUrl={d.siteUrl}>
      <Text style={h1}>Nieuw bericht via het contactformulier</Text>
      <Request d={d} withSender />
      <Text style={small}>
        Antwoord gewoon op deze mail: je antwoord gaat naar {d.email}. Ook in het beheer: {adminUrl}
      </Text>
    </Layout>
  );
}

/** To the sender, with a copy of the message. No promise about when. */
export function ContactConfirmation(d: ContactMailData) {
  return (
    <Layout preview="We hebben je bericht ontvangen" siteUrl={d.siteUrl}>
      <Text style={h1}>Bedankt voor je bericht, {d.firstName}</Text>
      <Text style={p}>Je bericht is goed aangekomen. Taper antwoordt zo snel mogelijk. Dit stuurde je ons:</Text>
      <Request d={d} withSender={false} />
      <Text style={small}>
        Heb je dit bericht niet zelf gestuurd? Dan vulde iemand anders je e-mailadres in en hoef je niets te doen.
      </Text>
    </Layout>
  );
}

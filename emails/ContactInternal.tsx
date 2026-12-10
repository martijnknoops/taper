import { Text } from '@react-email/components';
import { Layout, h1, p } from './Layout';

/** Internal only, to ADMIN_NOTIFY_EMAIL. Never sent to the person who filled in the form. */
export function ContactInternal({
  siteUrl,
  name,
  organisation,
  email,
  message,
  adminUrl,
}: {
  siteUrl: string;
  name: string;
  organisation: string;
  email: string;
  message: string;
  adminUrl: string;
}) {
  return (
    <Layout preview={`Contactaanvraag van ${organisation}`} siteUrl={siteUrl}>
      <Text style={h1}>Nieuwe contactaanvraag</Text>
      <Text style={p}>
        <strong>Naam:</strong> {name}
        <br />
        <strong>Wedstrijd of club:</strong> {organisation}
        <br />
        <strong>E-mail:</strong> {email}
      </Text>
      <Text style={{ ...p, whiteSpace: 'pre-wrap' }}>{message || '(geen bericht)'}</Text>
      <Text style={p}>Deze aanvraag wordt niet automatisch beantwoord. Bekijk ze in het beheer: {adminUrl}</Text>
    </Layout>
  );
}

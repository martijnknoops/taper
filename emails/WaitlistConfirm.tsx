import { Button, Link, Text } from '@react-email/components';
import { Layout, button, h1, p, small } from './Layout';

export function WaitlistConfirm({ siteUrl, confirmUrl, unsubscribeUrl }: { siteUrl: string; confirmUrl: string; unsubscribeUrl: string }) {
  return (
    <Layout
      preview="Bevestig je inschrijving op de Zone 2-lijst"
      siteUrl={siteUrl}
      footer={
        <Text style={small}>
          Niet zelf ingeschreven? Dan hoef je niets te doen: zonder bevestiging sturen we je niets meer.{' '}
          <Link href={unsubscribeUrl}>Afmelden</Link>
        </Text>
      }
    >
      <Text style={h1}>Bevestig je inschrijving</Text>
      <Text style={p}>
        Fijn dat je op de hoogte wil blijven van de Zone 2-collectie en de eerste sokken-drop. Klik op de knop om je
        inschrijving te bevestigen. Pas daarna sturen we je nieuws, hooguit één mail per maand.
      </Text>
      <Button href={confirmUrl} style={button}>
        Ja, schrijf me in
      </Button>
      <Text style={{ ...small, marginTop: 20 }}>Werkt de knop niet? Kopieer dan deze link: {confirmUrl}</Text>
    </Layout>
  );
}

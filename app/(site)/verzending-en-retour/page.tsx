import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';
import { ContactEmail, H, LegalPage, Todo } from '@/components/legal/Legal';
import { PRICES, formatEuro } from '@/lib/pricing';
import { GENERAL_DELIVERY } from '@/lib/delivery';

export const metadata: Metadata = pageMetadata('/verzending-en-retour');

/**
 * Draft. Sources checked on 14 December 2026 (see docs/beslissingen.md):
 * - withdrawal right and its exceptions: https://economie.fgov.be/nl/themas/verkoop/reglementering/herroepingstermijnen/herroepingsrecht-bij-aankoop
 *   and https://europa.eu/youreurope/citizens/consumers/shopping/returns/index_nl.htm
 * - legal guarantee: https://europa.eu/youreurope/citizens/consumers/shopping/guarantees/index_nl.htm
 * The exact article numbers stay a TODO for the lawyer. No ODR link: the EU platform closed on 20 July 2025.
 */
export default function LeveringPage() {
  return (
    <LegalPage title="Levering, retour en garantie" updated="14 december 2026">
      <H>Waar leveren we?</H>
      <p>
        In België en Nederland. <Todo>landen bevestigen zodra de gegevens van Gelato bekend zijn</Todo> Je kan een ander leveradres kiezen,
        bijvoorbeeld als de poster een cadeau is.
      </p>

      <H>Wat kost verzending?</H>
      <p>
        België: {PRICES.shipping.BE === 0 ? 'inbegrepen in de prijs' : formatEuro(PRICES.shipping.BE)}. Nederland:{' '}
        {PRICES.shipping.NL === 0 ? 'inbegrepen in de prijs' : formatEuro(PRICES.shipping.NL)}.
      </p>

      <H>Hoe snel?</H>
      <p>
        Elke poster wordt na je betaling speciaal voor jou gemaakt. We kijken de eerste bestellingen zelf na voor ze naar de drukker gaan.
        {GENERAL_DELIVERY ? GENERAL_DELIVERY.text : <Todo>algemene levertermijn, te kiezen na &ldquo;Levertijden opvragen&rdquo; in het beheer</Todo>} Vul je
        bij het bestellen je adres in, dan vragen we de verwachte leverperiode op bij onze drukker. Zodra je poster onderweg is, krijg je een
        mail met de track-en-trace-link.
      </p>

      <H>Kan ik mijn poster terugsturen?</H>
      <p>
        Elke poster wordt volgens jouw ontwerp gemaakt: met jouw route, jouw cijfers en jouw teksten. Voor zulke gepersonaliseerde producten
        geldt het herroepingsrecht (de bedenktijd van 14 dagen) niet. De wet maakt een uitzondering voor goederen die volgens de
        specificaties van de consument gemaakt zijn of duidelijk voor één persoon bestemd zijn.{' '}
        <Todo>wettelijke verwijzing laten nakijken: art. VI.53 Wetboek van economisch recht (België) en art. 6:230p BW (Nederland)</Todo> Je
        kan een poster dus niet terugsturen omdat je van gedachten veranderd bent. Je bevestigt dat uitdrukkelijk bij het bestellen.
      </p>

      <H>Drukfout of beschadigd bij levering?</H>
      <p>
        Dan krijg je <strong>gratis een nieuwe poster</strong>. Mail binnen <Todo>aantal dagen na levering</Todo> een foto van het probleem
        en je bestelnummer naar <ContactEmail />. Je hoeft de poster niet terug te sturen, tenzij we dat vragen.
      </p>

      <H>Wettelijke garantie</H>
      <p>
        Los daarvan heb je als consument altijd de wettelijke garantie: de poster moet overeenkomen met wat je bestelde. Heeft hij een gebrek
        dat er bij de levering al was, dan heb je recht op een herstelling of vervanging, en als dat niet lukt op een prijsvermindering of je
        geld terug. Die garantie geldt minstens twee jaar vanaf de levering en je spreekt er ons als verkoper op aan.{' '}
        <Todo>exacte formulering van de wettelijke garantie laten nakijken</Todo>
      </p>

      <H>Pakket niet aangekomen?</H>
      <p>
        Volg eerst de track-en-trace-link. Staat je pakket na de verwachte leverdatum nog niet bij je, laat het ons dan weten via de{' '}
        <Link href="/contact">contactpagina</Link>; we zoeken het samen met de vervoerder uit.
      </p>
    </LegalPage>
  );
}

import type { Metadata } from 'next';
import { H, LegalPage, Todo } from '@/components/legal/Legal';
import { PRICES, formatEuro } from '@/lib/pricing';

export const metadata: Metadata = { title: 'Verzending en retour (concept)' };

export default function VerzendingPage() {
  return (
    <LegalPage title="Verzending en retour" updated="10 december 2026">
      <H>Waar leveren we?</H>
      <p>In België en Nederland. Je kan een ander leveradres kiezen, bijvoorbeeld als de poster een cadeau is.</p>

      <H>Wat kost verzending?</H>
      <p>
        België: inbegrepen in de prijs. Nederland: {PRICES.shipping.NL === 0 ? <Todo>verzendprijs Nederland (nu voorlopig inbegrepen)</Todo> : formatEuro(PRICES.shipping.NL)}.
      </p>

      <H>Hoe snel?</H>
      <p>
        Elke poster wordt na je betaling speciaal voor jou gemaakt. We kijken de eerste bestellingen zelf na voor ze naar de drukker gaan.
        Levertermijn: <Todo>levertermijn na keuze van de printpartner</Todo>. Zodra je poster onderweg is, krijg je een mail met de
        track-en-trace-link.
      </p>

      <H>Kan ik mijn poster terugsturen?</H>
      <p>
        Elke poster wordt volgens jouw ontwerp gemaakt en is gepersonaliseerd. Daarom geldt de gewone bedenktijd van 14 dagen niet en kan je
        een poster niet terugsturen omdat je van gedachten veranderd bent.
      </p>

      <H>Printfout of beschadigd?</H>
      <p>
        Dan krijg je gratis een nieuwe poster. Mail binnen <Todo>termijn, bv. 14 dagen na levering</Todo> naar info@taper.be met je
        bestelnummer en een foto van het probleem. Je hoeft de poster niet terug te sturen, tenzij we dat vragen.
      </p>

      <H>Pakket niet aangekomen?</H>
      <p>Volg eerst de track-en-trace-link. Staat je pakket na de verwachte leverdatum nog niet bij je, mail ons dan; we zoeken het samen met de vervoerder uit.</p>
    </LegalPage>
  );
}

import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';
import { validityText } from '@/lib/gift-card';
import { publicSettings } from '@/lib/settings/public';
import { isEtalage } from '@/lib/site-mode';
import { CompanyDetails, ContactEmail, H, LegalPage, Todo } from '@/components/legal/Legal';
import { GENERAL_DELIVERY } from '@/lib/delivery';

export const metadata: Metadata = pageMetadata('/voorwaarden');

export default async function VoorwaardenPage() {
  const { cadeaubon } = await publicSettings();
  return (
    <LegalPage title="Algemene voorwaarden" updated="21 december 2026">
      <H>1. Wie we zijn</H>
      <CompanyDetails />

      <H>2. Waarover deze voorwaarden gaan</H>
      <p>Deze voorwaarden gelden voor elke bestelling op taper.be. Door te bestellen ga je ermee akkoord. Ben je consument, dan blijven je wettelijke rechten altijd gelden.</p>

      <H>3. Het product</H>
      <p>
        Taper maakt gepersonaliseerde posters van een route die jij aanlevert (GPX- of FIT-bestand), met jouw cijfers, teksten en een kort
        verhaal. Het voorbeeld op je scherm is zo nauwkeurig mogelijk; kleuren op papier kunnen licht afwijken van je scherm. Je bent zelf
        verantwoordelijk voor de teksten die je invult (titel, naam, boodschap, verhaal) en controleert ze voor je bestelt.
      </p>
      <p>We mogen een bestelling weigeren als de inhoud kwetsend of onwettig is of de rechten van anderen schendt. Je krijgt dan je geld terug.</p>

      <H>4. Bestellen</H>
      <p>
        Je bestelling is definitief zodra je betaling bevestigd is. Je krijgt dan een bevestigingsmail met je bestelnummer. Tot dat moment
        is er geen overeenkomst.
      </p>

      <H>5. Prijzen en betaling</H>
      <p>
        Prijzen staan in euro. Prijzen zijn inclusief btw. Verzending naar België en Nederland is inbegrepen in de prijs. Je betaalt online via Mollie met de betaalmethoden
        die daar getoond worden.
      </p>

      <H>6. Productie en levering</H>
      <p>
        We leveren in België en Nederland. Elke poster wordt na je betaling gemaakt.{' '}
        {GENERAL_DELIVERY ? GENERAL_DELIVERY.text : <Todo>levertermijn</Todo>}
        Zodra je poster verzonden is, krijg je een mail met de track-en-trace-link. Kies je een cadeau, dan leveren we op het adres dat je opgeeft.
      </p>

      <H>7. Geen herroepingsrecht voor gepersonaliseerde posters</H>
      <p>
        Elke poster wordt volgens jouw specificaties gemaakt en is duidelijk gepersonaliseerd. Daarom geldt het gewone herroepingsrecht
        (bedenktijd van 14 dagen) niet. De wet maakt een uitzondering voor goederen die volgens de specificaties van de consument gemaakt
        zijn of duidelijk voor één persoon bestemd zijn. Je bevestigt dit uitdrukkelijk bij het bestellen.
      </p>

      <H>8. Printfout of beschadiging</H>
      <p>
        Klopt je poster niet met het ontwerp dat je bestelde (printfout) of komt hij beschadigd aan, dan krijg je gratis een nieuwe poster.
        Meld het binnen 14 dagen na levering, voor een snelle oplossing: mail een foto van het probleem en je bestelnummer naar{' '}
        <ContactEmail />. Je hoeft de poster niet terug te sturen, tenzij we dat vragen.
      </p>

      <H>9. Wettelijke garantie</H>
      <p>Als consument heb je altijd recht op de wettelijke garantie van twee jaar voor gebreken die er bij de levering al waren.</p>

      <H>10. Privacy</H>
      <p>
        Hoe we met je gegevens omgaan, staat in ons <Link href="/privacy">privacybeleid</Link>. Je route-bestand wordt alleen in je browser
        gelezen en nooit naar ons verstuurd of bewaard.
      </p>

      <H>11. Klachten en geschillen</H>
      <p>
        Heb je een klacht? Mail naar <ContactEmail />; we antwoorden zo snel mogelijk. Komen we er samen niet uit, dan kan je terecht bij de
        Consumentenombudsdienst (België), <a href="https://consumentenombudsdienst.be">consumentenombudsdienst.be</a>.
      </p>

      <H>12. Toepasselijk recht</H>
      <p>
        Belgisch recht is van toepassing. Bevoegd zijn de rechtbanken van de zetel van Taper, tenzij het consumentenrecht iets anders
        voorschrijft. Woon je in Nederland, dan behoud je de bescherming van het dwingende Nederlandse consumentenrecht.
      </p>

      {/* Phase 18. The showcase sells nothing, so there this text stays away. Describes only what the shop does. */}
      {!isEtalage() && (
        <>
          <H>13. Cadeaubonnen</H>
          <p>
            Een cadeaubon is digitaal: je krijgt hem als PDF per mail, of wij mailen hem op de dag die je kiest naar de ontvanger. De bon is{' '}
            {validityText(cadeaubon.validMonths)} geldig vanaf de aankoop; de laatste dag staat op de bon.
          </p>
          <p>
            Je gebruikt de code bij het bestellen op taper.be, voor één of meer bestellingen. Kost je bestelling minder dan het saldo, dan blijft de rest op
            de bon staan tot de laatste dag. Kost ze meer, dan betaal je het verschil. Per bestelling kan je één code gebruiken: een cadeaubon of een kortingscode. Wie de code
            heeft, kan de bon gebruiken.
          </p>
          <p>
            Je hebt 14 dagen bedenktijd na de aankoop van een cadeaubon, zolang de bon niet gebruikt is. Een cadeaubon is niet inwisselbaar
            voor geld. Ben je de bon kwijt, dan sturen we de code opnieuw naar het e-mailadres van de koper.
          </p>
        </>
      )}
    </LegalPage>
  );
}

import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';
import { validityText } from '@/lib/gift-card';
import { publicSettings } from '@/lib/settings/public';
import { isEtalage } from '@/lib/site-mode';
import { CompanyDetails, ContactEmail, H, LegalPage, Todo } from '@/components/legal/Legal';

export const metadata: Metadata = pageMetadata('/voorwaarden');

export default async function VoorwaardenPage() {
  const { cadeaubon } = await publicSettings();
  return (
    <LegalPage title="Algemene voorwaarden" updated={isEtalage() ? '10 december 2026' : '17 december 2026'}>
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
        Prijzen staan in euro. Ze zijn <Todo>&ldquo;inclusief btw&rdquo; bevestigen of aanpassen volgens de btw-status</Todo>. Levering in
        België is inbegrepen; levering in Nederland: <Todo>verzendprijs Nederland</Todo>. Je betaalt online via Mollie met de betaalmethoden
        die daar getoond worden.
      </p>

      <H>6. Productie en levering</H>
      <p>
        We leveren in België en Nederland. Elke poster wordt na je betaling gemaakt. Levertermijn: <Todo>levertermijn na keuze van de printpartner</Todo>.
        Zodra je poster verzonden is, krijg je een mail met de track-en-trace-link. Kies je een cadeau, dan leveren we op het adres dat je opgeeft.
      </p>

      <H>7. Geen herroepingsrecht voor gepersonaliseerde posters</H>
      <p>
        Elke poster wordt volgens jouw specificaties gemaakt en is duidelijk gepersonaliseerd. Daarom geldt het gewone herroepingsrecht
        (bedenktijd van 14 dagen) niet. <Todo>juridische verwijzing laten nakijken: art. VI.53, 3° WER (België) en art. 6:230p BW (Nederland)</Todo>.
        Je bevestigt dit uitdrukkelijk bij het bestellen.
      </p>

      <H>8. Printfout of beschadiging</H>
      <p>
        Klopt je poster niet met het ontwerp dat je bestelde (printfout) of komt hij beschadigd aan, dan krijg je gratis een nieuwe poster.
        Meld het binnen <Todo>termijn, bv. 14 dagen na levering</Todo> via <ContactEmail /> met je bestelnummer en een foto. Je hoeft de poster
        niet terug te sturen, tenzij we dat vragen.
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
        Consumentenombudsdienst (België) <Todo>contactgegevens en eventuele Nederlandse geschillencommissie laten nakijken</Todo>.
      </p>

      <H>12. Toepasselijk recht</H>
      <p>
        Het Belgisch recht is van toepassing. Woon je in Nederland, dan behoud je de bescherming van het dwingende Nederlandse
        consumentenrecht. <Todo>bevoegde rechtbank laten nakijken</Todo>
      </p>

      {/* Phase 18. The showcase sells nothing, so there this text stays away. Describes only what the shop does. */}
      {!isEtalage() && (
        <>
          <H>13. Cadeaubonnen</H>
          <p>
            Een cadeaubon is digitaal: je krijgt hem als PDF per mail, of wij mailen hem op de dag die je kiest naar de ontvanger. De bon is{' '}
            {validityText(cadeaubon.validMonths)} geldig vanaf de aankoop; de laatste dag staat op de bon. <Todo>geldigheidsduur voor België en Nederland laten nakijken</Todo>
          </p>
          <p>
            Je gebruikt de code bij het bestellen op taper.be, voor één of meer bestellingen. Kost je bestelling minder dan het saldo, dan blijft de rest op
            de bon staan tot de laatste dag. Kost ze meer, dan betaal je het verschil. Per bestelling kan je één code gebruiken: een cadeaubon of een kortingscode. Wie de code
            heeft, kan de bon gebruiken.
          </p>
          <p>
            <Todo>bedenktijd van 14 dagen bij de aankoop van een cadeaubon, inwisselen voor geld, en verlies van de bon laten nakijken</Todo>
          </p>
        </>
      )}
    </LegalPage>
  );
}

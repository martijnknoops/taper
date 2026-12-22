import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import Link from 'next/link';
import { isEtalage } from '@/lib/site-mode';
import { activePrinter } from '@/lib/printer-info';
import { env } from '@/lib/env';
import { trackingDisclosed } from '@/lib/tracking/disclosure';
import { CompanyDetails, ContactEmail, H, LegalPage, Todo } from '@/components/legal/Legal';

export const metadata: Metadata = pageMetadata('/privacy');

/**
 * Draft privacy policy. Describes the data flows as they are in the code (phase 12):
 * - route files: parsed in the browser only (components/editor, lib/route); only the trimmed, simplified route is stored
 *   with an order (lib/orders/validation.ts);
 * - the active printer (lib/printer-info.ts) gets name, delivery address, e-mail and optional phone
 *   (lib/integrations/print/gelato-body.ts, printumo-body.ts);
 * - Anthropic gets computed facts, tone, place and the optional note (app/api/verhaal/route.ts), never name or address;
 * - Mollie gets amount, description with the order number, redirect and webhook URL (lib/orders/checkout.ts).
 * Complaint authority: https://www.gegevensbeschermingsautoriteit.be (Belgium).
 * Retention periods, Supabase region and processors: decided by Martijn on 21 December 2026.
 * Everything about Google, Meta, the cookie banner and the cookie choice is only shown while tracking is on
 * (lib/tracking/disclosure.ts); Martijn still decides on those texts.
 */
export default function PrivacyPage() {
  const winkel = !isEtalage(); // gift cards and the contact form for everybody (phase 18) only exist in the shop
  const tracking = trackingDisclosed();
  const printer = activePrinter();
  const gelato = env().printPartner === 'gelato';
  return (
    <LegalPage title="Privacybeleid" updated="22 december 2026">
      <p>We verzamelen zo weinig mogelijk gegevens en gebruiken ze alleen om je poster te maken en te versturen.</p>

      <H>1. Verantwoordelijke</H>
      <CompanyDetails />

      <H>2. Je route-bestand (GPX of FIT)</H>
      <p>
        Je bestand wordt <strong>alleen in je eigen browser</strong> gelezen. Het wordt nooit naar ons verstuurd en nergens bewaard. Start en
        einde van de route worden automatisch ingekort (standaard 300 meter, instelbaar), zodat je thuisadres niet op de poster staat.
      </p>
      <p>
        Bestel je, dan bewaren we alleen wat nodig is om de poster te drukken: de ingekorte en vereenvoudigde vorm van de route (zonder
        GPS-coördinaten), je cijfers (afstand, tijd, tempo, hoogtemeters, datum) en de teksten die je zelf koos. We bewaren de route even
        lang als het printbestand (zie punt 6).
      </p>

      <H>3. Welke gegevens en waarom</H>
      <ul className="m-0 grid gap-2 pl-5">
        <li>
          <strong>Bestelling:</strong> naam, e-mail, factuur- en leveradres, optioneel telefoon, cadeauboodschap en je posterontwerp. Om je
          bestelling uit te voeren (uitvoering van de overeenkomst) en voor onze boekhouding (wettelijke plicht).
        </li>
        <li>
          <strong>Persoonlijke kortingscode:</strong> kreeg je van ons een code om Taper te testen, dan bewaren we bij die code je voornaam
          en de bestelling waarvoor je ze gebruikte. Rechtsgrond: uitvoering van de afspraak met de tester. We verwijderen je voornaam 3
          maanden na de testperiode.
        </li>
        <li>
          <strong>Mails over je bestelling:</strong> je e-mailadres, om je de bevestiging, betaalproblemen en de track-en-trace-link te
          sturen (uitvoering van de overeenkomst). We sturen geen nieuwsbrief.
        </li>
        <li>
          {winkel ? (
            <>
              <strong>Contactformulier:</strong> naam, e-mail, onderwerp, je bericht, en als je ze invult je bestelnummer en je wedstrijd of club, om je te
              antwoorden. We bewaren je bericht in onze database en je krijgt er een kopie van per mail.
            </>
          ) : (
            <>
              <strong>Contactformulier wedstrijden en clubs:</strong> naam, organisatie, e-mail en je bericht, om je te antwoorden.
            </>
          )}
        </li>
        {winkel && (
          <li>
            <strong>Cadeaubon:</strong> de naam en het e-mailadres van de koper, de naam van de ontvanger, de boodschap, en als de bon rechtstreeks naar de
            ontvanger gaat ook diens e-mailadres. Om de bon te maken en te versturen, en om het saldo bij te houden. We gebruiken het adres van de ontvanger
            nergens anders voor.
          </li>
        )}
        <li>
          <strong>Verhaalvoorstel:</strong> klik je op &ldquo;Stel een verhaal voor&rdquo;, dan sturen we alleen je berekende cijfers, de
          toon, de ingevulde plaats en je optionele notitie naar onze AI-dienst. Nooit je naam, je adres, je route of je bestand.
        </li>
        <li>
          <strong>Bezoekstatistiek:</strong> als die aanstaat, tellen we per dag hoeveel keer een pagina bekeken werd. Zonder cookies, zonder
          IP-adres en zonder bezoekers-id.
        </li>
        {tracking && (
          <li>
          <strong>Meten en adverteren (alleen met je toestemming):</strong> als je in de cookiebanner toestemming geeft, meten we via Google
          Tag Manager hoe bezoekers de site gebruiken (Google Analytics) en of onze advertenties werken (Google Ads, Meta). Daarvoor sturen we
          alleen gebeurtenissen zoals &ldquo;editor geopend&rdquo; of &ldquo;bestelling betaald&rdquo;, met het gekozen formaat, de prijs en het
          bestelnummer. <strong>Nooit</strong> je naam, e-mail, adres, telefoon, route, verhaal of cadeauboodschap. Zonder toestemming zetten
          deze diensten geen cookies. Rechtsgrond: je toestemming, die je altijd kan intrekken via &ldquo;Cookie-instellingen&rdquo; onderaan
          elke pagina. <Todo>laten nakijken of Google Ads- en Meta-conversies met deze opzet toegelaten zijn</Todo>
          </li>
        )}
      </ul>

      <H>4. Wie je gegevens krijgt, en waarom</H>
      <p>Alleen dienstverleners die we nodig hebben, en alleen wat zij nodig hebben:</p>
      <ul className="m-0 grid gap-2 pl-5">
        <li>
          <strong>Mollie</strong> (betalingen): het bedrag en je bestelnummer; je betaalgegevens geef je rechtstreeks bij Mollie in.
        </li>
        <li>
          {gelato ? (
            <>
              <strong>{printer.name} en zijn productiepartner</strong> (drukken en verzenden): naam, leveradres, e-mail, eventueel je
              telefoonnummer en het printbestand. Vul je bij het bestellen je adres in, dan vragen we met alleen je land, postcode en
              gemeente de verwachte leverperiode op. De gegevens van een betaalde bestelling gaan ook naar de productiepartner die je
              poster voor {printer.name} drukt en verstuurt.
            </>
          ) : (
            <>
              <strong>{printer.name}</strong> (drukken en verzenden, een bedrijf uit Nederland): naam, leveradres, e-mail, eventueel je
              telefoonnummer en het printbestand, pas nadat je betaald hebt.{' '}
              <Todo>nakijken aan wie {printer.name} je gegevens doorgeeft, zoals productiepartners en vervoerders</Todo>
            </>
          )}
        </li>
        <li>
          <strong>Resend</strong> (verzenden van onze mails): je e-mailadres en de inhoud van de mail.
        </li>
        <li>
          <strong>Supabase</strong> (database en opslag van printbestanden): alle bestelgegevens hierboven. Regio: EU (Ierland).
        </li>
        <li>
          <strong>Vercel</strong> (hosting van de website): technische gegevens van je bezoek, zoals je IP-adres, om de site te tonen.
        </li>
        <li>
          <strong>Anthropic</strong> (AI-verhaalvoorstel): alleen de berekende cijfers, de plaats en je optionele notitie. Geen naam of adres.
        </li>
        {tracking && (
          <li>
          <strong>Alleen als tracking aanstaat en je toestemming geeft:</strong> Google (Google Tag Manager, Google Analytics 4 en Google Ads)
          en Meta (Meta-pixel), voor statistiek en het meten van advertenties, en de aanbieder van onze cookiebanner, die je keuze bewaart.{' '}
          <Todo>naam van de gekozen cookiebanner (Cookiebot of CookieFirst)</Todo>
          </li>
        )}
      </ul>
      <p>We verkopen je gegevens nooit en gebruiken ze niet voor reclame van anderen.</p>
      <p>
        Met Supabase, Vercel, {gelato && `${printer.name}, `}Mollie en Resend werken we met hun standaard verwerkersovereenkomst.{' '}
        {!gelato && (
          <>
            <Todo>nakijken of {printer.name} een verwerkersovereenkomst aanbiedt</Todo>{' '}
          </>
        )}
        <Todo>verwerkersovereenkomsten met elke dienst afsluiten en bevestigen</Todo>
      </p>

      <H>5. Doorgifte buiten de Europese Unie</H>
      <p>
        Sommige van deze diensten zijn gevestigd buiten de EU of werken met onderaannemers buiten de EU (bijvoorbeeld in de Verenigde
        Staten). Dat kan gelden voor {gelato && `${printer.name}, `}Resend, Supabase, Vercel, Anthropic{tracking ? ', Google en Meta' : ''}. Per dienst moet nog nagekeken worden op welke
        grond dat gebeurt (bijvoorbeeld een adequaatheidsbesluit of modelcontractbepalingen):{' '}
        <Todo>doorgiftemechanisme per dienst laten nakijken</Todo>.
        {!gelato && (
          <>
            {' '}
            {printer.name} levert vanuit Nederland. <Todo>nakijken of {printer.name} gegevens buiten de EU verwerkt</Todo>
          </>
        )}
      </p>

      <H>6. Hoe lang we gegevens bewaren</H>
      <ul className="m-0 pl-5">
        <li>
          Bestellingen: zolang de wettelijke boekhoudplicht duurt.
        </li>
        <li>Contactaanvragen: 12 maanden.</li>
        <li>Printbestanden en de route van je bestelling: 90 dagen na levering.</li>
        {winkel && <li>Cadeaubonnen: 1 jaar na de vervaldatum.</li>}
        {tracking && (
          <>
            <li>
              Gegevens in Google Analytics, Google Ads en Meta: <Todo>bewaartermijn per dienst (instelling in elk account)</Todo>
            </li>
            <li>
              Je cookiekeuze: <Todo>bewaartermijn van de toestemming in de cookiebanner</Todo>
            </li>
          </>
        )}
      </ul>

      <H>7. Je rechten</H>
      <p>
        Je mag je gegevens inkijken, laten verbeteren of wissen, de verwerking laten beperken, je verzetten tegen een verwerking, je
        toestemming intrekken en je gegevens opvragen in een gangbaar formaat. Mail daarvoor naar <ContactEmail /> of gebruik de{' '}
        <Link href="/contact">contactpagina</Link>.
      </p>
      <p>
        Ben je niet tevreden over hoe we met je gegevens omgaan, dan kan je klacht indienen bij de Gegevensbeschermingsautoriteit
        (gegevensbeschermingsautoriteit.be). Woon je in Nederland, dan kan je ook terecht bij de Autoriteit Persoonsgegevens.
      </p>

      <H>8. Cookies</H>
      <p>
        {tracking
          ? 'Cookies voor statistiek en advertenties zetten we alleen met je toestemming. '
          : 'We zetten alleen cookies die nodig zijn om de site te laten werken, geen cookies voor statistiek of advertenties. '}
        Meer uitleg in ons <Link href="/cookies">cookiebeleid</Link>.
      </p>
    </LegalPage>
  );
}

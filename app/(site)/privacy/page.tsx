import type { Metadata } from 'next';
import Link from 'next/link';
import { CompanyDetails, H, LegalPage, Todo } from '@/components/legal/Legal';

export const metadata: Metadata = { title: 'Privacybeleid (concept)' };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacybeleid" updated="12 december 2026">
      <p>We verzamelen zo weinig mogelijk gegevens en gebruiken ze alleen om je poster te maken, te versturen en je te informeren als je dat wil.</p>

      <H>1. Verantwoordelijke</H>
      <CompanyDetails />

      <H>2. Je route-bestand (GPX of FIT)</H>
      <p>
        Je bestand wordt <strong>alleen in je eigen browser</strong> gelezen. Het wordt nooit naar ons verstuurd en nergens bewaard. Start en
        einde van de route worden automatisch ingekort (standaard 300 meter, instelbaar), zodat je thuisadres niet op de poster staat.
      </p>
      <p>
        Bestel je, dan bewaren we alleen wat nodig is om de poster te drukken: de ingekorte en vereenvoudigde vorm van de route (zonder
        GPS-coördinaten), je cijfers (afstand, tijd, tempo, hoogtemeters, datum) en de teksten die je zelf koos.
      </p>

      <H>3. Welke gegevens en waarom</H>
      <ul className="m-0 pl-5">
        <li>
          <strong>Bestelling:</strong> naam, e-mail, factuur- en leveradres, optioneel telefoon, cadeauboodschap en je posterontwerp. Om je
          bestelling uit te voeren (uitvoering van de overeenkomst) en voor onze boekhouding (wettelijke plicht).
        </li>
        <li>
          <strong>Wachtlijst:</strong> e-mail, waar je je inschreef, wanneer, en de toestemmingstekst. Alleen met je toestemming (dubbele
          bevestiging); afmelden kan altijd via de link in elke mail.
        </li>
        <li>
          <strong>Contactformulier wedstrijden en clubs:</strong> naam, organisatie, e-mail en je bericht, om je te antwoorden.
        </li>
        <li>
          <strong>Verhaalvoorstel:</strong> klik je op &ldquo;Stel een verhaal voor&rdquo;, dan sturen we alleen je cijfers, de toon, de
          ingevulde datum en plaats en je optionele notitie naar onze AI-dienst. Nooit je route of bestand.
        </li>
        <li>
          <strong>Bezoekstatistiek:</strong> als die aanstaat, tellen we per dag hoeveel keer een pagina bekeken werd. Zonder cookies, zonder
          IP-adres en zonder bezoekers-id.
        </li>
        <li>
          <strong>Meten en adverteren (alleen met je toestemming):</strong> als je in de cookiebanner toestemming geeft, meten we via Google
          Tag Manager hoe bezoekers de site gebruiken (Google Analytics) en of onze advertenties werken (Google Ads, Meta). Daarvoor sturen we
          alleen gebeurtenissen zoals &ldquo;editor geopend&rdquo; of &ldquo;bestelling betaald&rdquo;, met het gekozen formaat, de prijs en het
          bestelnummer. <strong>Nooit</strong> je naam, e-mail, adres, telefoon, route, verhaal of cadeauboodschap. Zonder toestemming zetten
          deze diensten geen cookies. Rechtsgrond: je toestemming, die je altijd kan intrekken via &ldquo;Cookie-instellingen&rdquo; onderaan
          elke pagina. <Todo>laten nakijken of Google Ads- en Meta-conversies met deze opzet toegelaten zijn</Todo>
        </li>
      </ul>

      <H>4. Met wie we gegevens delen</H>
      <p>Alleen met dienstverleners die we nodig hebben, en alleen wat zij nodig hebben:</p>
      <ul className="m-0 pl-5">
        <li>Mollie (betalingen) – Nederland</li>
        <li>Gelato (drukken en verzenden; krijgt naam, leveradres, e-mail, eventueel telefoon en het printbestand) <Todo>vestiging en doorgifte buiten de EU nakijken</Todo></li>
        <li>Resend (verzenden van e-mails) <Todo>vestiging en doorgifte buiten de EU nakijken</Todo></li>
        <li>Supabase (database en opslag, regio EU) en Vercel (hosting) <Todo>verwerkersovereenkomsten afsluiten en regio&apos;s bevestigen</Todo></li>
        <li>Anthropic (AI-verhaalvoorstel; alleen de cijfers en je notitie) <Todo>vestiging en doorgifte buiten de EU nakijken</Todo></li>
        <li>
          Alleen met je toestemming voor cookies: Google (Google Tag Manager, Google Analytics 4 en Google Ads) en Meta (Meta-pixel), voor
          statistiek en het meten van advertenties. <Todo>vestiging, doel per dienst en doorgifte buiten de EU nakijken</Todo>
        </li>
        <li>
          De aanbieder van onze cookiebanner, die je keuze bewaart en bewijst. <Todo>naam en vestiging van de gekozen cookiebanner (Cookiebot of CookieFirst)</Todo>
        </li>
      </ul>
      <p>We verkopen je gegevens nooit en gebruiken ze niet voor reclame van anderen.</p>

      <H>5. Hoe lang we gegevens bewaren</H>
      <ul className="m-0 pl-5">
        <li>
          Bestellingen: <Todo>bewaartermijn, bv. zolang de boekhoudplicht duurt</Todo>
        </li>
        <li>Wachtlijst: tot je je afmeldt; onbevestigde inschrijvingen <Todo>termijn</Todo></li>
        <li>
          Contactaanvragen: <Todo>termijn</Todo>
        </li>
        <li>Printbestanden: <Todo>termijn na levering</Todo>. Onze drukker wist printbestanden volgens eigen zeggen binnen 14 dagen na het drukken.</li>
        <li>
          Gegevens in Google Analytics, Google Ads en Meta: <Todo>bewaartermijn per dienst (instelling in elk account)</Todo>
        </li>
        <li>
          Je cookiekeuze: <Todo>bewaartermijn van de toestemming in de cookiebanner</Todo>
        </li>
      </ul>

      <H>6. Je rechten</H>
      <p>
        Je mag je gegevens inkijken, laten verbeteren of wissen, je verzetten tegen een verwerking, je toestemming intrekken en je gegevens
        opvragen in een gangbaar formaat. Mail daarvoor naar info@taper.be. Ben je niet tevreden, dan kan je klacht indienen bij de
        Gegevensbeschermingsautoriteit (België) of de Autoriteit Persoonsgegevens (Nederland).
      </p>

      <H>7. Cookies</H>
      <p>
        Cookies voor statistiek en advertenties zetten we alleen met je toestemming. Meer uitleg in ons <Link href="/cookies">cookiebeleid</Link>.
      </p>
    </LegalPage>
  );
}

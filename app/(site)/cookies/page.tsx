import type { Metadata } from 'next';
import { H, LegalPage } from '@/components/legal/Legal';

export const metadata: Metadata = { title: 'Cookiebeleid (concept)' };

export default function CookiesPage() {
  return (
    <LegalPage title="Cookiebeleid" updated="10 december 2026">
      <p>
        Kort: <strong>als bezoeker of klant zet taper.be geen cookies</strong>. Daarom vragen we ook geen toestemming met een cookiebanner.
      </p>
      <H>Wat we wel gebruiken</H>
      <ul className="m-0 pl-5">
        <li>
          <strong>Je ontwerp in je browser:</strong> tussen de editor en het bestelformulier bewaren we je ontwerp tijdelijk in het geheugen
          van je browsertabblad (sessionStorage). Dat is geen cookie, wordt niet naar ons verstuurd tot je bestelt, en verdwijnt als je het
          tabblad sluit.
        </li>
        <li>
          <strong>Inloggen in het beheer:</strong> alleen de beheerder van Taper krijgt bij het inloggen een noodzakelijke sessiecookie.
        </li>
        <li>
          <strong>Bezoekstatistiek:</strong> zonder cookies; we tellen alleen per dag hoeveel keer een pagina bekeken werd. Staat &ldquo;Do Not
          Track&rdquo; of &ldquo;Global Privacy Control&rdquo; aan in je browser, dan tellen we je bezoek niet.
        </li>
      </ul>
      <H>Betalen</H>
      <p>Op de betaalpagina van Mollie gelden de cookies en het privacybeleid van Mollie.</p>
    </LegalPage>
  );
}

import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/page-meta';
import { isEtalage } from '@/lib/site-mode';
import { H, LegalPage, Todo } from '@/components/legal/Legal';
import { trackingDisclosed } from '@/lib/tracking/disclosure';

export const metadata: Metadata = pageMetadata('/cookies');

/**
 * Cookies as set in the code (checked on 21 December 2026):
 * - taper_bestelling_<number> and taper_cadeaubon_<id>: proxy.ts, 30 days (ORDER_COOKIE_MAX_AGE in lib/orders/access.ts);
 * - sb-<project>-auth-token: Supabase login of /beheer (lib/integrations/auth/live.ts, proxy.ts). The name and the 400-day
 *   default come from @supabase/supabase-js (default storage key) and @supabase/ssr (DEFAULT_COOKIE_OPTIONS);
 * - no cookies for a cart, preferences or our own statistics.
 * Google, Meta, the cookie banner and the cookie choice are only described while tracking is on (lib/tracking/disclosure.ts).
 */
export default function CookiesPage() {
  const tracking = trackingDisclosed();
  return (
    <LegalPage title="Cookiebeleid" updated="21 december 2026">
      {tracking ? (
      <p>
        Kort: <strong>zonder je toestemming zet taper.be alleen cookies die nodig zijn om de site te laten werken</strong>. Cookies voor
        statistiek en advertenties komen er pas als je daar in de cookiebanner &ldquo;ja&rdquo; op zegt. Weigeren is even makkelijk als
        aanvaarden, en je kan je keuze altijd aanpassen via &ldquo;Cookie-instellingen&rdquo; onderaan elke pagina.
      </p>
      ) : (
        <p data-testid="alleen-noodzakelijk">
          Kort: <strong>taper.be zet alleen cookies die nodig zijn om de site te laten werken</strong>. Geen cookies voor statistiek of
          advertenties, en we laden geen diensten van Google of Meta. Daarom vragen we ook niets in een cookiebanner.
        </p>
      )}

      <H>Altijd (noodzakelijk, zonder toestemming)</H>
      <ul className="m-0 pl-5">
        <li>
          <strong>Je bestelling bekijken:</strong> open je de pagina van je bestelling (na het betalen of via de link in onze mail), dan
          bewaren we de toegangscode in een cookie die alleen naar die ene pagina gaat (<code>taper_bestelling_…</code>, 30 dagen). Zo staat
          de code niet in de adresbalk of je browsergeschiedenis.
        </li>
        {!isEtalage() && (
          <li>
            <strong>Je cadeaubon bekijken:</strong> koop je een cadeaubon, dan werkt de pagina van die aankoop op dezelfde manier (<code>taper_cadeaubon_…</code>,
            30 dagen).
          </li>
        )}
        {tracking && (
          <li>
          <strong>Je keuze in de cookiebanner:</strong> de cookiebanner bewaart of je toestemming gaf, zodat we het je niet bij elke pagina
          opnieuw vragen. <Todo>naam en bewaartermijn van de cookie van de gekozen cookiebanner</Todo>
          </li>
        )}
        <li>
          <strong>Je ontwerp in je browser:</strong> tussen de editor en het bestelformulier bewaren we je ontwerp (en een toegepaste
          kortingscode{!isEtalage() && ' of cadeaubon'}) tijdelijk in het geheugen van je browsertabblad (sessionStorage). Dat is geen cookie, wordt niet naar ons verstuurd tot je bestelt, en verdwijnt als je het
          tabblad sluit.
        </li>
        <li>
          <strong>Inloggen in het beheer:</strong> alleen de beheerder van Taper krijgt bij het inloggen een noodzakelijke sessiecookie van
          Supabase (<code>sb-…-auth-token</code>, tot 400 dagen, de standaard van Supabase). Bezoekers en klanten krijgen die nooit.
        </li>
        <li>
          <strong>Eigen bezoekstatistiek:</strong> zonder cookies; we tellen alleen per dag hoeveel keer een pagina bekeken werd. Staat
          &ldquo;Do Not Track&rdquo; of &ldquo;Global Privacy Control&rdquo; aan in je browser, dan tellen we je bezoek niet.
        </li>
      </ul>

      {tracking && (
        <>
      <H>Alleen met je toestemming</H>
      <p>
        We gebruiken Google Tag Manager om de onderstaande diensten te laden. Zolang je geen toestemming gaf, staan de Google-diensten in
        de &ldquo;toestemmingsmodus&rdquo; op <em>geweigerd</em> en zetten ze geen cookies, en wordt de Meta-pixel niet geladen. We sturen
        hen nooit je naam, e-mail, adres, telefoon, route, verhaal of cadeauboodschap.
      </p>
      <ul className="m-0 pl-5">
        <li>
          <strong>Google Tag Manager</strong> (Google): laadt de andere diensten volgens je keuze. Zet zelf geen cookies.{' '}
          <Todo>vestiging en doorgifte buiten de EU nakijken</Todo>
        </li>
        <li>
          <strong>Google Analytics 4</strong> (Google), statistiek: hoe bezoekers de site gebruiken. <Todo>namen van de cookies en bewaartermijn</Todo>
        </li>
        <li>
          <strong>Google Ads</strong> (Google), advertenties: meten of een advertentie tot een bestelling leidde en remarketing.{' '}
          <Todo>namen van de cookies en bewaartermijn</Todo>
        </li>
        <li>
          <strong>Meta-pixel</strong> (Meta, Facebook en Instagram), advertenties: meten en remarketing.{' '}
          <Todo>namen van de cookies en bewaartermijn</Todo>
        </li>
        <li>
          <strong>Cookiebanner</strong>: vraagt en bewaart je toestemming. <Todo>naam en vestiging van de gekozen aanbieder (Cookiebot of CookieFirst)</Todo>
        </li>
      </ul>
      <p>
        <Todo>volledige cookielijst uit de scan van de cookiebanner overnemen zodra die ingesteld is</Todo>
      </p>
        </>
      )}

      <H>Betalen</H>
      <p>Op de betaalpagina van Mollie gelden de cookies en het privacybeleid van Mollie.</p>
    </LegalPage>
  );
}

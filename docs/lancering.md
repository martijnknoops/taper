# Lanceringschecklist (fase 8)

Stand van zaken op 12 december 2026, na fase 1 tot en met 7, fase 9 en fase 10. Elke stap hieronder vraagt toestemming of handelingen van
Martijn (sleutels, geld, de buitenwereld). Claude Code leest of wijzigt `.env.local` en de Vercel-instellingen niet.

Legende: ✅ klaar · 🟡 voorbereid in de code, wacht op Martijn · ⛔ nog te doen

## Etalage op taper.be (fase 10)

Wil je taper.be al publiek tonen vóór de winkel klaar is, dan kan dat **zonder enige sleutel** in de etalagemodus.
Bezoekers zien alle pagina's en kunnen de editor gebruiken (alles in hun browser). Er wordt niets verkocht, niets
opgeslagen en niets verstuurd, en zoekmachines nemen de site niet op.

**Omgevingsvariabelen in Vercel** (Project → Settings → Environment Variables, voor Production):

```
SITE_MODE=etalage
SHOP_MODE=test
NEXT_PUBLIC_SITE_URL=https://taper.be
```

**Alle andere variabelen blijven leeg.** `npm run build` slaagt met alleen deze drie (gecontroleerd op 12 december 2026,
ook met een datamap zonder schrijfrechten).

| Punt | Status | Toelichting |
|---|---|---|
| Vercel-project (Hobby) koppelen aan GitHub | ⛔ | Doe je zelf; Claude Code heeft geen toegang tot Vercel. |
| De drie variabelen hierboven zetten en deployen | ⛔ | Een wijziging van een variabele vraagt een nieuwe deploy. |
| Domein `taper.be` koppelen | ⛔ | Kost geld (registratie); doe je zelf. |
| Controle na de deploy | ⛔ | Open `https://taper.be/robots.txt` (moet `Allow: /` tonen), `https://taper.be/sitemap.xml` (404), `https://taper.be/beheer` (404). In de browser (ontwikkelaarstools → Netwerk) heeft elke respons `X-Robots-Tag: noindex, nofollow`. |

Wat de etalage doet:
- Testbanner "Testversie: er wordt nog niets verkocht" op elke pagina.
- Editor werkt volledig; het verhaal komt uit het sjabloon (geen AI, geen serveraanroep). De knop toont
  "Bestellen kan binnenkort".
- Het contactformulier is vervangen door "Contact opnemen kan binnenkort." (geen e-mailadres, tot je er een bevestigt).
  De wachtlijst bestaat sinds fase 11 niet meer: `/wachtlijst` stuurt door naar de startpagina.
- Meerdere routes werken in de editor; zolang de meerprijs `TODO` is, staat er "Prijs volgt" zonder bestelknop. Zone 3
  is geparkeerd (fase 11b) en nergens zichtbaar.
- `/bestellen`, `/bestelling/...`, `/beheer`, `/dev` en alle `/api`-routes (ook de webhooks) geven 404,
  en elke server-actie wordt geweigerd, ook bij een rechtstreeks verzoek.
- De database wordt nooit geopend en er wordt niets op schijf geschreven. Analytics en Google Tag Manager blijven uit,
  wat `ANALYTICS_MODE` en `TRACKING_MODE` ook zeggen.

**Later naar de echte winkel:** zet `SITE_MODE=winkel` (of laat het leeg) en volg de stappen hieronder (Supabase, Mollie,
...). Zoekmachines laten de site pas toe als `SHOP_MODE=live` met echte betalingen.

## 0. Vooraf (Martijn)

| Punt | Status | Toelichting |
|---|---|---|
| Domein `taper.be` (en `taper.eu`) registreren | ⛔ | Kost geld; doe je zelf. |
| Merkcheck BOIP/TMview op "Taper" | ⛔ | Briefing punt 2: vóór je geld uitgeeft aan drukwerk. |
| Juridische teksten laten nakijken | 🟡 | `/voorwaarden`, `/privacy`, `/cookies`, `/verzending-en-retour` zijn concepten met `TODO`'s. Claude is geen jurist. |
| Bedrijfsgegevens invullen | 🟡 | Naam, adres, ondernemingsnummer, btw-status (`components/legal/Legal.tsx`). Btw-status bepaalt ook of "incl. btw" klopt. |
| Open prijsvragen | 🟡 | Verzending Nederland (nu € 0, TODO), cadeauverpakking, digitale versie (`lib/pricing.ts`). |
| Tekst en foto "Over Taper" | 🟡 | Nu voorbeeldtekst. |
| Levertermijn | ⛔ | Na keuze/test van Gelato; staat als TODO in voorwaarden en FAQ. |

## 1. Supabase

| Punt | Status | Toelichting |
|---|---|---|
| Project in regio EU | ⛔ | |
| `DATABASE_URL` (transaction pooler), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | ⛔ | Zelf in `.env.local` en Vercel zetten. |
| Migraties op de echte database | 🟡 | `npm run db:migrate:remote` (vraagt bevestiging). Alleen met toestemming. Fase 9 voegde migratie `0001_fase9_instellingen` toe (tabellen `settings`, `settings_events`, kolom `orders.purchase_tracked_at`). |
| Privé bucket `printbestanden` | ⛔ | Naam instelbaar via `SUPABASE_STORAGE_BUCKET`. |
| Beheerdersaccount aanmaken in Supabase Auth + `ADMIN_EMAILS` | ⛔ | Magic links werken alleen voor bestaande accounts. Redirect-URL `https://<domein>/beheer/auth/callback` toelaten. |
| `APP_SECRET` (min. 32 willekeurige tekens) | ⛔ | Voor ondertekende links en anonieme tellers. |

## 2. Vercel

| Punt | Status | Toelichting |
|---|---|---|
| Project koppelen aan GitHub, eerste deploy met `SHOP_MODE=test` | ⛔ | `npm run build` slaagt lokaal. |
| Na elke wijziging van een `*_MODE` opnieuw deployen | 🟡 | Statische pagina's (zoals de testbanner) worden bij de build bepaald. |
| `NEXT_PUBLIC_SITE_URL` op het Vercel-domein zetten | ⛔ | Bepaalt links in mails, webhooks en sitemap. |

## 3. Resend

| Punt | Status | Toelichting |
|---|---|---|
| Domein `taper.be` verifiëren (SPF, DKIM) | ⛔ | |
| `RESEND_API_KEY`, `EMAIL_MODE=live`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_NOTIFY_EMAIL` | ⛔ | |
| Testmails naar je eigen adres | 🟡 | Alle mails bestaan en zijn getest in nepmodus (voorbeeld in beheer → Uitgaande mails). |

## 4. Mollie (testmodus)

| Punt | Status | Toelichting |
|---|---|---|
| Testsleutel `test_...` + `PAYMENTS_MODE=test` | ⛔ | Een sleutel die niet bij de modus past, valt terug op nepbetalingen. |
| Webhook publiek bereikbaar: testen op de Vercel-preview | ⛔ | `https://<domein>/api/webhooks/mollie`. |
| Alle testmethoden doorlopen, ook mislukt, verlopen, geannuleerd | 🟡 | Stroom volledig getest met de nep-betaalpagina. |

## 5. Gelato

| Punt | Status | Toelichting |
|---|---|---|
| `GELATO_API_KEY`, `PRINT_MODE=draft` | ⛔ | Met `draft` kunnen alleen conceptorders gemaakt worden. |
| Product-UID's invullen in `lib/integrations/print/products.ts` | ⛔ | Nu allemaal `TODO`; zonder UID verstuurt de koppeling niets. |
| Veldnamen van de API controleren | ⛔ | De API-referentie was vanuit de container niet leesbaar; zie `TODO(fase 8)` in `gelato-body.ts`. |
| Eén conceptorder maken en bekijken in het Gelato-dashboard | ⛔ | Controleer ook of het PDF zonder waarschuwing aanvaard wordt (PDF/X-4, zie beslissingen). |
| Webhook instellen met header `X-Taper-Token` = `GELATO_WEBHOOK_SECRET` | ⛔ | URL `https://<domein>/api/webhooks/gelato`. |
| Eén echte testprint naar jezelf met `PRINT_MODE=live` | ⛔ | Kost geld. Bevestigen gebeurt via de knop in het beheer (dubbele bevestiging). |

## 6. Claude API

| Punt | Status | Toelichting |
|---|---|---|
| `ANTHROPIC_API_KEY`, `AI_MODEL` (voorstel: `claude-opus-5-5`), `AI_MODE=live` | ⛔ | Betaalde API. |
| Verhalen testen | 🟡 | Elk getal wordt gecontroleerd; bij twijfel het sjabloon. Limiet per bezoeker: `AI_MAX_REQUESTS_PER_HOUR`. |

## 7. Domein

| Punt | Status | Toelichting |
|---|---|---|
| `taper.be` aan Vercel koppelen, https | ⛔ | Daarna `NEXT_PUBLIC_SITE_URL` en de webhook-URL's bij Mollie en Gelato aanpassen. |

## 8. Live

| Punt | Status | Toelichting |
|---|---|---|
| Mollie-bedrijfsverificatie afgerond, live sleutel, `PAYMENTS_MODE=live` | ⛔ | |
| `SHOP_MODE=live` | ⛔ | Zet de testbanner uit en laat zoekmachines toe (geen `noindex` meer, sitemap aan). Werkt alleen als betalingen live zijn én `SITE_MODE=winkel`. |
| `ANALYTICS_MODE=live` (optioneel) | ⛔ | Eigen telling zonder cookies. |
| Eén echte bestelling van begin tot eind | ⛔ | |

## 9. Tracking en cookiebanner (fase 9, doe je zelf)

| Punt | Status | Toelichting |
|---|---|---|
| Cookiebanner (CMP) kiezen en account aanmaken: Cookiebot of CookieFirst | ⛔ | Banner in het Nederlands (later ook Frans), met "Alles weigeren" naast "Alles aanvaarden" op de eerste laag. |
| GTM-container aanmaken | ⛔ | Consent-instellingen aanzetten. |
| In GTM: CMP-template, GA4, Google Ads-conversie en Meta-pixel, telkens met toestemmingsvoorwaarden | ⛔ | De site levert de events `view_item`, `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase` (GA4-e-commerce), `sign_up` en `generate_lead`. De Meta-pixel heeft geen consent mode: laat hem alleen vuren met toestemming voor marketing. |
| Paginaweergaven bij navigatie binnen de site | ⛔ | De site wisselt van pagina zonder volledige herlading: gebruik in GTM ook de trigger "Geschiedeniswijziging" (of de standaardmeting van GA4). |
| Testen met Tag Assistant | ⛔ | Controleer: vóór toestemming staan de vier signalen op "denied", na "Alles aanvaarden" op "granted". |
| `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_CMP`, `TRACKING_MODE=live` in Vercel | ⛔ | Daarna opnieuw deployen (`NEXT_PUBLIC_`-variabelen worden bij de build ingelezen). |
| Cookiebeleid en privacybeleid laten nakijken | 🟡 | Concepten bijgewerkt met GTM, GA4, Google Ads, Meta-pixel en de CMP; bewaartermijnen en vestigingen zijn `TODO`. |

## Wat al klaar en getest is (fase 1–7 en 9)

- Website en contactformulier (de wachtlijst is in fase 11 verwijderd).
- Meerdere routes op één poster en staand/liggend (fase 11); meerprijs nog `TODO`. Zone 3 is gebouwd maar geparkeerd
  (fase 11b, `lib/features.ts`).
- Editor met GPX/FIT in de browser, privacyzone, AI-verhaal met cijfercontrole.
- Bestellen, betalen (nep-Mollie), alle klantmails en interne mails.
- Beheer met login, bestellingen, tijdlijn, acties, exports.
- Vector-printbestand en Gelato-dry-run; niets naar de drukker zonder betaling.
- Juridische concepten, foutpagina's, sitemap, robots, Open Graph-afbeelding, analytics zonder cookies (uit).
- Beheer → Instellingen: bestelstop en melding op de site, met logboek (fase 9).
- Prijswijzigingen via een agent volgens `docs/prijzen-aanpassen.md`, bewaakt door `tests/pricing-limits.test.ts` (fase 9).
- Google Tag Manager met Consent Mode v2 (standaard uit), dataLayer-events zonder persoonsgegevens, `purchase` max. één keer (fase 9).
- Etalagemodus (`SITE_MODE=etalage`) om de site zonder sleutels publiek te zetten, met `noindex` overal (fase 10).

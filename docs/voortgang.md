# Voortgang

## Fase 1: Fundament – klaar (10 december 2026)

**Klaar**
- Next.js 16 (App Router, TypeScript strict), Tailwind 4, ESLint, Prettier.
- Huisstijl als Tailwind-tokens (geel `#ffd400`, inkt `#16213a`, Montserrat voor titels, Inter voor tekst), logo uit `docs/logo/`, favicon en Apple-icoon.
- `lib/env.ts`: alle omgevingsvariabelen gevalideerd met Zod; zonder sleutel altijd `mock`; sleutelwaarden worden nooit gelogd.
- Integratielaag `lib/integrations/{payments,email,print,storage,ai,auth}` met telkens `index.ts`, `mock.ts`, `live.ts`.
- Datamodel met Drizzle + eerste migratie; lokaal op PGlite in `.data/pglite` (wordt bij de start automatisch bijgewerkt).
- Statusregels voor bestellingen in één functie (`lib/orders/status.ts`).
- `npm run dev`, `npm test`, `npm run test:e2e`, `npm run db:migrate:local`, `npm run db:seed` (13 testbestellingen, één per status).
- Testbanner zolang `SHOP_MODE` niet `live` is. README in het Nederlands.

**Getest**
- Vitest: 22 tests (omgevingsvariabelen en terugval naar mock, statusovergangen, prijzen, bestelnummers, seed).
- Playwright (desktop + mobiel): site start zonder sleutels, testbanner zichtbaar.

**Open**
- Verzendprijs Nederland (nu € 0 als TODO), prijs cadeauverpakking en digitale versie (zie `docs/beslissingen.md`).

## Fase 2: Website en wachtlijst – klaar (10 december 2026)

**Klaar**
- Pagina's home, Maak je poster (editor volgt in fase 3), Zone 2, Cadeau, Wedstrijden, Over Taper en Vragen, met de teksten uit de testpagina.
- Voorbeeldposters op home en Zone 2 komen al uit de nieuwe SVG-posterweergave (dezelfde code als het latere printbestand).
- Wachtlijst met dubbele opt-in: inschrijven → bevestigingsmail met link en afmeldlink → pas bevestigd na een klik. Bewaard: e-mail, bron, tijdstip, toestemmingstekst.
- Contactformulier voor wedstrijden en clubs: opgeslagen + interne mail naar `ADMIN_NOTIFY_EMAIL`, nooit een automatisch antwoord.
- Mail-service met logging in `email_log` en idempotentie per sleutel; in nepmodus in `.data/outbox/` met voorbeeldweergave.
- Responsief, toetsenbord (skiplink, zichtbare focus), `prefers-reduced-motion`, geen reviews of aantallen.

**Getest**
- Vitest: 26 tests (o.a. dubbele opt-in, geen tweede mail binnen 10 minuten, afmelden, contact alleen intern).
- Playwright op desktop en mobiel: alle 7 pagina's laden zonder fouten en zonder horizontaal scrollen; wachtlijst van inschrijven tot bevestigen via de link uit de outbox; contactformulier; toetsenbordnavigatie; geen verzonnen claims.

**Open**
- Cadeaubon en "sporter levert route via link" zijn als "binnenkort" vermeld (zie beslissingen).
- De tekst op "Over Taper" is nog de voorbeeldtekst; Martijn vult zijn eigen verhaal en foto aan.

## Fase 3: Poster-editor en AI-verhaal – klaar (10 december 2026)

**Klaar**
- Editor (`/maak`) als React-componenten met de vijf stijlen en alle opties uit de testpagina: stijl, lettertype, routekleur (tempo/hoogte/effen), lijndikte, kaartachtergrond, titelpositie, markeringen, kilometermarkers, hoogteprofiel, cijfers aan/uit, titel, datum en plaats, naam, boodschap, formaat, lijst, papier en live prijs.
- Eén SVG-posterweergave voor scherm en (in fase 6) print.
- GPX en FIT worden alleen in de browser gelezen. Privacyzone instelbaar (standaard 300 m), route vereenvoudigd tot max. 1500 punten, zonder GPS-coördinaten.
- AI-verhaal: `/api/verhaal` krijgt alleen berekende feiten (plus de plaats en een optionele notitie van de klant), controleert elk getal en valt bij twijfel terug op het sjabloonverhaal. Maximum aantal aanvragen per bezoeker per uur. De klant kan de tekst altijd aanpassen.
- Prijzen in één bestand, `lib/pricing.ts`, in eurocent.

**Getest**
- Vitest: 51 tests, o.a. zelfgemaakte GPX- en FIT-bestanden (10 km in 50:00, zonder tijden, te kort), inkorten en vereenvoudigen, verhaalcontrole met een fout getal, uitgeschreven getallen, AI-fout en AI-goed, posterweergave voor alle stijlen en formaten, HTML-ontsnapping.
- Playwright: GPX- en FIT-upload tonen de juiste afstand en tijd; **geen enkele netwerkaanvraag bevat het ruwe bestand** (geen `<trkpt`, geen breedtegraden, geen FIT-bytes); het verhaalverzoek bevat alleen `facts`, `tone`, `place` en `note`; foutmeldingen; opties en prijs.

**Open**
- Het AI-verhaal is alleen in nepmodus getest (sjabloon). De echte Claude-aanroep test je in fase 8 met de sleutel.

## Fase 4: Bestellen, betalen en klantmails – klaar (10 december 2026)

**Klaar**
- Bestelstroom: editor → overzicht → gegevens (naam, e-mail, optioneel telefoon, adres België/Nederland) → optioneel cadeau (ander leveradres, boodschap; cadeauverpakking zichtbaar maar "prijs volgt") → betalen → bedankpagina.
- Bestelnummers `TP-2026-00001`, prijs altijd op de server berekend uit `lib/pricing.ts`.
- Mollie: per poging één payment met bedrag (string, 2 decimalen), beschrijving, redirectUrl, webhookUrl en `metadata.orderId`; Mollie-id bewaard; geen eigen lijst van betaalmethoden. Webhook haalt de payment zelf op en controleert bedrag, valuta en `metadata.orderId`. Idempotent.
- Bedankpagina toont de status uit de database (ververst zichzelf zolang de betaling nog niet bevestigd is). "Opnieuw betalen" maakt een nieuwe payment voor dezelfde bestelling.
- Nep-betaalpagina `/dev/betaling` (alleen in nepmodus) met betaald, mislukt, verlopen, geannuleerd en "terug zonder te kiezen".
- Mails (React Email, Nederlands, huisstijl, telkens ook platte tekst): bestelbevestiging (pas na betaald), betaling mislukt/verlopen met link, verzonden met track-en-trace (wordt gebruikt vanaf fase 5/6), wachtlijst, intern bij nieuwe betaalde bestelling en bij een fout bij de drukker. Alles gelogd in `email_log`, idempotent per bestelling en type.

**Getest**
- Vitest: 63 tests, o.a. prijs op de server, weigeren van de voorbeeldrit, postcodes BE/NL, Mollie-parameters, dubbele webhook → één mail, afwijkend bedrag of andere `metadata.orderId` → nooit betaald, onbekend id, mislukt → opnieuw betalen → betaald, oude webhook draait niets terug, verlopen.
- Playwright (desktop + mobiel): volledige stroom met de nep-betaalpagina voor betaald (met cadeau), mislukt + opnieuw betalen, verlopen + link uit de mail, geannuleerd, terugkeren zonder betaling (blijft "wachten"), dubbele webhooks (één mail), onbekend id (200), bestelpagina zonder geldige code (404), formulierfouten.

**Open**
- Verzendprijs Nederland en prijs cadeauverpakking (TODO in `lib/pricing.ts`).
- De echte Mollie-koppeling test je in fase 8 op een Vercel-preview (de webhook moet publiek bereikbaar zijn).

## Fase 5: Beheeromgeving – klaar (10 december 2026)

**Klaar**
- Login via Supabase Auth (magic link) voor adressen in `ADMIN_EMAILS`; lokaal zonder sleutels een dev-login. Elke beheerpagina, actie en export controleert de toegang op de server.
- **Bestellingen:** lijst met zoeken (nummer, naam, e-mail), filters op status en datum, aantallen per status, CSV-export.
- **Bestelling-detail:** klant, factuur- en leveradres, cadeau-info, posterweergave, prijsopbouw, Mollie-betalingen met link naar het Mollie-dashboard (terugbetalen), tijdlijn met statussen, mails en acties (wie, wat, wanneer), interne notities.
- **Acties:** status manueel aanpassen met verplichte reden (alleen toegestane overgangen, nooit "betaald"), annuleren (reden + bevestiging), mail opnieuw versturen, track-en-trace-link. Printbestand en drukker-acties volgen in fase 6.
- **Uitgaande mails** met voorbeeldweergave (HTML + platte tekst), **wachtlijst** en **contactaanvragen** met CSV-export, **systeem** met de effectieve modi (zonder sleutelwaarden).

**Getest**
- Vitest: 65 tests (o.a. CSV met bescherming tegen formules).
- Playwright: zonder login is geen enkele beheerpagina bereikbaar (doorverwijzing naar login), exports geven 401, een vervalste sessiecookie werkt niet. Met dev-login: lijst, aantallen, zoeken en filters, CSV, notitie, statuswijziging met reden + verzonden-mail met track-en-trace, "betaald" staat niet in de keuzelijst, annuleren met bevestiging, mail opnieuw versturen, mailvoorbeelden, wachtlijst en contact met export, systeem, uitloggen. De tests die seed-data wijzigen, draaien alleen op desktop.

**Open**
- Supabase-login (magic link) werkt pas met de sleutels in fase 8. Martijn maakt dan zijn beheerdersaccount in Supabase aan.

## Fase 6: Printbestand en Gelato-koppeling – klaar (10 december 2026)

**Klaar**
- Printbestand: vector-PDF uit dezelfde SVG als het voorbeeld, exact formaat + 4 mm afloop (instelbaar), lettertypes ingesloten, geen rasterbeelden. Privé opgeslagen (lokaal `.data/files/`, live Supabase Storage) met een ondertekende link van 14 dagen. Voorbeeld maken: `npm run print:voorbeeld`.
- Gelato-koppeling achter de `PrintProvider`-interface: offerte, conceptorder (`orderType: "draft"`), bevestigen (`PATCH` naar `orderType: "order"`, alleen via de beheerknop en alleen met `PRINT_MODE=live`), status ophalen. `orderReferenceId` = ons bestelnummer.
- `lib/integrations/print/products.ts` met een sleutel per combinatie; alle waarden `TODO`.
- Elke aanroep in `print_jobs` (verzoek en antwoord, zonder sleutel). Fout of time-out → `drukker_onzeker` + interne mail, nooit automatisch opnieuw.
- Gelato-webhook met token, die alleen als signaal dient; "Status ophalen"-knop in het beheer.
- Na betaling automatisch: printbestand → offerte → conceptorder (dry-run in nepmodus). Beheer: printbestand (opnieuw) maken en downloaden, conceptorder aanmaken, bevestigen (dubbele bevestiging), status ophalen, en in nepmodus een drukker-melding simuleren.
- Bevinding over CMYK/PDF/X: zie `docs/beslissingen.md` (geen CMYK nodig, sRGB aanbevolen voor posters, 4 mm afloop).

**Getest**
- Vitest: 76 tests, o.a. PDF op exact formaat (30 × 40 en 50 × 70 + afloop), ingesloten lettertypes en geen rasterbeelden; **een niet-betaalde bestelling kan geen enkele drukker-functie aanroepen** (ook niet met een betaald-status zonder echte Mollie-betaling); de dry-run bevat een volledig Gelato-verzoek; bevestigen kan niet in nepmodus; de echte client verstuurt niets zolang een product-UID `TODO` is; een time-out is "onzeker" en wordt niet herhaald; onzekere fout → `drukker_onzeker` + interne mail; gesimuleerde verzending → één verzonden-mail.
- Playwright: bestellen → betalen → automatisch concept in het beheer, verzoek zichtbaar, PDF downloaden, bevestigknop uitgeschakeld, gesimuleerde verzending met track-en-trace-mail; PDF-download zonder login (401), bestandslink zonder geldige handtekening (403), Gelato-webhook met onbekende order (200).

**Open (fase 8)**
- Product-UID's opzoeken in de Gelato-catalogus; veldnamen van de API controleren met een echte conceptorder; nagaan of Gelato het PDF zonder PDF/X-4-profiel aanvaardt.
- Gelato-webhook instellen in het dashboard met header `X-Taper-Token` = `GELATO_WEBHOOK_SECRET`.

## Fase 7: Juridische pagina's en lanceringsvoorbereiding – klaar (10 december 2026)

**Klaar**
- Concepten (duidelijk gemarkeerd) van algemene voorwaarden, privacybeleid, cookiebeleid en verzending en retour, volgens de briefing: gepersonaliseerd product zonder herroepingsrecht, gratis nieuwe poster bij printfout of beschadiging, route-bestanden worden niet verstuurd of bewaard. Bedrijfsgegevens en termijnen zijn `TODO`.
- Analytics zonder cookies (eigen telling, geen externe dienst), uit tot `ANALYTICS_MODE=live`; overzicht in beheer → Systeem.
- Foutpagina's 404 (in huisstijl) en 500, sitemap, robots (testversie niet indexeren), Open Graph-afbeelding.
- `docs/lancering.md`: checklist voor fase 8 met de status per punt.
- Productiebuild (`npm run build`) slaagt.

**Getest**
- Vitest: 78 tests (o.a. analytics telt alleen publieke pagina's en staat standaard uit).
- Playwright: 101 tests groen (15 bewust overgeslagen op mobiel), o.a. concept-markering op elke juridische pagina, geen herroepingsrecht + gratis nieuwe poster + TODO-bedrijfsgegevens, **geen cookies voor bezoekers**, 404-pagina, sitemap, robots, Open Graph-afbeelding, analytics-teller zonder cookie.

**Open**
- Juridische teksten laten nakijken; `TODO`'s invullen. Alle stappen van fase 8 staan in `docs/lancering.md`.

## Fase 9: Instellingen in het beheer, prijzen via agents, tracking – klaar (12 december 2026)

Opdracht: `docs/opdrachten/fase-9-instellingen-en-tracking.md`.

**Klaar: deel A (instellingen en prijzen)**
- **Beheer → Instellingen** (`/beheer/instellingen`) met alleen twee schakelaars:
  - **Bestelstop** aan/uit met een tekst voor bezoekers. Ontwerpen blijft werken; bestellen en (opnieuw) betalen niet, ook
    niet met een rechtstreeks verzoek naar de server. Lopende betalingen en webhooks werken gewoon door.
  - **Melding op de site** aan/uit, max. 200 tekens, optionele link (alleen `https://` of intern), onder de testbanner op
    alle publieke pagina's.
- Alleen voor beheerders (controle op de server bij elke actie), validatie met Zod, elke wijziging in de nieuwe tabel
  `settings_events` en zichtbaar op de pagina (wie, wat, oud, nieuw, wanneer). Een wijziging is meteen zichtbaar op de site.
- Niet via deze pagina: bedragen, `*_MODE`-schakelaars, sleutels, de GTM-ID en scripts.
- **Prijzen via een agent:** `docs/prijzen-aanpassen.md` (eigen branch `prijzen/<datum>`, alleen `lib/pricing.ts` en de
  opgesomde teksten en tests, tabel oud/nieuw, `npm test` + bestelstroom-test, commit "Prijzen: ...", Martijn pusht).
- `tests/pricing-limits.test.ts` bewaakt de grenzen; een tikfout zoals € 4,90 in plaats van € 49 doet de test falen
  (gecontroleerd). De open prijzen (verzending Nederland, cadeauverpakking, digitale versie) blijven `TODO`.

**Klaar: deel B (tracking met Google Tag Manager en toestemming)**
- GTM laadt alleen met `TRACKING_MODE=live` én een geldige `NEXT_PUBLIC_GTM_ID`, standaard uit, en nooit op `/beheer`,
  `/dev` of de API.
- Consent Mode v2: in een script vóór GTM staan `ad_storage`, `ad_user_data`, `ad_personalization` en `analytics_storage`
  op `denied`, `security_storage` op `granted`, `wait_for_update` 500 ms.
- De cookiebanner, GA4, Google Ads en de Meta-pixel stel je in GTM in (niet in de code). Footerlink
  "Cookie-instellingen" opent de banner opnieuw (`Cookiebot.renew()` of `CookieFirst.openPanel()`, volgens
  `NEXT_PUBLIC_CMP`); zonder CMP is de link er niet.
- dataLayer-events in GA4-e-commerceformaat: `view_item`, `begin_checkout`, `add_shipping_info`, `add_payment_info`,
  `purchase` (alleen als de database "betaald" zegt, max. één keer per bestelling, ook na herladen), `sign_up`,
  `generate_lead`. Nooit e-mail, naam, adres, telefoon, route, verhaal, boodschap of bestelcode.
- De geheime code van de bestelpagina staat niet meer in de adresbalk: hij gaat naar een cookie voor alleen die pagina,
  zodat Google en Meta hem nooit via de paginalink zien. Links in mails blijven werken.
- Concepten van cookiebeleid en privacybeleid bijgewerkt (GTM, GA4, Google Ads, Meta-pixel, CMP; termijnen `TODO`).
- `.env.example`: `TRACKING_MODE`, `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_CMP`. Beheer → Systeem toont de trackingmodus.
- Nieuwe databasemigratie `0001_fase9_instellingen` (lokaal automatisch; op Supabase pas met jouw toestemming).

**Getest**
- Vitest: 117 tests (was 78), o.a. validatie van de instellingen (link `javascript:`, `http:`, `//`, te lange tekst),
  logging oud/nieuw, bestelstop weigert nieuwe bestellingen en betalingen maar niet de webhook van een lopende betaling,
  prijsgrenzen, bestelling van vóór een prijswijziging blijft betaald met het oude bedrag, dataLayer-bedragen in euro,
  geen persoonsgegevens (bestelling vol gevoelige velden), `purchase` precies één keer (ook gelijktijdig), niet bij
  wachtend/mislukt/verlopen, tracking-variabelen en GTM-ID-controle.
- Playwright: 119 tests groen (19 bewust overgeslagen op mobiel), op twee servers (tracking uit en aan), o.a.:
  - bestelstop blokkeert bestellen (ook een herhaald rechtstreeks POST-verzoek) en toont de tekst; melding verschijnt onder
    de testbanner en verdwijnt; zonder login geen toegang (ook niet met een nagemaakt opslagverzoek);
  - zonder GTM-ID / met `TRACKING_MODE=off`: geen enkele aanvraag naar googletagmanager.com;
  - met test-ID (aanvragen naar Google onderschept): consent-standaard vóór GTM, vier signalen `denied`; geen GTM op
    `/beheer` en `/dev`; `purchase` precies één keer na een betaalde nepbetaling, ook na herladen en via de maillink; geen
    `purchase` bij mislukt, verlopen of wachtend; volledige trechter in de juiste volgorde; footerlink alleen met CMP.

**Open (voor jou)**
- CMP kiezen en instellen, GTM-container met CMP-template, GA4, Google Ads-conversie en Meta-pixel (met
  toestemmingsvoorwaarden), testen met Tag Assistant, en de drie variabelen in Vercel zetten. Zie `docs/lancering.md`, punt 9.
- Cookie- en privacybeleid laten nakijken; bewaartermijnen en vestigingen invullen.
- Migratie `0001` op Supabase uitvoeren (`npm run db:migrate:remote`), samen met de rest van fase 8.

## Fase 10: Etalagemodus – klaar (12 december 2026)

Opdracht: `docs/opdrachten/fase-10-etalage.md`.

**Klaar**
- Nieuwe schakelaar `SITE_MODE`: `winkel` (standaard, alles zoals voorheen) of `etalage`. Gecontroleerd in `lib/env.ts`,
  zichtbaar in beheer → Systeem, in `.env.example`. Een onbekende waarde laat de site niet starten.
- **In de etalage:**
  - alle publieke pagina's werken, met de testbanner;
  - de editor werkt volledig in de browser; het verhaal komt uit het sjabloon zonder serveraanroep; de prijs staat er
    als "voorlopige prijs"; de knop toont "Bestellen kan binnenkort" (niet klikbaar, met uitleg);
  - wachtlijst en contactformulier zijn vervangen door "De wachtlijst opent binnenkort." / "Contact opnemen kan
    binnenkort." (geen e-mailadres);
  - bestellen, betalen, webhooks, wachtlijst, contact, beheer en `/dev` geven 404 of weigeren, ook bij een rechtstreeks
    verzoek;
  - de database wordt nooit geopend, er wordt niets op schijf geschreven; analytics en GTM blijven uit.
- **Niet indexeren** (altijd zolang `SHOP_MODE` niet `live` is, ook in de gewone testversie): robots.txt laat crawlen
  toe zonder sitemap, `X-Robots-Tag: noindex, nofollow` op elke respons, de meta-tag in elke pagina, `/sitemap.xml` 404.
  Bij `SHOP_MODE=live` (en `SITE_MODE=winkel`) het oude live-gedrag.
- `docs/lancering.md`: nieuwe sectie "Etalage op taper.be" met de drie variabelen voor Vercel. `npm run build` slaagt
  met alleen die drie, ook met een datamap zonder schrijfrechten (er werd niets in geschreven).

**Getest**
- Vitest: 149 tests (was 117), o.a. `SITE_MODE`-validatie, alle bestel-, betaal-, wachtlijst-, contact- en beheeracties
  en de webhooks weigeren in de etalage (nog vóór ze cookies of headers lezen), de database gaat niet open, geen
  sleutelbestand, en de noindex-regel voor elke combinatie van `SITE_MODE` en `SHOP_MODE`.
- Playwright op een **productiebuild** (`next build` + `next start`) met `SITE_MODE=etalage`, zonder sleutels en met
  een alleen-lezen datamap, op desktop en mobiel: 34 tests groen. Alle 11 publieke pagina's laden zonder fouten, zonder
  horizontaal scrollen en zonder aanvraag naar buiten; editor met GPX, sjabloonverhaal zonder serververzoek en "Bestellen
  kan binnenkort"; 11 rechtstreekse POST-verzoeken (webhooks, API, server-acties) geven 404; `/beheer`, `/dev`,
  `/bestellen`, `/bestelling`, wachtlijstlinks en `/sitemap.xml` geven 404; `X-Robots-Tag` op pagina's, 404's, robots.txt,
  Open Graph-afbeelding, iconen, lettertypes, JavaScript en CSS; meta-tag aanwezig; robots.txt `Allow: /`; de datamap
  blijft leeg.
- De bestaande suite (`SITE_MODE=winkel`) blijft groen: in totaal 153 Playwright-tests groen (19 bewust overgeslagen op
  mobiel). Eén bestaande bestellingstest op mobiel faalde één keer onder zware belasting (drie servers + build tegelijk)
  en slaagde bij elke herhaling, ook in de laatste volledige run.

**Open (voor jou)**
- Vercel-project koppelen, de drie variabelen zetten, deployen en het domein koppelen (zie `docs/lancering.md`).

## Fase 11: wachtlijst weg, Zone 3 en meerdere routes – klaar (14 december 2026)

Opdracht: `docs/opdrachten/fase-11-zone3-meerdere-routes.md`. Branch: `fase-11-zone3-meerdere-routes` (niet op `main`).

**Klaar**
- **Wachtlijst en sokken verwijderd:** pagina's, formulier, mail, beheerpagina, export, `sign_up`-event, teksten in
  footer, Zone 2, Cadeau, home en privacybeleid (concept). `/wachtlijst` en alles eronder geeft een 308 naar de
  startpagina (zonder de oude code uit de link). Migratie `0002` wist de tabel en de wachtlijstmails; alleen lokaal
  uitgevoerd. Het contactformulier is ongewijzigd.
- **Zone 3:** het hoogteprofiel als kunst, in gestapelde lijnen (20 tot 80, standaard 40) of ringen; lichte of donkere
  achtergrond; optioneel silhouet; versterking die alleen de tekening verandert. Melding bij een vlakke route; zonder
  hoogtegegevens uitleg en een knop "Kies Zone 2" (ook de server weigert Zone 3 zonder hoogte). Nieuwe pagina `/zone-3`,
  "Zone 3" in het menu en de footer, de twee collecties naast elkaar op de startpagina, `/zone-3` in de sitemap.
- **Meerdere routes:** één of meerdere routes; onderdelen van één wedstrijd of etappes; tot 8 GPX- of FIT-bestanden (sinds 21 december 2026: 9);
  een multisport-FIT wordt vanzelf gesplitst; per onderdeel naam, sport, volgorde (slepen, knoppen en pijltjestoetsen),
  inkorten van begin of einde en verwijderen; wissels T1/T2 als de tijden het toelaten; elk onderdeel een eigen kleur;
  etappes in Zone 2 op één kaart of in een raster. Het AI-verhaal krijgt de feiten per onderdeel en het totaal.
- **Staand of liggend** voor elke poster; het printbestand volgt de keuze.
- **Prijzen:** Zone 3 en de meerprijs voor meerdere routes zijn `null` (TODO). De editor toont "Prijs volgt" zonder
  bestelknop, de bestelpagina weigert, de server weigert.
- **Docs:** `docs/beslissingen.md` (FIT, Gelato liggend, puntengrens, kleuren, eerlijk schalen, wissels, totale tijd,
  privacyzone, afwijking van de briefing), `docs/prijzen-aanpassen.md` (nieuwe grenzen, open prijzen, testregels die
  mee moeten), `docs/lancering.md`.

**Getest**
- Vitest: 196 tests groen (was 149), o.a. wachtlijst-weg (zoektest, 308, migratie op PGlite), FIT-splitsing, namen,
  volgorde, wissels, totalen, puntengrens en servervalidatie, privacyzone per kant, zwemafvlakking, Zone 3 (hoogte,
  vlak, eerlijke schaal, versterking zonder invloed op de cijfers, 80 lijnen onder 150 ms), kleurcontrast, liggend
  printbestand (PDF-afmetingen), geen overloop bij alle varianten, verhaalcontrole met meerdere routes, prijsgrenzen.
- Playwright: nieuwe `tests/e2e/zone3-routes.spec.ts` (8 tests) op desktop, mobiel, etalage-desktop en etalage-mobiel:
  triatlon als drie bestanden en als één FIT, wissels, toetsenbordvolgorde, etappes in raster en op één kaart, Zone 3 in
  beide stijlen, vlakke route en zonder hoogte, staand en liggend, "Prijs volgt" zonder bestelknop, geen enkel verzoek
  met (een stuk van) een ruw bestand, de pagina `/zone-3` en de startpagina. De 308 voor de wachtlijst zit in
  `website.spec` en `etalage.spec`.
- Volledige run op de eindstand: 183 Playwright-tests groen, 19 bewust overgeslagen (desktop, mobiel, tracking en de
  etalagebuild). In een eerdere run viel de trackingserver één keer weg onder de belasting (7 tests zonder antwoord);
  apart en in de laatste volledige run waren ze groen.
- `npx next build` slaagt; typecheck en lint schoon.

**Open (voor jou)**
- Prijzen kiezen voor Zone 3 (30 × 40 en 50 × 70, los en ingelijst) en de meerprijs voor meerdere routes.
- Bij Gelato navragen of een liggende poster een apart product is; de 16 sleutels `…-liggend` zijn `TODO`.
- De branch pushen en de Vercel-preview bekijken.

## Fase 11b: Zone 3 geparkeerd – klaar (14 december 2026)

Opdracht: `docs/opdrachten/fase-11b-zone3-parkeren.md`. Zelfde branch: `fase-11-zone3-meerdere-routes`.

**Klaar**
- Schakelaar `ZONE3_ENABLED = false` in `lib/features.ts` (in code, geen omgevingsvariabele).
- Met de schakelaar uit: `/zone-3` geeft 404; geen Zone 3 in menu, footer, sitemap, startpagina of prijstabel; de
  editor toont geen keuze van collectie en valt altijd terug op Zone 2 (ook bij `?collectie=zone3` of een opgeslagen
  Zone 3-ontwerp); de server weigert een bestelling met `zone3`.
- Meerdere routes (onderdelen en etappes, één kaart en raster) en staand/liggend werken zoals in fase 11.
- Docs: `docs/beslissingen.md` (besluit, schakelaar, hoe weer aanzetten, twee Zone 2-uitzonderingen in de zoektest),
  `docs/prijzen-aanpassen.md` (Zone 3-prijzen pas relevant als Zone 3 terugkomt), `docs/lancering.md`.

**Getest**
- Vitest: 205 tests groen. Nieuw: `tests/unit/zone3-geparkeerd.test.ts` (server weigert Zone 3, ook met meerdere routes;
  Zone 2 staand en liggend wordt aanvaard; terugval naar Zone 2 voor links en opgeslagen ontwerpen; geen menu-item of
  sitemap-regel). De bestaande Zone 3-tests draaien met de schakelaar aan en slagen.
- Playwright (desktop, mobiel, etalage-desktop, etalage-mobiel): `/zone-3` geeft 404; zoektest op de HTML van alle
  publieke pagina's; geen links naar Zone 3; editor zonder collectiekeuze, ook via `?collectie=zone3`; meerdere routes en
  staand/liggend werken nog. De Zone 3-tests worden overgeslagen zolang de schakelaar uit staat.

## Fase 12: pagina's, UX-afwerking en testkoppeling – klaar (14 december 2026)

Opdracht: `docs/opdrachten/fase-12-paginas-ux-en-testkoppeling.md`, met de aanvulling van Martijn: de eerste test op de
preview gebeurt zonder Mollie (nepbetalingen). Branch: `fase-12-paginas-ux-testkoppeling` (niet op `main`).

**Klaar: deel A (pagina's)**
- Nieuw: `/je-route-exporteren` (Strava en Garmin Connect, met "Laatst gecontroleerd op", tips, geen logo's), `/contact`
  (e-mail en gegevens van de verkoper, verwijzing naar `/wedstrijden`), `/formaten` (echte gegevens uit `lib/pricing.ts`,
  onbekende specificaties `[in te vullen]`). Polar, Suunto, COROS, Wahoo, Apple en Komoot zijn weggelaten: hun officiële
  pagina's waren niet leesbaar (zie beslissingen).
- "Over mij" in de ik-vorm (wie ik ben, waarom ik loop of fiets, waarom Taper, wat je mag verwachten), de tekst over de
  naam blijft; persoonlijke feiten en de foto zijn `[in te vullen]` met een voorbeeldzin.
- Privacybeleid (concept) volgens de echte gegevensstromen: route alleen in de browser, ontvangers per dienst met doel,
  doorgifte buiten de EU (`[in te vullen]` per dienst), rechten, klacht bij de Gegevensbeschermingsautoriteit, geen
  wachtlijst.
- "Levering, retour en garantie" (concept, zelfde adres): geen herroepingsrecht, wel de wettelijke garantie en een gratis
  nieuwe poster bij een drukfout of beschadiging; termijnen en landen `[in te vullen]`.
- TODO's tonen als "[in te vullen: …]"; bedrijfsgegevens en het contactadres in `lib/company.ts` (het nooit bevestigde
  info@taper.be is overal weg). Footer in drie groepen (Shop, Hulp, Taper); sitemap uit dezelfde lijst; link "Hoe krijg ik
  mijn bestand?" in de editor en in de FAQ. Geen verwijzing naar het gesloten ODR-platform.

**Klaar: deel B (layout)**
- Automatische layoutcontrole (`tests/e2e/layout.spec.ts`, eigen Playwright-project "layout") op 320, 360, 390, 414, 768,
  1024, 1280, 1440 en 1920 px en een liggende gsm (844 × 390), in licht én donker, voor alle 15 publieke pagina's, de
  editor (leeg, één route, meerdere routes, liggend) en de testbanner met een melding.
- Screenshots van elke pagina op 390, 768 en 1440 px in licht en donker in `test-results/screens/` (niet in Git) en zelf
  bekeken.
- Gevonden en hersteld:
  - menulinks, footerlinks, kleine knoppen (40 px), schakelaars en de knoppen per onderdeel waren te klein om aan te tikken
    → menu onder 1024 px achter een knop "Menu" (Escape sluit), alles minstens 44 px;
  - het webadres van de Gegevensbeschermingsautoriteit duwde de privacypagina op 320 px 2 px te breed → lange woorden
    breken af (`hyphens: auto`, `overflow-wrap`);
  - "€" en het bedrag kwamen soms op twee regels → vaste spatie;
  - op een gsm verdween de poster uit beeld tijdens het aanpassen → knop "Bekijk poster" in de bestelbalk;
  - lijsten op de nieuwe pagina's zonder opsommingstekens, te grote fotoplaats op "Over mij" op een gsm;
  - `safe-area`-marges op iPhones (`viewport-fit=cover`).
- Ook getest: geen layoutverschuiving bij het laden (CLS < 0,1 op home, editor en formaten), juiste `type` en
  `autocomplete` in het contactformulier, het menu met het toetsenbord. Opgemerkt maar niet van ons: het ronde "N"-knopje
  linksonder op de screenshots is de ontwikkelaarsknop van Next.js en bestaat alleen in `npm run dev`.

**Klaar: deel C (testkoppeling op de preview)**
- Nepmails op Vercel alleen in de database, zichtbaar in beheer → Uitgaande mails; lokaal ook nog in `.data/outbox/`.
- Op Vercel schrijft de site niets naar schijf: zonder database, Supabase Storage of `APP_SECRET` volgt een duidelijke fout
  (en een waarschuwing in beheer → Systeem). Een test zoekt elke schrijfactie in de code en controleert dat ze bewaakt is.
- Webhook-URL voor Mollie met de bypass van Vercel (`x-vercel-protection-bypass`), alleen op previews, nooit gelogd.
- Nep-betaalpagina `/dev/betaling` werkt op een preview in winkelmodus, nooit op een productie-deploy; daar kan zonder
  echte betalingen niemand bestellen. Als de login van Vercel haar webhook-aanroep tegenhoudt, verwerkt ze de betaling
  rechtstreeks met dezelfde code.
- Beheer → **Drukker: productcodes**: Gelato-catalogus (alleen lezen) met kandidaten voor alle 32 sleutels, ook liggend;
  in nepmodus herkenbaar verzonnen voorbeeldgegevens.
- `npm run db:migrate:remote` leest nu `.env.local` zelf (voorheen niet, dan zou het altijd "DATABASE_URL ontbreekt"
  melden), gebruikt `DATABASE_MIGRATION_URL` (poort 5432) en weigert de transaction pooler. **Niet uitgevoerd.**
- `docs/lancering.md`: nieuwe sectie "Testkoppeling op de preview" (Supabase vooraf, variabelen voor Preview met geheim of
  gewone instelling, migraties, controle, testscenario met nepbetalingen, de latere stap "Mollie testmodus", de
  Gelato-webhook) en de lijst "In te vullen door Martijn".

**Getest**
- Vitest: 234 tests groen (was 205). Nieuw: `tests/unit/paginas.test.ts`, `tests/unit/testkoppeling.test.ts` (bypass
  alleen op previews en nooit in een log, nep-betaalpagina per omgeving, bestellen geweigerd in productie zonder Mollie,
  branch-URL, waarschuwingen, mail op Vercel zonder bestand maar met voorbeeld in de database, opslag weigert op Vercel,
  401 op de webhook → toch één keer betaald en één bevestiging, migratie-URL, alle migraties twee keer op een lege
  database, bewaakte schrijfacties), `tests/unit/catalogus.test.ts` (kandidaten voor alle 32 sleutels, nooit A4 of een
  verkeerde lijst, de live client alleen naar de product-API met `X-API-KEY`, fout zonder sleutel en zonder herhaling).
- Playwright: nieuw `tests/e2e/paginas.spec.ts` (footer, links, `[in te vullen]`, Over mij, privacy, levering, formaten,
  geen ODR), `tests/e2e/layout.spec.ts` (43 tests: layoutcontrole op 10 schermmaten in licht en donker, screenshots,
  "Bekijk poster", menu op mobiel, CLS, formuliervelden) en `tests/e2e/testkoppeling.spec.ts` (productcodes in nepmodus
  zonder enige POST, mails uit de database, systeem). De nieuwe pagina's lopen ook mee in de etalagebuild.
- Laatste volledige run op de eindstand: **265 Playwright-tests groen, 34 bewust overgeslagen, 0 gefaald** (5,9 min).
  In een eerdere volledige run faalden er 5: vier keer de Zone 3-zoektest, omdat `/formaten` het woord "hoogtelijnen"
  (een kaartachtergrond van Zone 2) gebruikte (tekst aangepast), en één trackingtest op een time-out onder belasting
  (apart 8/8 groen, in de laatste run ook groen).
- `npx next build` slaagt; typecheck en lint schoon.

**Open (voor jou)**
- De branch pushen en de stappen in `docs/lancering.md`, "Testkoppeling op de preview", volgen.
- Met de Gelato-sleutel de 8 ingevulde codes controleren en de 24 lijstcodes kiezen in beheer → Drukker: productcodes; Claude Code zet ze daarna in de code.
- De lijst "In te vullen door Martijn" in `docs/lancering.md`.
- Juridische concepten laten nakijken.

### Aanvulling 15 december 2026: productcodes van de drukker

**Klaar**
- Beheer → Drukker: productcodes leest per catalogus de attributen en zoekt met filters (formaten in mm, 200 gsm), in
  pagina's van 500 tot de laatste: de grens van 1000 producten is weg.
- Kandidaten voor alle 32 regels, met per kandidaat het papiergewicht. Voor de 24 lijst-regels: Ready-to-hang, Black/White/Wood
  (niet Dark wood), Premium mat of zijdeglans van 200 gsm. Geen exacte match: dichtstbij, met wat ontbreekt.
- De 8 codes zonder lijst staan in `lib/integrations/print/products.ts`. Nieuwe knop "Ingevulde codes controleren":
  afmetingen in mm uit Gelato, controle op exact 300×400 / 500×700 mm, waarschuwing bij "30x40-inch", en de prijs voor
  België naast je referentieprijs (mat 12,31 / 16,02; zijdeglans 11,72 / 15,27), afwijkingen in rood. Alleen lezen.
- `lib/pricing.ts` is niet aangepast.

**Getest**
- `npm test`: 24 bestanden, alle tests groen (nieuw in `tests/unit/catalogus.test.ts`: exacte kandidaat per regel,
  valstrikken 30x40-inch/170 gsm/Dark wood/zonder Ready-to-hang, filters uit de catalogus, bladeren voorbij 1000,
  maat- en prijscontrole met een nep-Gelato).
- `npm run test:e2e`: 264 groen; de tracking-test "betaald: precies één purchase" liep één keer in een time-out onder
  volle belasting en is apart 8/8 groen.
- Typecheck en lint schoon.

**Open**
- Niet live getest: de container heeft geen Gelato-sleutel. De eerste echte controle doe jij op de preview.

### Aanvulling 16 december 2026: HTTP 400 bij "Catalogus ophalen"

**Klaar**
- Waarschijnlijke oorzaak weggenomen: pagina's van 100 in plaats van 500 (100 werkte eerder wel).
- Bij een fout: het antwoord van Gelato (max. 500 tekens) en de verzonden aanvraag (URL en body), zonder sleutel of headers.
- Terugval: een 4xx op de zoekopdracht met filters → dezelfde catalogus zonder filters, pagina per pagina, en in de code
  filteren. De methode staat per catalogus op het scherm (met de oorspronkelijke fout in een uitklapblok).
- Nieuw veld "Code handmatig controleren": afmetingen, papier, lijstkleur, assemblage, gsm en de BE-prijs. Alleen lezen.
- `lib/pricing.ts` en de 8 ingevulde codes zijn niet aangeraakt.

**Getest**
- `npm test`: 250 groen; nieuw: nagebootste 400 met terugval en foutdetails (zonder sleutel), 400 zonder filters, geen
  terugval bij 503, handmatige controle (ook ongeldige invoer en 404).
- `tests/e2e/testkoppeling.spec.ts`: terugval zichtbaar met een voorbeeldcatalogus die op filters 400 geeft; handmatig veld.

**Open**
- Op de preview opnieuw "Catalogus ophalen". Werkt het filter nu, dan staat er "zoeken met filters bij Gelato"; zo niet,
  dan staat de foutmelding van Gelato erbij en werkt de terugval.

### Aanvulling 16 december 2026 (2): lijstcodes en "naturel hout"

**Klaar**
- De 24 lijstcodes staan in `lib/integrations/print/products.ts` (Ready-to-hang, catalogus `mounted-framed-posters`);
  2 bevestigd, 22 samengesteld en te bevestigen. De 8 codes zonder lijst en `lib/pricing.ts` zijn niet aangeraakt.
- "Ingevulde codes controleren" gaat alle 32 codes na: bestaat, ProductStatus `activated`, afmetingen, prijs naast de
  referentie. Rode regels en een samenvatting bovenaan.
- Kandidatenzoeker: Ready-to-hang = catalogus `mounted-framed-posters`, eik = `natural-wood`, nooit Deactivated,
  Deprecated of aluminium.
- Klanttekst: "naturel hout" in plaats van "eiken" (editor, afrekenen, formaten, prijstabel, vragen, beheer, tracking).

**Getest**
- `npm test`: 257 groen. `npm run test:e2e`: 265 groen. Typecheck en lint schoon.

**Open**
- Op de preview "Ingevulde codes controleren": elke rode regel doorgeven.
- Houtsoort van Gelato "Natural wood" nagaan (TODO in `docs/lancering.md`).
- Keuze: label "Eiken" in `lib/pricing.ts` laten staan (niet meer getoond) of daar ook aanpassen.

## Fase 13: socials, vindbaarheid, sfeerbeelden en opties op MAAK (15 december 2026)

**Klaar**
- Footer: Instagram-link met eigen SVG-icoon (44 × 44 px, nieuw tabblad, `rel="noopener"`). Facebook klaar in
  `lib/site.ts`, maar niet getoond zolang de link leeg is.
- Unieke titel, beschrijving, canonieke URL (`https://www.taper.be`) en Open Graph per pagina (`lib/page-meta.ts`).
- JSON-LD: Organization (home), Product met prijzen uit `lib/pricing.ts` (/zone-2, /formaten), FAQPage (/vragen, uit
  dezelfde lijst als de pagina). Geen reviews of sterren.
- Korte feitelijke alinea bovenaan home, /zone-2, /formaten en /vragen. /wedstrijden noemt België en Nederland en zes
  bekende wedstrijden als voorbeeld (geen partners).
- Sitemap en robots op www.taper.be; in de etalage blijft crawlen toegelaten met noindex. `/llms.txt` alleen na de lancering.
- Sfeerfoto's: map `public/sfeer/` met README, script `npm run sfeer` (WebP/AVIF zonder metadata), blokken op home,
  /zone-2 (galerij) en /formaten die pas verschijnen als er foto's zijn. Alt-teksten in `content/sfeer.ts`.
- MAAK: geen "Meer opties" meer, zes open stappen met elk één regel uitleg; verbergregels blijven werken.
- Noindex blijft: niets aan de etalage- of winkelschakelaars veranderd. `lib/pricing.ts` niet aangepast.

**Getest**
- `npm test`: alle unittests groen, nieuw `tests/unit/fase13.test.ts` (JSON-LD-vereisten, titels, sitemap/robots,
  sfeerscript met EXIF/GPS en draaiing, stappen van de editor).
- `npm run test:e2e`: nieuw `tests/e2e/fase13.spec.ts` (footer, metadata, JSON-LD gelijk aan de pagina, sfeerbeelden met
  voorbeeldfoto's, alle opties zichtbaar, voorbeeld bereikbaar op 360/390/768 px); etalage zonder sfeerblokken; de
  layouttests (10 breedtes, licht en donker) lopen nu ook over de pagina's mét voorbeeldfoto's en de nieuwe editor.

**Open (Martijn)**
- Foto's in `public/sfeer/origineel/` zetten en `npm run sfeer` draaien (of mij de foto's bezorgen), daarna alt-teksten.
- Voorbeeldwedstrijden goedkeuren (`content/wedstrijden.ts`).
- Titels en beschrijvingen nalezen (`lib/page-meta.ts`).
- Na de lancering: Rich Results Test en Search Console (`docs/lancering.md`, punt 8).

## Fase 14: bevindingen uit de testbestellingen en adresvelden – klaar (15 december 2026)

**Klaar**
- A: elke klantmail en de interne melding gaan hoogstens één keer per bestelling uit, vastgelegd in de database. Een
  herhaalde betaalmelding verandert niets en krijgt 200.
- B: "Geannuleerd" heeft een eigen status, bestelpagina en mail; de klant kan later toch nog betalen. Niet als jij de
  bestelling in het beheer annuleerde.
- C: legende zegt "Start"; markers die elkaar raken schuiven uit elkaar met een lijntje (voorvertoning en printbestand).
  De uitleg over het inkorten staat in de editor en op /je-route-exporteren.
- D en E: Voornaam, Achternaam, Straat, Huisnummer en Bus of toevoeging als aparte velden, ook naar Gelato. Migratie
  `0003_fase14_naam_en_bus`.
- Onderweg hersteld: geen printpoging meer na een mislukte betaling; de link "Terug naar je ontwerp" is groot genoeg om
  aan te tikken.

**Getest**
- `npm test`: 308 groen, nieuw `tests/unit/fase14.test.ts`. `npm run test:e2e`: 296 groen, 34 overgeslagen (Zone 3
  geparkeerd, beheer alleen op desktop). De layouttest op 10 breedtes, licht en donker, loopt nu ook over `/bestellen`.
  Typecheck en lint schoon.

**Open (Martijn)**
- Na de push, vóór de volgende test: `npm run db:migrate:remote` (zie `docs/lancering.md`, "Database op Supabase").
- Printbestand van TP-2026-00001 opnieuw bekijken: de echte route is niet lokaal getest, wel een verzonnen marathon.
- Eén conceptorder met een busnummer nakijken in het Gelato-dashboard.

## Fase 15: sporten, kleuren, slogan en levertijd – klaar (16 december 2026)

**Klaar**
- A: na het uploaden kies je Wandelen, Lopen, Fietsen of Zwemmen, vooraf ingevuld als het bestand de sport noemt. Wandelen
  toont geen tempo en geen snelste km. Verhaal, titel en teksten op de site volgen de sport.
- B: zes kleuren: Krijtwit, Nachtblauw, Kobalt, Bosgroen, Perzik en Antraciet. Oude ontwerpen en bestellingen blijven
  werken.
- C: slogan "Elke kilometer verdient een plek." op de site, in de mails en in de deelafbeelding.
- D: verwachte levering bij het bestellen, in de bevestigingsmail en op de bestelpagina, uit de offerte van Gelato. Knop
  "Levertijden opvragen" in beheer → Drukker. Migratie `0004_fase15_levertijd`.

**Getest**
- `npm test`: 350 groen, nieuw `tests/unit/fase15.test.ts` en `tests/unit/levertijd.test.ts`. Typecheck en lint schoon.
- `npm run test:e2e`: 306 groen, 35 overgeslagen (Zone 3 geparkeerd, beheer alleen op desktop) en 1 fout. Die zat in de
  nieuwe test zelf (login niet afgewacht); na de aanpassing van die test apart opnieuw gedraaid en groen. De layouttest op
  10 breedtes, licht en donker, is groen.
- Niet getest: een echt antwoord van Gelato. Alles liep met nagebootste offertes.

**Open (Martijn)**
- Na de push, vóór de volgende test: `npm run db:migrate:remote` (`docs/lancering.md`, "Database op Supabase").
- Beheer → Drukker → "Levertijden opvragen" op de preview, daarna de algemene levertermijn kiezen.
- Testprint van Antraciet en Kobalt.
- De briefing (`docs/briefing-taper-zone2.md`, alleen-lezen) noemt nog de oude slogan en vijf stijlen.

## Fase 16: kortingscodes voor de soft launch – klaar (16 december 2026)

**Klaar**
- A: Beheer → Kortingscodes: codes maken (naam, vervaldatum), kopiëren, uitschakelen en hun status volgen. Veld "Kortingscode"
  bij het bestellen: één poster zonder lijst voor € 1 in totaal. Volle prijs en korting staan bij het bestellen, op de
  bestelpagina, in de mails, in het beheer en in de CSV-export. Migratie `0005_fase16_kortingscodes`.
- B: elke Gelato-order blijft een concept, ook met alles op live; vastgelegd met tests. Het bestellingenoverzicht toont
  "Kortingscode" met de naam van de tester.
- C en D: stappen voor de Mollie-test en de checklist "Soft launch (8 testers)" in `docs/lancering.md`.
- `noindex` blijft nu ook staan als de winkel live is, tot `SEARCH_ENGINES_ALLOWED` op `true` gaat.

**Getest**
- `npm test`: 376 groen, nieuw `tests/unit/kortingscodes.test.ts`. Typecheck en lint schoon.
- `npm run test:e2e`: 315 groen, 35 overgeslagen (Zone 3 geparkeerd, beheer alleen op desktop), nieuw
  `tests/e2e/kortingscodes.spec.ts` op desktop en mobiel. Daarna is alleen nog de uitlijning van het datumveld in het beheer
  aangepast; de kortingstests zijn toen opnieuw gedraaid.
- Na toevoeging van migratie `0006`: `npm test` 381 groen en `npm run test:e2e` opnieuw volledig groen. Een eerdere ronde brak af
  door een crash van de ontwikkelserver van Next.js (beschadigde cache in `.next`); na het wissen van die map was alles groen.
- Niet getest: echte betalingen bij Mollie, echte orders bij Gelato, en gelijktijdig gebruik van een code op Supabase zelf.

**Open (Martijn)**
- Migratie `0005` is uitgevoerd op Supabase (16 december 2026, met toestemming).
- Migratie `0006_fase16_rls` is uitgevoerd op Supabase (16 december 2026, met akkoord) en nadien gecontroleerd.
- Nog te testen op de preview, na de push (Claude Code kan er niet bij): inloggen, Beheer openen, één testbestelling.
- Testlijst in `docs/lancering.md`, "Mollie testmodus".
- Boekhouder: hoe boek je bestellingen van € 1? Martijn vraagt het na; tot dan geen facturen bouwen.

## Fase 17: de poster past altijd, en de route wordt groter – klaar (16 december 2026)

**Klaar**
- A: vaste voettekstzone; inkorten in de volgorde verhaal (per zin), legende, hoogteprofiel, titel (vanaf 3 regels, tot 75 procent). De editor meldt wat er ingekort is. Past
  het dan nog niet, dan zegt de editor wat te lang is en is "Bestellen" geblokkeerd, ook op de server.
- B: staande posters geven de kaart minstens `MIN_MAP_SHARE` van de hoogte (40 procent, gekozen door Martijn) en gebruiken de ruimte rond de
  route beter. Vergelijkingsblad in `docs/review/fase-17/` (niet in Git; maken met `npx tsx scripts/poster-review.ts`).
- C: test over 432 combinaties, telkens met en zonder hoogteprofiel (`tests/unit/poster-past.test.ts`), en een PNG-overzicht in
  `docs/review/fase-17/combinaties/`. Lange titels apart: `docs/review/fase-17/lange-titel-*.png`. Zone 3 werkt nog.

**Getest**
- `npm test`: 394 groen. `npm run test:e2e`: 319 groen, 35 overgeslagen (zoals voordien). Typecheck en lint schoon.
- Na de stap "titel kleiner": `npm test` 396 groen en `npm run test:e2e` opnieuw volledig groen.
- Niet getest: de echte route van Duisburg en een print op papier.

**Open (Martijn)**
- Een testprint van een staande poster, om de kleinere legende op papier te zien.

## Fase 18: cadeaubon en contactformulier – klaar (17 december 2026)

**Klaar**
- Kopen op `/cadeau`: bedrag, boodschap, naar de koper of op een gekozen dag rechtstreeks naar de ontvanger (tot 3 maanden vooruit). Na de
  betaling: code `TAPER-BON-…`, PDF (A5) en mails. Bij een mislukte betaling geen code, en opnieuw betalen kan.
- Gebruiken in het vak "Kortingscode of cadeaubon": de rest blijft op de bon, het verschil gaat via Mollie. Dekt de bon alles, dan is de
  bestelling meteen betaald. Bij mislukken, verlopen, annuleren of terugbetalen gaat het bedrag terug op de bon.
- Beheer → Cadeaubonnen: overzicht, logboek, PDF, mail opnieuw sturen, adres van de ontvanger wijzigen, saldo corrigeren, uitschakelen, en
  geplande mails nu versturen. Minimum, maximum en geldigheid in Beheer → Instellingen.
- Dagelijkse taak op Vercel voor geplande bonnen (`vercel.json`, `CRON_SECRET`).
- Contactformulier voor iedereen op `/contact`, met onderwerp en bestelnummer, Reply-To naar de afzender en een kopie voor de afzender.
- `docs/lancering.md`: stappen voor Resend, vragen voor de boekhouder, juridische punten, testlijst voor de preview.
- In de etalage verandert niets.

**Getest**
- `npm test`: 442 groen. Typecheck, lint en productiebuild slagen.
- `npm run test:e2e`: 336 groen, 35 overgeslagen, 1 fout: de detailpagina van een bon was op een gsm te breed. Dat is opgelost; daarna zijn alleen
  de browsertests voor cadeaubon en contact herhaald (18 groen, desktop en mobiel), niet de volledige set.
- Niet getest: echte mails, echte of Mollie-testbetalingen, de dagelijkse taak op Vercel, en twee klanten tegelijk op de echte database.
  De lokale database verwerkt alles na elkaar; daar houdt de test met 6 bestellingen tegelijk stand.

**Open (Martijn)**
- Minimum en maximum van de cadeaubon kiezen.
- Migratie `0007_fase18_cadeaubonnen` is uitgevoerd op Supabase (17 december 2026, met akkoord van Martijn). Volgens Martijn heeft
  alleen Preview in Vercel een `DATABASE_URL`, dus dit raakt alleen de preview-database. De database kent nu 8 van de 8 migraties.
- Browsertests konden op 17 december 2026 niet draaien: de testbrowser van Playwright ontbreekt in de container en de downloadserver
  (cdn.playwright.dev) is vanuit de container niet bereikbaar. Daarom nog niet gepusht. `npm test`: 444 groen.
- Geldigheid (nu 2 jaar, beslist op 17 december 2026) en bedenktijd juridisch laten nakijken. "Eén code per bestelling" is bevestigd.
- "Cadeauverpakking: prijs volgt" en "op een kaartje erbij" zijn weggehaald van `/cadeau`, en de uitgeschakelde cadeauverpakking uit het bestelformulier (17 december 2026). Zie `docs/lancering.md`.

## Fase 19: naam gesplitst, logo in de mails en op de cadeaubon – klaar (18 december 2026)

**Klaar**
- A: voornaam en familienaam apart in de cadeaubon (koper en ontvanger) en in het contactformulier. Op de bon en in de groet staat de
  voornaam ("Voor Lotte"), elders de volledige naam. Na de testavond (18 december): in alle mails van de cadeaubon alleen nog de
  voornamen, en "ontwerp een poster" in plaats van "maak een poster" op de bon en in de mail. Het beheer en de mail naar info@taper.be tonen beide; de CSV van het contactformulier
  heeft twee kolommen. Het bestelformulier zegt nu ook "Familienaam" in plaats van "Achternaam". Niet gesplitst (zoals gevraagd): de naam van
  de sporter op de poster en de naam van de tester bij de kortingscodes. Andere plaatsen waar iemand een naam invult: geen gevonden.
- Migratie `0008_fase19_naam_gesplitst`: nieuwe kolommen, bestaande namen in hun geheel in de voornaam. Geen nieuwe tabellen.
- B: het logo in de mails was onzichtbaar omdat het van het preview-adres kwam (achter Deployment Protection). Nu het volledige logo als
  PNG (`public/logo/taper-logo-mail.png`, 2x) van `EMAIL_ASSET_URL`, standaard https://www.taper.be, met `alt="Taper"`. Knoppen
  gecontroleerd: op de preview naar de preview, in productie naar `NEXT_PUBLIC_SITE_URL`.
- C: het logo op de cadeaubon-PDF was verkeerd getekend (de gele rand lag boven de letters in plaats van eronder). Opgelost in de
  vectorversie, het is nu gelijk aan het logo op de site. Geen andere PDF gebruikt het logo.
- Reviewbeelden in `docs/review/fase-19/` (niet in Git; maken met `npx tsx scripts/cadeaubon-review.ts`): de bon met gewone en met lange
  namen, en het logo van de site naast dat van de bon (`logo-kaart-voor-fase-19.png` is de oude, foute versie).

**Getest**
- `npm test`: 463 groen (nieuw: `tests/unit/fase19.test.ts` en uitbreidingen in `cadeaubonnen` en `contact`). Typecheck en lint schoon.
- `npm run test:e2e`: 347 groen, 35 overgeslagen (zoals voordien), geen fouten. Nieuw: verplichte naamvelden en autocomplete op `/cadeau`,
  namen in de contactmails en in het beheer.
- Niet getest: een echte mail in een mailprogramma (kan pas als het logo op www.taper.be staat).

**Open (Martijn)**
- Migratie `0008_fase19_naam_gesplitst` is uitgevoerd op Supabase (18 december 2026, met akkoord van Martijn). De database kent nu
  9 van de 9 migraties.
- Het logo in de mails verschijnt pas als `public/logo/taper-logo-mail.png` op www.taper.be staat, dus na het samenvoegen met `main`.

## Aanvulling 21 december 2026: maximaal 9 routes op één poster – klaar

Opdracht `docs/opdrachten/max-9-routes-2026-12-21.md`.

- `MAX_LEGS` is 9 (was 8). Editor ("max. 9", melding bij te veel bestanden), bestelling, verhaal en teksten volgen vanzelf.
  De puntengrens (6000 in totaal) blijft: 9 × 666 punten past erin.
- Een 9e kleur per palet: pruim `#701a75` op licht papier, limoen `#bef264` op donker papier. De kleur volgt nu de lengte
  van de lijst in plaats van `% 8`, dus route 9 krijgt nooit meer de kleur van route 1.
- Raster met 9 kaartjes: 3 × 3, staand én liggend (liggend was 4 + 4 + 1). 7 en 8 blijven liggend in 4 kolommen.
- Eén kaart met 9 etappes: de legende (2 kolommen, 5 rijen) past, behalve op 30 × 40 staand met een titel op twee regels,
  een naam én een boodschap. Daar blokkeert de editor het bestellen met de gewone uitleg ("Maak de titel … korter").
  Met 8 etappes paste dat nog net. De regels van fase 17 zijn niet aangepast (zie `docs/beslissingen.md`).
  Op vraag van Martijn stelt de melding dan ook het raster voor ("Of kies "Raster, één kaartje per etappe": dan past
  alles."), alleen als het raster echt past; editor en server geven dezelfde tekst.
- Nieuwe testbestanden `etappe-7.gpx` tot `etappe-9.gpx` (verzonnen, uit `scripts/make-fixtures.ts`; 1 tot 6 ongewijzigd).

**Getest**
- Vitest: 9 toegelaten en 10 geweigerd in de browser, de editor (`fitLegs`), de bestelling en het verhaal; het sjabloonverhaal
  met 9 etappes klopt in elke toon; 9 kleuren per palet (contrast ≥ 3:1 en ΔE ≥ 20 onderling én met het papier); 9
  verschillende kleuren op de poster in alle zes stijlen; raster 3 × 3 staand en liggend; 9 routes in beide formaten, staand
  en liggend, met en zonder hoogteprofiel: ofwel past alles, ofwel is bestellen geblokkeerd (alleen het geval hierboven);
  de melding stelt het raster voor waar het past, nooit bij onderdelen, een raster of één route, en wie het raster kiest kan bestellen.
- Voorbeeldposters: `npx tsx scripts/max9-review.ts` maakt `docs/review/max-9/` (niet in Git): `raster-staand.png`,
  `raster-liggend.png`, `kaart-staand.png`, `kaart-liggend.png`, `stijlen-raster.png`, `stijlen-kaart.png`.

## Printumo als testdrukker, alleen op de preview – klaar (22 december 2026)

Opdracht `docs/opdrachten/printumo-preview-2026-12-22.md`, branch `printumo/2026-12-22` (vanaf `prijzen/2026-12-22`, niet naar `main`).

**Klaar**
- `PRINT_PARTNER` kiest Gelato (standaard) of Printumo. Op productie wint altijd Gelato. Printumo werkt alleen met `PRINT_MODE=draft`,
  een sleutel én `PRINTUMO_SANDBOX=true`; anders dry-run met een waarschuwing.
- Printbestand als PNG (300 dpi, zonder afloop) uit dezelfde tekening als de PDF. Gelato krijgt nog altijd de PDF.
- Order, status en track-en-trace bij Printumo; zijdeglans geweigerd vóór de aanroep; order-id zonder `sandbox-` geeft een alarm.
- Een bestelling blijft bij de drukker waar ze naartoe ging. Het beheer noemt de juiste drukker.
- Geen migratie nodig.

**Getest**
- `npm test`: 509 groen (nieuw: `tests/unit/printumo.test.ts`). Typecheck en lint schoon.
- Browsertests, volledige reeks, ook voor de nieuwe prijzen: na aanpassing van vier oude bedragen in drie testbestanden (`tracking`,
  `bestellen`, `cadeaubon`) alles groen, 35 overgeslagen (zoals voordien). De reeks liep in drie groepen; die drie bestanden zijn na de
  aanpassing volledig opnieuw gedraaid. De winkel zelf rekende al juist.
- PNG en PDF vergeleken op beide formaten, staand en liggend, in drie lettertypes: hoogstens 0,4 % verschil.

**Niet getest**
- De echte API van Printumo: de documentatie was vanuit de container niet bereikbaar en er is geen sleutel. Zie `docs/beslissingen.md`
  voor de twee aannames.

**Open (Martijn)**
- Sleutel en variabelen op de preview, en daarna een testbestelling: `docs/lancering.md`, "Printumo testen op de preview".

## Printumo, vervolg – klaar (22 december 2026)

Opdracht `docs/opdrachten/printumo-vervolg-2026-12-22.md`, zelfde branch `printumo/2026-12-22`, niet naar `main`.

**Klaar**
- Zijdeglans is nergens meer te koop, ook niet bij Gelato. Oude bestellingen blijven leesbaar en werken nog.
- Papier, lijst en naam van de drukker op /formaten, in de vragen, de korte feiten, de gestructureerde gegevens en het privacybeleid volgen
  de actieve drukker (`lib/printer-info.ts`). Productie toont Gelato.
- Printumo krijgt pas iets na bevestiging in het beheer. Nieuwe status "Wacht op bevestiging"; dubbel klikken geeft één order.
- Webhook voor Printumo met gecontroleerde handtekening, en een dagelijkse statuscontrole (alleen op productie, nu dus nog zonder werk).
- Beheer → Drukker en Beheer → Systeem aangepast voor Printumo. Script `scripts/printumo-check.ts` om de codes na te kijken.
- Geen migratie nodig.

**Getest**
- `npm test`: 523 groen. Typecheck en lint schoon.
- Browsertests, alle groepen: winkel, tracking, etalage en een nieuwe groep voor Printumo in dry-run (poort 3103). In de winkelgroep zocht
  één test (`fase13`) nog de papierkeuze; na de aanpassing is dat bestand volledig opnieuw gedraaid en groen.

**Niet getest**
- De echte API en webhook van Printumo. De aannames staan in `docs/beslissingen.md`.

**Open (Martijn)**
- `npx tsx scripts/printumo-check.ts` draaien en de uitkomst doorgeven; daarna een testbestelling op de preview.
- Bij Printumo navragen of een ingelijste poster al in de lijst zit.
- Voor een echte overstap: `docs/lancering.md`, "Overstap naar Printumo".

## Printumo klaar voor productie – klaar (22 december 2026)

Opdracht `docs/opdrachten/printumo-productie-2026-12-22.md`, zelfde branch `printumo/2026-12-22`, niet naar `main`. Er is niets besteld en geen
sleutel gebruikt.

**Klaar**
- Productie gebruikt Printumo alleen met `PRINT_PARTNER=printumo` én `PRINTUMO_PRODUCTION=ja`, en zonder `PRINTUMO_SANDBOX`. Anders blijft het
  Gelato, met een waarschuwing in Beheer → Systeem.
- Een sandbox-order op productie wordt geweigerd; zonder sleutel of zonder `PRINT_MODE=live` kan je daar niet bevestigen.
- Lopende Gelato-bestellingen blijven bij Gelato (status, bevestigen, webhook). Na terugschakelen blijven orders bij Printumo opvolgbaar.
- Het beheer toont naar welke drukker een nog niet verstuurde bestelling gaat, en of het printbestand opnieuw gemaakt moet worden.
- Waarschuwing als productie bij Gelato drukt met een verlieslatende prijs voor 50 × 70 ingelijst.
- Draaiboek in `docs/lancering.md`, "Overstap naar Printumo". Geen migratie nodig.

**Getest**
- `npm test`: 537 groen. Typecheck en lint schoon.
- Browsertests, volledige reeks: 360 groen, 35 overgeslagen (zoals voordien).

**Niet getest**
- De echte API en webhook van Printumo. De documentatie was opnieuw niet bereikbaar vanuit de container.

**Open (Martijn)**
- De namen van de webhook-events opzoeken op https://printumo.com/api-docs, en of een sandbox-sleutel een herkenbaar voorvoegsel heeft.
- De test op de preview, en daarna het draaiboek.

## Inloggen met een code – klaar (23 december 2026)

Opdracht `docs/opdrachten/login-code-2026-12-23.md`, branch `printumo/2026-12-22`.

**Klaar**
- `/beheer/login` vraagt na je e-mailadres de code uit je mail (6 tot 10 cijfers). De oude inloglink blijft werken als terugval.
- Meldingen voor een foute code, een verlopen code en te veel pogingen. Alleen adressen uit `ADMIN_EMAILS` komen binnen.
- De code staat niet in logs, URL's of de database. Geen migratie nodig.

**Getest**
- Vitest, typecheck, lint en de volledige reeks browsertests groen, met de nep-login en een nagebootste Supabase.

**Niet getest**
- De echte Supabase en de echte mail.

**Open (Martijn)**
- In beide Supabase-projecten de mails "Magic Link" en "Confirm signup" aanpassen: `docs/lancering.md`, "Inlogcode voor het beheer".

## Geen emoji op de poster – klaar (23 december 2026)

**Klaar**
- Emoji en andere tekens die niet in alle posterlettertypes zitten, gaan uit de titel van een GPX-bestand, uit elk tekstveld van de editor
  (ook namen van etappes, met een melding), uit de bestelling op de server en uit de poster zelf (voorbeeld, PNG en PDF).
- Dat laatste geldt ook voor bestellingen van vroeger, als hun printbestand opnieuw gemaakt wordt.
- Tekens met een goed alternatief worden vervangen: → wordt –, sierletters worden gewone letters. ″, „ en ‚ zaten al in de lettertypes en blijven staan.
- Uit een FIT-bestand lezen we geen titel; daar viel niets op te schonen.

**Getest**
- `npm test`: 584 groen, met o.a. "De Warmste Week 🔥 loop in Oudsbergen". Typecheck en lint schoon.
- Browsertests, volledige reeks: 368 groen, 35 overgeslagen (zoals voordien). Een PNG met lastige tekens ook met het oog nagekeken.

## Printumo: order-id goed gelezen, onzekere bestellingen herstellen – klaar (23 december 2026)

**Klaar**
- Het order-id komt uit `data.order_id`, zoals in het echte antwoord op TP-2026-00021. Status en webhook gebruiken dezelfde velden.
- "Status ophalen bij drukker" vindt bij een onzekere bestelling het order-id terug via het nummer van de aanvraag en zet de status goed,
  zonder nieuwe order. De webhook en de dagelijkse taak doen dat ook.

**Getest**
- `npm test`: 593 groen, met antwoorden in de echte vorm. Typecheck en lint schoon.
- Browsertests rond drukker, beheer en etalage: 48 groen. De volledige reeks is niet opnieuw gedraaid.

**Niet getest**
- De echte API. Het adres `GET /orders/{order_id}` en de inhoud van de webhook blijven een aanname.

**Open (Martijn)**
- Na de deploy op TP-2026-00021 op "Status ophalen bij drukker" klikken en kijken wat er bij "Aanroepen" staat.

## Printumo: status uit de orderlijst – klaar (23 december 2026)

**Klaar**
- "Status ophalen" zoekt een order zonder eigen adres (404, zoals bij sandbox-orders) in de orderlijst van Printumo, met een duidelijke
  melding als hij daar ook niet in staat.
- De dagelijkse controle haalt die lijst één keer op voor alle open bestellingen.

**Getest**
- `npm test`: 598 groen, met antwoorden in de echte vorm. Typecheck en lint schoon. Browsertests rond drukker en beheer groen.

**Niet getest**
- De echte API vanuit Taper, en `fulfillments` met een echte track-en-trace. De inhoud van de webhook blijft een aanname.

## Printumo: webhook-URL per order – klaar (23 december 2026)

Opdracht `docs/opdrachten/printumo-webhook-url-2026-12-23.md`, branch `printumo-webhook/2026-12-23`.

- Echte orders sturen `webhook_url` mee; sandbox-orders niet. De dry-run toont dezelfde body. Het bypass-geheim van Vercel gaat nooit mee.
- `npm test`, typecheck en lint groen. Browsertests van Printumo groen.
- Niet getest: een echte webhook. Dat kan pas bij de eerste echte order; kijk dan in de tijdlijn naar `printumo-webhook`.

## Hero met muur en licht: klaar om te testen op de preview (23 december 2026)

Opdracht `docs/opdrachten/hero-scene-2026-12-23.md`, branch `hero-scene/2026-12-23`. Niet mergen zonder akkoord van Martijn.

**Klaar**
- Getekende muur met kast, lamp en de echte voorbeeldposter. Licht volgens het uur van de bezoeker; de route loopt in 6 seconden af.
- Schakelaar `HOME_HERO` in `lib/features.ts`. Met `'klassiek'` is de homepage gelijk aan de vorige (HTML één keer volledig vergeleken: identiek).

**Gemeten met Lighthouse 13, in de container** (productiebuild op localhost, telkens 3 keer, mediaan)

| | Score | LCP | CLS |
|---|---|---|---|
| Mobiel, voor | 78 | 5,9 s | 0 |
| Mobiel, na | 98 | 1,1 s | 0 |
| Computer, voor | 98 | 1,1 s | 0 |
| Computer, na | 100 | 0,3 s | 0 |

De winst komt vooral doordat bovenaan geen foto meer moet laden. Toegankelijkheid: 100, voor en na.
Laagste contrast van de tekst op de muur: 7,6:1 (avond), gemeten in de drie lichtstanden op 390, 768, 1024 en 1440 px.

**Getest**
- `npm test`: 611 groen. Volledige browsertests: 378 groen, 37 overgeslagen (waaronder twee over het blok met de sfeerbeelden, dat met `'scene'` niet
  bestaat). Typecheck en lint schoon.
- Nieuw: grenzen 6, 11 en 17 uur, `'klassiek'`, afspelen, overslaan, minder beweging, verborgen tab, geen waarschuwing in de console.

**Open**
- Lighthouse op de preview zelf: die bestaat pas na de push en zit achter de login van Vercel.
- Martijn bekijkt de preview en beslist.

## Hero met foto in drie lichtstanden: klaar om te testen op de preview (23 december 2026)

Opdracht `docs/opdrachten/hero-foto-2026-12-23.md`, zelfde branch `hero-scene/2026-12-23`. Niet mergen zonder akkoord van Martijn.

**Klaar**
- De foto's van Martijn (ochtend, middag, avond) in plaats van de getekende muur, met de echte, bewegende poster in de lijst.
- AVIF en WebP zonder metadata in 640, 960 en 1344 px (`npm run hero`). De originelen staan niet in Git.
- Label "Impressie, gemaakt met AI" onder de foto.

**Gemeten met Lighthouse 13, in de container** (productiebuild op localhost, 3 keer, mediaan)

| | Score | LCP | CLS |
|---|---|---|---|
| Mobiel, klassiek | 78 | 5,9 s | 0 |
| Mobiel, getekende muur | 98 | 1,1 s | 0 |
| Mobiel, foto | 79 | 5,6 s | 0 |
| Computer, klassiek | 98 | 1,1 s | 0 |
| Computer, getekende muur | 100 | 0,3 s | 0 |
| Computer, foto | 99 | 1,0 s | 0 |

Eén van de drie metingen op de computer gaf 78 in plaats van 99, door een piek in rekentijd die in de andere twee niet voorkwam.
Op een gsm is de foto (40 kB) niet het probleem: de site laadt op elke pagina eerst ruim 1 MB aan lettertypes (8 TTF-bestanden), en de foto wacht
daarop. Dat gold ook voor de klassieke homepage. Kleinere lettertypebestanden (WOFF2) zouden de hele site sneller maken; dat is een aparte opdracht.
Toegankelijkheid: 100. Laagste contrast van de tekst op de foto's: 5,1:1 (titel, ochtend), gemeten op 390, 1024, 1280, 1440 en 1920 px.

**Getest**
- `npm test`: 614 groen. Volledige browsertests: 382 groen, 37 overgeslagen. Typecheck en lint schoon.
- Nieuw: de poster ligt op tien breedtes (320 tot 1920 px) binnen 1 px van de foto in de opening van de lijst; de juiste foto per uur; een foto die
  niet laadt; alle bestanden zonder metadata.

**Open**
- Lighthouse op de preview zelf, na de push.
- Martijn bekijkt de preview en beslist.

## Kleinere lettertypes: klaar (23 december 2026)

Opdracht van Martijn in de chat, branch `lettertypes/2026-12-23` vanaf `main`.

**Klaar**
- 14 lettertypes als WOFF2 van 18 tot 31 kB (waren 68 tot 319 kB), gemaakt met `npm run fonts`. Vooraf geladen: drie, op pagina's met de slogan vier.
- De TTF-bestanden zijn onveranderd (checksum vergeleken) en aan de code voor PDF en PNG is niets gewijzigd.

**Gemeten met Lighthouse 13, in de container** (productiebuild op localhost, 3 keer, mediaan; overal CLS 0 en toegankelijkheid 100)

| | Score voor | Score na | LCP voor | LCP na | Geladen voor | Geladen na |
|---|---|---|---|---|---|---|
| Home, gsm | 78 | 98 | 5,9 s | 2,3 s | 1815 kB | 589 kB |
| Home, computer | 98 | 100 | 1,1 s | 0,6 s | 1793 kB | 567 kB |
| Editor, gsm | 96 | 100 | 0,9 s | 0,9 s | 1672 kB | 424 kB |
| Editor, computer | 100 | 100 | 0,2 s | 0,2 s | 1732 kB | 483 kB |

**Screenshots voor en na** (390 en 1440 px: home, editor met route, poster, Zone 2, formaten, vragen)
- Pixel voor pixel gelijk en geen enkel blok verschoven. Eén uitzondering: op gsm staat de tekst "300 m" in de keuzelijst van de privacyzone in de
  editor 1 px lager. De oorzaak is niet uitgezocht.

**Getest**
- `npm test`: 616 groen. Volledige browsertests: 368 groen, 35 overgeslagen. Typecheck en lint schoon.

## Hero-branch bijgewerkt met de kleinere lettertypes (23 december 2026)

`origin/main` (met `lettertypes/2026-12-23`) is in `hero-scene/2026-12-23` gemerged. De hero laadt nu ook Montserrat 800 vooraf, voor de grote titel.

**Lighthouse 13, in de container** (homepage, productiebuild op localhost, 3 keer, mediaan; CLS 0 en toegankelijkheid 100)

| Hero met foto | Score | LCP |
|---|---|---|
| Gsm, met de oude lettertypes | 79 | 5,6 s |
| Gsm, nu | 98 | 2,4 s |
| Computer, met de oude lettertypes | 99 | 1,0 s |
| Computer, nu | 100 | 0,5 s |

**Getest**
- `npm test`: 630 groen. Volledige browsertests: 382 groen, 37 overgeslagen. Typecheck en lint schoon.

## Kortingscodes met eigen bedrag en keuze van de lijst: klaar op de branch, test op de preview staat open (23 december 2026)

Opdracht `docs/opdrachten/kortingscodes-2026-12-23.md`, branch `kortingscodes/2026-12-23` vanaf `origin/main`.

**Klaar**
- Per code kies je in Beheer → Kortingscodes een vaste eindprijs of een bedrag af (€ 1 tot € 200), en of ze geldt zonder lijst, met lijst of voor allebei.
- Onder elke code staat een samenvatting, bv. "€ 5 korting · met lijst". Bestaande codes blijven € 1, zonder lijst.
- Het juiste bedrag staat in de checkout, bij Mollie, in de mails en in het beheer; de export gebruikt hetzelfde bewaarde bedrag. Er blijft altijd
  minstens € 1 te betalen bij een bedrag af.

**Getest** (lokaal, alles in nepmodus)
- `npm test`: 638 groen. Volledige browsertests: 388 groen, 37 overgeslagen. Typecheck en lint schoon. Na de volledige reeks is alleen de samenvatting
  in de lijst verplaatst (van een eigen kolom naar onder de code); daarna zijn de browsertests van de kortingscodes opnieuw gedraaid: 14 groen.

**Open**
- Migratie `0009_kortingscodes_bedrag_en_lijst` is op 23 december 2026 uitgevoerd op de preview-database, met toestemming van Martijn (10 van de 10).
- Na het pushen op de preview een code van € 5 voor met lijst testen (stappen in `docs/lancering.md`).
- Dezelfde migratie is op 23 december 2026 ook op productie uitgevoerd, met toestemming van Martijn (10 van de 10). De merge naar `main` kan na de test op de preview.

## Hangende bestelpagina in het beheer: opgelost op de branch, nog niet op productie bevestigd (23 december 2026)

Melding van Martijn in de chat, branch `database-hangt/2026-12-23` vanaf `origin/main`.

**Klaar**
- Eén query tegelijk per databaseverbinding, en een tijdslimiet op elke query (zie `docs/beslissingen.md`).
- Migratie `0010_statement_timeout` uitgevoerd op de **preview** (11 van de 11), met toestemming van Martijn; nog niet op productie. Nagekeken: een
  nieuwe verbinding krijgt 10 s; een verbinding die de pooler al openhield, houdt 2 minuten tot ze vernieuwd wordt. De code werkt met en zonder die migratie.

**Nagebootst** (lokaal, met een echte Postgres 19 en een eigen model van de fout in de pooler, niet met Supavisor zelf)
- Oude instellingen: de vragen van de bestelpagina hangen, op "active" met "ClientRead" zoals op productie. Nieuwe: 20 keer op rij goed.

**Getest**
- `npm test`: 643 groen, waaronder nieuw `tests/unit/database-verbinding.test.ts`. Typecheck en lint schoon. Browsertests van beheer, bestellen en
  kortingscodes op desktop: 38 groen (op de lokale database; de volledige reeks is niet gedraaid).

**Open**
- Na de merge op productie opvolgen of er nog queries lang op "active" met "ClientRead" staan.
- Migratie `0010` op productie, met toestemming van Martijn.
- Mail (Resend) en Supabase (login en opslag) hebben in onze code geen eigen tijdslimiet.

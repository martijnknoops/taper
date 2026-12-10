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

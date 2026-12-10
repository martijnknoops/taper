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

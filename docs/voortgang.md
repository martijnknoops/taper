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

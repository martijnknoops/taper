# Taper – webshop voor route-posters (collectie Zone 2)

Elke kilometer verdient een plek. Deze repository bevat de volledige webshop: website, poster-editor, bestellen en betalen,
klantmails, beheeromgeving en de koppeling met de drukker.

Zolang er geen sleutels zijn, draait **alles in nepmodus**: er gaat geen geld, geen mail en geen printorder de deur uit.

## Lokaal starten

Nodig: Node.js 22 of nieuwer.

```bash
npm install
npm run db:seed      # optioneel: testbestellingen in alle statussen
npm run dev          # http://localhost:3000
```

De lokale database (PGlite, een volwaardige Postgres in een map) staat in `.data/pglite` en wordt bij de start
automatisch bijgewerkt. Alles in `.data/` blijft lokaal en gaat nooit naar Git.

Belangrijk: de lokale database kan maar door één programma tegelijk geopend worden. Stop `npm run dev` voor je
`npm run db:seed` of `npm run test:e2e` draait.

### Beheer lokaal

Ga naar <http://localhost:3000/beheer> en klik op **Dev-login**. Die knop bestaat alleen lokaal en alleen zolang er
geen Supabase-sleutels zijn. Op Vercel bestaat hij nooit.

## Commando's

| Commando | Wat het doet |
|---|---|
| `npm run dev` | Lokaal starten, alles in nepmodus |
| `npm test` | Logica-tests (Vitest): prijzen, statussen, GPX/FIT, verhaalcontrole, webhooks |
| `npm run test:e2e` | Volledige stromen in een browser (Playwright), op desktop en mobiel, plus de layoutcontrole op 10 schermmaten (screenshots in `test-results/screens/`) |
| `npm run db:migrate:local` | Lokale database bijwerken |
| `npm run db:seed` | Lokale database leegmaken en vullen met testdata |
| `npm run db:generate` | Nieuwe migratie maken na een wijziging in `db/schema.ts` |
| `npm run db:migrate:remote -- --doel=preview` (of `--doel=productie`) | Migraties op een **echte** database (Supabase) via `DATABASE_MIGRATION_URL_PREVIEW` of `DATABASE_MIGRATION_URL_PRODUCTIE` (poort 5432, uit `.env.local`). Toont doel, host en openstaande migraties; vraagt "ja" (preview) of "productie". Alleen met toestemming |
| `npm run print:voorbeeld` | Voorbeeld-printbestand (PDF) in `.data/voorbeeld-printbestand.pdf` |
| `npm run build` | Productiebuild (zoals op Vercel) |
| `npm run lint` / `npm run typecheck` | Codecontrole |

## De modi

Elke koppeling heeft een schakelaar in de omgevingsvariabelen. **Zonder sleutel draait altijd de nepmodus**, wat de
schakelaar ook zegt. De effectieve modus staat in het beheer onder "Systeem".

| Schakelaar | Waarden | Nepmodus (zonder sleutel) |
|---|---|---|
| `SHOP_MODE` | `test`, `live` | Testbanner "er wordt nog niets verkocht". Alleen `live` als ook betalingen live zijn |
| `PAYMENTS_MODE` | `mock`, `test`, `live` | Nep-betaalpagina `/dev/betaling` met knoppen betaald, mislukt, verlopen, geannuleerd |
| `EMAIL_MODE` | `mock`, `live` | Mails komen in `.data/outbox/` en in het beheer onder "Uitgaande mails" |
| `PRINT_MODE` | `mock`, `draft`, `live` | Dry-run: het volledige Gelato-verzoek wordt gelogd, niets verstuurd |
| `PRINT_PARTNER` | `gelato`, `printumo` | Gelato. Printumo op de preview: sandbox-sleutel en `PRINTUMO_SANDBOX=true` nodig. Op productie: alleen met `PRINTUMO_PRODUCTION=ja` en zonder `PRINTUMO_SANDBOX` |
| `AI_MODE` | `mock`, `live` | Het sjabloonverhaal uit de testpagina |
| `ANALYTICS_MODE` | `off`, `live` | Uit. `live` = eigen telling van paginabezoeken, zonder cookies |
| Supabase-sleutels | – | Dev-login en bestanden in `.data/files/` |
| `DATABASE_URL` | – | Lokale PGlite in `.data/pglite` |

Extra veiligheden: een Mollie-sleutel die niet bij de modus past (bv. `test_` met `PAYMENTS_MODE=live`) valt terug op
nepbetalingen, en een conceptorder bij de drukker kan alleen bevestigd worden met `PRINT_MODE=live`.

## Sleutels toevoegen (fase 8)

1. Kopieer `.env.example` naar `.env.local` en vul de sleutels daar in. `.env.local` komt nooit in Git.
2. Zet dezelfde variabelen in Vercel: Project → Settings → Environment Variables.
3. Zet de bijhorende `*_MODE` pas op `test` of `live` als je dat bewust wil.

Claude Code leest of wijzigt `.env.local` nooit; dat doe je zelf.

## Tests

- `npm test` draait zonder netwerk en zonder sleutels, op een database in het geheugen.
- `npm run test:e2e` start zelf een server op poort 3100 met een eigen datamap (`.data/e2e`) en de seed-data, en een
  tweede server op poort 3101 met Google Tag Manager aan (test-ID, `.data/e2e-tracking`) voor de tracking-tests. Een aparte server op poort 3103
  draait met Printumo als drukker (dry-run).
  Aanvragen naar Google worden in die tests onderschept en geblokkeerd.
  Op je Mac installeer je de browser eenmalig met `npx playwright install chromium`.
  In de dev container zit de browser al in het image (`/opt/ms-playwright`, zie `.devcontainer/Dockerfile`), omdat de
  firewall de download achteraf kan blokkeren. Na een upgrade van `@playwright/test` pas je de versie in de Dockerfile
  mee aan en bouw je de container opnieuw. Een andere Chromium gebruiken kan met het pad in `PW_CHROMIUM_PATH`.

## Mappen

- `app/` – pagina's en API-routes (Next.js App Router). `(site)` is de publieke site, `beheer` de beheeromgeving.
- `components/` – React-onderdelen (site, editor, beheer).
- `lib/` – logica: prijzen (`lib/pricing.ts`), statussen (`lib/orders/status.ts`), routes en GPX/FIT, poster, verhaal.
- `lib/integrations/<dienst>/` – per externe dienst een `index.ts` (keuze), `mock.ts` en `live.ts`.
- `db/` – databaseschema (Drizzle) en migraties.
- `emails/` – mailsjablonen (React Email).
- `tests/` – `unit/` (Vitest), `e2e/` (Playwright), `fixtures/` (zelf gegenereerde GPX/FIT).
- `docs/` – briefing, beslissingen (`beslissingen.md`), voortgang (`voortgang.md`) en lanceringschecklist (`lancering.md`).

## Juridische pagina's

`/voorwaarden`, `/privacy`, `/cookies` en `/verzending-en-retour` zijn **concepten** en staan zo gemarkeerd op de site.
Laat ze nakijken door een jurist en vul de `TODO`'s in (bedrijfsgegevens, termijnen) voor de lancering.

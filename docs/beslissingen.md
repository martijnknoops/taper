# Beslissingen

Keuzes die Claude Code zelfstandig maakte binnen het stappenplan. Per keuze: datum, keuze, waarom, alternatief.

## Fase 1: Fundament

**2026-12-10: Next.js 16.5 met Turbopack, zonder "Cache Components".**
Waarom: de nieuwste stabiele versie; de standaardinstellingen zijn het eenvoudigst. De shop toont vooral actuele data
(bestellingen, statussen), dus caching levert weinig op.
Alternatief: Cache Components aanzetten voor de statische pagina's. Kan later.

**2026-12-10: Next.js-documentatie uit het npm-pakket (`node_modules/next/dist/docs`) in plaats van nextjs.org.**
Waarom: nextjs.org is vanuit de container niet bereikbaar (firewall). Het pakket bevat dezelfde documentatie voor
exact de geïnstalleerde versie.

**2026-12-10: Mollie via `mollie-api-typescript` in plaats van `@mollie/api-client`.**
Waarom: Mollie markeert `@mollie/api-client` als "deprecated / maintenance mode" en verwijst naar dit nieuwe officiële
pakket. Het is dezelfde dienst en dezelfde API; voor jou verandert er niets.
Alternatief: het oude pakket (werkt nog, maar krijgt geen updates meer).

**2026-12-10: Lettertypes lokaal in `public/fonts/` (TTF, OFL-licentie) in plaats van via Google Fonts.**
Waarom: dezelfde bestanden worden in de browser én in het print-PDF gebruikt (voorbeeld = print), en bezoekers
maken geen verbinding met Google (privacy). Archivo zit erin als vaste "extra-condensed" variant, zoals op de testpagina.

**2026-12-10: Lokale database opent automatisch met migraties; slot tegen twee processen tegelijk.**
Waarom: `npm run dev` moet zonder extra stappen werken. PGlite kan maar door één proces geopend worden; een tweede
proces (bv. `db:seed` terwijl `dev` draait) krijgt een duidelijke melding in plaats van een kapotte database.
Op Supabase gebeurt nooit iets automatisch: daar alleen `db:migrate:remote`, met toestemming en bevestiging.

**2026-12-10: Nep-Mollie bewaart zijn betalingen in een eigen tabel `mock_payments`.**
Waarom: zo gedraagt de nepmodus zich als een echte externe dienst (eigen status, verloopt na 15 minuten, webhook met
alleen een id). De tabel bestaat ook in productie maar blijft daar leeg.
Alternatief: een JSON-bestand in `.data/`. Werkt niet als er twee verzoeken tegelijk komen.

**2026-12-10: Statusregels per "actor" (Mollie, systeem, drukker, beheer, klant).**
Waarom: zo is technisch afgedwongen dat alleen de Mollie-webhook een bestelling op `betaald` kan zetten (ook het
beheer kan dat niet), en dat `drukker_onzeker` alleen door een mens opgelost wordt.

**2026-12-10: De route wordt bewaard als vorm in meters ten opzichte van een willekeurig punt, zonder GPS-coördinaten.**
Waarom: de poster heeft geen echte kaart nodig (de achtergrond is een patroon), dus we bewaren geen enkele
lengte- of breedtegraad. Dat is strenger dan het stappenplan vraagt en beschermt het thuisadres extra.
Gevolg: de vermelding "Kaartdata © OpenStreetMap" van de testpagina valt weg, want er wordt geen kaartdata gebruikt.

**2026-12-10: Verzending naar Nederland voorlopig € 0 (zoals België) in `lib/pricing.ts`, gemarkeerd als TODO.**
Waarom: de briefing noemt alleen "levering in België inbegrepen". Een andere prijs zou verzonnen zijn. Er wordt niets
verkocht zolang `SHOP_MODE=test`. **Open vraag aan Martijn.**

**2026-12-10: Cadeauverpakking en digitale versie hebben nog geen prijs (`null`) en zijn dus niet bestelbaar.**
Waarom: de briefing zegt "prijs volgt" / "nog te bepalen". De opties staan zichtbaar met "volgt".

**2026-12-10: Dev-login alleen als er geen Supabase-sleutels zijn, `NODE_ENV` niet `production` is en het niet op Vercel draait.**
Waarom: drie onafhankelijke voorwaarden, zodat de knop nooit per ongeluk online staat.

**2026-12-10: Extra omgevingsvariabelen `APP_SECRET`, `TAPER_DATA_DIR`, `PRINT_BLEED_MM`, `AI_MAX_REQUESTS_PER_HOUR`.**
Waarom: geheim voor ondertekende links en anonieme tellers, en instelbare waarden die het stappenplan vraagt
(afloopmarge, maximum aantal AI-aanvragen). Allemaal optioneel, met een veilige standaardwaarde.

**2026-12-10: Playwright-tests op Chromium; in de container een Chromium headless shell van Playwright's eigen CDN.**
Waarom: de gewone Chromium-download (Google) wordt door de firewall geblokkeerd, en Firefox/WebKit missen
systeembibliotheken die zonder `sudo` niet te installeren zijn. Op je Mac werkt `npx playwright install chromium` gewoon.

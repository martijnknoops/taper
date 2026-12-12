# Fase 10: etalagemodus om taper.be zonder sleutels online te zetten

**Datum:** 12 december 2026
**Opdrachtgever:** Martijn (goedgekeurd in de chat met Claude)
**Leidend:** `CLAUDE.md`, `STAPPENPLAN.md` en `docs/briefing-taper-zone2.md`. Werk zelfstandig volgens `CLAUDE.md`, commit per stap, tests groen voor je afrondt, werk `docs/voortgang.md`, `docs/beslissingen.md` en `docs/lancering.md` bij.

## Doel
De site komt publiek online op taper.be (Vercel, Hobby-abonnement) **zonder enige sleutel**. Bezoekers kunnen alles bekijken en de editor gebruiken. Er wordt niets verkocht, niets opgeslagen en niets verstuurd en zoekmachines indexeren de site niet. Beslissingen van Martijn: publiek zichtbaar, wachtlijst uit, niet indexeren.

## Nieuwe schakelaar
`SITE_MODE` met waarden `winkel` (standaard, huidig gedrag) en `etalage`. Valideren in `lib/env.ts`, tonen in Beheer → Systeem, toevoegen aan `.env.example`.

## Gedrag in `SITE_MODE=etalage`
1. **Pagina's:** alle publieke pagina's werken zoals nu, met de testbanner ("Testversie: er wordt nog niets verkocht").
2. **Editor:** werkt volledig in de browser (GPX/FIT, stijlen, prijs live zichtbaar als "voorlopige prijs"). Het verhaal komt uit het sjabloon, zonder serveraanroep die een database of bestand nodig heeft. De knop "Bestellen" wordt "Bestellen kan binnenkort" (niet klikbaar, met korte uitleg).
3. **Bestellen en betalen uit, op de server:** `/bestellen`, `/bestelling/*`, alle bestel- en betaalacties en API-routes (ook de Mollie- en Gelato-webhooks) geven 404 of weigeren, ook bij een rechtstreeks verzoek.
4. **Wachtlijst en contactformulier uit:** formulieren verdwijnen, in de plaats komt een korte tekst ("De wachtlijst opent binnenkort." / "Contact opnemen kan binnenkort."). Geen e-mailadres tonen zolang Martijn dat niet bevestigt. De server-acties weigeren ook bij een rechtstreeks verzoek.
5. **Afgeschermd:** `/beheer/*` en `/dev/*` geven 404.
6. **Geen opslag:** in etalagemodus wordt de database nooit geopend en wordt er niets naar schijf geschreven (ook geen `app-secret`, outbox of bestanden). De cookievrije teller en GTM blijven uit, ongeacht `ANALYTICS_MODE` en `TRACKING_MODE`.

## Niet indexeren (geldt altijd zolang `SHOP_MODE` niet `live` is)
Bevinding: nu blokkeert `app/robots.ts` alles met `Disallow: /`. Volgens Google Search Central is robots.txt geen manier om een pagina uit Google te houden; daarvoor dient `noindex` en Google moet de pagina kunnen ophalen om `noindex` te zien. Dus:
- **robots.txt:** crawlen toestaan (`Allow: /`) zolang `SHOP_MODE` niet `live` is, zonder sitemap.
- **`X-Robots-Tag: noindex, nofollow`** als HTTP-header op elke respons (pagina's, afbeeldingen, Open Graph-afbeelding, alles).
- **`<meta name="robots" content="noindex, nofollow">`** via de Next.js-metadata in de root-layout.
- **Sitemap:** 404 zolang `SHOP_MODE` niet `live` is.
- Zodra `SHOP_MODE=live`: het huidige live-gedrag van robots en sitemap terug, geen noindex.
Lees eerst https://developers.google.com/search/docs/crawling-indexing/block-indexing en noteer de URL in de code.

## Klaar als
- Vitest: `SITE_MODE` validatie; in etalage weigeren alle bestel-, betaal-, wachtlijst- en contactacties; noindex-logica per combinatie van `SITE_MODE` en `SHOP_MODE`.
- Playwright op een productiebuild (`npm run build` + `npm start`) met `SITE_MODE=etalage`, zonder sleutels en met een **alleen-lezen** datamap (`TAPER_DATA_DIR` naar een map zonder schrijfrechten, om Vercel na te bootsen):
  - alle publieke pagina's laden zonder fouten op desktop en mobiel;
  - editor: GPX-upload werkt, knop toont "Bestellen kan binnenkort";
  - rechtstreekse POST-verzoeken naar bestellen, betalen, webhooks, wachtlijst en contact worden geweigerd;
  - `/beheer`, `/dev/betaling`, `/bestellen`, `/sitemap.xml` geven 404;
  - elke respons heeft `X-Robots-Tag: noindex, nofollow`, de HTML bevat de meta-tag, robots.txt staat crawlen toe;
  - er wordt geen enkel bestand geschreven en geen databaseverbinding geopend.
- De bestaande testsuite (`SITE_MODE=winkel`) blijft groen.

## Vercel-voorbereiding (documenteren, niet uitvoeren)
Schrijf in `docs/lancering.md` een sectie "Etalage op taper.be" met de omgevingsvariabelen die Martijn in Vercel zet:
```
SITE_MODE=etalage
SHOP_MODE=test
NEXT_PUBLIC_SITE_URL=https://taper.be
```
Alle andere variabelen blijven leeg. Controleer dat `npm run build` slaagt met alleen deze drie.

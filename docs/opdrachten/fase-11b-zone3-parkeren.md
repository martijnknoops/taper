# Fase 11b: Zone 3 parkeren (verbergen, code behouden)

**Datum:** 14 december 2026
**Opdrachtgever:** Martijn (goedgekeurd in de chat met Claude)
**Leidend:** `CLAUDE.md`. Werk zelfstandig, commit per stap, tests groen voor je afrondt, werk `docs/voortgang.md` en `docs/beslissingen.md` bij.

## Werkwijze
Werk verder op de bestaande branch **`fase-11-zone3-meerdere-routes`** (niet op `main`). Martijn pusht daarna dezelfde branch en bekijkt de preview opnieuw.

## Besluit van Martijn
Zone 3 met hoogtelijnen overtuigt niet ("het maakt het allemaal wat onduidelijk"). Zone 3 wordt **geparkeerd**: de code blijft bestaan, maar niets ervan is zichtbaar of te gebruiken voor bezoekers. Een latere Zone 3 kan een andere vorm krijgen (bv. een stadskaart); dat is nu niet aan de orde.

**Blijft wel, ongewijzigd:** wachtlijst en sokken weg, meerdere routes in Zone 2 (onderdelen en etappes, één kaart en raster), staand en liggend, alles uit deel A en C van fase 11.

## Wat te doen
1. **Eén schakelaar in de code**, geen omgevingsvariabele: bv. `export const ZONE3_ENABLED = false` in een configuratiebestand onder `lib/`. Reden: het is een productkeuze, geen instelling per omgeving; een wijziging gaat via Git en review.
2. Met de schakelaar uit:
   - `/zone-3` geeft 404 en staat niet in sitemap, menu, footer of startpagina.
   - De editor toont geen keuze tussen collecties; alles is Zone 2. Een link of opgeslagen configuratie met `collection: 'zone3'` wordt niet aanvaard: de editor valt terug op Zone 2 en de server weigert een bestelling met `zone3`.
   - Prijstabellen en teksten vermelden Zone 3 nergens. Zoek op "Zone 3", "zone-3", "zone3" en "hoogtelijn" in alles wat een bezoeker ziet (pagina's, componenten, mails, juridische concepten, Open Graph) en haal het weg of maak het afhankelijk van de schakelaar.
   - De prijzen voor Zone 3 blijven `null` in `lib/pricing.ts`; vermeld in `docs/prijzen-aanpassen.md` dat ze pas relevant zijn als Zone 3 terugkomt.
3. **Code en tests van Zone 3 blijven**, met de schakelaar aan binnen die tests (zodat ze niet verouderen). Voeg tests toe die bewijzen dat met de schakelaar uit niets van Zone 3 bereikbaar of zichtbaar is.
4. Noteer het besluit in `docs/beslissingen.md` (datum, reden, hoe Zone 3 later weer aan te zetten).

## Klaar als
- Vitest: met `ZONE3_ENABLED=false` weigert de server een Zone 3-bestelling en valt de editorconfiguratie terug op Zone 2; met de schakelaar aan slagen de bestaande Zone 3-tests.
- Playwright (desktop en mobiel, winkel- en etalagemodus): `/zone-3` geeft 404; geen enkele zichtbare vermelding van Zone 3 of hoogtelijnen op de publieke pagina's (zoektest op de HTML); meerdere routes en staand/liggend werken nog zoals in fase 11.
- Productiebuild slaagt, alle tests groen.
- Meld wanneer de branch klaar is om opnieuw te pushen, met een korte checklist voor de preview.

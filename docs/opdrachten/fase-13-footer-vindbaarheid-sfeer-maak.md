# Fase 13: socials, vindbaarheid, sfeerbeelden en opties op MAAK

**Opdrachtgever:** Martijn (besloten in de chat met Claude, 15 december 2026)
**Branch:** werk verder op `fase-12-paginas-ux-testkoppeling` (niet naar `main`). Zo testen we alles samen op dezelfde preview.
**Regels:** geen verzonnen claims (geen reviews, sterren, aantallen klanten), geen sleutels in code, `lib/pricing.ts` niet aanpassen. Commit op de branch; Martijn pusht zelf.

## A. Socials in de footer
- Instagram: `https://www.instagram.com/taper.be/` (bevestigd door Martijn).
- Facebook bestaat nog niet: **niet tonen**. Zet de links op één plek (bv. `lib/site.ts`, `SOCIAL_LINKS`) zodat Facebook later met één regel kan worden toegevoegd; een lege link wordt nergens getoond.
- Icoon als eenvoudige inline SVG (geen externe iconenbibliotheek of script van Instagram/Meta laden: geen tracking zonder toestemming). Toegankelijke naam ("Taper op Instagram"), `rel="noopener"`, opent in nieuw tabblad, focus zichtbaar, minstens 44 × 44 px klikvlak.

## B. Vindbaarheid: Google (SEO) en AI-zoekmachines (GEO), ook regionaal
De site staat in etalage op noindex. **Dat blijft zo.** Alles hieronder bereidt de winkel-modus voor; noindex wordt pas weggehaald bij de lancering.
1. **Per pagina** een unieke `title` en `description` (Nederlands, Belgisch-Nederlands woordgebruik), canonieke URL op `https://www.taper.be`, Open Graph-gegevens. Geef een tabel van alle pagina's met titel en beschrijving in je slotbericht, zodat Martijn ze kan nalezen.
2. **Gestructureerde gegevens (JSON-LD):**
   - `Organization` met naam, logo, URL en `sameAs` met alleen de Instagram-link.
   - `Product` met `offers` op `/zone-2` en `/formaten`, prijzen **berekend uit `lib/pricing.ts`** (nooit hard), valuta EUR, levering naar BE en NL. **Geen** `aggregateRating` of `review` (die bestaan niet).
   - `FAQPage` op `/vragen`, met exact dezelfde vragen en antwoorden als op de pagina.
   - `BreadcrumbList` waar er een kruimelpad is.
   - Alleen uitgeven als `SITE_MODE=winkel` of overal, maar test met de Rich Results-validatie-uitvoer in een unittest (geldige JSON, verplichte velden).
3. **Inhoud die AI-zoekmachines goed kunnen citeren:** op de belangrijkste pagina's (home, zone-2, formaten, vragen) een korte, feitelijke alinea bovenaan die rechtstreeks antwoordt op: wat is Taper, voor wie, welke formaten, wat kost het, levering waarheen en hoe snel (alleen wat al vaststaat in de code en de docs; wat onbekend is laat je weg). Echte koppen (h1–h3 in volgorde), lijsten waar het lijsten zijn.
4. **Regionaal:** gebruik de bestaande pagina `/wedstrijden` en de teksten om te noemen voor welke regio's Taper levert (België en Nederland). **Geen** aparte "poster Gent / poster Hasselt"-pagina's met dezelfde tekst (dat ziet Google als spam). Wel: een paar concrete voorbeelden van bekende wedstrijden als tekst, zonder logo's of namen van organisatoren als partner te suggereren. Leg in `docs/beslissingen.md` vast welke wedstrijden je noemt en waarom; Martijn keurt goed.
5. `sitemap.ts` en `robots.ts`: alle publieke pagina's in de sitemap, beheer en dev uitgesloten. Controleer dat robots.txt in etalage crawlen toelaat maar de pagina's noindex blijven (zoals in fase 10).
6. Optioneel, met vermelding van de twijfel: `public/llms.txt` met een korte beschrijving en links. Het nut is onzeker (niet alle AI-diensten gebruiken het); doe het alleen als het niets kost aan onderhoud en noteer dat in `docs/beslissingen.md`.

## C. Sfeerbeelden (poster in living of sportruimte)
- Martijn levert zelf de foto's (dezelfde als op Instagram) in `public/sfeer/` (map aanmaken met een `README.md` die uitlegt wat erin moet: bestandsnaam, liggend/staand, minstens 2000 px breed).
- **Privacy:** verwijder bij het verwerken alle metadata (EXIF, ook GPS-locatie) uit de beelden. Zet een script `scripts/sfeer-verwerken.ts` dat de originelen omzet naar geoptimaliseerde WebP/AVIF in de juiste breedtes, zonder metadata, en de originelen niet in Git zet (`.gitignore` voor `public/sfeer/origineel/`).
- Gebruik `next/image` met juiste `sizes`, lazy loading behalve het eerste beeld boven de vouw.
- Plaatsen: een sfeerbeeld op de home (onder de hero of als tweede blok), een kleine galerij van 3 tot 6 beelden op `/zone-2`, en één beeld op `/formaten` om de grootte van 30 × 40 en 50 × 70 aan de muur te tonen.
- **Zolang er geen beelden zijn:** toon niets (geen grijze vakken, geen stockfoto's, geen gegenereerde beelden). De blokken verschijnen automatisch zodra er bestanden in de map staan.
- Alt-teksten: laat ze in één bestand (`content/sfeer.ts`) staan met een TODO per beeld; **Martijn vult ze in** (niet zelf verzinnen wat erop staat).

## D. MAAK-pagina: opties zichtbaar maken (keuze: "verdelen over de stappen")
Het ingeklapte blok "Meer opties" verdwijnt. Nieuwe volgorde, alle stappen altijd open:
1. **Route** (ongewijzigd)
2. **Stijl**: stijl, **lettertype**, **kaartachtergrond**
3. **Je verhaal** (ongewijzigd)
4. **Teksten**: titel, datum en plaats, naam, boodschap, en **Cijfers op de poster** (afstand, tijd, tempo of snelheid, hoogtemeters)
5. **Kaart en route** (nieuw): kleur van de route, lijndikte, markeringen, kilometermarkers, hoogteprofiel, plaats van de titel
6. **Formaat en afwerking** (was 5)

Voorwaarden:
- Bestaande verbergregels blijven werken (Zone 3 aan, meerdere routes, liggend: titelplaats). Wordt een stap daardoor leeg, dan verberg je de hele stap en schuift de nummering op.
- Elke stap krijgt een korte uitleg in één regel onder de kop, zoals stap 3 nu heeft.
- Het voorbeeld van de poster moet bij elke wijziging zichtbaar blijven; controleer dat op 360, 390 en 768 px breed (de bestaande knop "toon voorbeeld" op kleine schermen blijft).
- Geen extra klikken nodig om een optie te vinden; geen tabbladen of nieuwe uitklapblokken.
- Pas de browsertests aan (`tests/e2e`) en voeg een test toe die nagaat dat elke optie zichtbaar is zonder iets open te klikken.
- Herhaal de layouttests uit fase 12 (10 breedtes, licht en donker) voor `/maak`, de footer en de pagina's met sfeerbeelden.

## Klaar als
- Alle tests groen, typecheck en lint schoon.
- Slotbericht met: tabel titels en beschrijvingen per pagina, lijst met JSON-LD per pagina, welke wedstrijden genoemd worden, wat Martijn nog moet doen (foto's in `public/sfeer/`, alt-teksten, wedstrijden goedkeuren).
- `docs/voortgang.md` en `docs/beslissingen.md` bijgewerkt.

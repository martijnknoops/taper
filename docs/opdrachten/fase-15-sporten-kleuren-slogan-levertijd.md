# Fase 15: sportkeuze, kleuren, slogan en levertijd

**Opdrachtgever:** Martijn (chat met Claude, 16 december 2026)
**Branch:** verder op `fase-12-paginas-ux-testkoppeling` (niet naar `main`).
**Regels:** geen sleutels in code, `lib/pricing.ts` niet aanpassen, geen verzonnen claims of beloftes. Commit op de branch; Martijn pusht zelf. Vraag Martijn eerst toestemming voor alles wat de externe database wijzigt (migraties op Supabase).

## A. Sport kiezen na het uploaden
Nu herkent de bestandslezer alleen lopen, fietsen en zwemmen; bij meerdere routes kan je kiezen uit zwemmen, fietsen, lopen of "andere sport".
- Na het uploaden kiest de klant de sport uit een lijst: **Wandelen, Lopen, Fietsen, Zwemmen**. (Skiën en snowboarden bewust **niet**: liftritten en tempo maken de cijfers misleidend.)
- Voorinvullen uit het bestand als dat kan (GPX `type`, FIT `sport`; wandelen ook herkennen: `walk`, `hike`, `hiking`, `wandel`). De klant kan altijd wijzigen. Geen herkenning = geen voorkeuze, de klant kiest.
- Bij meerdere routes: dezelfde lijst per onderdeel of etappe, plus "Andere sport" zoals nu.
- Wat de sport verandert (zelfde render voor voorvertoning en PDF):
  - **Wandelen:** standaard **geen** tempo op de poster (wel aan te zetten); afstand, tijd en hoogtemeters wel. Markering "snelste km" uit bij wandelen; "zwaarste km" (meeste stijging) mag blijven.
  - **Lopen:** min/km zoals nu. **Fietsen:** km/u zoals nu. **Zwemmen:** zoals nu.
  - Het verhaalvoorstel (`lib/story`) gebruikt de gekozen sport in zijn woorden (geen "liep je" bij een wandeling of fietstocht). Controleer alle zinnen per sport.
- Teksten op de site: waar nu "lopen, fietsen, zwemmen" of gelijkaardig staat, wandelen toevoegen. Niet spreken van alleen "hiking"; gebruik "wandelen" (en "wandeltocht" of "trektocht" waar het past).
- Opslag van een ontwerp en een bestelling bewaart de gekozen sport. Als dat een databasewijziging vraagt: aparte migratie, en **vraag Martijn toestemming** voor je ze op Supabase draait.

## B. Zes kleuropties, nieuwe namen
De vijf stijlen krijgen beschrijvende namen en er komt er één bij. **Interne sleutels blijven ongewijzigd** (bestaande ontwerpen, bestellingen en tests blijven werken); alleen de labels veranderen.

| Interne sleutel | Nieuw label | Papier |
|---|---|---|
| basis | Krijtwit | #f6f4ef |
| nachtrit | Nachtblauw | #111a2e |
| baanronde | Kobalt | #2c56b8 |
| bospad | Bosgroen | #1f3b2d |
| ochtendloop | Perzik | #fbe4d6 |
| antraciet (nieuw) | Antraciet | donkergrijs, voorstel #2b2d31 |

- Antraciet: voorstel inkt #f2f1ec, lijn en accent Taper-oranje #f25c1f, trage stukken #8a8d93, markering #f25c1f met witte tekst. Lettertype en kaartachtergrond kies je in de lijn van Nachtblauw. Controleer contrast (WCAG AA voor tekst op de poster) en pas zo nodig aan; noteer de definitieve kleuren in `docs/beslissingen.md`.
- Ook Zone 3 (geparkeerd) niet breken.
- Zet een TODO in `docs/lancering.md`: "Testprint van Antraciet (en Kobalt) bestellen voor de lancering: felle en donkere kleuren drukken anders af dan op het scherm."
- Overal waar de oude namen staan (editor, `/formaten`, `/zone-2`, voorbeeldposters, alt-teksten, gestructureerde gegevens): nieuwe labels.

## C. Slogan
"Rust is ook training" wordt overal **"Elke kilometer verdient een plek."** Gevonden op: homepage, `/over`, `app/layout.tsx`, footer, `app/opengraph-image.tsx`. Zoek ook in teksten, tests en docs. Als `/over` de merknaam "Taper" uitlegde met de oude slogan: laat de uitleg van de naam staan in gewone woorden, zonder de oude slogan, en toon Martijn de nieuwe zin in je slotbericht.

## D. Levertijd
Nu staat nergens een levertijd (bewust, want onbekend). De Gelato Quote API (`POST /v4/orders:quote`) geeft per verzendmethode `minDeliveryDays`, `maxDeliveryDays`, `minDeliveryDate` en `maxDeliveryDate`.
1. **Bij het bestellen:** zodra het adres (land, postcode) gekend is, vraag een quote op voor de inhoud van het mandje en toon **"Verwachte levering: tussen [datum] en [datum]"** (Nederlandse datumnotatie). Kies de verzendmethode die de bestelling straks ook echt gebruikt; leg die keuze vast.
   - Mislukt de quote of duurt ze te lang (bv. > 4 s): toon de algemene termijn uit punt 3, nooit een verzonnen datum, en blokkeer het bestellen niet.
   - Ga na in de Gelato-documentatie of die dagen de productietijd al bevatten; noteer het met bron in `docs/beslissingen.md`.
2. **Bevestigingsmail en bestelpagina:** dezelfde verwachte periode, opgeslagen bij de bestelling op het moment van betalen.
3. **Algemene termijn** op `/verzending-en-retour`, in `ShortFacts` en de veelgestelde vragen: **niet zelf invullen.** Maak in het beheer (Drukker) een knop "Levertijden opvragen" die quotes doet voor een poster 30 × 40 zonder lijst en een 50 × 70 met lijst, naar een voorbeeldadres in België en in Nederland (alleen lezen, geen bestelling), en de min/max toont. Martijn kiest daarna de tekst; zet tot dan een TODO en toon niets.
4. Gestructureerde gegevens: `deliveryTime` pas toevoegen als de algemene termijn is ingevuld.
5. TODO in `docs/lancering.md` (juridische check): "Een consument moet vóór de aankoop weten wanneer geleverd wordt; nagaan of de getoonde verwachte periode volstaat."

## Klaar als
- Alle tests groen (unit, browser, layout op 10 breedtes licht en donker voor `/maak`, `/bestellen`, homepage, footer), typecheck en lint schoon.
- Nieuwe tests: sportkeuze en voorinvullen (incl. `hike`/`walk`), wandelen zonder tempo en zonder "snelste km", verhaal per sport, zes stijlen met nieuwe labels en oude sleutels, slogan nergens meer, levertijd met nagebootste quote en met mislukte quote.
- Slotbericht met: definitieve kleuren van Antraciet, gekozen verzendmethode, of de dagen productie bevatten (met bron), wat Martijn nog moet doen (levertijden opvragen en tekst kiezen, testprint), en een korte testlijst voor de preview.
- `docs/voortgang.md` en `docs/beslissingen.md` bijgewerkt.

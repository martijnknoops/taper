# Fase 11: wachtlijst weg, Zone 3 (hoogtelijnen) en meerdere routes op één print

**Datum:** 14 december 2026
**Opdrachtgever:** Martijn (goedgekeurd in de chat met Claude)
**Leidend:** `CLAUDE.md`, `STAPPENPLAN.md` en `docs/briefing-taper-zone2.md`. Werk zelfstandig volgens `CLAUDE.md`, tests groen voor je een deel afrondt, werk `docs/voortgang.md` en `docs/beslissingen.md` bij. Pas de briefing zelf niet aan; noteer afwijkingen ervan in `docs/beslissingen.md`.

## Werkwijze voor deze fase: op een branch
Een push naar `main` gaat sinds fase 10 meteen live op www.taper.be. Werk daarom op een nieuwe branch **`fase-11-zone3-meerdere-routes`**, nooit op `main`. Commit per stap. Meld aan het einde de naam van de branch; Martijn pusht die, bekijkt de Vercel-preview en voegt daarna samen met `main`.

Besluiten van Martijn (14 december 2026):
- De sokken worden geparkeerd; de hele wachtlijst verdwijnt.
- Zone 3 is een tweede postercollectie: **alleen hoogtelijnen-kunst** (geen foto's, geen hartslag).
- Meerdere routes op één print komen nu, voor Zone 2 en Zone 3.
- Prijzen voor Zone 3 en voor meerdere routes vult Martijn later in via `docs/prijzen-aanpassen.md`. **Verzin geen bedragen.**

---

## Deel A: wachtlijst en sokken verwijderen
1. Verwijder de volledige wachtlijst: pagina's (`/wachtlijst`, bevestigen, afmelden), formulier, server-acties, service, mailtemplate en mailtype, beheerpagina Wachtlijst, CSV-export, `sign_up`-event in de dataLayer, vermeldingen in robots en sitemap, tests en de etalage-tekst "De wachtlijst opent binnenkort".
2. `/wachtlijst` en de subpaden sturen met een 308 door naar de startpagina (er kunnen nog links rondgaan).
3. Database: een nieuwe migratie verwijdert de tabel `waitlist` en de bijhorende rijen in `email_log` die alleen naar de wachtlijst verwijzen. Er bestaat nog geen database op Supabase, dus dit raakt alleen lokale testdata. Voer niets uit op een externe database.
4. Verwijder elke vermelding van sokken op de site (Zone 2-pagina, footer, Over, Vragen en alle andere plaatsen: zoek op "sok") en in de concepten van privacy- en cookiebeleid de passages over de wachtlijst.
5. Contactformulier voor wedstrijden en clubs blijft zoals het is.

Klaar als: geen enkele verwijzing naar wachtlijst of sokken meer in `app/`, `components/`, `lib/`, `emails/` (test dat met een zoektest), `/wachtlijst` stuurt door, alle bestaande tests groen.

---

## Deel B: Zone 3, hoogtelijnen-kunst

### Concept
Zone 3 maakt kunst van het hoogteprofiel. Twee stijlen:
1. **Gestapelde lijnen:** de route wordt in gelijke stukken verdeeld (standaard 40, instelbaar 20 tot 80). Elk stuk is één horizontale lijn met het hoogteverloop van dat stuk; de lijnen staan onder elkaar, licht overlappend, met dekkende vulling onder elke lijn zodat een 3D-landschap ontstaat. Van boven naar onder lees je de wedstrijd van start tot finish.
2. **Ringen:** hetzelfde idee, maar elk stuk wordt een concentrische ring rond een middelpunt (start binnen, finish buiten), als een vingerafdruk van de rit.

Op beide: titel, datum en plaats, de echte kerncijfers (afstand, tijd, hoogtemeters), optioneel een kleine silhouet van de route. Huisstijl Taper (inkt, geel als accent), lichte en donkere achtergrond.

### Spelregels
- **Eerlijk schalen:** de lijnen mogen overdreven worden in de hoogte (schuifregelaar "versterking", standaard automatisch), maar de getoonde hoogtemeters zijn altijd de echte. Bij een vlakke route (bv. minder dan 30 hoogtemeters per 10 km, drempel instelbaar in code) toont de editor de melding: "Vlakke route: het effect is subtiel. Met de versterking maak je het zichtbaarder."
- **Zonder hoogtegegevens** (bestand zonder hoogte): Zone 3 is niet mogelijk; de editor legt dat uit en stelt Zone 2 voor.
- Ruis in GPS-hoogte afvlakken voor het tekenen (eenvoudig voortschrijdend gemiddelde), niet voor de cijfers.
- Dezelfde SVG voedt scherm en vector-PDF (zoals Zone 2); prestaties: 80 lijnen moeten vlot blijven op een gemiddelde gsm.

### Winkel
- Nieuwe pagina `/zone-3` in de stijl van `/zone-2`, menu-item "Zone 3", plaats op de startpagina naast Zone 2. Teksten in de tone of voice van de briefing; geen verzonnen claims.
- In de editor een keuze **collectie: Zone 2 / Zone 3**; bij Zone 3 de twee stijlen en hun opties.
- `lib/pricing.ts`: nieuwe prijzen voor Zone 3 per formaat en lijst met waarde **`null` (TODO Martijn)**. Zolang `null`: Zone 3 is te ontwerpen, de prijs toont "Prijs volgt", bestellen kan niet (ook niet via de server). Breid `tests/pricing-limits.test.ts` en `docs/prijzen-aanpassen.md` uit voor deze nieuwe prijzen.
- Printproduct: dezelfde posters als Zone 2, dus dezelfde sleutels in `lib/integrations/print/products.ts`.
- Het AI-verhaal werkt ook voor Zone 3, met dezelfde cijfercontrole.

---

## Deel C: meerdere routes op één print (Zone 2 en Zone 3)

### Twee situaties
| Keuze in de editor | Voorbeeld | Opmaak Zone 2 | Opmaak Zone 3 |
|---|---|---|---|
| **Onderdelen van één wedstrijd** | triatlon, duatlon | één kaart, elk onderdeel een eigen kleur, legende met afstand en tijd per onderdeel en de wissels | gestapelde lijnen of ringen, elk onderdeel een eigen kleur |
| **Etappes** | Marathon des Sables, meerdaagse fietstocht | kies: één kaart met de etappes na elkaar **of** een raster met één kaartje per etappe | gestapelde lijnen of ringen per etappe, elk een eigen kleur |

### Editor
- Bovenaan: **Eén route / Meerdere routes**. Bij meerdere: **Onderdelen van één wedstrijd / Etappes**.
- Meerdere bestanden uploaden (GPX en FIT, maximaal **8**), alles in de browser zoals nu.
- **Eén FIT-bestand met meerdere onderdelen** (multisport, zoals een triatlon op een Garmin): automatisch splitsen per onderdeel als het bestand die informatie bevat. Lees de FIT-documentatie (developer.garmin.com/fit) en noteer in `docs/beslissingen.md` wat je vond. Losse bestanden moeten altijd ook werken.
- Per onderdeel of etappe: naam (voorstel: Zwemmen, Fietsen, Lopen, Etappe 1, …), sporttype, volgorde wijzigen (slepen en met het toetsenbord), verwijderen.
- **Wissels** (alleen bij onderdelen): als de tijdstempels het toelaten, toon T1 en T2 als de tijd tussen het einde van een onderdeel en de start van het volgende. Anders weglaten.
- **Zwemmen:** extra afvlakking van de GPS-lijn, zodat het onderdeel er verzorgd uitziet; de cijfers blijven de gemeten waarden.
- **Privacyzone:** standaard alleen aan het begin van het eerste en het einde van het laatste onderdeel of de laatste etappe; per bestand aan te zetten.
- **Staand of liggend** voor elke print met meerdere routes (en ook bij één route). Het printbestand volgt de keuze.
- Kleuren per onderdeel uit een vaste palet in de huisstijl, met voldoende contrast onderling en op beide achtergronden.

### Bestelling, print en verhaal
- De posterconfiguratie bewaart per onderdeel de ingekorte, vereenvoudigde route, naam, sporttype en cijfers. Servervalidatie: maximaal 8 onderdelen, maximaal aantal punten in totaal (kies een grens en motiveer in `docs/beslissingen.md`).
- `lib/pricing.ts`: toeslag voor meerdere routes met waarde **`null` (TODO Martijn)**, met dezelfde regel: zolang `null` kan je niet bestellen. Grenzen opnemen in de prijsgrenzentest.
- `lib/integrations/print/products.ts`: sleutels voor liggende varianten toevoegen (waarde `TODO`). Zoek in de Gelato-documentatie of liggend een apart product is of dezelfde UID met een gedraaid bestand; noteer de bevinding.
- AI-verhaal: feiten per onderdeel en totaal; de cijfercontrole controleert elk getal tegen alle onderdelen en het totaal.

---

## Etalagemodus
Alles uit deel B en C werkt ook in `SITE_MODE=etalage` (de editor draait in de browser), met "Bestellen kan binnenkort". Geen nieuwe serveraanroepen die opslag nodig hebben.

## Testdata
Genereer zelf testbestanden in `tests/fixtures/` (geen echte routes van personen): een triatlon als drie losse bestanden en als één multisport-FIT, een duatlon, zes etappes in een woestijngebied, een vlakke route, een heuvelachtige route en een bestand zonder hoogte.

## Klaar als
- **Vitest:** opsplitsen van multisport-FIT; wissels; volgorde; privacyzone per onderdeel; maximum 8; puntengrens; schaalregels hoogtelijnen (echte cijfers ongewijzigd, versterking alleen visueel); vlakke-routedetectie; geen hoogte, dan geen Zone 3; prijzen `null` blokkeren bestellen voor Zone 3 en voor meerdere routes; verhaalcontrole met meerdere onderdelen; vector-PDF staand en liggend op exact formaat voor Zone 2 en Zone 3 met meerdere routes.
- **Playwright (desktop en mobiel, winkel- en etalagemodus):** triatlon uploaden als losse bestanden en als één FIT; etappes in raster en op één kaart; Zone 3 beide stijlen; staand en liggend; volgorde wijzigen met het toetsenbord; "Prijs volgt" en geen bestelknop zolang de prijs `null` is; geen netwerkaanvraag bevat een ruw bestand; wachtlijst-URL stuurt door.
- Productiebuild slaagt; alle bestaande tests groen.
- Meld de branchnaam en een korte lijst van wat Martijn op de preview moet bekijken.

# Sfeerbeelden

Foto's van een Taper-poster aan de muur (living, sportruimte, ...). Dezelfde foto's als op Instagram mogen.

## Zo voeg je foto's toe

1. Zet de originele foto's in de map `public/sfeer/origineel/` (maak de map aan als ze er niet is).
   Die map gaat **nooit** mee naar GitHub: de originelen bevatten metadata zoals de GPS-locatie van je huis.
2. Geef elke foto een naam die begint met de plaats op de site:
   - `home-...` : één foto op de homepage, onder de bovenste blok. **Liggend** (breder dan hoog).
   - `zone2-...` : 3 tot 6 foto's voor de galerij op `/zone-2`. Staand of liggend; ze worden getoond als staande vakjes (4:5), dus zet de poster in het midden.
   - `formaten-...` : één foto op `/formaten` die toont hoe groot 30 × 40 en 50 × 70 cm aan de muur zijn. **Liggend**, liefst beide formaten samen.
   Bijvoorbeeld: `home-woonkamer.jpg`, `zone2-1-gang.jpg`, `zone2-2-fietskot.jpg`, `formaten-twee-formaten.jpg`.
3. Minstens **2000 px breed**. JPEG, PNG, WebP, TIFF of HEIC.
4. Draai `npm run sfeer`. Het script maakt WebP- en AVIF-bestanden in een paar breedtes, **zonder metadata** (geen EXIF, geen GPS), en zet ze hier in `public/sfeer/`.
5. Vul in `content/sfeer.ts` per foto een korte beschrijving in (alt-tekst), bv. "Poster van 50 × 70 cm in een zwarte lijst boven een zetel".
6. Commit `public/sfeer/*.webp`, `public/sfeer/*.avif`, `content/sfeer-beelden.json` en `content/sfeer.ts`.

Zolang hier geen foto's staan, tonen de pagina's niets (geen grijze vakken, geen stockfoto's).
Een foto weghalen: verwijder het origineel en draai `npm run sfeer` opnieuw.

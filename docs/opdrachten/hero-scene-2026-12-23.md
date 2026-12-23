# Opdracht: nieuwe hero "race opnieuw beleven in het licht van nu" (23 december 2026)

## Doel
Martijn wil een nieuwe hero bovenaan de homepage **testen op de preview**. Niets hiervan gaat naar `main` zonder zijn akkoord.

Ontwerp (Claude Design, artboard "M + O samen"): https://claude.ai/artifact/3VGdECsH9wRUiQsEkh2cbh#artboard-Combo
Het ontwerp is een schets: volg de werking en de opbouw, niet elke pixel. De poster in de schets is nagetekend; op de site
komt de echte poster.

## Branch en schakelaar
- Nieuwe branch vanaf `main`: `hero-scene/2026-12-23`.
- Schakelaar in `lib/features.ts`, in dezelfde stijl als `ZONE3_ENABLED` (een constante, geen omgevingsvariabele):
  `HOME_HERO: 'klassiek' | 'scene'`. Op deze branch `'scene'`. Met `'klassiek'` is de homepage exact zoals nu.
  Zo kan de code later naar `main` met `'klassiek'`, of met `'scene'` als Martijn kiest.

## Wat de bezoeker ziet (op de computer)
1. **Een muur met een kast, een staande lamp en de poster in een zwarte lijst**, getekend met HTML/CSS of inline SVG.
   Geen foto's en geen AI-beelden (dus geen AI-label nodig). Geen externe bestanden behalve wat de site al laadt.
2. **Het licht volgt het uur van de bezoeker** (zijn eigen klok in de browser):
   ochtend 6 tot 11 u (warm zonlicht door een raam), middag 11 tot 17 u (neutraal daglicht), avond en nacht (donkere muur,
   lamp aan, warme gloed). Ook de glans op het glas en de schaduw van de poster veranderen mee.
   - Server en eerste render: de middagversie. Pas na het laden in de browser naar het juiste moment, zonder
     hydration-waarschuwing en zonder dat de lay-out verspringt.
   - De knoppen "Ochtend / Middag / Avond" uit de schets komen **niet** op de site.
3. **Op de poster loopt de route zichzelf af**: een stipje volgt de route in ongeveer 6 seconden, de lijn tekent mee,
   en afstand, tijd en hoogtemeters tellen op tot de eindwaarden. Het hoogteprofiel kleurt mee als de poster er een heeft.
   - Gebruik de **echte poster** (`components/poster/Poster.tsx`) met `demoPosterConfig('half', { profile: true })`
     en de bestaande voorbeeldgegevens (verzonnen, zo vermeld onder de poster zoals nu).
   - Kies zelf de eenvoudigste nette manier om de poster te animeren (bv. een optionele prop voor de voortgang).
     De poster in de editor, het printbestand en de PNG/PDF mogen **niet** veranderen. Leg je keuze vast in
     `docs/beslissingen.md`.
   - Onder de knoppen: "Opnieuw afspelen" en, zolang het loopt, "Overslaan".
4. **Links op de muur**: de titel "Jouw race, aan de muur.", de slogan of een korte zin, en de knoppen
   "Maak je poster" (naar `/maak`) en "Geef het cadeau" (naar `/cadeau`), zoals nu.
5. **De korte feiten** (`homeFacts()`) blijven zichtbaar, net onder de hero. De rest van de homepage blijft zoals hij is.
   Laat het blok met de twee sfeerbeelden en de voorbeeldposter weg als de hero op `'scene'` staat, want de poster
   staat dan al bovenaan. Twijfel je, laat het staan en noteer het.

## Gsm, toegankelijkheid en snelheid
- **Gsm**: de tekst bovenaan, de muur met poster eronder, kleiner. De lamp en de kast mogen weg op smalle schermen.
  Geen horizontale scroll.
- **Minder beweging** (`prefers-reduced-motion`): geen animatie, de poster staat meteen afgewerkt, geen overgangen van licht.
  Luister ook naar een wijziging van die instelling.
- De animatie start pas als de hero in beeld is, en stopt als de tab verborgen is.
- Knoppen zijn echte `<button>` of `<a>`. De getekende muur is decoratief (`aria-hidden`); de poster houdt zijn label.
- Contrast van de tekst minstens 4,5:1 in alle drie de lichtstanden (ook de avond, met lichte tekst op de donkere muur).
- Geen layout shift bij het laden. Meet met Lighthouse op de preview (mobiel en computer) en noteer LCP, CLS en de score,
  voor en na, in `docs/voortgang.md`.

## Tests
- Vitest: de keuze van het moment uit het uur (grenzen 6, 11 en 17 u), en dat `'klassiek'` de huidige homepage geeft.
- Playwright: de hero is zichtbaar, de knoppen werken, met minder beweging staat de eindwaarde er meteen.
- `npm run lint`, `npm run typecheck`, `npm test` en de browsertests groen.

## Afronden
- Commit op de branch. Martijn pusht zelf en bekijkt de preview van deze branch. **Niet mergen.**
- Schrijf in je verslag de link van de preview zoals Vercel hem maakt
  (taper-git-hero-scene-2026-12-23-martijnknoops.vercel.app, als de naam zo wordt) en wat Martijn moet nakijken.

## Niet doen
- Niets aan de editor, de checkout, de prijzen of de drukker.
- Geen tracking of A/B-test inbouwen (dat komt bij go-live).
- Niets in `.env*` lezen of schrijven.

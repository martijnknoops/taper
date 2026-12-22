# Fase 17: de poster past altijd, en de route wordt groter

**Opdrachtgever:** Martijn (chat met Claude, 16 december 2026)
**Branch:** verder op `fase-12-paginas-ux-testkoppeling` (niet naar `main`).
**Regels:** geen sleutels in code, `lib/pricing.ts` niet aanpassen. Commit op de branch; Martijn pusht zelf. Voorvertoning en PDF blijven uit dezelfde render komen (`lib/poster/render.ts`).

## Wat Martijn zag
- **Liggend (Marathon Duisburg 2025, Nachtblauw/Bosgroen):** de rechterkolom loopt over. Het verhaal loopt over "TAPER · ZONE 2" en de persoonlijke boodschap valt half van de poster.
- **Staand (zelfde route):** de route is klein. Ze staat in een smalle strook tussen titel en hoogteprofiel, met veel lege ruimte links en rechts.

## Oorzaak (gevonden door Claude in `lib/poster/render.ts`)
- `storyMax` is bij liggend minstens 2 regels (`Math.max(2, …)`), ook als er geen ruimte meer is.
- De voettekst staat op een vaste plek (`footY = H - PB`) en niets houdt er rekening mee.
- `layout.overflow` wordt berekend maar nergens buiten `render.ts` gebruikt: geen melding, bestellen kan gewoon.
- Het verhaal wordt midden in een zin afgekapt met "…".
- Staand: de kaart krijgt wat overblijft na alle blokken (`artH = max(160, H - fixed)`); `fitter` schaalt de route binnen die hoogte, dus een hoge route blijft klein.

## A. Niets mag over de rand of over de voettekst (beslist door Martijn)
1. De voettekst krijgt een **vaste zone onderaan** waar niets anders in mag.
2. Is de ruimte te krap, dan wordt er **in deze volgorde** ingekort, bij staand en liggend:
   1. het **verhaal**: regels eraf tot en met helemaal weg, en altijd afgebroken **op het einde van een zin** (nooit midden in een zin, geen "…"). Past zelfs de eerste zin niet, dan geen verhaal;
   2. de **legende** (markers en notities) compacter: kleinere letter of minder ruimte, nooit onleesbaar klein (stel een minimum vast en noteer het in `docs/beslissingen.md`);
   3. het **hoogteprofiel** lager, tot een minimum hoogte.
   Titel, ondertitel, naam, cijfers en persoonlijke boodschap blijven altijd volledig.
3. Past het daarna nog niet: de editor toont een duidelijke melding (wat te lang is en wat de klant kan doen: titel of boodschap inkorten, verhaal of legende uitzetten) en **"Bestellen" is geblokkeerd** tot het past. Ook server-side: een bestelling met een poster die niet past wordt geweigerd.
4. Laat de klant in de editor zien wanneer iets automatisch is ingekort (bv. "Het verhaal is ingekort zodat alles op de poster past").

## B. Grotere route op een staande poster
1. De kaart krijgt bij staand een **minimum aandeel van de hoogte** (constante, bv. `MIN_MAP_SHARE`). Is er dan te weinig plaats voor de blokken, dan geldt de volgorde van A.2.
2. Gebruik de ruimte rond de route beter: kleinere `pad` in `fitter` en kleinere marges boven en onder de kaart, zolang markers en hun labels (zoals "20" en de leader lines) niet tegen de rand of tegen de titel komen.
3. **Martijn kiest de waarde.** Maak een vergelijkingsblad (PNG's naast elkaar) van de Duisburg-poster, staand 30×40 en 50×70, met `MIN_MAP_SHARE` op 40, 45, 50 en 55 procent, telkens met verhaal en boodschap aan. Zet de PNG's in `docs/review/fase-17/` (niet in Git als ze groot zijn; zet de map dan in `.gitignore`) en vraag Martijn welke waarde hij kiest voor je ze vastlegt.
4. **Niet doen:** de route draaien om beter te passen. Het noorden blijft boven.

## C. Tests en controle
- **Automatische test** over alle combinaties: 30×40 en 50×70, staand en liggend, beide lettertypes, één route en meerdere routes (Zone 2), verhaal aan en uit, boodschap van 0, 1 en 2 regels, korte en langst toegelaten titel. Controle per combinatie: geen tekst of element buiten de poster, niets in de voettekstzone, en `overflow` is waar alleen als "Bestellen" geblokkeerd is.
- **PNG-overzicht** van al die combinaties in `docs/review/fase-17/combinaties/` zodat Martijn ze in één oogopslag kan nakijken.
- Controleer dat Zone 3 (geparkeerd) niet breekt.
- Werk `docs/voortgang.md` en `docs/beslissingen.md` bij.
- Slotbericht aan Martijn: wat er veranderd is, het vergelijkingsblad uit B.3 met de vraag welke waarde hij kiest, en wat hij op de preview kan nakijken.

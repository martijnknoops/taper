# Opdracht: pagina's invullen en homepage (21 december 2026)

Beslist door Martijn op 21 december 2026. Gebruik exact deze keuzes; verzin niets bij. Werk op `fase-12-paginas-ux-testkoppeling`.
Algemene regel: geen em-dashes in teksten op de site.

## 0. (Vervallen)

Op 21 december gekozen voor twee aparte databases (preview en productie). De regel voor migraties staat in
`docs/opdrachten/twee-databases-2026-12-21.md`. Voeg hier niets aan CLAUDE.md toe.

## 1. Homepage (`app/(site)/page.tsx`)

- Vervang de alinea onder de knoppenzone ("Taper maakt van je eigen route een poster, …") door exact:
  "Je route op de kaart, met je cijfers en een kort verhaal. Voor jezelf of als cadeau."
- Titel, slogan en knoppen blijven.

## 2. Korte feiten in alinea's (`components/site/ShortFacts.tsx`, `lib/structured-data.ts`)

- `shortFactsText()` blijft bestaan (één string voor gestructureerde gegevens).
- Nieuwe functie `shortFactsParagraphs()` met dezelfde zinnen, verdeeld in alinea's:
  1. "Taper maakt een poster van je eigen route: … en een kort verhaal. Voor wandelaars, lopers, fietsers en zwemmers, en als cadeau."
  2. "Je kiest 30 × 40 of 50 × 70 cm, … (zwart, wit of naturel hout)."
  3. "Een poster kost … ; mat of zijdeglans kost hetzelfde."
  4. "Taper levert in België en Nederland." + de levertermijn uit `GENERAL_DELIVERY` als die er is.
- `ShortFacts` toont elke alinea als eigen `<p>` (zelfde stijl, kleine marge ertussen). `data-testid="kort"` op de omhullende div.
- Geldt overal waar `ShortFacts` staat (home, formaten, zone-2, vragen).

## 3. Levertermijn (`lib/delivery.ts`)

- `GENERAL_DELIVERY.text`: "Je poster wordt uiterlijk 14 dagen na je bestelling geleverd."
- `minDays: 7`, `maxDays: 14` (bevestigd door Martijn op 21 december).
- Controleer dat de tekst vanzelf verschijnt op `/verzending-en-retour`, in de korte feiten, de FAQ en de voorwaarden. Vervang in
  `app/(site)/voorwaarden/page.tsx` de `<Todo>` bij "Levertermijn" door dezelfde zin.

## 4. Verzending en retour (`app/(site)/verzending-en-retour/page.tsx`)

- Landen: "In België en Nederland." `<Todo>` weg.
- Wettelijke verwijzingen (art. VI.53 WER, art. 6:230p BW, formulering wettelijke garantie): de `<Todo>`'s en de artikelnummers
  weglaten. De gewone uitleg (geen bedenktijd op een gepersonaliseerde poster, wel wettelijke garantie) blijft, zonder artikelnummers.
- Melden van een drukfout of schade: "binnen 14 dagen na levering", met een foto, "voor een snelle oplossing". Schrijf er niet bij
  dat een recht vervalt na die termijn (de wettelijke garantie mag niet ingeperkt worden).

## 5. Voorwaarden (`app/(site)/voorwaarden/page.tsx`)

- Prijzen: "Prijzen zijn inclusief btw." `<Todo>` weg.
- Levertermijn: zie 3. Meldtermijn: 14 dagen na levering, zelfde formulering als 4.
- Juridische verwijzing herroepingsrecht: `<Todo>` en artikelnummers weg, uitleg blijft.
- Geschillen (art. 11): Consumentenombudsdienst (België), met de website consumentenombudsdienst.be. Geen verwijzing naar het
  Europese ODR-platform (opgeheven op 20 juli 2025). `<Todo>` weg.
- Rechtbank: "Belgisch recht is van toepassing. Bevoegd zijn de rechtbanken van de zetel van Taper, tenzij het consumentenrecht
  iets anders voorschrijft." `<Todo>` weg.
- Cadeaubon: geldigheid blijft uit de instelling (2 jaar). Toevoegen: 14 dagen bedenktijd zolang de bon niet gebruikt is; niet
  inwisselbaar voor geld; verloren bon: Taper stuurt de code opnieuw naar het e-mailadres van de koper. De twee `<Todo>`'s weg.

## 6. Privacy (`app/(site)/privacy/page.tsx`) — zonder het deel over tracking

- Route bij een bestelling: bewaard zolang het printbestand (zie lager).
- Voornaam bij een kortingscode: rechtsgrond "uitvoering van de afspraak met de tester"; verwijderd 3 maanden na de testperiode.
- Bestellingen: "zolang de wettelijke boekhoudplicht duurt". (Termijn zelf volgt van de boekhouder; geen getal verzinnen.)
- Contactaanvragen: 12 maanden. Printbestanden: 90 dagen na levering. Cadeaubonnen: 1 jaar na de vervaldatum.
- Regio van het Supabase-project: "EU (Ierland)".
- Verwerkers: Supabase, Vercel, Gelato, Mollie, Resend, elk met hun standaard verwerkersovereenkomst. `<Todo>` bij
  verwerkersovereenkomsten en doorgifte mag blijven staan (wacht op jurist), maar zet de lijst van diensten erbij.
- NIET aanraken: alles over Google Analytics, Google Ads, Meta, cookiebanner en cookiekeuze. Daarover beslist Martijn nog.

## 6b. Cookies en tracking tijdens de soft launch (`app/(site)/cookies/page.tsx`, `app/(site)/privacy/page.tsx`)

Beslist 21 december: tracking (Google Analytics 4, Google Ads en Meta, via Google Tag Manager en een cookiebanner) komt pas bij de
go-live. Tot dan:

- Toon de delen over Google Analytics, Google Ads, Meta, de cookiebanner en de cookiekeuze **alleen als** `TRACKING_MODE` of
  `ANALYTICS_MODE` niet `off` is. Niet verwijderen: de teksten en hun `<Todo>`'s blijven in de code voor de go-live.
- Met tracking uit toont de cookiepagina alleen de cookies die de site echt zet. Controleer welke dat zijn (sessie van het beheer,
  winkelmand, voorkeuren, ...) en lijst ze op met naam, doel en bewaartermijn. Verzin geen cookies; staat een waarde niet in de code,
  zeg dat in je verslag.
- Controleer dat er met tracking uit geen enkele niet-noodzakelijke cookie of extern script geladen wordt. Meld het resultaat.
- Geen cookiebanner tonen zolang er alleen noodzakelijke cookies zijn.

## 7. Over Taper (`app/(site)/over/page.tsx`)

- Paginatitel en menu: "Over Taper" (niet "Over mij"/"Over ons"). Controleer menu, footer, metadata en sitemap-titels.
- Tekst: neem de tekst over van de versie op `main` (`git show main:"app/(site)/over/page.tsx"`), met deze wijzigingen:
  - "Gedrukt op goed papier, in een echte lijst, zodat je het elke dag ziet." wordt
    "Gedrukt op goed papier, en als je wil in een houten lijst, zodat je het elke dag ziet."
  - De regel "Voorbeeldtekst: de maker vult dit nog aan …" en de TODO-comment weg.
  - Geen foto: de plaats voor de foto en de `<Todo>` weg; het beeldmerk zoals op `main` mag terug.
- Tests en `docs/lancering.md` ("In te vullen door Martijn") bijwerken.

## 8. Cadeaubon

Geen wijziging: de statuspagina blijft de volledige naam van de ontvanger tonen (beslist 21 december).

## 9. Afronden

`npm run lint`, unit-tests en relevante e2e-tests groen. Tests die `[in te vullen]` verwachten op plaatsen die nu ingevuld zijn,
aanpassen. Eén of meer commits; Martijn pusht zelf. Neem ook de wijziging in `docs/lancering.md` (test 4 Mollie) mee in een commit.

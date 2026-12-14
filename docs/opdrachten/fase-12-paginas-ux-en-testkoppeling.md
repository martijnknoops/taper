# Fase 12: pagina's, UX-afwerking en voorbereiding van de testkoppeling met Mollie en Gelato

**Datum:** 14 december 2026
**Opdrachtgever:** Martijn (goedgekeurd in de chat met Claude)
**Leidend:** `CLAUDE.md`, `docs/briefing-taper-zone2.md`. Werk zelfstandig, commit per stap, tests groen, werk `docs/voortgang.md`, `docs/beslissingen.md` en `docs/lancering.md` bij.

## Werkwijze
Werk op een nieuwe branch **`fase-12-paginas-ux-testkoppeling`**, nooit op `main`. Meld aan het einde de branchnaam en een checklist voor de preview.

## Algemene regels voor teksten
- Martijn geeft toestemming om de teksten voorlopig zelf te schrijven, in de tone of voice van de briefing (Nederlands, "je", nuchter, met een knipoog).
- **Geen verzonnen feiten over Martijn of het bedrijf.** Alles wat je niet weet (persoonlijke verhalen, jaartallen, bedrijfsnaam, adres, ondernemingsnummer, btw-status, termijnen) wordt een zichtbare `TODO` in de code én staat in een lijst in `docs/lancering.md`. Op de site toont een TODO als "[in te vullen]" zodat het opvalt in de preview.
- Juridische teksten blijven gemarkeerd als **concept** tot Martijn ze laat nakijken.
- Elke bewering over een externe dienst (Strava, Garmin, Mollie, Gelato, wetgeving) controleer je in de officiële bron. Noteer bron-URL en datum van controle in `docs/beslissingen.md`.

---

## Deel A: pagina's

### A1. Nieuwe pagina `/je-route-exporteren` ("Zo haal je je route uit je app")
- Per platform een korte stappenlijst, met wat je krijgt (GPX of FIT; beide worden aanvaard):
  - **Strava:** exporteren kan alleen op de Strava-website, niet in de app. Op je eigen activiteitspagina via het menu met de drie puntjes: "Export GPX" of "Export Original" (vaak een FIT-bestand). Alleen je eigen activiteiten. Bron: support.strava.com, artikel "Exporting your Data and Bulk Export".
  - **Garmin Connect:** op een computer, activiteit openen, tandwiel rechtsboven: "Export to GPX" of "Export Original" (een zip met het FIT-bestand, eerst uitpakken). Controleer de actuele benaming in de Garmin-documentatie.
  - Daarnaast, **alleen als je het in een officiële bron bevestigd vindt:** Polar Flow, Suunto, COROS, Wahoo, Apple Watch (via de Gezondheid-app of een andere app), Komoot. Vind je geen officiële bron, laat het platform dan weg.
- Tips: kies de activiteit met GPS (geen loopband) en GPX-bestanden blijven op je toestel: Taper verwerkt ze in je browser.
- Bovenaan "Laatst gecontroleerd op [datum]".
- Link ernaar vanuit de editor (bij de upload: "Hoe krijg ik mijn bestand?"), de FAQ en de footer.
- Geen logo's van Strava of Garmin gebruiken; namen in tekst zijn genoeg.

### A2. Pagina "Over" herwerken naar een persoonlijk "Over mij"
- Houd de huidige tekst over de naam Taper (die is goed), maar maak er een persoonlijk verhaal van in de ik-vorm, opgebouwd als: wie ik ben, waarom ik loop of fiets, waarom Taper, wat je van mij mag verwachten.
- Alle persoonlijke feiten als `TODO` met een voorbeeldzin ernaast, bv. `[in te vullen: je eerste marathon of je favoriete rit]`. Plaats voor een foto van Martijn (`TODO`), met een nette lege staat.

### A3. Privacybeleid (`/privacy`) bijwerken (concept)
Beschrijf de werkelijke gegevensstromen zoals ze nu in de code zitten:
- Route-bestanden: alleen in de browser verwerkt; bij een bestelling wordt alleen de ingekorte, vereenvoudigde route bewaard (bewaartermijn `TODO`).
- Bestelgegevens (naam, e-mail, adres): voor uitvoering van de overeenkomst.
- Ontvangers per dienst, telkens met doel: Mollie (betaling), Gelato en zijn productiepartner (druk en verzending: naam en leveradres), Resend (mails), Supabase (database en opslag, regio `TODO`), Vercel (hosting), Anthropic (AI-verhaal, alleen berekende cijfers en de plaats, geen naam of adres) en de diensten achter GTM en de cookiebanner zodra tracking aan staat.
- Doorgifte buiten de EU: vermeld waar dat van toepassing kan zijn en dat het mechanisme per dienst `TODO` is (laten nakijken).
- Rechten van de betrokkene, contact en het recht om klacht in te dienen bij de Gegevensbeschermingsautoriteit.
- Geen wachtlijst meer vermelden.

### A4. Retour en garantie (`/verzending-en-retour`, eventueel hernoemen naar "Levering, retour en garantie")
- Geen herroepingsrecht omdat het een gepersonaliseerd product is. Controleer de wettelijke basis (Belgisch Wetboek van economisch recht en Your Europe) en vermeld ze correct.
- **Wel:** de wettelijke garantie op conformiteit blijft gelden (laat de exacte formulering nakijken) en Taper geeft bovendien een gratis nieuwe poster bij een drukfout of beschadiging bij levering. Hoe melden: foto per mail binnen `TODO` dagen.
- Levertermijnen en landen (België, Nederland) als `TODO` tot de Gelato-gegevens bekend zijn.

### A5. Extra pagina's
- **Contact (`/contact`):** e-mailadres en de wettelijke identificatiegegevens van de verkoper (naam, adres, ondernemingsnummer, btw-nummer of vermelding vrijstelling) als `TODO`. Contactformulier van wedstrijden en clubs blijft op `/wedstrijden`. Link in de footer.
- **Producten en formaten (`/formaten`):** formaten, papier, lijsten, staand of liggend, wat je wel en niet kan verwachten van de print, met de echte gegevens uit `lib/pricing.ts` en `lib/integrations/print/products.ts`. Geen verzonnen specificaties: wat je niet zeker weet is `TODO`.
- **Geen ODR-link:** het Europese ODR-platform is sinds 20 juli 2025 gesloten. Controleer dat de site er nergens naar verwijst.
- Footer opnieuw ordenen in drie groepen: Shop (Maak je poster, Zone 2, Cadeau, Formaten), Hulp (Route exporteren, Vragen, Levering en retour, Contact), Taper (Over mij, Wedstrijden, Voorwaarden, Privacy, Cookies).
- Werk `sitemap.ts` en de interne links bij.

---

## Deel B: UX/UI afwerken op elk scherm
Doel: de site ziet er verzorgd uit en werkt op elk toestel, zonder overlappende of afgesneden elementen. Geen nieuwe huisstijl: werk binnen het bestaande ontwerp.

1. **Automatische layoutcontrole (Playwright)** op deze breedtes: 320, 360, 390, 414, 768, 1024, 1280, 1440 en 1920 px, plus mobiel liggend (844 × 390), voor alle publieke pagina's en de editor in de belangrijkste toestanden (leeg, met één route, met meerdere routes, staand en liggend):
   - geen horizontaal scrollen (`scrollWidth <= clientWidth`);
   - geen overlap tussen zichtbare tekst-, knop- en formulierelementen (vergelijk de bounding boxes van interactieve en tekstelementen, met een lijst van bewuste uitzonderingen zoals labels in velden);
   - geen afgesneden tekst in knoppen en menu's;
   - aanraakdoelen minstens 44 × 44 px op mobiel;
   - licht én donker kleurenschema (`prefers-color-scheme`), want het slogan-probleem in donkere modus bestond eerder al.
2. **Screenshots** van elke pagina op 390, 768 en 1440 px in licht en donker naar `test-results/screens/` (niet in Git) en bekijk ze zelf. Herstel wat er slecht uitziet, ook als de automatische controle slaagt.
3. Specifiek nakijken: lange titels en namen (Nederlandse samenstellingen afbreken met `hyphens: auto` en `lang="nl"`), de editor op een kleine gsm (posterweergave altijd in beeld bij het aanpassen of met een duidelijke knop "Bekijk poster"), het menu op mobiel, de testbanner en de melding samen op een klein scherm, formuliervelden met de juiste `type`/`autocomplete`, zichtbare focus, zoom tot 200 % zonder verlies van inhoud, `safe-area`-marges op iPhones.
4. Prestatie: afbeeldingen met juiste afmetingen, geen layoutverschuiving bij laden van lettertypes.

---

## Deel C: klaarmaken voor een echte test met Mollie (testmodus) en Gelato (conceptorders) op een Vercel-preview
Martijn zet de sleutels zelf in Vercel, **alleen voor de omgeving Preview**. Productie (www.taper.be) blijft in etalagemodus. Claude Code krijgt geen sleutels en roept de diensten niet zelf aan.

1. **Mails op Vercel zonder bestandssysteem:** in mock-modus worden mails nu in `.data/outbox/` geschreven, wat op Vercel niet kan. Laat de mock-mail daar opslaan in de database (tabel of veld in `email_log`) en toon ze in het beheer onder "Uitgaande mails". Zo kan Martijn de bestelstroom testen zonder Resend.
2. **Webhooks en de login van Vercel:** previews zitten achter de login van Vercel (Deployment Protection). Een webhook van Mollie of Gelato zou dan een doorverwijzing naar de login krijgen. Zoek in de Vercel-documentatie de officiële oplossing (bv. "Protection Bypass for Automation") en of die op het Hobby-abonnement beschikbaar is. Bouw de webhook-URL's zo dat een optionele bypass-parameter uit een omgevingsvariabele (`VERCEL_AUTOMATION_BYPASS_SECRET` of de officiële naam) wordt toegevoegd, zonder die waarde ooit te loggen. Beschrijf in `docs/lancering.md` wat Martijn moet instellen en het alternatief als het niet beschikbaar is.
3. **Gelato-catalogus opzoeken in het beheer:** een beheerpagina "Drukker: productcodes" die met de Gelato-sleutel (op de server) de catalogus voor posters opvraagt en de mogelijke product-UID's toont voor elke sleutel in `lib/integrations/print/products.ts`, inclusief liggend. Martijn kiest, Claude Code zet ze daarna in de code (aparte opdracht). Alleen lezen, geen orders.
4. **Database op Supabase:** controleer dat `npm run db:migrate:remote` alle migraties correct uitvoert en beschrijf de stap in `docs/lancering.md`. **Voer het niet zelf uit** (CLAUDE.md).
5. **Preview-instellingen** documenteren in `docs/lancering.md`, sectie "Testkoppeling op de preview": exacte lijst van variabelen voor Preview (`SITE_MODE=winkel`, `SHOP_MODE=test`, `PAYMENTS_MODE=test`, `PRINT_MODE=draft`, `EMAIL_MODE=mock`, `DATABASE_URL`, Supabase-sleutels, `MOLLIE_API_KEY` (test_…), `GELATO_API_KEY`, `ADMIN_EMAILS`, bypass-geheim), welke als Secret en welke als Config en een testscenario stap voor stap (poster ontwerpen, betalen met de testmethoden van Mollie, webhook komt binnen, printbestand, conceptorder bij Gelato, controleren in het Gelato-dashboard).
6. Controleer dat met `SITE_MODE=winkel` op Vercel niets naar het bestandssysteem schrijft (opslag via Supabase Storage, mails via de database).

---

## Klaar als
- Alle nieuwe en herwerkte pagina's staan in sitemap en footer, met TODO's zichtbaar als "[in te vullen]" en verzameld in `docs/lancering.md`.
- Layouttests op alle breedtes groen in licht en donker; screenshots bekeken; gevonden problemen hersteld en kort beschreven in `docs/voortgang.md`.
- Mock-mails werken zonder bestandssysteem; webhook-URL's ondersteunen de bypass; de catalogus-pagina werkt in nepmodus met voorbeeldgegevens en is getest.
- Bestaande tests groen, productiebuild slaagt.

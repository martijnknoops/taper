# CLAUDE.md: werkafspraken voor Taper

Je bouwt de webshop van Taper (route-posters, collectie Zone 2) volgens `STAPPENPLAN.md`. De briefing `docs/briefing-taper-zone2.md` is leidend voor merk, teksten en randvoorwaarden. De eigenaar is Martijn; hij is geen developer, dus leg keuzes kort en in gewone taal uit.

## Werkwijze

- Werk **zelfstandig**. Vraag niets wat je zelf kan uitzoeken, testen of beslissen binnen het stappenplan. Kies bij twijfel de eenvoudigste oplossing die een andere developer meteen herkent en noteer de keuze in `docs/beslissingen.md` (datum, keuze, waarom, alternatief).
- Werk fase per fase. Na elke afgeronde stap: tests draaien, lokale commit met een duidelijke Nederlandstalige boodschap. Na elke fase: `docs/voortgang.md` bijwerken (wat klaar is, wat getest is, wat open staat).
- Lees bij elke externe dienst eerst de actuele officiële documentatie (Mollie, Gelato, Resend, Supabase, Drizzle, Next.js, Claude API) in plaats van uit je geheugen te werken. Noteer in de code de URL van de documentatie die je gebruikte.
- **GitHub:** deze container heeft bewust geen GitHub-toegang. Jij commit lokaal; Martijn pusht zelf vanaf zijn Mac. Meld na elke fase: "Fase X is klaar en gecommit, je kan pushen." Probeer geen GitHub-aanmelding in te stellen.
- Code en codecommentaar in het Engels; alles wat een bezoeker, klant of beheerder ziet in het Nederlands, informeel ("je"), volgens de tone of voice in de briefing.
- Geen verzonnen claims, reviews, aantallen, bedrijfsgegevens, product-ID's of prijzen. Wat je niet weet, wordt `TODO` met uitleg.

## Stop en vraag eerst toestemming aan Martijn voor

1. **Iets wat de buitenwereld bereikt:** `git push`, deployen naar Vercel, een echte mail versturen, een echte of test-betaling bij Mollie aanmaken, een order (ook concept) bij Gelato aanmaken, een externe partij contacteren.
2. **Iets wat geld kan kosten:** betaalde plannen, domeinen, echte printorders, gebruik van betaalde API's met de echte sleutel.
3. **Sleutels en geheimen:** `.env`, `.env.local` of een ander `.env.*`-bestand behalve `.env.example` lezen, tonen of aanpassen; omgevingsvariabelen in Vercel of Supabase instellen; sleutels in code, logs, tests of commits zetten (dat laatste nooit, ook niet met toestemming).
4. **De echte database:** migraties of seeds uitvoeren op Supabase, data verwijderen buiten de lokale PGlite-database.
5. **Live-schakelaars:** iets wat `SHOP_MODE`, `PAYMENTS_MODE`, `EMAIL_MODE`, `PRINT_MODE`, `AI_MODE` of `ANALYTICS_MODE` op `test` of `live` zet of de terugval naar `mock` zonder sleutel omzeilt.
6. **Beveiliging en rechten:** login, beheerdersrechten, webhook-controles of de toegangscontrole van `/beheer` verzwakken; `.claude/settings.json`, `CLAUDE.md` of GitHub-instellingen aanpassen.
7. **Inhoud met juridisch gewicht:** prijzen, leveringsvoorwaarden, retourbeleid, privacybeleid of algemene voorwaarden definitief maken (concepten schrijven mag).
8. **Afwijken van de briefing of het stappenplan** op een punt dat Martijn zou merken: andere stack, ander merk, andere prijzen, Engelstalige teksten, een extra externe dienst.
9. **Iets wat niet terug te draaien is**, zoals Git-geschiedenis herschrijven (`push --force`, `reset --hard` op gedeelde branches) of bestanden buiten deze projectmap verwijderen.

Vraag zo: één korte alinea met wat je wil doen, waarom, wat het effect is en of het terug te draaien is. Bundel vragen waar het kan, zodat Martijn niet voor elk detail terug moet komen.

## Technische spelregels

- Elke externe dienst zit achter een interface in `lib/integrations/<dienst>/` met `mock.ts` en `live.ts`. Zonder sleutel draait altijd `mock`, wat de modus ook zegt.
- Validatie van omgevingsvariabelen in `lib/env.ts` met Zod. Log nooit de waarde van een sleutel.
- Een bestelling wordt alleen `betaald` na een Mollie-webhook én het ophalen van de payment via de API met controle van bedrag, valuta en `metadata.orderId`. Webhooks en mails zijn idempotent.
- Er gaat nooit iets naar de drukker als de bestelling niet `betaald` is. Een fout of time-out bij de drukker wordt nooit automatisch opnieuw verstuurd.
- GPX- en FIT-bestanden worden alleen in de browser verwerkt en nooit naar de server gestuurd of opgeslagen. Alleen de ingekorte, vereenvoudigde route gaat mee met een bestelling.
- Het AI-verhaal krijgt alleen berekende feiten; elk getal in de tekst wordt in code gecontroleerd; bij twijfel het sjabloonverhaal.
- Bedragen altijd in eurocent (integer). Prijzen alleen in `lib/pricing.ts`.
- Elke nieuwe tabel krijgt ENABLE ROW LEVEL SECURITY in dezelfde migratie.
- Er zijn twee databases: preview en productie. Een nieuwe migratie gaat eerst naar preview (`--doel=preview`), wordt daar getest, en gaat pas naar productie (`--doel=productie`) vlak vóór of na de merge naar `main`, altijd met toestemming van Martijn. Migraties zijn bij voorkeur alleen toevoegend; een migratie die iets verwijdert of hernoemt, kondig je vooraf aan met de volgorde (eerst code, dan migratie, of omgekeerd).
- Tests: Vitest voor logica (prijzen, statusovergangen, GPX/FIT, verhaalcontrole, webhooks), Playwright voor de stromen (wachtlijst, bestellen en betalen, beheer). Een fase is pas klaar als alles groen is.
- Testdata zelf genereren. Geen echte routes, namen of adressen van personen in de repository.
- Lokale data staat in `.data/` en die map zit in `.gitignore`, net als `.env*` behalve `.env.example`.

## Commando's (aan te vullen in fase 1)

- `npm run dev`: lokaal starten, alles in nepmodus
- `npm test` en `npm run test:e2e`
- `npm run db:migrate:local` en `npm run db:seed`
- `npm run db:migrate:remote`: alleen met toestemming (punt 4)

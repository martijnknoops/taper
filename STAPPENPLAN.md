# Stappenplan: Taper bouwen met Claude Code

**Versie:** 2, 10 december 2026 (herwerking van de versie van Muse)
**Doel:** een echte webshop op taper.be, in eigen beheer, zonder vendor lock-in, met een beheeromgeving om bestellingen op te volgen en automatische mails naar klanten.
**Bronnen in deze map:** `docs/briefing-taper-zone2.md` (de briefing, leidend), `docs/Taper Zone 2.html` (de werkende testpagina met editor, logo en huisstijl) en `docs/logo/` (definitief logo).
**Werkafspraken voor Claude Code:** staan in `CLAUDE.md`. De rechten staan technisch vast in `.claude/settings.json`.

---

## Hoe dit plan werkt

1. **Claude Code bouwt alles zelfstandig**, fase per fase en vraagt alleen toestemming voor gevoelige acties (lijst in `CLAUDE.md`).
2. **Elke koppeling wordt volledig gebouwd, maar draait zonder sleutels in een veilige nepmodus** (mock). Zo werkt de hele shop lokaal van upload tot "verzonden"-mail, zonder dat er geld, mails of printorders de deur uit gaan.
3. **API-sleutels komen pas in fase 8.** Martijn zet ze zelf in `.env.local` en in Vercel. Claude Code kan die bestanden niet lezen of aanpassen.
4. **Live gaan is een schakelaar, geen codewijziging.** Elke koppeling heeft een `*_MODE` (`mock`, `test` of `live`) in de omgevingsvariabelen. Zonder sleutel valt een koppeling altijd terug op `mock`, ook als de modus anders staat.

---

## Gekozen stack (voorstel, te bevestigen door Martijn)

| Onderdeel | Keuze | Nepmodus zonder sleutel |
|---|---|---|
| Framework | Next.js (App Router, TypeScript) + Tailwind | n.v.t. |
| Database | Postgres via Supabase (productie), met Drizzle ORM | PGlite: Postgres in het geheugen of in `.data/`, zelfde migraties |
| Beheerlogin | Supabase Auth (magic link), alleen e-mailadressen uit `ADMIN_EMAILS` | Dev-login knop, alleen lokaal en alleen zonder Supabase-sleutels |
| Bestandsopslag (printbestanden) | Supabase Storage, privé bucket, ondertekende links | Map `.data/files/` |
| Betalingen | Mollie Payments API (`@mollie/api-client`) | Nep-betaalpagina `/dev/betaling` met knoppen betaald, mislukt, verlopen, geannuleerd |
| Transactionele mails | Resend + React Email | Mails komen in `.data/outbox/` en in het beheer onder "Uitgaande mails" |
| Print en verzending | Gelato Order API v4, achter een algemene `PrintProvider`-interface | Dry-run: het verzoek wordt gelogd, niets verstuurd |
| AI-verhaal | Claude API (model via `AI_MODEL`) | Het bestaande sjabloonverhaal uit de testpagina |
| Tests | Vitest (logica) + Playwright (volledige stromen) | n.v.t. |
| Hosting | Vercel, code in eigen GitHub | Lokaal `npm run dev` |

Waarom Supabase en niet Vercel Postgres: Supabase geeft database, login en bestandsopslag in één dienst en je hebt het al in je opzet staan. Tegenargument: het is één extra leverancier naast Vercel en de gratis Supabase-projecten pauzeren bij inactiviteit. Drizzle met gewone Postgres houdt de overstap naar een andere Postgres-host klein.

---

## Fase 0: Voorbereiding (Martijn, geen code)

1. **Domein:** registreer `taper.be` (en eventueel `taper.eu`). Zet de DNS nog nergens naartoe. *Gevoelig: kost geld, doe je zelf.*
2. **Merkcheck:** volledige BOIP/TMview-check op "Taper" in klassen voor posters en kleding, vóór je geld uitgeeft aan drukwerk (zie briefing, punt 2).
3. **GitHub:** lege private repository `taper`.
4. **Werkmap:** maak in je Docker-container een lege map (bv. `~/Projecten/taper`) en kopieer de volledige inhoud van dit startpakket erin, inclusief de verborgen map `.claude/`.
5. **Accounts** (Vercel, Supabase, Mollie, Resend, Gelato, Anthropic Console) mag je nu al aanmaken of pas in fase 8. Het bouwen hangt er niet van af.

## Fase 1: Fundament

**Claude Code bouwt:**
- Next.js-project met TypeScript (strict), Tailwind, ESLint en Prettier. Mappen: `app/`, `components/`, `lib/`, `lib/integrations/`, `db/`, `emails/`, `tests/`.
- Huisstijl uit `docs/Taper Zone 2.html` als Tailwind-tokens: geel `#ffd400`, inkt `#16213a`, Montserrat voor titels, logo-bestanden uit `docs/logo/`, favicon.
- `lib/env.ts`: alle omgevingsvariabelen gevalideerd met Zod. Ontbreekt een sleutel, dan draait die koppeling in `mock`. Er wordt nooit een sleutelwaarde gelogd.
- Integratielaag: per dienst een map `lib/integrations/<dienst>/` met `index.ts` (interface + keuze), `mock.ts` en `live.ts`. Diensten: `payments`, `email`, `print`, `storage`, `ai`, `auth`.
- Database-schema met Drizzle en migraties (zie "Datamodel" onderaan), lokaal op PGlite.
- `npm run dev`, `npm test`, `npm run test:e2e`, `npm run db:migrate:local`, `npm run db:seed` (testbestellingen in alle statussen).
- Testbanner "Testversie: er wordt nog niets verkocht" zolang `SHOP_MODE` niet `live` is.
- README in het Nederlands: lokaal starten, wat elke modus doet, hoe sleutels later toegevoegd worden.
- Lokale Git-commit per afgeronde stap.

**Klaar als:** `npm run dev` start zonder sleutels, `npm test` is groen, de seed toont bestellingen in de database.

## Fase 2: Website en wachtlijst

**Claude Code bouwt:**
- Alle pagina's uit de briefing (punt 7), inhoud en teksten overgenomen uit `docs/Taper Zone 2.html`: home, Maak je poster, Zone 2, Cadeau, Wedstrijden, Over, Vragen.
- Wachtlijst met **dubbele opt-in**: inschrijven, bevestigingsmail met link, pas na klikken bevestigd. Afmeldlink in elke mail. Gegevens: e-mail, bron, tijdstip, toestemmingstekst.
- Contactformulier voor wedstrijden en clubs: komt in het beheer en als interne mail, nooit automatisch beantwoord.
- Responsief, toetsenbordbediening, `prefers-reduced-motion` en geen verzonnen claims (geen reviews of aantallen klanten).

**Klaar als:** Playwright doorloopt alle pagina's op mobiel en desktop; inschrijven op de wachtlijst levert een mail in de outbox en de bevestigingslink werkt.

## Fase 3: Poster-editor en AI-verhaal

**Claude Code bouwt:**
- De editor uit de testpagina, omgezet naar React-componenten, met dezelfde vijf stijlen en opties: stijl, lettertype, routekleur, lijndikte, hoogteprofiel, cijfers aan of uit, titel, naam, boodschap, formaat, lijst, papier, live prijs.
- Eén posterweergave in SVG die zowel het scherm als het printbestand (fase 6) voedt, zodat voorbeeld en print uit dezelfde code komen.
- Bestanden: GPX (bestaat al) en FIT (nieuw, met een gangbare open-source parser). Het bestand wordt **in de browser** verwerkt en nooit naar de server gestuurd.
- Privacy: start en einde automatisch ingekort (instelbaar, standaard 300 m), route vereenvoudigd. Alleen die ingekorte, vereenvoudigde route gaat mee met een bestelling.
- **AI-verhaal:** een server-route stuurt alleen berekende feiten (afstand, tijd, tempo, hoogtemeters, datum, plaats, toon, optionele notitie van de klant) naar de Claude API. Code controleert daarna elk getal in de tekst tegen de feiten. Klopt er één niet of faalt de AI, dan wordt het sjabloonverhaal gebruikt. De klant kan de tekst altijd zelf aanpassen. Max. aantal aanvragen per bezoeker per uur.
- Prijzen in één configuratiebestand `lib/pricing.ts`, in eurocent: 30 × 40 € 39, ingelijst € 89; 50 × 70 € 49, ingelijst € 119; zijdeglans + € 5.

**Klaar als:** tests met voorbeeld-GPX en -FIT-bestanden (in `tests/fixtures/`, zelf gegenereerd, geen echte routes van personen) geven de juiste afstand en tijd; geen enkele netwerkaanvraag bevat het ruwe bestand; de verhaalcontrole wordt getest met een tekst met een fout getal.

## Fase 4: Bestellen, betalen en klantmails

**Claude Code bouwt:**
- Bestelstroom: editor → overzicht → gegevens (naam, e-mail, adres België/Nederland, optioneel cadeau: ander leveradres, boodschap, cadeauverpakking) → betalen → bedankpagina.
- Bestelnummer in de vorm `TP-2026-00001`.
- **Mollie, volgens hun documentatie:**
  - Per bestelling één payment met `amount` (EUR, string met twee decimalen), `description`, `redirectUrl`, `webhookUrl` en `metadata.orderId`. Het Mollie-id wordt bij de bestelling bewaard.
  - Geen eigen lijst van betaalmethoden; Mollie toont ze.
  - De webhook ontvangt alleen een `id`. De route haalt de payment zelf op via de API, controleert bedrag, valuta en `metadata.orderId` en antwoordt altijd 200 (ook bij een onbekend id).
  - Statuswijzigingen zijn **idempotent**: een tweede webhook voor dezelfde status doet niets en stuurt geen tweede mail.
  - De bedankpagina toont de status uit de database, nooit "betaald" op basis van de terugkeer alleen.
  - Mislukt of verlopen: de klant krijgt een link "opnieuw betalen" die een nieuwe payment voor dezelfde bestelling maakt.
- **Klantmails** (React Email, Nederlands, huisstijl, telkens ook platte tekst):
  1. Bestelbevestiging, pas na status `betaald`
  2. Betaling mislukt of verlopen, met link om opnieuw te betalen
  3. Verzonden, met track-en-trace-link
  4. Wachtlijst: bevestig je inschrijving (fase 2)
  5. Intern naar `ADMIN_NOTIFY_EMAIL`: nieuwe betaalde bestelling, fout bij de drukker
- Elke mail wordt gelogd in `email_log` (type, ontvanger, status, id van de dienst) en is idempotent per bestelling en type.
- Afzender `bestellingen@taper.be`, antwoord naar `info@taper.be` (instelbaar).

**Klaar als:** Playwright doorloopt de stroom met de nep-betaalpagina voor betaald, mislukt, verlopen en opnieuw betalen; een bestelling zonder geslaagde betaling krijgt nooit `betaald`; dubbele webhooks geven geen dubbele mail.

## Fase 5: Beheeromgeving (`/beheer`)

**Claude Code bouwt:**
- Login via Supabase Auth (magic link), alleen voor adressen in `ADMIN_EMAILS`. Alle beheer-routes en -acties controleren dat op de server.
- **Bestellingen:** lijst met zoeken en filters op status en datum, aantallen per status, export naar CSV.
- **Bestelling-detail:** klant- en leveradres, cadeau-info, posterweergave, prijsopbouw, Mollie-status, tijdlijn van alle gebeurtenissen (statussen, mails, drukker-aanroepen), interne notities.
- **Acties:** printbestand (opnieuw) maken en downloaden; conceptorder bij de drukker aanmaken; conceptorder bevestigen (echte order: tweede bevestiging in de interface, alleen mogelijk als `PRINT_MODE=live`); mail opnieuw versturen; status manueel aanpassen met verplichte reden; bestelling annuleren. Terugbetalen gebeurt in het Mollie-dashboard; het beheer toont enkel een link.
- **Uitgaande mails:** alle gelogde mails, in nepmodus met voorbeeldweergave.
- **Wachtlijst en contactaanvragen:** lijst en export.
- Elke beheeractie komt in de tijdlijn met wie, wat en wanneer.

**Klaar als:** zonder login is `/beheer` niet bereikbaar (getest); alle acties werken in nepmodus op de seed-data.

## Fase 6: Printbestand en Gelato-koppeling

**Claude Code bouwt:**
- **Printbestand:** server-side PDF uit dezelfde SVG-posterweergave, vectorieel (route en tekst blijven scherp), lettertypes ingesloten, exact formaat met instelbare afloopmarge. Opslag privé, met een ondertekende link die lang genoeg geldig is voor de drukker.
  - **Onzeker:** of Gelato voor posters CMYK of PDF/X vereist of RGB aanvaardt. Claude Code leest eerst de bestandsvereisten op developers.gelato.com en de Gelato-helpcentra en past de export daarop aan. CMYK-conversie wordt alleen gebouwd als Gelato dat vereist; noteer de bevinding in `docs/beslissingen.md`.
- **Gelato (volgens de documentatie op developers.gelato.com):**
  - Basis-URL `https://order.gelatoapis.com`, header `X-API-KEY`. Eerst `POST /v4/orders:quote`, daarna `POST /v4/orders` met `orderType: "draft"`. Een concept wordt pas een echte order via `PATCH /v4/orders/{id}` naar `orderType: "order"` en enkel via de beheerknop.
  - `orderReferenceId` = ons bestelnummer, zodat een order altijd terug te vinden is.
  - **Product-UID's niet verzinnen.** Maak `lib/integrations/print/products.ts` met een sleutel per combinatie (`30x40-mat-geen-lijst`, `50x70-mat-eik`, …) en waarde `TODO`. In fase 8 worden ze opgezocht in de Gelato-catalogus met de echte sleutel.
  - Statusupdates via Gelato-webhooks (eerst de documentatie lezen over beveiliging van de webhook) met daarnaast een handmatige "status ophalen"-knop.
  - Nooit automatisch opnieuw versturen bij een fout of time-out: status `drukker_onzeker` en een interne mail.
  - Elke aanroep wordt gelogd in `print_jobs` (verzoek en antwoord, zonder sleutel).
- **Volgorde:** betaald → printbestand → conceptorder → (Martijn controleert en bevestigt in het beheer). Automatisch bevestigen komt pas later, als Martijn dat expliciet vraagt.
- **Printumo** wordt niet gebouwd. De `PrintProvider`-interface laat toe om later een tweede partner toe te voegen.

**Klaar als:** de seed-bestelling levert een PDF op het juiste formaat; de dry-run toont een volledig Gelato-verzoek; een bestelling die niet `betaald` is, kan technisch geen drukker-aanroep doen (getest).

## Fase 7: Juridische pagina's en lanceringsvoorbereiding

**Claude Code bouwt (als concept, duidelijk gemarkeerd):**
- Algemene voorwaarden, privacybeleid, cookiebeleid, verzending en retour. Inhoud volgens de briefing: gepersonaliseerd product zonder herroepingsrecht, gratis nieuwe poster bij printfout, GPX-bestanden worden niet bewaard.
- Bedrijfsgegevens (naam, adres, ondernemingsnummer, btw-status) als `TODO`; Claude Code vult die niet zelf in.
- Alleen privacyvriendelijke analytics zonder cookies, uitgeschakeld tot `ANALYTICS_MODE=live`. Geen tracking zonder toestemming.
- Foutpagina's (404, 500), sitemap, robots, Open Graph-afbeelding.
- `docs/lancering.md`: checklist uit fase 8 met de status per punt.

**Martijn:** laat de juridische teksten nakijken; Claude is geen jurist.

## Fase 8: Sleutels en livegang (samen, stap voor stap)

Martijn zet elke sleutel zelf in `.env.local` (lokaal) en in Vercel (Project → Settings → Environment Variables). Claude Code vraagt toestemming voor elke stap hieronder.

1. **Supabase:** project in regio EU, migraties uitvoeren op de echte database, beheerder inloggen.
2. **Vercel:** project koppelen aan GitHub, eerste deploy op een tijdelijk Vercel-domein met `SHOP_MODE=test`.
3. **Resend:** domein `taper.be` verifiëren (DNS-records SPF en DKIM), testmails naar je eigen adres.
4. **Mollie testmodus:** testsleutel; de webhook moet publiek bereikbaar zijn, dus testen op de Vercel-preview. Alle testmethoden doorlopen, ook mislukt.
5. **Gelato:** sleutel, product-UID's invullen, conceptorder maken en zelf bekijken in het Gelato-dashboard. Daarna één echte testprint naar jezelf (kost geld).
6. **Claude API:** sleutel, verhalen testen.
7. **Domein:** `taper.be` aan Vercel koppelen, https.
8. **Live:** Mollie-bedrijfsverificatie afgerond, live sleutel, `SHOP_MODE=live`, één echte bestelling van begin tot eind.

---

## Datamodel (startpunt)

- `orders`: id, nummer, status, e-mail klant, naam, factuur- en leveradres, cadeau (ja/nee, boodschap, verpakking), totaal in eurocent, aangemaakt/gewijzigd.
- `order_items`: bestelling, product (formaat, papier, lijst), posterconfiguratie (JSON: stijl, teksten, ingekorte route, cijfers, verhaal), prijs.
- `payments`: bestelling, Mollie-id, status, bedrag, tijdstippen.
- `print_jobs`: bestelling, partner, extern id, status, tracking-URL, verzoek, antwoord.
- `email_log`: bestelling of wachtlijst-id, type, ontvanger, status, extern id.
- `order_events`: bestelling, type, oud/nieuw, door wie, reden, tijdstip.
- `waitlist`: e-mail, bron, bevestigd op, token, afgemeld op.
- `contact_requests`: naam, organisatie, e-mail, bericht.

**Bestelstatussen:** `concept` → `wacht_op_betaling` → `betaald` → `printbestand_klaar` → `bij_drukker_concept` → `in_productie` → `verzonden` → `geleverd`. Zijtakken: `betaling_mislukt`, `verlopen`, `geannuleerd`, `drukker_onzeker`, `terugbetaald`. Overgangen staan in één functie met tests; andere overgangen zijn onmogelijk.

---

## Startprompt voor Claude Code

Open de werkmap in je container en start Claude Code met `claude`. Bevestig de vraag om de map te vertrouwen (anders gelden de toestemmingen uit `.claude/settings.json` niet). Plak dan:

> Lees CLAUDE.md, STAPPENPLAN.md en docs/briefing-taper-zone2.md. Bouw fase 1 tot en met 7 van het stappenplan, fase per fase, volledig zelfstandig volgens de werkafspraken in CLAUDE.md. Gebruik voor elke externe dienst de nepmodus; er zijn nog geen API-sleutels. Maak na elke afgeronde stap een lokale commit. Rond je een fase af, laat dan alle tests draaien, werk docs/voortgang.md bij en ga door met de volgende fase. Stop alleen voor de gevoelige acties uit CLAUDE.md of als iets in de briefing tegenstrijdig is. Begin met een korte samenvatting van wat je gaat bouwen.

Tip: wil je minder vaak "Ja" klikken, start dan met `claude --permission-mode acceptEdits` (staat ook al als standaard in de instellingen).

---

## Wat er veranderd is ten opzichte van versie 1 (Muse)

- Verwijzing naar `Spoor_route-posters.html` vervangen door `Taper Zone 2.html` (Spoor is als naam vervallen).
- Nieuw: beheeromgeving (fase 5), transactionele mails met logging (fase 4), dubbele opt-in voor de wachtlijst.
- Nieuw: elke koppeling met nepmodus, sleutels pas in fase 8, live-schakelaars buiten bereik van Claude Code.
- Nieuw: AI-verhaal met cijfercontrole, FIT-bestanden, verwerking van GPX/FIT in de browser.
- Database vast gekozen (Supabase + Drizzle, PGlite lokaal) in plaats van "Vercel Postgres of Supabase".
- Printbestand: CMYK en PDF/X niet meer als vaste eis, maar eerst te controleren bij Gelato.
- Gelato: concept-orders worden alleen na controle in het beheer bevestigd; product-UID's worden niet verzonnen.
- Printumo-koppeling geschrapt voor nu; de interface laat een tweede partner later toe.
- Mollie: webhook-afhandeling idempotent, controle op `metadata.orderId`, altijd 200 antwoorden.
- Landingspagina en wachtlijst blijven eerst; "eerst live" gebeurt nu op een Vercel-preview in fase 8, omdat live gaan sleutels vraagt.
- Juridische pagina's als concept, met de vermelding dat ze nagekeken moeten worden.

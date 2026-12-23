# Lanceringschecklist (fase 8)

Stand van zaken op 14 december 2026, na fase 1 tot en met 7 en fase 9 tot en met 12. Elke stap hieronder vraagt toestemming of handelingen van
Martijn (sleutels, geld, de buitenwereld). Claude Code leest of wijzigt `.env.local` en de Vercel-instellingen niet.

Legende: ✅ klaar · 🟡 voorbereid in de code, wacht op Martijn · ⛔ nog te doen

## Etalage op taper.be (fase 10)

Wil je taper.be al publiek tonen vóór de winkel klaar is, dan kan dat **zonder enige sleutel** in de etalagemodus.
Bezoekers zien alle pagina's en kunnen de editor gebruiken (alles in hun browser). Er wordt niets verkocht, niets
opgeslagen en niets verstuurd, en zoekmachines nemen de site niet op.

**Omgevingsvariabelen in Vercel** (Project → Settings → Environment Variables, voor Production):

```
SITE_MODE=etalage
SHOP_MODE=test
NEXT_PUBLIC_SITE_URL=https://taper.be
```

**Alle andere variabelen blijven leeg.** `npm run build` slaagt met alleen deze drie (gecontroleerd op 12 december 2026,
ook met een datamap zonder schrijfrechten).

| Punt | Status | Toelichting |
|---|---|---|
| Vercel-project (Hobby) koppelen aan GitHub | ⛔ | Doe je zelf; Claude Code heeft geen toegang tot Vercel. |
| De drie variabelen hierboven zetten en deployen | ⛔ | Een wijziging van een variabele vraagt een nieuwe deploy. |
| Domein `taper.be` koppelen | ⛔ | Kost geld (registratie); doe je zelf. |
| Controle na de deploy | ⛔ | Open `https://taper.be/robots.txt` (moet `Allow: /` tonen), `https://taper.be/sitemap.xml` (404), `https://taper.be/beheer` (404). In de browser (ontwikkelaarstools → Netwerk) heeft elke respons `X-Robots-Tag: noindex, nofollow`. |

Wat de etalage doet:
- Testbanner "Testversie: er wordt nog niets verkocht" op elke pagina.
- Editor werkt volledig; het verhaal komt uit het sjabloon (geen AI, geen serveraanroep). De knop toont
  "Bestellen kan binnenkort".
- Het contactformulier is vervangen door "Contact opnemen kan binnenkort." (geen e-mailadres, tot je er een bevestigt).
  De wachtlijst bestaat sinds fase 11 niet meer: `/wachtlijst` stuurt door naar de startpagina.
- Meerdere routes werken in de editor, aan dezelfde prijs als één route (besloten 17 december 2026). Zone 3
  is geparkeerd (fase 11b) en nergens zichtbaar.
- `/bestellen`, `/bestelling/...`, `/beheer`, `/dev` en alle `/api`-routes (ook de webhooks) geven 404,
  en elke server-actie wordt geweigerd, ook bij een rechtstreeks verzoek.
- De database wordt nooit geopend en er wordt niets op schijf geschreven. Analytics en Google Tag Manager blijven uit,
  wat `ANALYTICS_MODE` en `TRACKING_MODE` ook zeggen.

**Later naar de echte winkel:** zet `SITE_MODE=winkel` (of laat het leeg) en volg de stappen hieronder (Supabase, Mollie,
...). Zoekmachines laten de site pas toe als `SHOP_MODE=live` met echte betalingen én `SEARCH_ENGINES_ALLOWED` in
`lib/features.ts` op `true` staat (fase 16: tijdens de soft launch blijft `noindex` staan).

## Testkoppeling op de preview (fase 12)

Doel: de volledige bestelstroom testen op een **Vercel-preview** met een echte database (Supabase), echte opslag
(Supabase Storage) en **conceptorders bij Gelato**, maar **zonder Mollie** (besluit Martijn): je betaalt met de
nep-betaalpagina `/dev/betaling`. Mollie testmodus is een aparte, latere stap (zie verder).

**Twee databases (beslist 21 december 2026):** de preview gebruikt het bestaande Supabase-project (met alle testdata),
productie krijgt een eigen, leeg project (zie "Productiedatabase (eenmalig)" verderop). Alles in deze sectie gaat over het
preview-project.

**Productie (www.taper.be) blijft in de etalagemodus.** Zet de variabelen hieronder **alleen voor de omgeving Preview**
(Vercel → Project → Settings → Environment Variables → vink alleen "Preview" aan). Claude Code krijgt geen sleutels en
roept Supabase, Gelato of Mollie niet zelf aan.

### 1. Vooraf in Supabase (doe je zelf)

| Stap | Toelichting |
|---|---|
| Project in regio EU | Het bestaande project (EU, Ierland). Dit is de **preview**-database. |
| Privé bucket `printbestanden` | Storage → New bucket, niet publiek. Andere naam? Zet `SUPABASE_STORAGE_BUCKET`. |
| Beheerdersaccount | Authentication → Users → je eigen e-mailadres toevoegen. Inloggen werkt alleen voor bestaande accounts. |
| Mail met de inlogcode | Zie "Inlogcode voor het beheer" hieronder. |
| Redirect-URL voor de preview | Authentication → URL Configuration: `https://<preview-adres>/beheer/auth/callback` toelaten (een jokerteken voor je previews mag, als Supabase dat toont). |
| Migraties | Zie stap 3. |

### 2. Variabelen voor Preview

| Variabele | Waarde | Soort |
|---|---|---|
| `SITE_MODE` | `winkel` | gewone instelling |
| `SHOP_MODE` | `test` | gewone instelling (testbanner blijft) |
| `PAYMENTS_MODE` | `mock` (géén `MOLLIE_API_KEY`) | gewone instelling |
| `PRINT_MODE` | `draft` | gewone instelling (alleen conceptorders, bevestigen kan niet) |
| `EMAIL_MODE` | `mock` | gewone instelling (mails komen in beheer → Uitgaande mails, er gaat niets de deur uit) |
| `NEXT_PUBLIC_SITE_URL` | het vaste branch-adres van de preview, bv. `https://taper-git-<branch>-<team>.vercel.app` | gewone instelling; leeg laten mag: dan neemt de site het branch-adres van Vercel |
| `ADMIN_EMAILS` | jouw e-mailadres (zelfde als in Supabase) | gewone instelling |
| `ADMIN_NOTIFY_EMAIL` | `admin@taper.be` (interne meldingen: nieuwe bestelling, fout bij de drukker; in nepmodus alleen in de database) | gewone instelling (type Config), ook voor Production |
| `CONTACT_EMAIL` | `info@taper.be` (ontvanger van het contactformulier; leeg = `ADMIN_NOTIFY_EMAIL`) | gewone instelling (type Config), ook voor Production |
| `NEXT_PUBLIC_SUPABASE_URL` | uit Supabase → Project Settings → API | gewone instelling (is publiek) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | idem | gewone instelling (is publiek) |
| `SUPABASE_STORAGE_BUCKET` | `printbestanden` | gewone instelling |
| `DATABASE_URL` | Supabase → Connect → **Transaction pooler** (poort 6543) | **geheim** (vink "Sensitive" aan als Vercel die optie toont) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API | **geheim** |
| `GELATO_API_KEY` | Gelato-dashboard → API keys | **geheim** |
| `APP_SECRET` | min. 32 willekeurige tekens (bv. uit een wachtwoordbeheerder) | **geheim**; zonder dit weigert de site op Vercel (ondertekende links) |
| `GELATO_WEBHOOK_SECRET` | zelf gekozen willekeurige tekenreeks | **geheim**; alleen nodig als je de Gelato-webhook instelt |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | **niet zelf invullen**: Vercel zet die zelf zodra je in Settings → Deployment Protection een "Protection Bypass for Automation" aanmaakt | voor de eerste test niet nodig (zie hieronder) |

Laat `MOLLIE_API_KEY`, `RESEND_API_KEY`, `ANTHROPIC_API_KEY`, `TRACKING_MODE` en `ANALYTICS_MODE` leeg voor Preview.
Na elke wijziging: opnieuw deployen (Deployments → … → Redeploy), want variabelen worden bij de build ingelezen.

### 3. Database op Supabase (met jouw toestemming, eenmalig per nieuwe migratie)

Op je Mac, in de projectmap:

1. Zet in `.env.local` (Claude Code leest dat bestand niet):
   `DATABASE_MIGRATION_URL_PREVIEW=` de verbinding van het **preview**-project uit Supabase → Connect → **Session pooler**
   of **Direct connection** (poort **5432**). Het oudere `DATABASE_MIGRATION_URL` werkt nog als terugval voor de preview,
   nooit voor productie. Migraties werken niet via de transaction pooler (6543); het script weigert die
   (bron: https://supabase.com/docs/guides/database/connecting-to-postgres).
2. `npm run db:migrate:remote -- --doel=preview`. Zonder `--doel` stopt het script. Het toont het doel in hoofdletters,
   de database (alleen de host en de projectcode, nooit het wachtwoord) en welke migraties nog niet uitgevoerd zijn, en
   vraagt dan "ja". Staat er niets open, dan stopt het zonder iets te vragen.
3. Na afloop: "De database kent nu … van de … migraties." Twee keer uitvoeren kan geen kwaad: wat al gedaan is, wordt
   overgeslagen. Op de preview zijn `0000` tot en met `0008` uitgevoerd (stand 21 december 2026). Wat hieronder over
   `0006` en `0007` staat, is de geschiedenis van de preview. `0000` tot en met `0006` zijn op 16 december 2026 uitgevoerd.
   `0006` sluit alle tabellen af voor de publieke API van Supabase (geen wijziging aan de gegevens).
   **`0007` is nog niet uitgevoerd** (wacht op akkoord van Martijn). Ze maakt twee nieuwe tabellen voor de cadeaubonnen, met RLS, en
   voegt velden toe aan bestellingen, mails en contactaanvragen. Er wordt niets gewist.
   Uitvoeren na de push en vóór de volgende test, anders werken bestellen en
   het beheer op de preview niet.

Terugdraaien: er is geen automatische "down"-migratie. Vraag het eerst als er iets misgaat; er wordt niets gewist.

### 4. Controle na de deploy

1. Open de preview (je bent aangemeld bij Vercel) en ga naar `/beheer`. Meld je aan met de code uit je mail.
2. **Beheer → Systeem**: site `winkel`, winkel `test`, betalingen `mock`, mails `mock`, drukker `draft` met sleutel
   "ja", database `postgres`, opslag `live`. Onder "Omgeving en webhooks": Vercel `ja (preview)`, nep-betaalpagina
   `beschikbaar`. **Geen waarschuwingen.**
3. **Beheer → Drukker: productcodes** → "Ingevulde codes controleren". Alle 32 codes zijn ingevuld; 22 van de 24
   lijstcodes zijn volgens hetzelfde patroon samengesteld en nog niet bevestigd. Per regel: bestaat de code, ProductStatus
   `activated`, afmetingen en prijs naast je referentieprijs. **Elke rode regel nakijken** en de juiste code doorgeven;
   Claude Code past ze aan (daarna opnieuw deployen).

### 5. Testscenario met nepbetalingen

1. **Ontwerpen:** `/maak` → je eigen GPX- of FIT-bestand, een stijl, een formaat waarvan de code al ingevuld is.
2. **Bestellen:** "Bestellen" → je eigen naam en e-mailadres, een adres in België → vink de voorwaarden aan → "Betalen".
3. **Nep-betaalpagina:** je komt op `/dev/betaling` ("Nepmodus: dit is niet Mollie"). Kies **Betaald**.
4. **Bedankpagina:** "Bedankt voor je bestelling", status betaald.
5. **Beheer → Bestellingen → je bestelling:** status `betaald`; in de tijdlijn de betaling, de mails en het printbestand.
   Download het printbestand (PDF uit Supabase Storage) en kijk het na.
6. **Drukker:** in hetzelfde scherm staat de conceptorder bij Gelato (verzoek en antwoord). Een fout (bv. een veldnaam
   die Gelato anders verwacht) staat er ook, met de status `drukker_onzeker` en een interne mail; er wordt niets
   automatisch opnieuw verstuurd.
7. **Uitgaande mails:** bestelbevestiging en de interne melding "nieuwe bestelling", met voorbeeldweergave.
8. **Gelato-dashboard:** Orders → de conceptorder met jouw bestelnummer (`TP-2026-…`) als referentie. Controleer product,
   formaat, richting, het printbestand (geen waarschuwing over het PDF) en het leveradres. Een concept wordt niet gedrukt
   en kost niets; verwijder het daarna in het dashboard.
9. **Andere uitkomsten:** herhaal met **Mislukt**, **Verlopen** en **Geannuleerd**: de bestelling krijgt de juiste status,
   "Opnieuw betalen" werkt, en er gaat niets naar Gelato.
10. **Productie onaangeroerd:** `https://www.taper.be/dev/betaling`, `/bestellen` en `/beheer` geven 404.

Werkt de bevestiging niet (de bestelling blijft "wacht op betaling")? Kijk in Vercel → Logs. De nep-betaalpagina roept
eerst de webhook aan; wordt die door de login van Vercel tegengehouden (401), dan verwerkt ze de betaling rechtstreeks.

### 6. Mollie testmodus (aparte stap, vóór de soft launch)

Pas na een geslaagde test met nepbetalingen. Migratie `0005` is uitgevoerd (16 december 2026). Een testbetaling kost niets.

1. **Bypass aanmaken:** Vercel → Project → Settings → **Deployment Protection** → "Protection Bypass for Automation" →
   een geheim aanmaken. Beschikbaar op alle abonnementen, ook Hobby
   (bron: https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation).
   Vercel zet het geheim zelf als `VERCEL_AUTOMATION_BYPASS_SECRET` in je deploys. Volgens de documentatie van Vercel moet bij Environment Variables de toegang tot de
   systeemvariabelen aanstaan ("Enable access to System Environment Variables"); beheer → Systeem toont of het gelukt is.
2. **Variabelen, alleen voor Preview:** `PAYMENTS_MODE=test` (gewone instelling) en `MOLLIE_API_KEY=test_…` (**geheim**: kies
   "Secret"/"Sensitive"). De testsleutel staat in het Mollie-dashboard bij de API-sleutels. `SHOP_MODE` blijft `test` en
   `PRINT_MODE` blijft `draft`. Opnieuw deployen.
3. **Beheer → Systeem:** betalingen `test`, "Bypass van Vercel in de webhook-URL: ja", nep-betaalpagina "niet
   beschikbaar". De webhook-URL staat er met `***` in plaats van het geheim.
4. **Bestellen** zoals hierboven. Je komt nu op de testpagina van Mollie, waar je zelf de uitkomst kiest (betaald,
   mislukt, verlopen, geannuleerd). Mollie roept de webhook aan; de site haalt de betaling zelf op en controleert bedrag,
   valuta en bestelling.
5. **Controle van de webhook:** in de tijdlijn van de bestelling staat de betaling door `mollie-webhook`, en de
   bestelling staat op `betaald`. In Vercel → Logs zie je de POST naar `/api/webhooks/mollie` met status 200.
6. **Zonder bypass** blijft de bestelling op "wacht op betaling" staan (de webhook krijgt de login van Vercel). Alternatief
   als je geen bypass wil: Deployment Protection voor Preview uitzetten; dan kan iedereen met de link de preview zien
   (zoekmachines nog steeds niet: `noindex`).

**Testlijst (vink af):**

- [ ] **Gewone bestelling, betaald.** Je ziet: de testpagina van Mollie met het volle bedrag → "Bedankt voor je bestelling" →
  in het beheer status "Betaald", kort daarna "Conceptorder bij drukker" → in de tijdlijn `mollie-webhook` → in Uitgaande
  mails de bevestiging → in het Gelato-dashboard een **concept** (draft), geen echte order.
- [ ] **Code maken:** Beheer → Kortingscodes → naam, vervaldatum, soort korting, bedrag en "Geldt voor" → "Code aanmaken". Status
  "Ongebruikt", met een samenvatting zoals "Eindprijs € 1 · zonder lijst" of "€ 5 korting · met lijst".
- [ ] **Bestelling met kortingscode (eindprijs € 1, zonder lijst).** Poster zonder lijst, code invullen bij het bestellen. Je ziet de volle prijs, de korting
  en het totaal van € 1. Bij Mollie staat € 1,00. Na de betaling staat de code op "Gebruikt" met het bestelnummer, en toont het
  bestellingenoverzicht "Kortingscode" met de naam van de tester. De mail toont de korting, niet de naam van de tester.
- [ ] **Code van € 5 voor een poster met lijst.** Maak ze met "Bedrag af", € 5, "Posters met lijst". Op een poster zonder lijst krijg je
  "Deze kortingscode geldt alleen voor een poster met lijst." Met lijst gaat er precies € 5 af, ook bij Mollie, in de mails en in het beheer.
- [ ] **Dezelfde code nog eens:** "Deze kortingscode is al gebruikt."
- [ ] **Mislukte betaling met een nieuwe code.** Tijdens het betalen staat de code op "In gebruik". Kies bij Mollie "mislukt"
  (failed). Let op: Taper kiest geen betaalmethode vooraf, dus Mollie stuurt je dan terug naar de keuze van de betaalmethode
  en de betaling blijft **open** (zo werkt Mollie Checkout met meerdere methoden, bron: docs.mollie.com/docs/handling-payment-status).
  De bestelling blijft op "Wacht op betaling" en de code op "In gebruik"; dat is juist. Een echte klant kan zo meteen een
  andere methode proberen. Rond de test af door de bestelling in het beheer te annuleren: de code staat dan weer op
  "Ongebruikt" en er gaat niets naar Gelato (getest op 21 december 2026). Gebeurt er niets, dan laat Mollie de betaling na
  een tijd verlopen (expired; de termijn verschilt per methode) en zet de webhook de bestelling op "Betaling verlopen".
- [ ] **Lijst kiezen:** code toepassen, terug naar het ontwerp, een lijst kiezen en opnieuw "Bestellen": de code vervalt met een
  melding en de volle prijs staat er weer.
- [ ] **Betaalmethoden bij € 1:** kijk of Bancontact en iDEAL op de Mollie-pagina staan bij € 1,00.

Het geheim staat in de webhook-URL die Mollie bewaart. Vervangen kan altijd: nieuw geheim aanmaken in Vercel, oude
intrekken, opnieuw deployen.

### 7. Gelato-webhook op de preview (optioneel)

Alleen nodig om verzendmeldingen te testen; een conceptorder wordt niet verzonden. URL in het Gelato-dashboard:
`https://<preview-adres>/api/webhooks/gelato?x-vercel-protection-bypass=<bypass-geheim>&token=<GELATO_WEBHOOK_SECRET>`
(beheer → Systeem toont de URL met `***`).

### 8. Testlijst cadeaubon en contactformulier (fase 18)

Eerst migratie `0007_fase18_cadeaubonnen` uitvoeren (stap 3) en in Beheer → Instellingen → Cadeaubon een minimum en maximum invullen.

- [ ] `/cadeau`: zonder minimum en maximum staat er "De cadeaubon is nu niet te koop"; met bedragen verschijnt het formulier.
- [ ] Bon kopen voor jezelf, betalen met "Betaald". In Beheer → Uitgaande mails staat de mail met de PDF als bijlage. Print de PDF eens.
- [ ] Bon kopen met "Mislukt": geen code en geen mail. Daarna "Opnieuw betalen".
- [ ] Bon rechtstreeks naar een ontvanger, vandaag: twee mails (bon naar de ontvanger, bevestiging naar de koper).
- [ ] Bon naar een ontvanger, morgen: nu alleen de bevestiging. Morgen in Beheer → Cadeaubonnen op "Geplande mails nu versturen" klikken
      (op een preview draait de dagelijkse taak niet).
- [ ] Poster bestellen met een bon die groter is dan de prijs: geen betaalpagina, meteen "Betaald", het restsaldo klopt op de
      bestelpagina, in de mail en in het beheer, en er staat een conceptorder bij Gelato.
- [ ] Poster bestellen met een bon die kleiner is dan de prijs: je betaalt alleen het verschil. Kies eens "Mislukt": het bedrag staat
      weer op de bon.
- [ ] Fouten: onbekende code, lege bon, uitgeschakelde bon.
- [ ] Beheer → Cadeaubonnen: mail opnieuw sturen, adres van de ontvanger wijzigen, saldo corrigeren met reden, bon uitschakelen.
- [ ] `/contact`: een bericht per onderwerp. Mail naar Taper, kopie naar de afzender, en zichtbaar in Beheer → Contactaanvragen.

## Inlogcode voor het beheer (23 december 2026)

Je logt in met een code in plaats van met een link. Een mailscanner kan een link openen en zo opgebruiken; met een
code kan dat niet. De site is klaar, maar **Supabase bepaalt wat er in de mail staat**. Zolang je dit niet aanpast, krijg je nog
een link en geen code.

Doe dit in **beide** projecten:

| Project | Code |
|---|---|
| Preview | `uhbtofbqatmypgzkkxkn` |
| Productie | `ztkxrwwjrawdrmxadbhv` |

1. Open het project in Supabase → **Authentication → Email Templates → Magic Link** (kan ook "Magic link or OTP" heten).
2. Vervang het onderwerp en de volledige tekst door het voorstel hieronder. `{{ .ConfirmationURL }}` mag er nergens meer in staan.
3. Doe hetzelfde bij **Confirm signup**. Supabase gebruikt die mail als je account nog niet bevestigd is, bv. bij je eerste login.
4. Bewaar. De lengte van de code stelt Supabase in; de site aanvaardt 6 tot 10 cijfers, dus daar hoef je niets aan te doen.

Onderwerp:

```
Je inlogcode voor het beheer van Taper
```

Tekst (HTML):

```html
<h2>Je inlogcode</h2>
<p>Hallo,</p>
<p>Je inlogcode voor het beheer van Taper:</p>
<p style="font-size: 28px; font-weight: bold; letter-spacing: 4px;">{{ .Token }}</p>
<p>Vul de code in op de pagina waar je ze hebt aangevraagd. Ze werkt één keer en blijft een uur geldig.</p>
<p>Heb je geen code aangevraagd? Dan hoef je niets te doen. Geef de code aan niemand door.</p>
<p>Taper</p>
```

Een uur is de standaard van Supabase. Heb je die duur aangepast, pas dan ook de zin in de mail aan.

**Controle, eerst op de preview en na de merge op productie:** ga naar `/beheer/login`, vraag een code aan en vul ze in.

**Komt er geen mail?** Om niet te verklappen wie beheerder is, zegt de site nooit of er echt een mail vertrok.

- Supabase stuurt hoogstens één mail per minuut naar hetzelfde adres.
- Zonder eigen mailserver (SMTP) verstuurt Supabase maar 2 mails per uur, en alleen naar leden van je Supabase-team.
- In de logs van Vercel staat dan "inlogcode versturen mislukt" met de reden. De code zelf staat daar nooit in.

Na 10 foute codes per bezoeker, of 20 per e-mailadres, moet je hoogstens een kwartier wachten.

Bronnen: https://supabase.com/docs/guides/auth/auth-email-passwordless, https://supabase.com/docs/guides/auth/auth-email-templates
en https://supabase.com/docs/guides/auth/auth-smtp.

## Printumo testen op de preview (22 december 2026)

Alleen een test. De live winkel blijft op Gelato tot je de stappen in "Overstap naar Printumo" doet.

1. Printumo → Stores → API → API Keys: sleutel maken met **Sandbox mode** aangevinkt.
2. Vercel → Environment Variables, alleen **Preview**, liefst alleen voor de branch `printumo/2026-12-22`:
   `PRINT_PARTNER=printumo`, `PRINT_MODE=draft`, `PRINTUMO_API_KEY=<sandbox-sleutel>` (**geheim**) en `PRINTUMO_SANDBOX=true`.
   Met die laatste bevestig jij dat het een sandbox-sleutel is; zonder blijft het een dry-run. Opnieuw deployen.
3. Beheer → Systeem: "Drukker (Printumo)" staat op `draft` en er zijn geen waarschuwingen.
4. Codes nakijken op je eigen computer, met de sandbox-sleutel lokaal ingevuld: `npx tsx scripts/printumo-check.ts`. Dat leest alleen.
   Het adres van de lijst met codes kennen we niet; vindt het script niets, zoek het dan op https://printumo.com/api-docs en probeer
   `--pad=/...`. Geef de uitkomst door.
5. Bestel een poster met en een zonder lijst. Na de (test)betaling staat de bestelling op **"Wacht op bevestiging"** en is er nog niets
   naar Printumo gestuurd. Kijk de PNG na, typ het bestelnummer en klik op "Bevestigen en naar Printumo sturen".
6. Het order-id begint met `sandbox-`. Klik op "Status ophalen bij drukker": je krijgt de status van Printumo te zien, bv.
   `UNFULFILLED`. Een sandbox-order heeft geen eigen adres; Taper zoekt hem dan in de lijst met orders (zie `docs/beslissingen.md`).
7. Staat een bestelling op "Drukker onzeker" omdat het order-id ontbrak (zoals TP-2026-00021)? Klik op "Status ophalen bij drukker": Taper
   zoekt het order-id op en zet de status goed. Bevestig ze niet opnieuw.

## Overstap naar Printumo

Draaiboek van 22 december 2026. De code is klaar; zolang de twee variabelen uit stap 3 niet allebei gezet zijn, blijft productie bij
Gelato. Doe de stappen in deze volgorde. Hier staan geen geheimen.

**Vooraf nakijken**

- [ ] De test op de preview is goed ("Printumo testen op de preview"), met de codes en de statusvelden nagekeken.
- [ ] `CRON_SECRET` staat op productie. Printumo probeert een webhook maar één keer; de dagelijkse taak vangt de rest op.
- [ ] `GELATO_API_KEY` en `GELATO_WEBHOOK_SECRET` blijven staan en de webhook bij Gelato blijft aan: lopende bestellingen blijven bij Gelato.
- [ ] Privacybeleid laten nakijken door een jurist (verwerkersovereenkomst, aan wie Printumo gegevens doorgeeft, verwerking buiten de EU), en
      navragen of een ingelijste poster al in de lijst zit. Tot dan staan er gele "[in te vullen]" op /privacy en /formaten, en die zien
      klanten ook. Na de overstap noemt /privacy alleen Printumo, ook als er nog Gelato-bestellingen lopen: vraag de jurist of dat mag.

**1. Printumo: account**

- [ ] Factuurgegevens: martijnknoops.be BV, BE0671.734.797.
- [ ] Betaalmethode toevoegen en nakijken of automatisch betalen (auto-pay) aan staat. Zonder betaling blijft een order bij Printumo op
      `PENDING_PAYMENT` staan en wordt er niets gedrukt.
- [ ] Stores → API → API Keys: nieuwe sleutel **zonder** Sandbox mode. Vanaf dan is elke bevestiging een echte, betalende order.

**2. Printumo: webhook**

- Bij Printumo is er niets in te stellen: Taper stuurt de URL per order mee (`webhook_url`). Alleen bij echte orders; de sandbox stuurt geen
  webhooks. De handtekening gebruikt de API-sleutel; er is geen apart geheim.
- [ ] `NEXT_PUBLIC_SITE_URL` op Production is exact `https://www.taper.be`, het adres zonder doorverwijzing. De webhook-URL is daarvan
      afgeleid, en een melding die op een doorverwijzing botst, kan verloren gaan. Kijk na bij Beheer → Systeem, "Webhook Printumo".
- Printumo meldt: klaar, mislukt en verzonden (één keer per pakket), telkens zonder nieuwe poging. Taper haalt de status daarna zelf op. Een
  gemiste melding vangt de dagelijkse taak op.

**3. Vercel → Environment Variables, alleen Production**

| Variabele | Waarde |
|---|---|
| `PRINT_PARTNER` | `printumo` |
| `PRINTUMO_PRODUCTION` | `ja` (exact zo, kleine letters) |
| `PRINTUMO_API_KEY` | de productiesleutel (**geheim**, type Secret) |
| `PRINT_MODE` | blijft `live` |
| `PRINTUMO_SANDBOX` | **niet** zetten op Production; staat ze er toch, dan blijft de drukker Gelato |

De variabelen voor Preview blijven apart staan, met de sandbox-sleutel.

**4. GitHub**

- [ ] Pull request `printumo/2026-12-22` naar `main` mergen. Vercel deployt vanzelf en leest dan de variabelen in. De nieuwe prijzen
      (€ 39, € 49, € 69 en € 99) gelden vanaf dat moment voor iedereen.

**5. Beheer nakijken**

- [ ] Beheer → Systeem: "Actieve drukker: Printumo (echte orders, pas na je bevestiging)", modus `live`, sleutel "ja", geen waarschuwingen.
- [ ] Beheer → Drukker: de uitleg over Printumo.
- [ ] Bestellingen die betaald zijn maar nog niet naar een drukker gingen: op de bestelling staat "Deze bestelling gaat naar Printumo". Klik
      op "Printbestand opnieuw maken" en daarna op "Klaarzetten voor bevestiging".

**6. Eerste echte bestelling, door jezelf (kost geld)**

- [ ] Bestel met een kortingscode. Na de betaling staat ze op "Wacht op bevestiging"; er is dan nog niets verstuurd.
- [ ] Kijk het printbestand na en bevestig. Het order-id mag **niet** met `sandbox-` beginnen. Begint het daar wel mee, dan weigert Taper de
      order, blijft de bestelling wachten en krijg je een melding: zet de juiste sleutel, deploy opnieuw en bevestig nog eens.
- [ ] Klik op "Status ophalen bij drukker" en kijk bij "Aanroepen" of er een echte status in het antwoord staat.
- [ ] Bij verzending: status "Verzonden" en de mail "verzonden" met de track-en-trace. Kijk ook na of de webhook aankwam (tijdlijn:
      `printumo-webhook`).

**7. Terug naar Gelato als het misloopt**

- [ ] Haal `PRINT_PARTNER` of `PRINTUMO_PRODUCTION` weg (één volstaat) en deploy opnieuw. Laat `PRINTUMO_API_KEY` staan.
- [ ] Bestellingen die al bij Printumo zitten, blijven daar en blijven opvolgbaar (status, webhook en dagelijkse taak).
- [ ] Bestellingen op "Wacht op bevestiging" gaan niet meer naar Printumo. Zet ze terug op "Printbestand klaar", maak het printbestand
      opnieuw en maak de conceptorder bij Gelato.
- [ ] **Prijzen:** bij Gelato verlies je geld op 50 × 70 ingelijst aan € 99. Beheer → Systeem waarschuwt daarvoor. Pas de prijs aan of zet
      de bestelstop aan.

**Wat de code niet kan:** vooraf zien of een sleutel een sandbox-sleutel is. In wat we van de documentatie hebben, staat daar geen manier
voor. Op productie merkt Taper het bij de eerste bevestiging, aan het order-id; er wordt dan niets gedrukt. TODO: nakijken op
https://printumo.com/api-docs of de sleutel een herkenbaar voorvoegsel heeft; dan kan de code hem vooraf weigeren.

## Productiedatabase (eenmalig)

Productie krijgt een eigen Supabase-project, los van de preview (beslist 21 december 2026). Zo raakt testen op de preview
nooit de echte bestellingen. Er staan hier geen geheimen; die zet je zelf.

1. **Supabase:** nieuw project, regio **EU (Ierland)**. Bewaar het databasewachtwoord in een wachtwoordmanager.
2. **Storage:** privé bucket `printbestanden` (niet publiek).
3. **Authentication → Users:** je beheerdersaccount, met hetzelfde e-mailadres als in `ADMIN_EMAILS`.
4. **Authentication → URL Configuration:** Site URL `https://www.taper.be`, en de redirect
   `https://www.taper.be/beheer/auth/callback` toelaten. Zet daarna de mail goed: zie "Inlogcode voor het beheer".
5. **`.env.local` op je Mac:** `DATABASE_MIGRATION_URL_PRODUCTIE=` de verbinding van het **nieuwe** project uit Supabase →
   Connect → Session pooler of Direct connection (poort 5432). Dan `npm run db:migrate:remote -- --doel=productie`: het
   script toont PRODUCTIE, de host en alle migraties, en je typt `productie` (niet "ja") om door te gaan. Wijst de URL per
   ongeluk naar het preview-project, dan stopt het script.
6. **Controle (alleen-lezen):** `npx tsx scripts/check-db-access.ts --doel=productie`. Bij elke tabel `rls: true` en niets
   onder `anon` en `authenticated`.
7. **Vercel, alleen voor de omgeving Production:** `DATABASE_URL` (transaction pooler, poort 6543, **geheim**),
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (**geheim**),
   `SUPABASE_STORAGE_BUCKET=printbestanden`, allemaal van het nieuwe project. Controleer dat de bestaande
   Supabase-variabelen (van het preview-project) alleen nog voor **Preview** aangevinkt staan.
8. **Na de merge naar `main`:** Beheer → Instellingen op productie opnieuw invullen (cadeaubon minimum, maximum,
   geldigheid, …). Instellingen staan in de database en gaan niet mee van de preview.

Controle: Beheer → Systeem toont bij "Database" de host en de projectcode, en het Supabase-project voor login en
bestanden. Op de preview en op productie moet je daar twee verschillende projectcodes zien, en binnen één omgeving
twee keer dezelfde.

## Soft launch (8 testers)

Ongeveer 8 testers bestellen op de openbare site met echte betalingen en echte Gelato-orders. Elke tester betaalt met een
persoonlijke code € 1 voor één poster zonder lijst. Jij bevestigt elke order zelf in het beheer.

**Vooraf**

- [ ] Mollie-account op naam van de BV aangevraagd en geverifieerd.
- [x] Handelsnaam, bedrijfsadres, ondernemingsnummer (en btw-nummer als dat er is) en contactgegevens op de site
  (`lib/company.ts`, ingevuld op 21 december 2026; de ondernemingsrechtbank nog even nakijken).
- [ ] Algemene voorwaarden, privacybeleid, herroepingsrecht en verzendinfo gecontroleerd. Er staan nog gele
  "[in te vullen: …]"; die zien testers ook.
- [x] Algemene levertermijn gekozen (21 december 2026: uiterlijk 14 dagen na de bestelling).
- [ ] Fase 12 tot 16 gemerged naar `main`; prijsopdracht uitgevoerd (`docs/prijzen-aanpassen.md`). Laat daarna ook de
  vermelding "Voorlopige prijzen" aanpassen: die staat nu vast in de site, ook als de winkel live is.
- [ ] Testbetaling in Mollie-testmodus geslaagd ("Testkoppeling op de preview", stap 6, volledige testlijst).
- [ ] Productiedatabase klaar: alle migraties uitgevoerd met `--doel=productie` en gecontroleerd (zie "Productiedatabase
  (eenmalig)"). Op de preview-database zijn `0000` tot en met `0009` al uitgevoerd (`0009`, kortingscodes, op 23 december 2026, ook op productie; `0010`, tijdslimiet voor queries, op 23 december 2026 alleen op de preview); `0006` (16 december 2026) sloot daar de tabellen
  af voor de publieke API. Controle, alleen-lezen: `npx tsx scripts/check-db-access.ts --doel=preview` of `--doel=productie` toont
  bij elke tabel `rls: true` en niets onder `anon` en `authenticated`.
- [ ] Vragen aan de boekhouder gesteld (zie "Vragen voor de boekhouder"). De winkel maakt nu zelf geen facturen en splitst de btw niet uit: klanten krijgen een bevestiging met
  "Totaal (incl. btw)", ook bij € 1.

**Productie in Vercel**

- [ ] `SITE_MODE=winkel`, `SHOP_MODE=live`, `PAYMENTS_MODE=live` met de live-sleutel `live_…` (**geheim**), `PRINT_MODE=live`.
  `SHOP_MODE=live` werkt alleen samen met `PAYMENTS_MODE=live`; anders blijft de testbanner staan.
- [ ] Ook nodig voor een werkende winkel: `DATABASE_URL` en de Supabase-variabelen van het **productieproject** (zie
  "Productiedatabase (eenmalig)", stap 7), `APP_SECRET`, `GELATO_API_KEY`,
  `GELATO_WEBHOOK_SECRET`, `ADMIN_EMAILS`, `ADMIN_NOTIFY_EMAIL=admin@taper.be`, `CONTACT_EMAIL=info@taper.be`, `NEXT_PUBLIC_SITE_URL`, en `EMAIL_MODE=live` met
  `RESEND_API_KEY` (zonder die twee krijgen testers **geen** bevestigingsmail).
- [ ] `CRON_SECRET`: minstens 16 willekeurige tekens (**geheim**, alleen voor Production). Vercel stuurt het mee met de dagelijkse taak die
  geplande cadeaubonnen mailt. Zonder dit weigert de taak en vertrekken geplande bonnen niet vanzelf.
- [ ] Opnieuw deployen. Controle: Beheer → Systeem zonder waarschuwingen, de testbanner is weg.
- [ ] `noindex` blijft: de site stuurt `X-Robots-Tag: noindex, nofollow` en `/sitemap.xml` geeft 404. Dat is zo zolang
  `SEARCH_ENGINES_ALLOWED` in `lib/features.ts` op `false` staat.

**De test**

- [ ] Eerste live bestelling door jezelf met een kortingscode; Gelato-concept goedgekeurd; poster ontvangen.
- [ ] 8 codes aangemaakt met vervaldatum en verstuurd (Beheer → Kortingscodes). Stuur de code als tekst, niet als link.
- [ ] Feedbackformulier en toestemming voor foto's (buiten de webshop; regel je zelf).
- [ ] Elke order nagekeken en bevestigd in het beheer. Een bevestigde order kost je de volle prijs bij Gelato.

**Na de test**

- [ ] Alle ongebruikte codes uitgeschakeld (Beheer → Kortingscodes → "Uitschakelen").

Meldt een tester dat de code "nog op betaling wacht"? Dan loopt er nog een betaling die niet afgerond is. Annuleer die
bestelling in het beheer; de code is dan meteen weer vrij.

## Vragen voor de boekhouder

- **Btw op cadeaubonnen:** is de btw verschuldigd bij de verkoop van de bon of pas bij het gebruik? Dat hangt af van het soort voucher
  (voor enkelvoudig of meervoudig gebruik). Maakt het verschil dat klanten in Nederland de bon ook kunnen gebruiken? De winkel berekent of
  splitst nu geen btw op bonnen.
- **Bestellingen met een kortingscode (eindprijs van bv. € 1, of een bedrag af):** hoe boek je die? Btw op het betaalde bedrag of op de gewone waarde?
- **Facturen voor particulieren:** verplicht, of volstaat de bevestigingsmail? De winkel maakt nu geen facturen.
- **Btw op bestellingen naar Nederland**, nu Gelato daar lokaal print: welke btw, en moet er iets geregistreerd worden?

## Juridisch nakijken (fase 18)

- [ ] TODO: Juridisch nakijken: volgens Unizo moet een cadeaubon in België minstens 2 jaar geldig zijn (bron:
  https://www.unizo.be/advies/als-klanten-goederen-uit-uw-webshop-terugsturen-mag-u-hen-dan-met-waardebons-terugbetalen). Nederland: wet die
  2 jaar voorschrijft (Staatsblad 2021, 506); inwerkingtreding nagaan. De geldigheid staat op 24 maanden (2 jaar, keuze Martijn van
  17 december 2026; eerst 12 maanden). Nog bevestigen dat 2 jaar voor beide landen volstaat. Aanpassen kan in Beheer → Instellingen → Cadeaubon; dat geldt alleen voor bonnen die daarna gekocht worden.
- [ ] TODO: bedenktijd. De uitzondering voor gepersonaliseerde posters geldt misschien niet voor een cadeaubon. Laten nakijken of een koper
  14 dagen bedenktijd heeft, en hoe dat werkt als de bon al gebruikt is. De voorwaarden hebben daarvoor een gele "[in te vullen]" (artikel 13).
- [ ] TODO privacybeleid: contactaanvragen worden in de database bewaard. Kies een bewaartermijn. Hetzelfde voor cadeaubonnen (naam en
  e-mailadres van koper en ontvanger). Er wordt nu niets automatisch gewist.

## Cadeau: later terug

Op 17 december 2026 weggehaald omdat het nog niet gebouwd is:

- [ ] "op een kaartje erbij" (op `/cadeau`, bij Persoonlijke boodschap) kan terug zodra het bedankkaartje van Gelato gebouwd is.
- [ ] De boodschap voor de ontvanger ("Boodschap op het kaartje (optioneel)" in het bestelformulier en de regel "Boodschap op het
  kaartje: …" in de bevestigingsmail) kan terug zodra het bedankkaartje van Gelato gebouwd is: zet `GIFT_NOTE_AVAILABLE` in
  `lib/gift-note.ts` op `true` en pas de test in `tests/unit/gift-note.test.ts` en `tests/e2e/bestellen.spec.ts` aan.
- [ ] Cadeauverpakking (op `/cadeau` en het vinkje in het bestelformulier) kan terug zodra Martijn een prijs kiest in `lib/pricing.ts`
  (`PRICES.giftWrap`) en de verpakking echt bestelbaar is.

## Prijsopdracht 14 december 2026: later terug of nog te doen

- [ ] **Cadeauverpakking en digitale versie** zijn nergens meer zichtbaar (niet in de editor, de prijstabel, `/formaten` of
  `/zone-2`), zolang hun prijs `null` is. Ze kunnen terug zodra Martijn een prijs kiest in `lib/pricing.ts` (`PRICES.giftWrap`,
  `PRICES.digital`, via `docs/prijzen-aanpassen.md`). De digitale versie verschijnt dan vanzelf weer in de prijstabel, op
  `/formaten` en als keuze in de editor; de levering ervan (bestand mailen) moet nog gebouwd worden. De cadeaubon is iets anders en
  blijft gewoon te koop.
- [ ] **TODO: Navragen bij Gelato hoe grote lijsten verpakt worden.** Tot dan staat bij de ingelijste 50 × 70 alleen "Groot formaat,
  klaar om op te hangen.", zonder bewering over de verpakking.
- [ ] **Bedankkaartje (Gelato "Packaging Insert", € 0,83 per bestelling).** Nog niets gebouwd. Wat nodig is:
  1. **Product-UID.** De beschikbare UID's voor inserts staan in het Gelato-dashboard bij de branding-instellingen, onderdeel
     "Label and Insert". Het formaat zit in de UID (het voorbeeld in de documentatie is liggend 101 × 152 mm, 4 × 6 inch).
     Kies het formaat en geef de UID door; die komt dan in `lib/integrations/print/products.ts` (een aparte sleutel, niet bij de
     32 postersleutels).
  2. **Ontwerp van het kaartje.** Een bestand op het formaat van de gekozen UID (PDF bij voorkeur PDF/X-1a of PDF/X-4; ook PNG,
     JPEG, TIFF of SVG kunnen). Een insert heeft een ingebouwde witte rand van 0,15 cm rondom en heeft **geen afloop (bleed)**
     nodig; houd tekst dus niet tegen de rand. Vast ontwerp (logo, korte bedanking) of per bestelling met de boodschap van de
     gever (dan `GIFT_NOTE_AVAILABLE` in `lib/gift-note.ts` aanzetten, zie "Cadeau: later terug").
  3. **In de order-aanroep.** De insert gaat mee als een **extra item** in dezelfde order (zelfde aanroep als de poster), met
     eigen `productUid`, een `files`-lijst met de URL van het kaartje en `quantity: 1`. Maximaal één insert per order, anders
     weigert Gelato de order. Aanpassen in `lib/print/service.ts` (items) en `lib/integrations/print/gelato-body.ts`; de
     inkoopprijs van het kaartje telt mee in de marge, niet in de verkoopprijs (die blijft in `lib/pricing.ts`).
  Bronnen: [Using Branded Inserts & Labels](https://dashboard.gelato.com/docs/guides/branded-packaging-guide/),
  [Are Packaging Inserts printed edge-to-edge?](https://support.gelato.com/en/articles/8996253-are-packaging-inserts-or-branded-labels-printed-in-full-color-and-edge-to-edge),
  [Create order](https://dashboard.gelato.com/docs/orders/v4/create/) (gelezen op 18 december 2026; de API-referentie zelf was
  vanuit de container niet volledig leesbaar, dus de veldnamen nog eens nakijken bij het bouwen).

## In te vullen door Martijn (fase 12)

Op de site staan deze als gele "[in te vullen: …]"; in de code als `<Todo>` of `null`.

| Wat | Waar |
|---|---|
| ✅ Ingevuld op 21 december 2026: juridische naam, adres, ondernemingsnummer, btw-nummer, telefoon en ondernemingsrechtbank (die laatste nog even nakijken) | `lib/company.ts` (verschijnt op `/contact`, voorwaarden, privacy) |
| ✅ Ingevuld op 21 december 2026: e-mailadres voor klanten (`info@taper.be`) | `lib/company.ts` (`email`) |
| ✅ 21 december 2026: pagina heet nu "Over Taper", met de tekst van `main`; geen foto en geen persoonlijke voorbeeldzinnen meer | `app/(site)/over/page.tsx` |
| ✅ 21 december 2026: algemene levertermijn "Je poster wordt uiterlijk 14 dagen na je bestelling geleverd." (7 tot 14 dagen in de gestructureerde gegevens) | `GENERAL_DELIVERY` in `lib/delivery.ts` (verschijnt dan vanzelf op `/verzending-en-retour`, bij de korte feiten, in de FAQ, als terugval bij het bestellen en in de gestructureerde gegevens); daarnaast `app/(site)/voorwaarden/page.tsx` |
| Minimum en maximum van de cadeaubon (fase 18) | Beheer → Instellingen → Cadeaubon; zolang ze leeg zijn, is de bon niet te koop |
| ✅ 21 december 2026: drukfout of beschadiging melden binnen 14 dagen na levering, "voor een snelle oplossing" | `app/(site)/verzending-en-retour/page.tsx`, `app/(site)/voorwaarden/page.tsx` |
| ✅ 21 december 2026: geen artikelnummers meer op de site, de gewone uitleg blijft (de jurist kijkt de tekst nog na) | `app/(site)/verzending-en-retour/page.tsx`, `app/(site)/voorwaarden/page.tsx` |
| ✅ 21 december 2026: bewaartermijnen route, bestellingen, contact, printbestanden, cadeaubonnen, voornaam bij een kortingscode. Nog open: Google/Meta en cookiekeuze (pas bij de go-live). Let op: de site wist nog niets automatisch na die termijnen. | `app/(site)/privacy/page.tsx` |
| ✅ 21 december 2026: regio van het Supabase-project, EU (Ierland) | `app/(site)/privacy/page.tsx` |
| Verwerkersovereenkomsten en doorgiftemechanisme per dienst (de lijst Supabase, Vercel, Gelato, Mollie, Resend staat er al; bevestiging wacht op de jurist) | `app/(site)/privacy/page.tsx` |
| Gekozen cookiebanner (pas bij de go-live; tot dan zijn die teksten verborgen zolang `TRACKING_MODE` en `ANALYTICS_MODE` op `off` staan) | `app/(site)/privacy/page.tsx`, `app/(site)/cookies/page.tsx` |
| Product-UID's van Gelato (32 sleutels) | via beheer → Drukker: productcodes, daarna `lib/integrations/print/products.ts` |
| Garmin: exacte naam van de knop voor het originele bestand | `app/(site)/je-route-exporteren/page.tsx` (zelf even nakijken in Garmin Connect) |
| Sfeerfoto's (poster aan de muur), minstens 2000 px breed, naam `home-…`, `zone2-…` of `formaten-…` (fase 13) | `public/sfeer/origineel/`, daarna `npm run sfeer` (uitleg in `public/sfeer/README.md`) |
| Alt-tekst per sfeerfoto: wat staat erop (fase 13) | `content/sfeer.ts` |
| TODO: AI-sfeerbeelden vervangen door echte foto's van een geprinte poster. | Originelen in `public/sfeer/origineel/`, `npm run sfeer`, daarna in `content/sfeer.ts` `aiGegenereerd: false` zetten (dan verdwijnt het bijschrift "Impressie, gemaakt met AI"). Nu: de zes beelden op `/zone-2` zijn met AI gemaakt (Canva). |
| Voorbeeldwedstrijden goedkeuren of aanpassen (fase 13) | `content/wedstrijden.ts` (verschijnt op `/wedstrijden`) |
| Titels en beschrijvingen per pagina nalezen (fase 13) | `lib/page-meta.ts` |


## 0. Vooraf (Martijn)

| Punt | Status | Toelichting |
|---|---|---|
| Domein `taper.be` (en `taper.eu`) registreren | ⛔ | Kost geld; doe je zelf. |
| Merkcheck BOIP/TMview op "Taper" | ⛔ | Briefing punt 2: vóór je geld uitgeeft aan drukwerk. |
| Juridische teksten laten nakijken | 🟡 | `/voorwaarden`, `/privacy`, `/cookies`, `/verzending-en-retour` ("Levering, retour en garantie") zijn concepten met `[in te vullen]`. Claude is geen jurist. |
| Bedrijfsgegevens invullen | ✅ | Ingevuld op 21 december 2026 in `lib/company.ts`: naam, adres, ondernemingsnummer, btw-nummer, e-mail, telefoon en ondernemingsrechtbank. Nog na te kijken: of de ondernemingsrechtbank (Antwerpen, afdeling Hasselt) klopt. |
| Open prijsvragen | 🟡 | Cadeauverpakking en digitale versie (`lib/pricing.ts`, nu `null` en verborgen). Verzending Nederland is besloten: inbegrepen (prijsopdracht 14 december 2026). |
| Tekst "Over Taper" | ✅ | 21 december 2026: tekst van `main`, zonder foto. |
| Algemene levertermijn | ✅ | 21 december 2026: "Je poster wordt uiterlijk 14 dagen na je bestelling geleverd." (`lib/delivery.ts`). |
| TODO (juridische controle): Een consument moet vóór de aankoop weten wanneer geleverd wordt; nagaan of de getoonde verwachte periode volstaat. | 🟡 | Sinds 21 december 2026 is er een algemene termijn (uiterlijk 14 dagen), dus een klant ziet altijd iets over de levering, ook als de offerte van Gelato mislukt. De jurist kijkt de formulering nog na. |

## 1. Supabase

| Punt | Status | Toelichting |
|---|---|---|
| Twee projecten in regio EU (Ierland): preview en productie | 🟡 | Preview bestaat (alle migraties uitgevoerd). Productie: zie "Productiedatabase (eenmalig)". |
| `DATABASE_URL` (transaction pooler), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | 🟡 | Per project in Vercel: preview-project alleen voor **Preview**, productieproject alleen voor **Production**. |
| Migraties op de echte databases | 🟡 | `npm run db:migrate:remote -- --doel=preview` of `--doel=productie` (poort 5432, zie "Testkoppeling op de preview", stap 3). Eerst preview, dan productie. Alleen met toestemming. |
| Privé bucket `printbestanden` | ⛔ | Naam instelbaar via `SUPABASE_STORAGE_BUCKET`. |
| Beheerdersaccount aanmaken in Supabase Auth + `ADMIN_EMAILS` | ⛔ | Inloggen werkt alleen voor bestaande accounts; zet ook de mail goed ("Inlogcode voor het beheer"). Redirect-URL `https://<domein>/beheer/auth/callback` toelaten. |
| `APP_SECRET` (min. 32 willekeurige tekens) | ⛔ | Voor ondertekende links en anonieme tellers. |

## 2. Vercel

| Punt | Status | Toelichting |
|---|---|---|
| Project koppelen aan GitHub, eerste deploy met `SHOP_MODE=test` | ⛔ | `npm run build` slaagt lokaal. |
| Na elke wijziging van een `*_MODE` opnieuw deployen | 🟡 | Statische pagina's (zoals de testbanner) worden bij de build bepaald. |
| `NEXT_PUBLIC_SITE_URL` op het Vercel-domein zetten | ⛔ | Bepaalt links in mails, webhooks en sitemap. |

## 3. Resend

Stappen, zelf te doen (sleutels nooit in de code of in een bericht aan Claude):

1. Maak een account op https://resend.com. Het gratis plan laat 100 mails per dag en 3.000 per maand toe (gelezen op 17 december 2026); daarboven
   weigert Resend en komen mails als "fout" in het beheer.
2. Domains → Add domain → `taper.be`, regio in Europa. (Resend raadt een subdomein zoals `mail.taper.be` aan; dan is het afzenderadres
   `…@mail.taper.be`. Met `taper.be` zelf werkt het ook.)
3. Zet de DNS-records bij de beheerder van je domein, **precies zoals het tabblad Records ze toont**. Meestal zijn dat:
   - DKIM: een TXT-record op `resend._domainkey`;
   - SPF: een MX-record en een TXT-record op `send`. Bij nieuwe domeinen kan Resend in plaats daarvan CNAME-records tonen: neem dan die;
   - DMARC (optioneel, na de verificatie): een TXT-record op `_dmarc`, bv. `v=DMARC1; p=none;`.
   Je bestaande MX-records voor je gewone mail blijven staan.
   Bronnen: https://resend.com/docs/add-a-domain en https://resend.com/docs/dashboard/domains/dmarc.
4. Wacht op de status "Verified". Vaak binnen een kwartier, soms tot 72 uur.
5. API Keys → Create, met recht "Sending access", beperkt tot `taper.be`.
6. In Vercel, voor Production: `RESEND_API_KEY` (**geheim**), `EMAIL_MODE=live`, `EMAIL_FROM` (bv. `Taper <info@taper.be>`),
   `EMAIL_REPLY_TO` (waar antwoorden van klanten toekomen), `ADMIN_NOTIFY_EMAIL=admin@taper.be` (interne meldingen) en
   `CONTACT_EMAIL=info@taper.be` (contactformulier), voor Preview en Production, type Config. Daarna opnieuw deployen.
   Zorg dat de mailboxen info@taper.be en admin@taper.be echt bestaan. Controle: Beheer → Systeem toont beide ontvangers.
7. Test met je eigen adres: het contactformulier (beantwoord de mail eens: het antwoord moet naar de afzender gaan), een bestelmail en een
   cadeaubon met PDF. Kijk telkens ook in de spammap, best in Gmail én Outlook.

| Punt | Status | Toelichting |
|---|---|---|
| Domein `taper.be` verifiëren (SPF, DKIM) | ⛔ | |
| `RESEND_API_KEY`, `EMAIL_MODE=live`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_NOTIFY_EMAIL=admin@taper.be`, `CONTACT_EMAIL=info@taper.be` | ⛔ | |
| Testmails naar je eigen adres | 🟡 | Alle mails bestaan en zijn getest in nepmodus (voorbeeld in beheer → Uitgaande mails). |

## 4. Mollie (testmodus)

| Punt | Status | Toelichting |
|---|---|---|
| Testsleutel `test_...` + `PAYMENTS_MODE=test` | ⛔ | Een sleutel die niet bij de modus past, valt terug op nepbetalingen. |
| Webhook publiek bereikbaar: testen op de Vercel-preview | 🟡 | Met de bypass van Vercel, zie "Testkoppeling op de preview", stap 6. |
| Alle testmethoden doorlopen, ook mislukt, verlopen, geannuleerd | 🟡 | Stroom volledig getest met de nep-betaalpagina. |

## 5. Gelato

| Punt | Status | Toelichting |
|---|---|---|
| `GELATO_API_KEY`, `PRINT_MODE=draft` | ⛔ | Met `draft` kunnen alleen conceptorders gemaakt worden. |
| Product-UID's invullen in `lib/integrations/print/products.ts` | 🟡 | Alle 32 ingevuld. Bevestigd: de 8 zonder lijst en 30x40 mat zwart/naturel hout staand. De andere 22 lijstcodes zijn samengesteld: bevestigen met "Ingevulde codes controleren" (geen rode regels). |
| TODO: Houtsoort van Gelato 'Natural wood' nagaan. | ⛔ | Tot dan heet de lijst voor klanten "naturel hout", nergens "eik". Intern blijven de sleutels `eiken`/`-eik`. Het label staat in `lib/frame-labels.ts`; `FRAMES.eiken.label` in `lib/pricing.ts` zegt nog "Eiken" maar wordt niet meer getoond. |
| TODO: Navragen bij Gelato hoe grote lijsten verpakt worden. | ⛔ | Tot dan geen bewering over stevige verpakking bij de ingelijste 50 × 70 (prijsopdracht 14 december 2026). |
| Veldnamen van de API controleren | ⛔ | De API-referentie was vanuit de container niet leesbaar; zie `TODO(fase 8)` in `gelato-body.ts`. |
| Eén conceptorder maken en bekijken in het Gelato-dashboard | ⛔ | Controleer ook of het PDF zonder waarschuwing aanvaard wordt (PDF/X-4, zie beslissingen). |
| Webhook instellen met header `X-Taper-Token` = `GELATO_WEBHOOK_SECRET` | ⛔ | URL `https://<domein>/api/webhooks/gelato`. |
| TODO: Testprint van Antraciet (en Kobalt) bestellen voor de lancering: felle en donkere kleuren drukken anders af dan op het scherm. | ⛔ | Kost geld, doe je zelf (fase 15). |
| Eén echte testprint naar jezelf met `PRINT_MODE=live` | ⛔ | Kost geld. Bevestigen gebeurt via de knop in het beheer (dubbele bevestiging). |

## 6. Claude API

| Punt | Status | Toelichting |
|---|---|---|
| `ANTHROPIC_API_KEY`, `AI_MODEL` (voorstel: `claude-opus-5-5`), `AI_MODE=live` | ⛔ | Betaalde API. |
| Verhalen testen | 🟡 | Elk getal wordt gecontroleerd; bij twijfel het sjabloon. Limiet per bezoeker: `AI_MAX_REQUESTS_PER_HOUR`. |

## 7. Domein

| Punt | Status | Toelichting |
|---|---|---|
| `taper.be` aan Vercel koppelen, https | ⛔ | Daarna `NEXT_PUBLIC_SITE_URL` en de webhook-URL's bij Mollie en Gelato aanpassen. |

## 8. Live

| Punt | Status | Toelichting |
|---|---|---|
| Mollie-bedrijfsverificatie afgerond, live sleutel, `PAYMENTS_MODE=live` | ⛔ | |
| `SHOP_MODE=live` | ⛔ | Zet de testbanner uit. Werkt alleen als betalingen live zijn én `SITE_MODE=winkel`. |
| Zoekmachines toelaten, na de soft launch (fase 16) | ⛔ | `SEARCH_ENGINES_ALLOWED` in `lib/features.ts` op `true` laten zetten: geen `noindex` meer, sitemap en `/llms.txt` aan. |
| Na de lancering: gestructureerde gegevens nakijken (fase 13) | ⛔ | Plak `https://www.taper.be/`, `/zone-2`, `/formaten` en `/vragen` in de Rich Results Test (https://search.google.com/test/rich-results) en de Schema Markup Validator (https://validator.schema.org/). Daarna de sitemap indienen in Google Search Console. |
| `ANALYTICS_MODE=live` (optioneel) | ⛔ | Eigen telling zonder cookies. |
| Eén echte bestelling van begin tot eind | ⛔ | |

## 9. Tracking en cookiebanner (fase 9, doe je zelf)

| Punt | Status | Toelichting |
|---|---|---|
| Cookiebanner (CMP) kiezen en account aanmaken: Cookiebot of CookieFirst | ⛔ | Banner in het Nederlands (later ook Frans), met "Alles weigeren" naast "Alles aanvaarden" op de eerste laag. |
| GTM-container aanmaken | ⛔ | Consent-instellingen aanzetten. |
| In GTM: CMP-template, GA4, Google Ads-conversie en Meta-pixel, telkens met toestemmingsvoorwaarden | ⛔ | De site levert de events `view_item`, `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase` (GA4-e-commerce), `sign_up` en `generate_lead`. De Meta-pixel heeft geen consent mode: laat hem alleen vuren met toestemming voor marketing. |
| Paginaweergaven bij navigatie binnen de site | ⛔ | De site wisselt van pagina zonder volledige herlading: gebruik in GTM ook de trigger "Geschiedeniswijziging" (of de standaardmeting van GA4). |
| Testen met Tag Assistant | ⛔ | Controleer: vóór toestemming staan de vier signalen op "denied", na "Alles aanvaarden" op "granted". |
| `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_CMP`, `TRACKING_MODE=live` in Vercel | ⛔ | Daarna opnieuw deployen (`NEXT_PUBLIC_`-variabelen worden bij de build ingelezen). |
| Cookiebeleid en privacybeleid laten nakijken | 🟡 | Concepten bijgewerkt met GTM, GA4, Google Ads, Meta-pixel en de CMP; bewaartermijnen en vestigingen zijn `TODO`. |

## Wat al klaar en getest is (fase 1–7 en 9)

- Website en contactformulier (de wachtlijst is in fase 11 verwijderd).
- Meerdere routes op één poster en staand/liggend (fase 11); meerprijs nog `TODO`. Zone 3 is gebouwd maar geparkeerd
  (fase 11b, `lib/features.ts`).
- Editor met GPX/FIT in de browser, privacyzone, AI-verhaal met cijfercontrole.
- Bestellen, betalen (nep-Mollie), alle klantmails en interne mails.
- Beheer met login, bestellingen, tijdlijn, acties, exports.
- Vector-printbestand en Gelato-dry-run; niets naar de drukker zonder betaling.
- Juridische concepten, foutpagina's, sitemap, robots, Open Graph-afbeelding, analytics zonder cookies (uit).
- Beheer → Instellingen: bestelstop en melding op de site, met logboek (fase 9).
- Prijswijzigingen via een agent volgens `docs/prijzen-aanpassen.md`, bewaakt door `tests/pricing-limits.test.ts` (fase 9).
- Google Tag Manager met Consent Mode v2 (standaard uit), dataLayer-events zonder persoonsgegevens, `purchase` max. één keer (fase 9).
- Etalagemodus (`SITE_MODE=etalage`) om de site zonder sleutels publiek te zetten, met `noindex` overal (fase 10).

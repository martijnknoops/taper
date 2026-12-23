# Beslissingen

Keuzes die Claude Code zelfstandig maakte binnen het stappenplan. Per keuze: datum, keuze, waarom, alternatief.

## Fase 1: Fundament

**2026-12-10: Next.js 16.5 met Turbopack, zonder "Cache Components".**
Waarom: de nieuwste stabiele versie; de standaardinstellingen zijn het eenvoudigst. De shop toont vooral actuele data
(bestellingen, statussen), dus caching levert weinig op.
Alternatief: Cache Components aanzetten voor de statische pagina's. Kan later.

**2026-12-10: Next.js-documentatie uit het npm-pakket (`node_modules/next/dist/docs`) in plaats van nextjs.org.**
Waarom: nextjs.org is vanuit de container niet bereikbaar (firewall). Het pakket bevat dezelfde documentatie voor
exact de geïnstalleerde versie.

**2026-12-10: Mollie via `mollie-api-typescript` in plaats van `@mollie/api-client`.**
Waarom: Mollie markeert `@mollie/api-client` als "deprecated / maintenance mode" en verwijst naar dit nieuwe officiële
pakket. Het is dezelfde dienst en dezelfde API; voor jou verandert er niets.
Alternatief: het oude pakket (werkt nog, maar krijgt geen updates meer).

**2026-12-10: Lettertypes lokaal in `public/fonts/` (TTF, OFL-licentie) in plaats van via Google Fonts.**
Waarom: dezelfde bestanden worden in de browser én in het print-PDF gebruikt (voorbeeld = print), en bezoekers
maken geen verbinding met Google (privacy). Archivo zit erin als vaste "extra-condensed" variant, zoals op de testpagina.

**2026-12-10: Lokale database opent automatisch met migraties; slot tegen twee processen tegelijk.**
Waarom: `npm run dev` moet zonder extra stappen werken. PGlite kan maar door één proces geopend worden; een tweede
proces (bv. `db:seed` terwijl `dev` draait) krijgt een duidelijke melding in plaats van een kapotte database.
Op Supabase gebeurt nooit iets automatisch: daar alleen `db:migrate:remote`, met toestemming en bevestiging.

**2026-12-10: Nep-Mollie bewaart zijn betalingen in een eigen tabel `mock_payments`.**
Waarom: zo gedraagt de nepmodus zich als een echte externe dienst (eigen status, verloopt na 15 minuten, webhook met
alleen een id). De tabel bestaat ook in productie maar blijft daar leeg.
Alternatief: een JSON-bestand in `.data/`. Werkt niet als er twee verzoeken tegelijk komen.

**2026-12-10: Statusregels per "actor" (Mollie, systeem, drukker, beheer, klant).**
Waarom: zo is technisch afgedwongen dat alleen de Mollie-webhook een bestelling op `betaald` kan zetten (ook het
beheer kan dat niet), en dat `drukker_onzeker` alleen door een mens opgelost wordt.

**2026-12-10: De route wordt bewaard als vorm in meters ten opzichte van een willekeurig punt, zonder GPS-coördinaten.**
Waarom: de poster heeft geen echte kaart nodig (de achtergrond is een patroon), dus we bewaren geen enkele
lengte- of breedtegraad. Dat is strenger dan het stappenplan vraagt en beschermt het thuisadres extra.
Gevolg: de vermelding "Kaartdata © OpenStreetMap" van de testpagina valt weg, want er wordt geen kaartdata gebruikt.

**2026-12-10: Verzending naar Nederland voorlopig € 0 (zoals België) in `lib/pricing.ts`, gemarkeerd als TODO.**
Waarom: de briefing noemt alleen "levering in België inbegrepen". Een andere prijs zou verzonnen zijn. Er wordt niets
verkocht zolang `SHOP_MODE=test`. **Open vraag aan Martijn.**

**2026-12-10: Cadeauverpakking en digitale versie hebben nog geen prijs (`null`) en zijn dus niet bestelbaar.**
Waarom: de briefing zegt "prijs volgt" / "nog te bepalen". De opties staan zichtbaar met "volgt".

**2026-12-10: Dev-login alleen als er geen Supabase-sleutels zijn, `NODE_ENV` niet `production` is en het niet op Vercel draait.**
Waarom: drie onafhankelijke voorwaarden, zodat de knop nooit per ongeluk online staat.

**2026-12-10: Extra omgevingsvariabelen `APP_SECRET`, `TAPER_DATA_DIR`, `PRINT_BLEED_MM`, `AI_MAX_REQUESTS_PER_HOUR`.**
Waarom: geheim voor ondertekende links en anonieme tellers, en instelbare waarden die het stappenplan vraagt
(afloopmarge, maximum aantal AI-aanvragen). Allemaal optioneel, met een veilige standaardwaarde.

**2026-12-10: Playwright-tests op Chromium; in de container een Chromium headless shell van Playwright's eigen CDN.**
Waarom: de gewone Chromium-download (Google) wordt door de firewall geblokkeerd, en Firefox/WebKit missen
systeembibliotheken die zonder `sudo` niet te installeren zijn. Op je Mac werkt `npx playwright install chromium` gewoon.

## Fase 2: Website en wachtlijst

**2026-12-10: Elke pagina een eigen URL (`/maak`, `/zone-2`, `/cadeau`, `/wedstrijden`, `/over`, `/vragen`) in plaats van `#`-secties.**
Waarom: beter vindbaar, deelbaar en eenvoudiger te testen. De inhoud komt uit de testpagina.

**2026-12-10: Posterweergave als één SVG-functie met eigen tekstomloop op basis van de echte letterbreedtes.**
Waarom: het stappenplan vraagt dat scherm en print uit dezelfde code komen. Met CSS (zoals op de testpagina) kan de
server geen identiek PDF maken; met een SVG die we zelf opbouwen wel. Daarvoor staan de letterbreedtes van de
posterlettertypes in `lib/poster/metrics.json` (opnieuw maken met `npx tsx scripts/build-font-metrics.ts`).

**2026-12-10: De bevestigingslink van de wachtlijst opent een pagina met een knop; pas de klik bevestigt.**
Waarom: sommige mailprogramma's en virusscanners openen links automatisch. Zo kan niemand per ongeluk (of door een
scanner) ingeschreven worden. Hetzelfde geldt voor afmelden.

**2026-12-10: Inschrijven geeft altijd dezelfde melding, ook als het adres al op de lijst staat.**
Waarom: privacy; zo kan niemand nagaan of een adres ingeschreven is. Binnen 10 minuten wordt geen tweede bevestigingsmail gestuurd.

**2026-12-10: Spambescherming met een onzichtbaar veld (honeypot) en een limiet per IP-adres (alleen een gehashte waarde wordt bewaard).**
Alternatief: een captcha. Dat is een extra externe dienst en minder vriendelijk; kan later als er spam komt.

**2026-12-10: Cadeaupagina: "cadeaubon" en "de sporter levert zelf de route via een link" staan als "binnenkort", met wachtlijst.**
Waarom: de testpagina toont ze, maar ze staan niet in het stappenplan en zouden extra betaal- en uploadstromen vragen.
Nu: wie het bestand heeft, bestelt met de cadeau-optie. **Vraag aan Martijn:** wil je een van beide in een latere fase?

**2026-12-10: "Koppel Strava" staat als "volgt" op de site (FAQ en editor).**
Waarom: Strava staat in de briefing, maar niet in het stappenplan; het zou een extra externe dienst zijn (punt 8 van CLAUDE.md).

## Fase 3: Poster-editor en AI-verhaal

**2026-12-10: Eigen GPX-lezer zonder DOM; FIT via `fit-file-parser` (MIT).**
Waarom: dezelfde code werkt in de browser en in de tests. `fit-file-parser` is open source en veelgebruikt. De
FIT-testbestanden maken we met Garmins officiële FIT SDK (alleen als ontwikkelhulp), zodat parser en testbestand
onafhankelijk van elkaar zijn.

**2026-12-10: Privacyzone instelbaar (0, 200, 300, 500, 1000 m; standaard 300 m), vereenvoudiging tot max. 1500 punten.**
De cijfers (afstand, tijd, tempo) komen altijd van de volledige route; alleen de getekende lijn wordt ingekort.

**2026-12-10: Het ontwerp gaat van de editor naar de bestelpagina via `sessionStorage` van het tabblad.**
Waarom: niets wordt naar de server gestuurd zolang de klant niet bestelt. Bij het bestellen gaat alleen de ingekorte,
vereenvoudigde route mee.

**2026-12-10: Met de voorbeeldrit kan je niet bestellen.**
Waarom: een poster met verzonnen gegevens verkopen kan niet de bedoeling zijn.

**2026-12-10: Verhaalcontrole is streng.**
Elk getal in de AI-tekst moet exact (zelfde schrijfwijze) in de feiten staan, of in de plaats of notitie van de klant.
Uitgeschreven getallen ("drie kilometer"), percentages en links worden geweigerd. Bij elke twijfel, fout, weigering of
time-out krijgt de klant het sjabloonverhaal. Maximaal `AI_MAX_REQUESTS_PER_HOUR` (standaard 10) voorstellen per bezoeker per uur.
Er is daarom geen aparte terugval naar een ander Claude-model nodig.

**2026-12-10: AI-model niet vastgelegd in de code, maar via `AI_MODEL` (fase 8).**
Voorstel voor fase 8: `claude-opus-5-5` (het huidige standaardmodel van Anthropic). Het verhaal vraagt weinig denkwerk,
daarom staat de "effort" op `low`.

**2026-12-10: Getallen op de poster krimpen als ze niet in hun kolom passen.**
Zo lopen labels als "min/km gemiddeld" en "hoogtemeters" nooit in elkaar over, ook niet in het printbestand.

## Fase 4: Bestellen, betalen en klantmails

**2026-12-10: De Mollie-webhook antwoordt 200, behalve bij een onverwachte interne fout (bv. database onbereikbaar): dan 500.**
Waarom: het stappenplan zegt "altijd 200, ook bij een onbekend id"; dat doen we voor onbekende ids en afwijkingen. Bij
een eigen storing laat een 500 Mollie het later opnieuw proberen (volgens de Mollie-documentatie), zodat geen betaling verloren gaat.
Afwijkingen (bedrag, valuta, metadata.orderId) worden in de tijdlijn gelogd en veranderen niets.

**2026-12-10: Alleen de meest recente betaling van een bestelling kan de status op mislukt of verlopen zetten.**
Waarom: na "opnieuw betalen" mag een late melding van de oude, mislukte betaling de nieuwe poging niet ongedaan maken.
Wordt een oude betaling toch nog "betaald" terwijl de bestelling al verder is, dan komt er een melding in de tijdlijn
("mogelijk dubbel betaald, nakijken in Mollie").

**2026-12-10: "Geannuleerd" bij Mollie (klant breekt af) zet de bestelling op `betaling_mislukt`, zodat opnieuw betalen kan.**

**2026-12-10: De bedank- en bestelpagina staat op `/bestelling/<nummer>?t=<geheime code>`.**
Waarom: de klant heeft geen account. Zonder de juiste code geeft de pagina "niet gevonden", zodat niemand andermans
bestelling kan zien door nummers te raden.

**2026-12-10: Mails gaan meteen in de webhook uit (idempotent per bestelling en type); printbestand en conceptorder (fase 6) via `after()`.**
Waarom: mails mogen niet verloren gaan; `after()` is "best effort". Lukt het printbestand niet, dan blijft de bestelling op
`betaald` staan en kan het beheer het opnieuw starten.

**2026-12-10: Verplicht vinkje bij bestellen: akkoord met de voorwaarden en uitleg dat de bedenktijd niet geldt voor een gepersonaliseerde poster.**
De tekst van de voorwaarden zelf is een concept (fase 7) en moet nagekeken worden.

**2026-12-10: Telefoonnummer is optioneel (alleen voor de vervoerder).**

## Fase 5: Beheeromgeving

**2026-12-10: Toegang wordt op de server gecontroleerd op elke pagina, elke actie en elke export; de "proxy" ververst alleen de Supabase-sessie.**
Waarom: een proxy/middleware alleen is niet genoeg (server-acties kunnen rechtstreeks aangeroepen worden). Live:
ingelogd via Supabase én adres in `ADMIN_EMAILS` (lege lijst = niemand). Magic links alleen voor bestaande Supabase-accounts
(`shouldCreateUser: false`), en het loginformulier verklapt niet welke adressen beheerder zijn.

**2026-12-10: Betaald zetten kan in het beheer nooit; "drukker onzeker" oplossen kan alleen in het beheer.**

**2026-12-10: Annuleren vraagt een reden én een extra bevestigingsvinkje in het formulier.**
Terugbetalen gebeurt in het Mollie-dashboard (link per betaling); daarna zet je de status op "terugbetaald".

**2026-12-10: Track-en-trace-link kan ook manueel ingevuld worden.**
Waarom: handig als de drukker de link niet (via webhook) doorgeeft. De verzonden-mail gebruikt de link die op dat moment bekend is.

**2026-12-10: CSV met puntkomma's en UTF-8 BOM.**
Waarom: zo opent het bestand correct in Excel met Belgische/Nederlandse instellingen. Cellen die met `=`, `+`, `-` of `@` beginnen,
krijgen een apostrof (bescherming tegen formules).

**2026-12-10: Mailvoorbeelden in het beheer in een afgeschermd `iframe` (sandbox zonder rechten).**

## Fase 6: Printbestand en Gelato-koppeling

**2026-12-10: Bevinding Gelato-bestandsvereisten (bron: support.gelato.com, "What are the design requirements for PDF uploads?").**
- PDF/X-4 met sRGB- én CMYK-objecten, output intent GRACoL 2006. **Voor posters raadt Gelato sRGB aan** ("most vibrant output").
- Lettertypes ingesloten of omgezet naar contouren.
- **4 mm afloop** (bleed) aan alle kanten; veilige zone 4 mm binnen de snijlijn.
- Beelden 150–300 dpi (wij hebben geen rasterbeelden: alles is vector).
Beslissing: **geen CMYK-conversie** (Gelato vereist het niet en raadt sRGB aan voor posters). Afloop standaard 4 mm
(`PRINT_BLEED_MM`). Lettertypes ingesloten (subset), route en tekst vectorieel. Op de posters ligt de tekst minstens 21 mm
van de rand, ruim binnen de veilige zone.
**Open:** ons PDF is een gewoon PDF 1.6, nog geen formeel PDF/X-4 met GRACoL-profiel. Daarvoor is het ICC-profiel nodig en
een PDF/X-bibliotheek. In fase 8 controleer je met één conceptorder in het Gelato-dashboard of het bestand zonder
waarschuwing aanvaard wordt; pas daarna beslissen we of PDF/X-4 nodig is.

**2026-12-10: De Gelato API-referentie (dashboard.gelato.com/docs) is vanuit de container niet leesbaar (Cloudflare-blokkade).**
De koppeling volgt de endpoints uit het stappenplan (`POST /v4/orders:quote`, `POST /v4/orders` met `orderType: "draft"`,
`PATCH /v4/orders/{id}` naar `orderType: "order"`, `GET /v4/orders/{id}`, header `X-API-KEY`). De exacte veldnamen staan als
`TODO(fase 8)` in `lib/integrations/print/gelato-body.ts` en moeten met de echte documentatie en een conceptorder
gecontroleerd worden. Er gaat niets naar Gelato zolang de product-UID's `TODO` zijn: de echte client weigert dan te versturen.

**2026-12-10: Gelato-webhook alleen als signaal; met token.**
Volgens het helpcentrum kan je bij het aanmaken van een webhook een token als header of queryparameter instellen. Wij verwachten
`GELATO_WEBHOOK_SECRET` als header `X-Taper-Token` (of `?token=`); buiten nepmodus is dat verplicht. De status zelf halen we
altijd opnieuw op bij Gelato, net als bij Mollie. Een fout of time-out bij de drukker wordt nooit automatisch opnieuw
verstuurd: status `drukker_onzeker` + interne mail.

**2026-12-10: Na betaling automatisch: printbestand → offerte → conceptorder. Bevestigen blijft een beheerknop.**
Bevestigen kan alleen met `PRINT_MODE=live` én na twee bevestigingen (vinkje + bestelnummer typen). "Betaald" betekent
voor de drukker: een betaald-status én een Mollie-betaling met status `paid` voor exact het totaalbedrag.

**2026-12-10: Ondertekende link naar het printbestand is 14 dagen geldig.**
Waarom: lang genoeg als een concept pas enkele dagen later bevestigd wordt. Lokaal is het een HMAC-link naar `/api/bestanden/...`;
live een ondertekende link van Supabase Storage (privé bucket).

**2026-12-10: Statussen van Gelato (helpcentrum, "typical flow of an order"):** created/digitizing/uploading/passed/in production/printed
→ in productie; shipped/in transit → verzonden; delivered → geleverd; failed/returned/canceled → drukker onzeker.
"Pending approval" verandert niets. Statussen worden stap voor stap doorlopen, zodat ze allemaal in de tijdlijn staan.

**2026-12-10: In nepmodus een knop "Simuleer melding van de drukker".**
Waarom: zo kan de hele stroom tot en met de verzonden-mail lokaal getest worden zonder Gelato. Werkt niet buiten nepmodus.

## Fase 7: Juridische pagina's en lanceringsvoorbereiding

**2026-12-10: Juridische pagina's als concept met een duidelijke gele markering bovenaan en `TODO`-markeringen.**
Bedrijfsgegevens, termijnen, btw-status en de juridische verwijzingen (herroepingsrecht, geschillen, bevoegde rechtbank) zijn
TODO of "laten nakijken". Claude Code vult geen bedrijfsgegevens in.

**2026-12-10: Analytics = eigen telling (dag + pagina + aantal) in de eigen database, zonder cookies en zonder externe dienst.**
Waarom: het stappenplan vraagt privacyvriendelijke analytics zonder cookies; een externe dienst (zoals Plausible) zou een
extra externe partij zijn (CLAUDE.md punt 8). Geen IP-adres, user agent of bezoekers-id; Do Not Track en Global Privacy
Control worden gerespecteerd. Uit tot `ANALYTICS_MODE=live`. Alternatief voor later: Plausible of Vercel Web Analytics
(beide zonder cookies), na toestemming.

**2026-12-10: Zolang `SHOP_MODE` niet `live` is, vraagt `robots.txt` zoekmachines om niets te indexeren.**
Waarom: een testversie op een Vercel-domein hoort niet in Google.

**2026-12-10: Een `SHOP_MODE`-wijziging vraagt een nieuwe deploy.**
Statische pagina's (en dus de testbanner) worden bij de build bepaald. Op Vercel gebeurt dat sowieso bij een wijziging van
de omgevingsvariabelen + redeploy.

## Fase 9: Instellingen in het beheer, prijzen via agents, tracking via Google Tag Manager

**2026-12-12: Instellingen (bestelstop, melding) in de database; publieke pagina's lezen ze bij elk verzoek.**
Waarom: een wijziging moet binnen enkele seconden zichtbaar zijn. Eén kleine databasevraag per pagina is eenvoudiger en
betrouwbaarder dan een cache die na het opslaan geleegd moet worden (`revalidatePath` gebeurt wel, voor de browsercache).
Gevolg: de publieke pagina's worden niet meer vooraf als statische pagina gebouwd.
Alternatief: Next.js "Cache Components" met `'use cache'` + `updateTag('instellingen')` na het opslaan. Sneller bij veel
bezoek, maar een grotere omschakeling van het project.

**2026-12-12: De bestelstop wordt gecontroleerd in `createOrder()` en `startPayment()` zelf, niet alleen in het formulier.**
Waarom: zo werkt de stop ook bij een rechtstreekse aanroep van de server-actie. Ook "opnieuw betalen" is geblokkeerd
(dat maakt een nieuwe betaling). De Mollie-webhook roept geen van beide aan: betalingen die al lopen, worden gewoon verwerkt.

**2026-12-12: De link bij de melding mag alleen `https://...` of een interne link (`/...`) zijn; de tekst is gewone tekst.**
Waarom: geen `javascript:`, `http:` of `//andere-site`, en geen HTML. Zo kan de instellingenpagina nooit scripts op de site zetten.

**2026-12-12: Prijsgrenzentest in `tests/pricing-limits.test.ts` (zoals gevraagd), Vitest zoekt nu ook in `tests/*.test.ts`.**
Extra grens die niet in de opdracht stond: meerprijs zijdeglans tussen € 0 en € 50 (dezelfde soort tikfout-bewaking).

**2026-12-12: GTM met de klassieke laadcode (die `gtm.start` in de dataLayer zet), in de layout van de publieke site.**
Waarom: dat is de code die het "Install"-scherm van een GTM-container geeft en waar de trigger "All Pages" op steunt.
Het helpcentrum (support.google.com/tagmanager/answer/14847097) toont sinds kort ook een kortere variant; vergelijk in fase 8
met de code in je eigen container. De consent-standaard staat in een apart script dat vóór de laadcode staat en als eerste
in de dataLayer komt. Omdat het alleen in de layout van de publieke site staat, laadt GTM nooit op `/beheer`, `/dev` of de API.

**2026-12-12: De toegangscode van de bestelpagina gaat van de URL naar een cookie (alleen voor die ene bestelpagina).**
Waarom: Google Analytics en de Meta-pixel lezen de volledige paginalink. Met `?t=...` in de adresbalk zou de geheime code
bij Google en Meta terechtkomen. `proxy.ts` zet de code bij de eerste aanvraag in een httpOnly-cookie
(`taper_bestelling_<nummer>`, 30 dagen, alleen geldig op `/bestelling/<nummer>`) en stuurt door naar de link zonder code.
Dit is een noodzakelijke cookie (geen toestemming nodig); vermeld in het cookiebeleid. Links in mails blijven werken.
Alternatief: GTM zo instellen dat het de parameter wegfiltert. Foutgevoelig, want het moet in elke tag goed staan.

**2026-12-12: De nep-betaalpagina stuurt terug met een gewone doorverwijzing (303) in plaats van een server-actie.**
Waarom: zo komt de bezoeker, net als bij de echte Mollie, met een volledige paginalading terug op de bedankpagina. Alleen
dan laadt GTM en kan het `purchase`-event getest worden.

**2026-12-12: `purchase`: `value` = som van de posters (zonder verzending), `shipping` apart, bedragen uit de bestelling.**
Waarom: zo definieert GA4 `value`. Het event wordt alleen gemaakt als de status in de database betaald (of verder) is en
`orders.purchase_tracked_at` nog leeg is (atomair, dus ook bij twee gelijktijdige verzoeken maar één keer). In de browser
controleert `pushEvent()` ook of hetzelfde bestelnummer al in de dataLayer staat. Staat tracking uit, dan wordt niets
gemarkeerd. Geen extra opslag in de browser (geen localStorage).

**2026-12-12: Momenten van de dataLayer-events.**
`view_item` bij het openen van de editor (standaardkeuze), `begin_checkout` bij het openen van het bestelformulier,
`add_shipping_info` zodra e-mail en adres ingevuld zijn, `add_payment_info` vlak voor de doorverwijzing naar de betaalpagina
(we wachten maximaal 0,8 seconde op GTM), `sign_up` na de klik op "Ja, schrijf me in", `generate_lead` na een geslaagd
contactformulier. Wie de bevestigingspagina van de wachtlijst herlaadt, kan een tweede `sign_up` geven (bewust geen opslag
in de browser hiervoor).

**2026-12-12: Een ongeldige `TRACKING_MODE`, `NEXT_PUBLIC_GTM_ID` of `NEXT_PUBLIC_CMP` laat de site niet crashen.**
Tracking blijft dan uit, met een waarschuwing op beheer → Systeem. De container-ID moet de vorm `GTM-XXXXXXX` hebben,
omdat ze in een script terechtkomt.

**2026-12-12: Tweede testserver voor de tracking-tests (poort 3101, `.data/e2e-tracking`, bouwmap `.next/e2e-tracking`).**
Waarom: "tracking uit" en "tracking aan" moeten allebei echt getest worden, en een omgevingsvariabele geldt per server.
Next.js laat maar één `next dev` per bouwmap toe; daarom zet `next.config.ts` alleen voor die testserver een andere bouwmap
(`TAPER_NEXT_DIST_DIR`). `tsconfig.json` kent die map al, zodat Next het bestand niet herschrijft.

**2026-12-12: Testbrowser in de dev container: Chromium headless shell 153 (Playwright-build 1243) van cdn.playwright.dev.**
Waarom: de browser die bij Playwright 1.65 hoort, wordt doorgestuurd naar storage.googleapis.com, en dat blokkeert de
firewall. De oudere build van Playwright's eigen CDN werkt met alle tests. Op je Mac verandert er niets
(`npx playwright install chromium`).

## Fase 10: Etalagemodus

**2026-12-12: De etalage is op drie lagen afgeschermd.**
1. `proxy.ts` geeft 404 op `/bestellen`, `/bestelling`, `/wachtlijst`, `/beheer`, `/dev` en `/api`, en op elk verzoek
   met een `Next-Action`-header (alle server-acties). 2. Elke server-actie, API-route en dienst die iets schrijft of
   verstuurt, roept eerst `assertWinkel()` aan (`lib/site-mode.ts`), en de layouts van `/beheer` en `/dev` geven 404.
3. `db/client.ts` weigert in de etalage elke database, en het sleutelbestand `app-secret` wordt niet aangemaakt.
Waarom drie lagen: als er later een nieuwe pagina of actie bijkomt, vangt minstens één laag ze op.

**2026-12-12: Een onbekende waarde voor `SITE_MODE` laat de site niet starten.**
Waarom: een tikfout zoals `etalag` mag nooit stilletjes de winkel openzetten (met nepbetalingen op een publieke site).
Hoofdletters en spaties worden wel aanvaard (`Etalage` = `etalage`).

**2026-12-12: In de etalage staan `SHOP_MODE`, analytics en tracking geforceerd uit.**
Ook met `SHOP_MODE=live`, `ANALYTICS_MODE=live` of `TRACKING_MODE=live` blijft de testbanner staan en laadt er geen
teller of Google Tag Manager. Zo kan een vergeten variabele in Vercel niets openzetten.

**2026-12-12: Niet indexeren met `noindex` in plaats van robots.txt (geldt altijd zolang `SHOP_MODE` niet `live` is).**
Bron: https://developers.google.com/search/docs/crawling-indexing/block-indexing. Google moet een pagina kunnen ophalen om
de `noindex` te zien; een `Disallow: /` verbergt die en dan kan de link toch in Google verschijnen. Daarom: robots.txt
`Allow: /` zonder sitemap, `X-Robots-Tag: noindex, nofollow` op elke respons (ook afbeeldingen, lettertypes en
JavaScript, via `next.config.ts`), `<meta name="robots" content="noindex, nofollow">` in de root-layout en `/sitemap.xml`
geeft 404. Dit vervangt de beslissing van fase 7 ("robots.txt blokkeert alles"). De header wordt bij de build bepaald:
een wijziging van `SHOP_MODE` of `SITE_MODE` vraagt een nieuwe deploy (dat was al zo).

**2026-12-12: In de etalage worden de formulieren vervangen door een korte tekst, via kleine serveronderdelen**
(`components/site/Waitlist.tsx`, `components/site/Contact.tsx`). De formulieren zelf zijn ongewijzigd.

**2026-12-12: De publieke pagina's worden in de etalage weer als statische pagina's gebouwd.**
Waarom: de instellingen (bestelstop, melding) komen uit de database, en die is er in de etalage niet; dan gelden de
standaardwaarden en hoeft niets per bezoek opgebouwd te worden. Snel en goedkoop op Vercel Hobby.

**2026-12-12: Derde testserver: productiebuild in etalagemodus (poort 3102, `.data/e2e-etalage` zonder schrijfrechten,
bouwmap `.next/e2e-etalage`).** Op die server staan `ANALYTICS_MODE` en `TRACKING_MODE` bewust op `live`, om te bewijzen
dat de etalage ze negeert. De bouw duurt ongeveer een minuut extra per testrun.

## Fase 11: wachtlijst weg, Zone 3 en meerdere routes

**2026-12-14: Werk op de branch `fase-11-zone3-meerdere-routes`, niet op `main`.**
Waarom: een push naar `main` gaat sinds fase 10 meteen live. Martijn pusht de branch, bekijkt de Vercel-preview en voegt
samen.

**2026-12-14: De wachtlijst en de sokken zijn volledig verwijderd (besluit Martijn).**
Pagina's, formulier, server-actie, service, mail en mailtype, beheerpagina en CSV-export, het `sign_up`-event, de
vermeldingen in robots, privacybeleid (concept), footer, Zone 2, Cadeau en home. Op de home staat naast de prijzen nu een
korte oproep "Klaar om te beginnen?" met een knop naar de editor. Een zoektest (`tests/unit/wachtlijst-weg.test.ts`) faalt
zodra "wachtlijst", "waitlist", "sign_up" of "sok" weer opduikt in `app/`, `components/`, `lib/` of `emails/`.

**2026-12-14: `/wachtlijst` en alles eronder geeft een 308 naar de startpagina, via `proxy.ts`.**
Waarom niet via `redirects()` in `next.config.ts`: die neemt de querystring mee, en oude links bevatten een
bevestigings- of afmeldcode (`?token=...`). Zo komt die code niet op de startpagina of in statistieken terecht. Werkt in
winkel- en etalagemodus. Alternatief: een gewone 404 (maar er kunnen nog links in mails rondgaan).

**2026-12-14: Migratie `0002_fase11_wachtlijst_weg` met de hand bijgestuurd.**
`drizzle-kit generate` liet eerst de tabel vallen (`CASCADE`) en daarna de koppeling, die dan al weg is. De migratie wist nu
eerst de mails die alleen bij de wachtlijst horen (type `wachtlijst_bevestiging`, of met alleen een wachtlijst-id), dan de
kolom `email_log.waitlist_id`, dan de tabel. Getest op een lege PGlite-database met testrijen. Alleen lokaal uitgevoerd; op
Supabase bestaat nog geen database.

**2026-12-14: Multisport-FIT: één sessie per onderdeel, wissels als aparte sessie.**
Wat ik vond in het officiële FIT-profiel (Garmin FIT SDK, `@garmin/fitsdk`, `src/profile.js`; de pagina
developer.garmin.com/fit/cookbook/multisport-activities was vanuit de container niet bereikbaar): een triatlon als één
activiteit heeft per onderdeel een `session`-bericht en per wissel een aparte sessie met sport `transition` (enum 3).
Elke sessie heeft `start_time`, `total_elapsed_time` (inclusief pauzes), `sport` en `sub_sport`; `activity.num_sessions`
telt ze. We splitsen de punten op het tijdvenster van elke sessie en slaan de wisselsessies over. Een bestand met één
sessie blijft één route. Losse bestanden werken altijd. Alternatief: splitsen op `lap` (maar ronden zijn ook gewone
kilometerronden).

**2026-12-14: Liggende posters krijgen voorlopig aparte productsleutels met waarde `TODO`.**
De Gelato-documentatie (dashboard en API-docs) gaf vanuit de container HTTP 403, en support.gelato.com zegt niets over
richting. We weten dus niet of liggend een apart product-ID is of hetzelfde product met een gedraaid bestand. Daarom
16 extra sleutels `…-liggend` (`lib/integrations/print/products.ts`), allemaal `TODO`. Is het hetzelfde product, dan vul je
daar dezelfde ID's in. Het printbestand zelf is al liggend (breedte en hoogte gewisseld).

**2026-12-14: Grens op de server: maximaal 8 onderdelen en 6000 punten in totaal (1 route: 2000 zoals voorheen).**
Waarom 6000: per onderdeel houden we maximaal 1500 punten (6000 gedeeld door het aantal onderdelen). Dat is genoeg voor
een scherpe lijn op 50 × 70 cm, de bestelling blijft rond 270 kB JSON, en het tekenen blijft vlot op een gsm. Een groter
verzoek wordt geweigerd. Alternatief: geen totaalgrens (dan kan één verzoek de server onnodig zwaar belasten).

**2026-12-14: Vaste kleurenreeks voor onderdelen, één voor licht en één voor donker papier.**
Acht kleuren per reeks (`lib/poster/colours.ts`), in vaste volgorde. Een test rekent na dat elke kleur minstens contrast
3:1 heeft met het papier (grafische elementen, WCAG) en dat de kleuren onderling duidelijk verschillen (ΔE ≥ 20).
Geel zit alleen in de donkere reeks, omdat geel op licht papier te weinig contrast geeft.

**2026-12-14: Zone 3 schaalt eerlijk: één verticale schaal voor alle lijnen.**
Elke lijn toont het hoogteverloop binnen haar eigen stuk, vanaf het laagste punt van dat stuk. Alle lijnen delen dezelfde
schaal (eenheden per meter), dus een steilere klim is altijd hoger op de poster. Automatisch reikt het stuk met het meeste
reliëf tot 3,5 lijnafstanden, maar nooit hoger dan 25 m reliëf zou geven: een vlakke route blijft dus subtiel. De
versterking (1 tot 8) vermenigvuldigt alleen die schaal; de cijfers op de poster komen altijd uit de echte gegevens. De
hoogte wordt voor de tekening afgevlakt met een voortschrijdend gemiddelde (5 punten); de cijfers niet. Alternatief:
alle lijnen vanaf het laagste punt van de hele route. Dat getest: de lijnen werden bijna vlak, omdat het verschil binnen
één stuk klein is naast het verschil over de hele route.

**2026-12-14: Bij meerdere routes krijgt elk onderdeel lijnen in verhouding tot zijn afstand, minstens één.**
Een zwemonderdeel van 1,5 km naast 40 km fietsen krijgt zo minstens één lijn in zijn eigen kleur.

**2026-12-14: Voorbeeldposters van Zone 3 gebruiken een nieuwe verzonnen trailroute.**
De bestaande voorbeeldritten hebben een heel glad hoogteprofiel; binnen één stuk zie je dan bijna niets. De nieuwe
route (`trail` in `lib/route/demo.ts`) heeft heuvels op verschillende schaal, zoals een echte route. De Zone 2-voorbeelden
blijven ongewijzigd.

**2026-12-14: Privacyzone bij meerdere routes standaard alleen aan de echte uiteinden.**
Standaard wordt alleen het begin van het eerste en het einde van het laatste onderdeel ingekort (daar ligt meestal je
huis of hotel). De wissels liggen in een wisselzone en blijven staan. Per bestand kan je begin en einde apart aanzetten.

**2026-12-14: Wissels T1/T2 alleen als de tijden het toelaten, en maximaal 2 uur.**
Een wissel is de tijd tussen het einde van een onderdeel en het begin van het volgende. Ontbreekt een tijd, is hij negatief
of langer dan 2 uur (dan gaat het waarschijnlijk niet om één wedstrijd), dan tonen we geen wissels. Alleen bij
"onderdelen", nooit bij etappes.

**2026-12-14: De totale tijd.**
Bij onderdelen is de totale tijd de som van de onderdelen plus de wissels, als alle wissels bekend zijn ("tijd, wissels
inbegrepen"); anders zonder wissels. Bij etappes is het de som van de tijden per etappe (rustdagen tellen niet). Een
gemiddeld tempo en snelste of zwaarste kilometer tonen we niet bij meerdere routes: over verschillende sporten heen zegt
dat niets.

**2026-12-14: Zwemmen krijgt extra afvlakking, alleen in de tekening.**
GPS onder water springt. De lijn van een zwemonderdeel wordt afgevlakt (voortschrijdend gemiddelde over 9 punten); de
afstand en tijd blijven de gemeten waarden.

**2026-12-14: Staand of liggend voor elke poster; de korte zijde blijft 1000 eenheden.**
Zo blijft elke staande poster precies zoals voorheen. Liggend: de tekening links (58 %), de tekst rechts. Het printbestand
volgt de keuze (breedte en hoogte gewisseld). Het Zone 2-raster kan alleen bij etappes.

**2026-12-14: Wie van één route naar meerdere routes overschakelt, houdt zijn bestand.**
Het bestand dat al geladen was, wordt het eerste onderdeel. Een multisport-FIT in "Eén route" schakelt vanzelf over naar
"Meerdere routes" met een melding.

**2026-12-14: Het standaardverhaal volgt altijd de huidige cijfers.**
Zolang het verhaal uit het sjabloon komt, wordt het telkens opnieuw opgebouwd uit de cijfers (ook bij het toevoegen of
verplaatsen van onderdelen). Een AI-voorstel of een eigen tekst blijft staan. Het AI-verzoek krijgt per onderdeel alleen
naam, sport en cijfers, plus de wissels; elk getal in het antwoord wordt gecontroleerd tegen die feiten en het totaal.

**2026-12-14: Zone 3 en meerdere routes: prijzen `null` (TODO Martijn).**
Ontwerpen kan, bestellen niet: "Prijs volgt" zonder bestelknop, en de server weigert de bestelling. Een poster met Zone 3
én meerdere routes krijgt later de Zone 3-prijs plus de meerprijs. Zie `docs/prijzen-aanpassen.md`.

**2026-12-14: Afwijking van de briefing.**
De briefing (`docs/briefing-taper-zone2.md`) noemt een wachtlijst met e-mailadressen en sokken als tweede product. Beide
zijn op vraag van Martijn verwijderd (opdracht fase 11). De briefing zelf is niet aangepast.

## Fase 11b: Zone 3 geparkeerd

**2026-12-14: Zone 3 is geparkeerd: de code blijft, niets is zichtbaar of te gebruiken (besluit Martijn).**
Waarom: Zone 3 met hoogtelijnen overtuigde niet ("het maakt het allemaal wat onduidelijk"). Een latere Zone 3 kan een
andere vorm krijgen (bv. een stadskaart). Wat blijft: wachtlijst en sokken weg, meerdere routes in Zone 2 (onderdelen en
etappes, één kaart en raster), staand en liggend.

**2026-12-14: Eén schakelaar in de code: `ZONE3_ENABLED = false` in `lib/features.ts`.**
Waarom geen omgevingsvariabele: het is een productkeuze, geen instelling per omgeving; een wijziging gaat via Git en
review. Met de schakelaar uit:
- `/zone-3` geeft 404 (zonder titel of beschrijving), en staat niet in het menu, de footer, de sitemap of op de startpagina;
- de prijstabel vermeldt Zone 3 niet;
- de editor toont geen keuze van collectie (sectie "2. Stijl"); `?collectie=zone3` wordt genegeerd en een opgeslagen
  ontwerp met `collection: 'zone3'` wordt een gewoon Zone 2-ontwerp (`lib/poster/collection.ts`);
- de server weigert een bestelling met `zone3` ("Deze collectie kan je niet bestellen."), ook als er ooit een prijs is.

De Zone 3-code en -tests blijven. `tests/unit/zone3.test.ts` en `tests/unit/print-fase11.test.ts` zetten de schakelaar
binnen de test aan (`vi.mock`), zodat ze niet verouderen. `tests/unit/zone3-geparkeerd.test.ts` en de Playwright-groep
"Zone 3 geparkeerd" bewijzen dat met de schakelaar uit niets bereikbaar of zichtbaar is. De Zone 3-tests in Playwright
lopen alleen met de schakelaar aan en worden nu overgeslagen.

**Zone 3 later weer aanzetten:** zet `ZONE3_ENABLED` op `true` in `lib/features.ts`, kies de prijzen (zie
`docs/prijzen-aanpassen.md`), draai alle tests (de Zone 3-tests in Playwright lopen dan weer mee, de tests voor de
geparkeerde stand worden overgeslagen) en bekijk de preview. Wil je een andere vorm (bv. een stadskaart), dan vervang je
de tekening in `lib/poster/render.ts` (`renderRidges` en `renderRings`) en de teksten op `app/(site)/zone-3/page.tsx`.

**2026-12-14: Twee oudere Zone 2-onderdelen gebruiken dezelfde woorden en blijven staan.**
De zoektest op "Zone 3", "zone-3", "zone3" en "hoogtelijn" vond twee dingen die al sinds fase 2 en 3 bestaan en niets met
de Zone 3-collectie te maken hebben:
- de grafiek met hartslagzones op `/zone-2` (Zone 1 tot 5), die uitlegt wat Zone 2 is (uit de briefing);
- de kaartachtergrond "Hoogtelijnen" (contourlijnen) in de editor, een optie van Zone 2.

Weghalen zou Zone 2 veranderen. De zoektest knipt precies die twee elementen uit en faalt als ze verdwijnen of als er
ergens anders een vermelding opduikt. Script-inhoud (de gegevens van React voor de browser) en `<template>`-tags worden
niet doorzocht, omdat een bezoeker die niet ziet. Alternatief: de kaartachtergrond hernoemen naar "Contourlijnen" (kan
later, als Martijn dat wil).

## Fase 12: pagina's, UX-afwerking en voorbereiding van de testkoppeling

### Bronnen (gecontroleerd op 14 december 2026)

Vanuit de container weigerden veel officiële sites een rechtstreekse verbinding (Strava, Garmin, Polar, Suunto, COROS,
Wahoo, Komoot, Apple, economie.fgov.be, ejustice, wetten.overheid.nl, europa.eu, gegevensbeschermingsautoriteit.be,
dashboard.gelato.com). Waar dat zo was, is de inhoud gecontroleerd via de zoekresultaten van de officiële pagina zelf.
Wat nergens bevestigd kon worden, is weggelaten of staat als `[in te vullen]` / "laten nakijken".

| Bewering | Bron | Hoe gecontroleerd |
|---|---|---|
| Strava: exporteren alleen op de website, via het menu van de activiteit, "Export GPX" of "Export Original" (vaak FIT); zonder GPS een leeg bestand | https://support.strava.com/hc/en-us/articles/216918437-Exporting-your-Data-and-Bulk-Export | zoekresultaat van de officiële pagina |
| Garmin Connect: activiteit openen, tandwiel rechtsboven, "Export to GPX"; het originele bestand is een FIT (bij een zip eerst uitpakken) | https://support.garmin.com/en-US/?faq=W1TvTPW8JZ6LfJSfK512Q8 | zoekresultaat; de exacte naam van de knop voor het originele bestand ("Export Original" of "Export File") kon niet bevestigd worden, daarom staat er "exporteer het originele bestand" |
| Polar, Suunto, COROS, Wahoo, Apple, Komoot | – | geen officiële bron leesbaar → weggelaten (opdracht A1) |
| Geen herroepingsrecht voor gepersonaliseerde goederen | https://economie.fgov.be/nl/themas/verkoop/reglementering/herroepingstermijnen/herroepingsrecht-bij-aankoop , https://europa.eu/youreurope/citizens/consumers/shopping/returns/index_nl.htm | zoekresultaten; het exacte artikelnummer (VI.53 WER, 6:230p BW) blijft "laten nakijken" |
| Wettelijke garantie minstens 2 jaar vanaf levering, tegenover de verkoper; herstel of vervanging, anders prijsvermindering of terugbetaling | https://europa.eu/youreurope/citizens/consumers/shopping/guarantees/index_nl.htm | zoekresultaat; exacte formulering "laten nakijken" |
| ODR-platform gesloten op 20 juli 2025 (Verordening (EU) 2024/3228) | https://consumer-redress.ec.europa.eu/site-relocation_en , https://eur-lex.europa.eu/eli/reg/2024/3228/oj | zoekresultaten; de site verwijst nergens naar het platform (test in `paginas.spec.ts`) |
| Vercel: "Protection Bypass for Automation" op alle plannen (ook Hobby), header of queryparameter `x-vercel-protection-bypass`, systeemvariabele `VERCEL_AUTOMATION_BYPASS_SECRET` | https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation , https://vercel.com/docs/environment-variables/system-environment-variables | pagina's gelezen |
| Mollie: test-checkout met keuze van status, webhook ook in testmodus, `localhost` niet als webhook | https://docs.mollie.com/docs/testing , https://docs.mollie.com/reference/webhooks | pagina's gelezen |
| Gelato Product API v3: `GET /v3/catalogs`, `POST /v3/catalogs/{catalogUid}/products:search` (limit max. 100), attributen zoals `Orientation` (`hor`/`ver`) | https://dashboard.gelato.com/docs/products/product/search/ , https://dashboard.gelato.com/docs/products/catalog/get/ | zoekresultaten; de vorm van het antwoord wordt daarom ruim gelezen (`lib/integrations/print-catalog/live.ts`) |
| Supabase: migraties via een directe verbinding of de session pooler (poort 5432), niet via de transaction pooler (6543) | https://supabase.com/docs/guides/database/connecting-to-postgres | zoekresultaat |

### Deel A: pagina's

**2026-12-14: TODO's tonen als "[in te vullen: …]".** Eén component (`components/site/Todo.tsx`) met een gele markering,
eventueel met een voorbeeldzin. Waarom: valt op in de preview en is in de code makkelijk te vinden (`<Todo>` en
`data-todo`). Een test controleert dat nergens nog een kaal "TODO" op een pagina staat.

**2026-12-14: Bedrijfsgegevens en het contactadres op één plek: `lib/company.ts`, nu alles `null`.** Het adres
info@taper.be stond hard in de teksten, maar is nooit bevestigd: het is overal vervangen door `<ContactEmail />`, dat
"[in te vullen: e-mailadres voor klanten]" toont tot Martijn het invult. Foutpagina's verwijzen naar `/contact`.
Alternatief: info@taper.be laten staan (niet gedaan: geen verzonnen gegevens).

**2026-12-14: `/verzending-en-retour` houdt zijn adres; de titel wordt "Levering, retour en garantie".** Waarom: geen
doorverwijzing nodig en bestaande links blijven werken. In de footer heet de link "Levering en retour".

**2026-12-14: Footer en sitemap uit één lijst** (`components/site/nav.ts`, `FOOTER_GROUPS`). De sitemap kan zo geen pagina
vergeten. In het menu heet "Over Taper" nu "Over mij".

**2026-12-14: Privacybeleid zonder de zin "onze drukker wist printbestanden binnen 14 dagen".** Die bewering had geen
bron in de repository; ze is vervangen door een bewaartermijn `[in te vullen]`.

### Deel B: layout

**2026-12-14: Eigen layoutcontrole in Playwright (`tests/e2e/layout-audit.ts`) in plaats van een extra bibliotheek.**
De controle draait in de pagina op 10 schermmaten, licht en donker: horizontaal scrollen, inhoud buiten beeld, overlap van
tekst en bediening, afgesneden tekst in knoppen en menu's, aanraakdoelen van 44 × 44 px onder 768 px en op een liggende
gsm. Bewuste uitzonderingen staan bovenaan het bestand (o.a. sticky lagen, links midden in een zin, de poster-SVG, het
verborgen anti-spamveld). Alternatief: axe-core of een visuele-regressiedienst (extra afhankelijkheid of externe dienst).

**2026-12-14: Menu onder 1024 px achter een knop "Menu".** Waarom: met 44 px per link zou het menu op een gsm drie
rijen hoog worden in een header die blijft staan. Vanaf 1024 px staan de links naast het logo; "Start je poster" pas
vanaf 1280 px, omdat het daaronder niet op één rij past. Escape sluit het menu, de focus gaat terug naar de knop.
Alternatief: een horizontaal scrollende menubalk (minder duidelijk dat er meer links zijn).

**2026-12-14: Kleine aanpassingen in de bestaande stijl:** `.btn-sm` en schakelaars 44 px hoog (was 40), knoppen per
onderdeel minstens 44 px, een vaste spatie tussen € en het bedrag (`formatEuro`), `hyphens: manual` en
`overflow-wrap: break-word` voor tekst, `viewport-fit=cover` met `safe-area`-marges.
*Aangepast op 2026-12-18 (beslist door Martijn):* eerst stond hier `hyphens: auto` (automatisch afbreken van woorden,
op basis van `lang="nl"`). Nu `hyphens: manual`: woorden worden niet meer automatisch afgebroken; een woord dat niet
past, gaat in zijn geheel naar de volgende regel. `overflow-wrap: break-word` breekt alleen nog een woord dat langer is
dan de hele regel (bv. een lang webadres), zodat de pagina nooit breder wordt.
Zoom tot 200 % is gedekt doordat 1280 px op 200 % overeenkomt met 640 CSS-pixels, wat tussen de geteste breedtes valt.

**2026-12-14: "Bekijk poster" in de bestelbalk onder 1024 px.** Op een gsm staat de poster boven de instellingen; één tik
scrolt terug naar de poster. Alternatief: een kleine zwevende poster (neemt op 320 px te veel plaats in).

### Deel C: testkoppeling op de preview

**2026-12-14: Nepmails op Vercel alleen in de database.** De weergave (`email_log.preview_html` en `preview_text`) werd
al bewaard; alleen het bestand in `.data/outbox/` valt weg op Vercel (`process.env.VERCEL`). Lokaal blijft het bestand,
omdat de Playwright-tests daaruit lezen. Geen databasemigratie nodig.

**2026-12-14: Op Vercel nooit terugvallen op schijf.** Zonder `DATABASE_URL`, Supabase Storage of `APP_SECRET` weigert de
code met een duidelijke fout in plaats van naar `.data/` te schrijven (dat kan daar niet, en een geheim per server zou
links tussen servers breken). Beheer → Systeem toont waarschuwingen. Een unit-test zoekt elke schrijfactie in de code en
controleert dat ze bewaakt is.

**2026-12-14: Bypass van Vercel als queryparameter, alleen op previews.** `lib/webhooks.ts` voegt
`x-vercel-protection-bypass=<VERCEL_AUTOMATION_BYPASS_SECRET>` toe aan de Mollie-webhook. Mollie kan geen eigen headers
sturen, daarom de parameter (zoals Vercel aanraadt voor webhooks). Nooit in productie (die is niet afgeschermd en het
geheim mag daar niet naar buiten). De waarde wordt nergens gelogd; schermen tonen `***`. Alternatief zonder bypass: de
bescherming voor previews uitzetten (dan is de preview voor iedereen met de link zichtbaar).

**2026-12-14: Eerste test op de preview zonder Mollie (besluit Martijn).** De nep-betaalpagina `/dev/betaling` werkt op een
preview in winkelmodus met `PAYMENTS_MODE=mock`, maar nooit op een productie-deploy van Vercel (`VERCEL_ENV=production`):
daar geven `/dev` en de keuzeroute 404 en weigert de server elke bestelling zolang er geen echte betalingen zijn. Mollie
testmodus is een aparte, latere stap.

**2026-12-14: De nep-betaalpagina verwerkt de betaling rechtstreeks als haar eigen webhook-aanroep tegengehouden wordt.**
Op een afgeschermde preview zonder bypass krijgt die aanroep een 401. Dan draait dezelfde (idempotente) code als de
webhook. Zo werkt de eerste test ook zonder bypass. Voor de echte Mollie geldt dat niet: die heeft de bypass nodig.

**2026-12-14: Catalogus van Gelato als aparte integratie `lib/integrations/print-catalog/` (mock en live).** Alleen
lezen, alleen na een klik op "Catalogus ophalen", hoogstens 10 aanvragen per catalogus, nooit opnieuw geprobeerd. Live
alleen met sleutel én `PRINT_MODE` draft of live. De voorbeeldgegevens zijn herkenbaar verzonnen (elke code begint met
`voorbeeld_`). De kandidaten per sleutel zijn een hulp (formaat en lijst verplicht, punten voor kleur, papier en
richting); Martijn kiest.

**2026-12-14: `npm run db:migrate:remote` leest `.env.local` zelf en gebruikt `DATABASE_MIGRATION_URL`.** Voorheen las het
script `.env.local` niet en zou het altijd "DATABASE_URL ontbreekt" melden. Het weigert nu de transaction pooler (6543)
en toont vóór de bevestiging welke migraties er in de code zitten. Niet uitgevoerd (CLAUDE.md punt 4). Getest: alle
migraties lopen op een lege PGlite-database (zelfde SQL), twee keer na elkaar zonder fout.

**2026-12-14: Preview zonder `NEXT_PUBLIC_SITE_URL` gebruikt `VERCEL_BRANCH_URL`.** Zo kloppen links in mails en de
webhook-URL ook als die variabele voor Preview leeg is. Een eigen waarde gaat altijd voor.

**2026-12-15: "Drukker: productcodes" zoekt met filters uit de catalogus zelf en bladert tot de laatste pagina.** De grens
van 1000 producten is weg. Per catalogus leest de pagina eerst de attributen (`GET /v3/catalogs/{uid}`) en filtert dan op
de twee formaten in mm en 200 gsm, met de attribuut- en waardenamen zoals Gelato ze teruggeeft (niet vast in de code).
Pagina's van 500 (het maximum volgens de docs), tot de laatste; een veiligheidsgrens van 50 pagina's meldt zich op het
scherm. Vindt de filter niets, dan leest de pagina alles zonder filter. "Exact" betekent: formaat in mm (nooit
"30x40-inch"), lijst of niet, papiersoort, 200 gsm, lijstkleur precies Black/White/Wood (niet "Dark wood"),
Ready-to-hang en richting. Zonder exacte match toont de pagina de dichtstbijzijnde producten met wat ontbreekt.
De docs-pagina's van Gelato weigeren automatische lezers (403); de vormen komen uit de zoekfragmenten van die officiële
pagina's, en het inlezen blijft tolerant. Alternatief: alleen blind alle pagina's lezen (meer aanvragen, zelfde resultaat).

**2026-12-15: De 8 codes zonder lijst zijn ingevuld (opgegeven door Martijn) en worden alleen-lezen gecontroleerd.** Knop
"Ingevulde codes controleren": per code `GET /v3/products/{uid}` (afmetingen, moeten exact 300×400 of 500×700 mm zijn,
waarschuwing bij "30x40-inch") en `GET /v3/products/{uid}/prices?country=BE&currency=EUR` (prijsopvraging, geen
bestelling). De referentieprijzen (inkoop, product zonder verzending, BE) staan als `GELATO_REFERENCE_COST_BE_CENTS` in
`lib/integrations/print/products.ts`: het zijn geen verkoopprijzen, die blijven alleen in `lib/pricing.ts`. In nepmodus
toont de controle geen verzonnen maten of prijzen.

**2026-12-16: Zoeken in de Gelato-catalogus met pagina's van 100, met terugval zonder filters bij een 4xx.** Op de preview
gaf elke zoekopdracht HTTP 400. Verschil met de versie die wel werkte: `limit` 500 in plaats van 100 (500 kwam uit een
zoekfragment van de docs). We gaan terug naar 100, wat bewezen werkt. Geeft de zoekopdracht met filters toch een 4xx (of
vindt ze niets), dan leest de pagina dezelfde catalogus zonder filters, pagina per pagina tot de laatste, en past
dezelfde filters in de code toe. De gebruikte methode staat per catalogus op het scherm. Bij een 5xx of time-out valt de
pagina niet terug: bij een storing geen extra reeks aanvragen. Bij elke fout toont de pagina het antwoord van Gelato
(ingekort tot 500 tekens; de sleutel zou gemaskeerd worden mocht Gelato hem ooit terugsturen) en de verzonden aanvraag
(methode, URL, body), nooit headers. Nieuw: "Code handmatig controleren" voor één geplakte product-UID (alleen GET:
product en BE-prijs); invoer die geen product-UID kan zijn, wordt geweigerd zonder Gelato te bellen.
Let op: zonder filters kan een grote catalogus veel aanvragen vragen (100 per aanvraag). Duurt dat te lang voor de
functie op Vercel, dan zie je een time-out; de foutdetails tonen dan welke aanvraag het was.

**2026-12-16: Lijsten = Gelato-catalogus `mounted-framed-posters` (Ready-to-hang), 24 codes volgens één patroon.**
Martijn bevestigde op de preview dat Ready-to-hang de catalogus `mounted-framed-posters` is (familie
`frame_and_poster_mounted_product_…`), met prijzen gelijk aan Gelato's CSV. Bevestigd: 30x40 mat zwart en naturel hout,
staand. De andere 22 codes zijn met hetzelfde patroon samengesteld en worden bevestigd via "Ingevulde codes controleren",
die nu alle 32 codes nagaat: bestaat de code (een 4xx = bestaat niet, rood), ProductStatus `activated` (anders rood),
afmetingen (zonder lijst exact; met lijst mag Gelato de buitenmaat geven, het posterformaat moet dan in de code staan) en
prijs naast de referentie (Ready-to-hang, liggend = staand). De kandidatenzoeker zoekt Ready-to-hang niet meer als
eigenschap maar via de catalogus, kleur eik = `natural-wood`, en toont nooit Deactivated/Deprecated of aluminium.

**2026-12-16: "Naturel hout" in plaats van "eiken", via `lib/frame-labels.ts` (niet in `lib/pricing.ts`).** Martijn
vroeg `lib/pricing.ts` niet aan te passen, maar daar staat het label "Eiken". Daarom een apart labelbestand dat alle
schermen, het beheer en de tracking gebruiken; `FRAMES[…].label` wordt niet meer getoond. Alternatief (eenvoudiger):
het label in `lib/pricing.ts` zelf wijzigen, of labels helemaal uit dat bestand halen. Graag Martijns keuze.

## Fase 13: socials, vindbaarheid, sfeerbeelden en opties op MAAK

**2026-12-15: Socials op één plek (`lib/site.ts`, `SOCIAL_LINKS`), icoon als inline SVG.** Alleen Instagram
(`https://www.instagram.com/taper.be/`, bevestigd door Martijn). Facebook staat er met een lege link en wordt dus nergens
getoond; een link invullen is genoeg om hem in de footer en in `sameAs` te zetten. Geen script, lettertype of afbeelding
van Instagram of Meta: zonder toestemming geen tracking. Alternatief: een iconenbibliotheek (extra pakket voor één icoon).

**2026-12-15: Titels en beschrijvingen per pagina in één tabel (`lib/page-meta.ts`).** Uniek per pagina, Belgisch-Nederlands,
canonieke URL en Open Graph altijd op `https://www.taper.be` (`lib/site.ts`, `SITE_URL`), ook op een preview (die blijft
noindex). Ook de sitemap gebruikt dat domein. Next.js schrijft de canonieke URL van de homepage zonder slotstreep.
Niet in `lib/seo.ts` omdat `next.config.ts` dat bestand laadt en daar geen `@/`-paden werken.

**2026-12-15: Gestructureerde gegevens (JSON-LD) op elke pagina in elke modus.** Organization (home), Product met
`offers` (/zone-2 en /formaten) en FAQPage (/vragen), opgebouwd in `lib/structured-data.ts`. Overal uitgeven is
eenvoudiger dan alleen in de winkel-modus en het kan geen kwaad zolang de site noindex is; zo kan het al op de preview
gecontroleerd worden. Prijzen komen uit `lib/pricing.ts` (basis mat; zijdeglans staat in de tekst). Beschikbaarheid
`MadeToOrder` (elke poster wordt op bestelling gedrukt). Verzendkosten alleen voor België (inbegrepen, briefing);
Nederland staat erin als leverland zonder tarief, want dat tarief is nog `TODO`. Geen `aggregateRating` of `review`.
FAQPage: Google toont FAQ-resultaten sinds 2023 alleen nog voor overheids- en gezondheidssites en schrapte ze in 2026
(https://developers.google.com/search/blog/2023/08/howto-faq-changes en de changelog van Search Central); we geven
FAQPage toch uit omdat het geldige schema.org is die andere zoekmachines en AI-diensten lezen. De vragen staan nu in
`content/vragen.ts`, zodat pagina en JSON-LD altijd dezelfde tekst hebben. BreadcrumbList: niet gebruikt, de site heeft
geen kruimelpad. De Google-documentatie was vanuit de container niet te openen (fetch faalde); de vereisten komen uit
de zoekresultaten van de officiële pagina's en zijn in de unittest nagebouwd (de echte Rich Results Test kan pas na de
lancering, zie `docs/lancering.md`).

**2026-12-15: Korte feitelijke alinea bovenaan home, /zone-2, /formaten en /vragen (`ShortFacts`).** Eén tekst,
opgebouwd uit `lib/pricing.ts`: wat Taper is, voor wie, formaten, papier, lijsten, prijzen en "levert in België en
Nederland". Geen levertijd (nog onbekend). AI-diensten citeren liever een rechtstreeks antwoord dan losse zinnen.

**2026-12-15: Regionaal: geen stadspagina's, wel voorbeeldwedstrijden als tekst op /wedstrijden.** Genoemd
(`content/wedstrijden.ts`): de 20 km door Brussel, de Antwerp 10 Miles, de Ronde van Vlaanderen voor wielertoeristen
(België), de marathon van Rotterdam, de Dam tot Damloop en de Zevenheuvelenloop (Nederland). Waarom: bekende, jaarlijkse
massa-evenementen in de twee leverlanden, samen lopen en fietsen, waar veel deelnemers een GPS-bestand van hebben. Alleen
de naam als tekst, met de vermelding dat Taper geen partner is: geen logo's, geen organisatoren, geen sponsornamen.
**Martijn keurt de lijst goed** (of past `content/wedstrijden.ts` aan). Alternatief: aparte pagina's per stad of
wedstrijd; dat is bijna dezelfde tekst en ziet Google als spam.

**2026-12-15: `/llms.txt` gegenereerd (`lib/llms.ts`), alleen als zoekmachines mogen indexeren.** Het nut is onzeker:
het is een voorstel (https://llmstxt.org/) dat niet alle AI-diensten lezen. Omdat het uit dezelfde titels, beschrijvingen
en prijzen wordt opgebouwd, kost het geen onderhoud; daarom wel gedaan. Geen bestand in `public/` (dat zou met de
prijzen uit de pas lopen). In de etalage en de testversie een 404, net als de sitemap.

**2026-12-15: Sfeerfoto's: originelen buiten Git, script zonder metadata, eigen bestanden per breedte.**
`scripts/sfeer-verwerken.ts` (`npm run sfeer`) leest `public/sfeer/origineel/` (in `.gitignore`), draait de foto rechtop
volgens EXIF en schrijft WebP en AVIF in 640/1080/1600/2048 px zonder enige metadata (sharp bewaart die alleen op vraag;
de test controleert het, ook GPS). De plaats volgt uit de bestandsnaam (`home-`, `zone2-`, `formaten-`), zodat een foto
in de map volstaat. De pagina's lezen `content/sfeer-beelden.json`; leeg = geen blok. Weergave met `getImageProps` van
`next/image` in een `<picture>` (AVIF met WebP als terugval), met een eigen loader die de vooraf gemaakte bestanden
kiest: geen beeldoptimalisatie per aanvraag op Vercel (die is beperkt in het gratis plan). Eerste beeld op de home niet
lazy, de rest wel. Alt-teksten in `content/sfeer.ts`; het script zet er een TODO bij, Martijn vult ze in; zolang het
een TODO is, toont de site de foto met `alt=""` (de unittest eist alleen dat elke foto een regel heeft). `sharp` staat nu expliciet als
dev-afhankelijkheid (zat er al via Next.js). Voor de browsertests maakt `scripts/e2e-prepare.ts` voorbeeldfoto's
(effen vlakken) in `public/sfeer/voorbeeld/` (niet in Git), alleen met `TAPER_SFEER_VOORBEELD=1` en nooit in een
productiebuild.

**2026-12-15: MAAK: "Meer opties" verdeeld over de stappen (keuze van Martijn).** Zes stappen, altijd open: route, stijl
(+ lettertype en kaartachtergrond), verhaal, teksten (+ cijfers op de poster), kaart en route (nieuw: kleur, lijndikte,
markeringen, kilometermarkers, hoogteprofiel, plaats van de titel), formaat en afwerking. De verbergregels staan in
`components/editor/steps.ts`; een lege stap (Zone 3 aan) verdwijnt en de nummers schuiven op. Elke stap heeft één regel
uitleg onder de kop.

**2026-12-15: Zichtbaar bijschrift "Impressie, gemaakt met AI" onder AI-sfeerbeelden.** De zes sfeerbeelden op
`/zone-2` zijn met AI gemaakt in Canva. Bij vijf staat dat in de metadata (`Canva:AI-generation-source="GENERATE_IMAGE"`).
Bij `zone2-5-vesten-brugge` staat het er niet, maar het geldt ook voor dat beeld tot Martijn anders zegt. Reden: de
AI-verordening (EU 2024/1689), art. 50(4), geldt sinds 2 augustus 2026. Wie een AI-systeem gebruikt om beelden te maken
die echt kunnen lijken (hier een poster aan de muur van een herkenbare plek), moet bekendmaken dat ze kunstmatig zijn.
Een vermelding alleen in de alt-tekst ziet een gewone bezoeker niet. Daarom staat er onder elk beeld een klein maar
leesbaar bijschrift (de `muted`-kleur, dezelfde als andere kleine tekst, met voldoende contrast in licht en donker).
Uitvoering: per beeld een veld `aiGegenereerd` in `content/sfeer.ts`. Een nieuw beeld (via `npm run sfeer`) en een beeld
zonder regel krijgen voor de zekerheid `true`; alleen een echte foto zet Martijn op `false`. Een unittest controleert
dat elk beeld met `true` het bijschrift toont. Het bijschrift is ook eerlijk tegenover klanten: de beelden tonen geen
echte geprinte Taper-poster. Ze worden vervangen door echte foto's (TODO in `docs/lancering.md`).
Alternatief: geen AI-beelden gebruiken tot er echte foto's zijn (strikter, maar dan geen galerij).

## Fase 14: bevindingen uit de testbestellingen en adresvelden

**2026-12-15: Elke klantmail hoogstens één keer per bestelling en per type.** De sleutel in `email_log` (uniek in de
database sinds fase 1) is nu altijd bestelling + mailtype. Vroeger zat bij "mislukt" ook het betaalnummer in de sleutel,
zodat een tweede mislukte poging een tweede mail gaf; dat past bij wat je bij TP-2026-00002 zag. Gevolg: wie twee keer
probeert en twee keer faalt, krijgt één mail. "Mail opnieuw versturen" in het beheer werkt nog altijd. Geen nieuwe
kolom nodig. Van twee meldingen op hetzelfde moment verwerkt er maar één de status; beide krijgen antwoord 200.
Ook hersteld: na een mislukte, verlopen of geannuleerde betaling probeerde de site toch het printbestand te maken (dat
werd geweigerd, maar gaf een verwarrende regel in de tijdlijn).

**2026-12-15: Betaalstatussen van Mollie** (bron: https://docs.mollie.com/docs/handling-payment-status en
https://docs.mollie.com/reference/webhooks, gelezen op 15 december 2026):

| Mollie | Betekenis | Bestelling | Mail aan de klant |
|---|---|---|---|
| `open`, `pending`, `authorized` | nog niet afgerond | blijft "Wacht op betaling" | geen |
| `paid` | betaald, definitief | "Betaald" | bestelbevestiging |
| `failed` | mislukt, definitief | "Betaling mislukt" | "niet gelukt" |
| `expired` | verlopen, definitief | "Verlopen" | "verlopen" |
| `canceled` | door de klant stopgezet, definitief | "Geannuleerd" (was "Betaling mislukt") | "is geannuleerd" |

Mollie herhaalt een webhook tot 10 keer als het antwoord geen 200 is. Let op: wij kiezen geen betaalmethode vooraf. Dan
brengt Mollie een klant die annuleert terug naar zijn eigen betaalpagina en blijft de betaling `open`, volgens dezelfde
pagina. In het echt zal "Geannuleerd" dus minder vaak voorkomen dan op de nepbetaalpagina; vaak wordt het "Verlopen".

**2026-12-15: "Geannuleerd" door de klant of door jou is dezelfde status, maar niet hetzelfde gevolg.** Stopte de klant
zelf de betaling, dan kan die later via de link in de mail toch nog betalen. Annuleerde jij in het beheer, dan kan dat
niet en gaat er geen mail uit (zoals voorheen). De site leest in de tijdlijn wie annuleerde (`canPayAgain`).
Alternatief: een extra status; dat maakt het beheer onoverzichtelijker. Bestaande bestellingen (TP-2026-00004) houden
hun oude status.

**2026-12-15: Markers op de poster schuiven uit elkaar (`lib/poster/markers.ts`).** Marker 1 blijft altijd op zijn punt.
Een marker die een andere zou raken, schuift naar de dichtste vrije plek, liefst niet op de routelijn, met een lijntje
naar het echte punt. Geldt ook voor de nummers bij meerdere routes op één kaart. Ligt de snelste of zwaarste kilometer in
het ingekorte stuk, dan staat de marker op het begin of einde van de zichtbare route (vroeger verdween hij). Getest met
een verzonnen marathon met start en finish op dezelfde plek: de echte route van TP-2026-00001 staat alleen in Supabase
en mag niet in de repository. Een bestelling waarvan het printbestand al gemaakt is, verandert pas als je dat opnieuw maakt.

**2026-12-15: Voornaam en achternaam apart.** Nieuwe kolommen `first_name` en `last_name` (migratie
`0003_fase14_naam_en_bus`). De kolom `name` blijft bestaan als volledige naam, voor zoeken en tonen. Bestaande
testbestellingen zijn gesplitst met de oude regel (laatste woord = achternaam); bij een naam van één woord blijft de
achternaam leeg. Hun adres blijft in zijn geheel in het veld straat staan: splitsen zou gokken zijn.
Aan Mollie sturen we nog altijd geen naam of adres; als dat verandert: `givenName` en `familyName`
(https://docs.mollie.com/reference/create-payment).

**2026-12-15: Schrijfwijze van het adres (`lib/orders/address.ts`).**
- België: "Kerkstraat 12 bus 3". bpost: busnummer na het huisnummer, met "bus" ervoor, geen "b", "/" of "-"
  (https://bpost.be/site/nl/business/customer_service/brochures/pdf/POSK0982_adres_fold_001a_nl.pdf). Vult de klant "3",
  "/3" of "bte 3" in, dan maken we er "bus 3" van.
- Nederland: "Kerkstraat 12A", "Kerkstraat 12-2", "Kerkstraat 12-2-hoog", "Kerkstraat 12 hs". Voorbeelden van PostNL:
  "Havendijk 156-2" en "Havendijk 13 hs" (https://www.postnl.nl/Images/Brochure-KIX-code-van-PostNL_tcm10-10210.pdf).
- Gelato: alles op `addressLine1`. Alleen als dat langer is dan 35 tekens, gaat de bus naar `addressLine2` (dat veld is
  volgens Gelato voor een appartement of suite). De grens van 35 komt uit de oudere v3-documentatie
  (https://developers.gelato.com/docs/orders/v3/shipping-address-update/).
- De bronnen van bpost, PostNL en Gelato zijn via zoekresultaten gelezen, niet op de pagina zelf. De v4-documentatie van
  Gelato weigert automatische lezers (403). **TODO (Martijn):** controleer één conceptorder met een busnummer. De oude
  v2-documentatie noemt ook maximaal 25 tekens per naam; niet bevestigd voor v4, dus niet afgedwongen (wij: 50).
- Staat het huisnummer ook in het veld Straat (dat doet automatisch invullen soms), dan vraagt het formulier om het daar
  weg te halen.

## Fase 15: sporten, kleuren, slogan en levertijd

**2026-12-16: Sport kiezen: vier sporten, vooraf ingevuld uit het bestand, anders zelf kiezen.**
Waarom: het type in het bestand (GPX `type`, FIT `sport`) is betrouwbaar; gokken op snelheid is dat niet (een trage loop
lijkt op een stevige wandeling). Herkennen we niets, dan is er niets voorgeselecteerd en kan je pas bestellen na een keuze.
Bij meerdere routes krijgt een niet-herkend onderdeel "Andere sport". De sport zit in het bewaarde ontwerp (JSON), dus
daarvoor was geen databasewijziging nodig. Ontwerpen van vroeger zonder sport blijven werken.
Alternatief: raden op snelheid, zoals vroeger.

**2026-12-16: Wandelen toont standaard geen tempo en kleurt de lijn op hoogte.**
Waarom: gevraagd is "geen tempo"; een lijn gekleurd op tempo zou dat toch tonen. Beide zijn weer aan te zetten. "Zwaarste
km" is bij wandelen de km met de meeste hoogtemeters, niet de traagste (dat is vaak gewoon een pauze). Op een vlakke
wandeling valt ze weg.
Alternatief: de lijn op tempo laten; dan staat er toch een snelheid op de poster.

**2026-12-16: Verhaal per sport, ook gecontroleerd.**
De AI krijgt de sport mee, en een verhaal met een werkwoord van een andere sport ("liep" bij een wandeling) wordt
geweigerd; dan komt het sjabloonverhaal.

**2026-12-16: Zes kleuren met nieuwe namen; de sleutels in de code en in oude bestellingen blijven gelijk.**
Krijtwit (`basis`), Nachtblauw (`nachtrit`), Kobalt (`baanronde`), Bosgroen (`bospad`), Perzik (`ochtendloop`) en nieuw
Antraciet (`antraciet`). Definitieve kleuren van Antraciet, met hun contrast op de achtergrond:

| Onderdeel | Kleur | Contrast | Nodig (WCAG AA) |
|---|---|---|---|
| Achtergrond | `#2b2d31` | | |
| Tekst | `#f2f1ec` | 12,2 | 4,5 |
| Route, snelste stuk en bolletjes | `#f25c1f` (Taper-oranje) | 4,2 | 3 (lijnen) |
| Traagste stuk van de route | `#8a8d93` | 4,2 | 3 (lijnen) |
| Cijfers in de bolletjes | `#ffffff` op oranje | 3,3 | 3 (groot en vet) |

Oranje wordt op Antraciet nooit voor gewone tekst gebruikt. De kleuren van Zone 3 zijn niet gewijzigd.

**2026-12-16: Slogan "Elke kilometer verdient een plek." staat één keer in de code (`SLOGAN` in `lib/site.ts`).**
Op /over stopt de uitleg van de naam nu bij "Het werk is dan al gedaan."; de laatste zin was de oude slogan.
Niet aangepast: `docs/briefing-taper-zone2.md`. Dat bestand staat op alleen-lezen en die beveiliging is niet omzeild. De
briefing noemt dus nog de oude slogan en vijf stijlen; deze opdracht gaat voor. Ook oude opdrachtbestanden blijven zoals
ze waren.

**2026-12-16: Verzendmethode: altijd de goedkoopste die Gelato aanbiedt.**
Waarom: dat is ook wat Gelato zelf neemt als je niets kiest, dus de prijsafspraken veranderen niet. De klant ziet de
datums van precies die methode. Ze wordt bij de bestelling bewaard en met de conceptorder meegestuurd
(`shipmentMethodUid`), zolang Gelato ze op dat moment nog aanbiedt. Anders laten we het veld weg en neemt Gelato de
goedkoopste.
Alternatief: express; duurder, en die kost zit niet in de verkoopprijs.

**2026-12-16: De dagen van Gelato zijn inclusief productie.**
Volgens de documentatie is `minDeliveryDays` het minimum aantal dagen "to produce and deliver the product". We tellen er
dus niets bij.
- Bron offerte: https://dashboard.gelato.com/docs/orders/v4/quote/
- Bron bestelling en verzendmethode: https://dashboard.gelato.com/docs/orders/v4/create/
- Bron over schattingen (niet gegarandeerd): https://support.gelato.com/en/articles/8996174-getting-started-with-shipping
- **Let op:** de pagina's van dashboard.gelato.com weigeren automatische lezers (403). Ze zijn gelezen via zoekresultaten,
  niet op de pagina zelf. Nog niet getest met een echt antwoord van Gelato.
- **Gevolg:** Gelato rekent vanaf het moment van de offerte. Jij kijkt elke conceptorder eerst na en bevestigt ze zelf. Elke
  dag die daar tussen zit, komt er in werkelijkheid bij. Reken dat mee in de algemene termijn.

**2026-12-16: Levertijd bij het bestellen: hoogstens 4 seconden wachten, nooit een verzonnen datum.**
De browser vraagt de periode op via `/api/levertijd`, los van de bestelknop. Mislukt het, dan staat er de algemene termijn,
of niets zolang die niet gekozen is. Bij het betalen wordt de periode opnieuw bepaald en bij de bestelling bewaard (kolom
`delivery_estimate`, migratie `0004_fase15_levertijd`). Een geslaagd antwoord wordt 10 minuten onthouden, zodat de klant in
de mail hetzelfde ziet als bij het bestellen. Verzonnen voorbeelddatums van de nepdrukker zijn alleen te zien als ook de
betalingen nep zijn.

**2026-12-16: Vóór de betaling krijgt Gelato alleen product, land, postcode en gemeente.**
De andere verplichte velden krijgen een vaste vulling (naam "Taper Levertijd", adres "Voorbeeldstraat 1"). Er is dan nog
geen printbestand, dus als bestand gaat het Taper-icoon van de site mee. Er wordt geen bestelling aangemaakt. De
privacypagina vermeldt dit (concept, juridisch na te kijken).
**TODO (Martijn):** weigert Gelato dat icoon als bestand, dan toont "Levertijden opvragen" de foutmelding; geef die door.

**2026-12-16: Algemene levertermijn op één plaats (`GENERAL_DELIVERY` in `lib/delivery.ts`), nu leeg.**
Zolang Martijn niets koos, toont de site ze niet en staat er geen `deliveryTime` in de gestructureerde gegevens.

## Fase 16: kortingscodes voor de soft launch

**2026-12-16: Een kortingscode geldt ook voor een poster met meerdere routes (bevestigd door Martijn).**
Meerdere routes hebben nog geen prijs in `lib/pricing.ts` en zijn dus voor niemand te bestellen, ook niet met een code. Zodra
er een toeslag is, werkt de code daar vanzelf voor. Hetzelfde geldt voor Zone 3, als dat ooit aangaat.

**2026-12-16: Korting = volle prijs inclusief verzending, min 100 cent.**
De opdracht zegt zowel "subtotaal min 100 cent" als "€ 1 in totaal, verzending inbegrepen". Vandaag is dat hetzelfde, want
verzending kost € 0. Krijgt verzending naar Nederland ooit een prijs, dan blijft het totaal € 1. De regel staat in
`lib/discount.ts`, bovenop `lib/pricing.ts` (ongewijzigd). De server rekent altijd zelf; de browser stuurt alleen de code.

**2026-12-16: Geen extra kolom voor het oorspronkelijke subtotaal.**
`orders.subtotal_cents` blijft de volle prijs. Nieuw zijn `discount_code` en `discount_cents`; `total_cents` is wat de klant
betaalt. De controle van het bedrag bij Mollie en vóór de drukker gebruikt `total_cents` en hoefde dus niet te veranderen.

**2026-12-16: De code wordt vastgezet bij het aanmaken van de bestelling, in dezelfde transactie.**
Eén voorwaardelijke `UPDATE` beslist wie de code krijgt; van gelijktijdige pogingen lukt er één. De statuswissel van de
bestelling en die van de code gebeuren ook in één transactie (`changeStatus`): betaald = gebruikt; mislukt, verlopen of
geannuleerd = weer vrij. Bij "Opnieuw betalen" wordt de code opnieuw vastgezet; is ze intussen verlopen of elders gebruikt, dan
krijgt de klant daar een melding over. Een gebruikte code komt nooit terug, ook niet als je de betaalde bestelling annuleert.
Getest op de lokale database, die verzoeken na elkaar afhandelt; niet met echt gelijktijdige verbindingen op Supabase.

**2026-12-16: Een code die niet werkt, houdt de bestelling tegen.**
Nooit stilletjes de volle prijs. Wie een code intypt en meteen op "Betalen" klikt, ziet eerst het nieuwe totaal.

**2026-12-16: De toegepaste code blijft in het browsertabblad bewaard (sessionStorage), niet in de URL.**
Zo blijft ze staan als je even teruggaat naar de editor. Kies je daar een lijst, dan vervalt ze met een melding op de
bestelpagina. Staat ook in het cookiebeleid.

**2026-12-16: Raden: hoogstens 10 foute codes per uur per IP-adres.**
Een juiste code telt niet mee. Een code heeft 8 willekeurige tekens uit 31 (geen 0, O, 1, I of L), goed voor ongeveer 850
miljard mogelijkheden.

**2026-12-16: Mollie bij € 1,00: Bancontact, iDEAL en kaarten kunnen.**
Minimumbedragen volgens de documentatie (gelezen op 16 december 2026):

| Methode | Minimum | Bron |
|---|---|---|
| Bancontact | € 0,02 | https://docs.mollie.com/docs/bancontact |
| iDEAL | € 0,01 | https://docs.mollie.com/docs/ideal |
| Kaarten (en Apple Pay, zelfde regels) | € 0,00 | https://docs.mollie.com/docs/cards |
| KBC | € 0,01 | https://docs.mollie.com/docs/kbc |
| Belfius | € 0,01 | https://docs.mollie.com/docs/belfius |
| PayPal | geen | https://docs.mollie.com/docs/paypal |
| Klarna | € 1,00 | https://docs.mollie.com/docs/klarna |
| Riverty | € 5,00 | https://docs.mollie.com/docs/riverty |

Elke methode heeft in de API ook een eigen minimum (https://docs.mollie.com/reference/list-methods). Nog na te kijken op de
echte betaalpagina in testmodus.

**2026-12-16: Op de betaalpagina van Mollie staat de korting in de omschrijving.**
Die pagina is van Mollie en toont alleen het bedrag en een omschrijving: "Taper bestelling TP-… (39,00 euro - 38,00 euro
korting)". De klant ziet de uitsplitsing bij het bestellen, op de bestelpagina en in de mail.

**2026-12-16: Btw en factuur: niets apart voor € 1.**
De winkel maakt vandaag geen facturen en splitst de btw nergens uit; de bevestiging toont "Totaal (incl. btw)". Een bestelling
van € 1 krijgt precies dezelfde bevestiging. De vraag voor de boekhouder staat in `docs/lancering.md`.

**2026-12-16: Gelato blijft altijd een concept; niets aangepast, wel vastgelegd met tests.**
Met winkel, betalingen en drukker op live gaat er na een betaling alleen een offerte en een conceptorder naar Gelato.
Bevestigen gebeurt enkel achter de knop in het beheer.

**2026-12-16: `noindex` blijft staan tijdens de soft launch (`SEARCH_ENGINES_ALLOWED` in `lib/features.ts`).**
Tot nu liet `SHOP_MODE=live` zoekmachines automatisch toe. De opdracht wil dat niet tijdens de test. Bij de echte lancering zet
je deze schakelaar op `true`. Alternatief: een variabele in Vercel; bewust niet, zoals bij Zone 3.

**2026-12-16: De tabel met codes is afgesloten voor de publieke API van Supabase (Row Level Security).**
De winkel zelf verbindt als eigenaar van de tabellen en merkt daar niets van.
Bron: https://supabase.com/docs/guides/database/postgres/row-level-security

**2026-12-16: Migratie `0006_fase16_rls`: alle tabellen dicht voor de publieke API van Supabase (gevraagd door Martijn).**
Nagekeken op Supabase, alleen-lezen (`scripts/check-db-access.ts`): op 13 van de 14 tabellen stond RLS uit, en de publieke
rollen `anon` en `authenticated` hadden er alle rechten op (lezen, wijzigen, wissen). `0006` zet RLS overal aan, zonder
policies, en trekt die rechten in, ook voor tabellen uit latere migraties. `service_role` (geheime sleutel) blijft ongewijzigd.
- **Rol van de winkel:** `postgres`, eigenaar van alle tabellen en met BYPASSRLS, dus RLS geldt niet voor de winkel. `DATABASE_URL`
  staat alleen in Vercel; bevestigd via de querystatistieken van Supabase (`pg_stat_statements`): alle queries van de winkel, ook
  het aanmaken van bestellingen, draaiden als `postgres`. Er bestaat ook geen andere eigen loginrol.
- **Uitgevoerd op 16 december 2026, met akkoord.** Nadien gecontroleerd: 14 van 14 tabellen met RLS, geen rechten voor `anon` en
  `authenticated`.
- **Inloggen** gebruikt Supabase Auth (schema `auth`) en geen tabellen in `public`; `0006` raakt dat niet.
- **Opslag:** de bucket `printbestanden` is privé en er zijn geen policies op bestanden; de winkel geeft ondertekende, tijdelijke links.
- **Niet gedekt:** tabellen die Supabase zelf (`supabase_admin`) in `public` zou maken, houden de standaardrechten van
  Supabase; onze rol mag die niet wijzigen. Maak tabellen dus altijd via een migratie.
- Alternatief: de publieke API in Supabase helemaal uitzetten. Kan later nog, als extra slot.
Bron: https://supabase.com/docs/guides/database/postgres/row-level-security

## Fase 17: de poster past altijd

**2026-12-16: De voettekst heeft een eigen zone van 39 eenheden (12 mm op 30×40) boven de ondermarge.**
Staand is dat de volle breedte; liggend de onderkant van de tekstkolom, want de kaart staat daar links van en mag de volle
hoogte houden. De zone telt mee in de berekening; een test leest de getekende poster na.

**2026-12-16: Vaste volgorde van inkorten (beslist door Martijn), in `measurePoster` in `lib/poster/render.ts`.**
Verhaal (per zin, tot helemaal weg), legende kleiner, hoogteprofiel lager. Titel, datum, naam, cijfers en boodschap staan er
altijd volledig op; vroeger werden ook die stilletjes afgekapt met "…" als ze te lang waren. Een zin eindigt op . ! ? of …,
behalve na afkortingen zoals "bv." en "St." (`lib/poster/sentences.ts`).

**2026-12-16: Minimum voor de legende: letter 18 in plaats van 25 eenheden; minimum voor het hoogteprofiel: 40 in plaats van 70.**
18 eenheden is 5,4 mm (15 punt) op 30×40 en 9 mm op 50×70: kleiner dan de rest, vlot leesbaar. 40 eenheden is 12 mm op 30×40.

**2026-12-16: Past het niet, dan is bestellen geblokkeerd, in de editor en op de server.**
Beide gebruiken dezelfde meting als de voorvertoning en het printbestand (`lib/poster/fit.ts`). De melding raadt niet aan om het
verhaal uit te zetten: dat staat er op dat moment al niet meer op.

**2026-12-16: `MIN_MAP_SHARE` is 40 procent (gekozen door Martijn).**
Vergeleken met 45, 50 en 55 procent op het vergelijkingsblad (`npx tsx scripts/poster-review.ts`, map `docs/review/fase-17/`,
niet in Git). De route in de voorbeelden is verzonnen, met de vorm van een hoge marathonroute; het echte parcours van Duisburg staat
niet in het project. Hoogte van de route op de voorbeeldposter (verhaal en boodschap aan), vergeleken met vóór deze fase:

| Minimum | 30×40 | 50×70 |
|---|---|---|
| 40 % | 42 % hoger, verhaal ingekort | 36 % hoger, verhaal ingekort |
| 45 % | 61 % hoger, verhaal weg | 51 % hoger, verhaal weg |
| 50 % | past niet | 56 % hoger, verhaal weg, legende kleiner |
| 55 % | past niet | past niet |

**2026-12-16: De ruimte tussen route en kaartrand volgt uit de markers, niet meer uit een vaste 30 eenheden.**
Precies genoeg voor een marker op het uiterste punt. De marge tussen titel en kaart ging van 26 naar 16, onder de kaart van 14
naar 10. De route wordt niet gedraaid: het noorden blijft boven.

**2026-12-16: Een titel van 3 regels of meer mag kleiner, tot 75 procent van de normale grootte (beslist door Martijn).**
Het is de laatste stap vóór het blokkeren, na verhaal, legende en hoogteprofiel. De titel gaat per procent omlaag, niet verder dan
nodig. Eerst gold dit vanaf 4 regels, maar staand is een titel van 40 tekens maar 3 regels lang: toen bleven 36 van de 432
combinaties uit de test geblokkeerd, nu 2. Een titel met één heel lang woord werd al vroeger kleiner om dat woord niet te breken;
dat staat los van deze stap.

## Fase 18: Cadeaubon en contactformulier

**2026-12-17: Eén code per bestelling: een kortingscode of een cadeaubon.**
Bevestigd door Martijn (17 december 2026). Alternatief: meerdere bonnen of een bon samen met een kortingscode. Dat maakt
terugzetten na een mislukte betaling ingewikkelder.

**2026-12-17: De cadeaubon is niet te koop zolang minimum en maximum leeg zijn.**
Martijn kiest de bedragen (Beheer → Instellingen). Alleen hele euro's. De grens van € 10.000 en 120 maanden vangt enkel tikfouten op. De
browsertests gebruiken eigen testbedragen.

**2026-12-17: Een bon kan hoogstens 3 maanden vooruit gepland worden, en nooit voorbij de vervaldatum.**
Genoeg voor een verjaardag of een wedstrijd, en de ontvanger houdt genoeg tijd over: de geldigheid telt vanaf de aankoop, niet vanaf de
ontvangst. Aan te passen met `MAX_SCHEDULE_MONTHS` in `lib/gift-card.ts`.

**2026-12-17: Saldo plus logboek, altijd samen gewijzigd.**
`gift_cards.balance_cents` is het saldo, `gift_card_moves` elke beweging (aankoop, gebruik, vrijgave, correctie). Eén voorwaardelijke update
beslist of er genoeg saldo is, en de database weigert een saldo onder nul. Het bedrag gaat van de bon zodra de bestelling gemaakt wordt en
komt terug als de betaling mislukt, verloopt of geannuleerd wordt. Ook als Martijn een betaalde bestelling annuleert of op terugbetaald zet:
het Mollie-deel betaalt hij zelf terug, het deel van de bon komt vanzelf terug.

**2026-12-17: Dekt de bon alles, dan wordt de bestelling betaald zonder Mollie.**
Uitzondering op "alleen betaald na een Mollie-webhook", gevraagd in de opdracht. Ze kan alleen als het totaal € 0 is én de bon het bedrag
echt vasthoudt; dat wordt in dezelfde databasestap gecontroleerd, en nog eens voor er iets naar de drukker gaat.

**2026-12-17: Geplande mails via een dagelijkse taak van Vercel (Cron), om 6 uur UTC.**
Op het Hobby-plan mag een taak hoogstens één keer per dag, op een moment binnen het gekozen uur; ze draait alleen op productie, wordt niet
herhaald na een fout en kan soms twee keer lopen. Daarom neemt de taak telkens alles wat nog openstaat en vertrekt elke mail maar één keer.
We beloven de dag, geen uur. Op een preview is er een knop in het beheer. Een bon voor vandaag vertrekt meteen na de betaling.
Bronnen: https://vercel.com/docs/cron-jobs/usage-and-pricing en https://vercel.com/docs/cron-jobs/manage-cron-jobs.

**2026-12-17: Een mislukte mail met een bon wordt niet automatisch opnieuw geprobeerd.**
Zoals bij alle andere mails: ze staat als fout in het beheer, met een knop. Zo krijgt niemand dezelfde bon twee keer.

**2026-12-17: De code staat alleen in de mail, niet op de pagina na het betalen.**
Wie de code heeft, kan de bon gebruiken. Gaat de bon rechtstreeks naar de ontvanger, dan krijgt ook de koper de code niet te zien.

**2026-12-17: Foute bonnen en foute kortingscodes tellen samen voor dezelfde limiet (10 per uur per bezoeker).**

**2026-12-17: In het beheer kan het adres van de ontvanger aangepast worden (niet gevraagd in de opdracht).**
Een tikfout in dat adres is de meest waarschijnlijke vraag van een koper; zonder deze knop zou de bon naar een vreemde gaan.

**2026-12-17: Het contactformulier stuurt een kopie naar het ingevulde adres.**
Gevraagd in de opdracht. Iemand kan zo een vreemd adres invullen; de honeypot en de limiet van 5 berichten per uur beperken dat, en de mail
zegt wat je dan moet doen. Alleen berichten over samenwerking tellen als "lead" in de statistieken.

**2026-12-17: In de etalage verandert niets.**
De nieuwe teksten (cadeaupagina, vragen, voorwaarden, privacy, cookies, contact) verschijnen alleen in winkelmodus.

**2026-12-17: De cadeaubon is 2 jaar geldig vanaf de aankoop (beslist door Martijn).**
Eerst 12 maanden. De termijn is een instelling in maanden in het beheer (standaard 24); `/cadeau` en de voorwaarden lezen ze daar, dus tekst en
bon kunnen niet verschillen. Op de PDF en in de mails staat altijd de laatste dag. Na die dag is ook het restsaldo niet meer bruikbaar.

**2026-12-17: De testbrowser zit in het image van de dev container (`/opt/ms-playwright`).**
Waarom: de firewall zoekt IP-adressen alleen op bij de start van de container, waardoor de download achteraf kan mislukken. Tijdens het bouwen
is er nog geen firewall. Vervangt de keuze van 12 december (headless shell 1243). Alternatief: een volume voor de browsermap; weggehaald omdat
de download dan nog altijd langs de firewall moet. Bij een upgrade van Playwright moet de versie in de Dockerfile mee veranderen.

**2026-12-18: Prijsopdracht van 14 december uitgevoerd op de branch `fase-12-paginas-ux-testkoppeling`, niet op `prijzen/2026-12-14`.**
Gevraagd door Martijn (afwijking van `docs/prijzen-aanpassen.md` stap 1 en van de opdracht zelf). Alternatief: aparte branch vanaf `main`
na het samenvoegen van fase 12.

**2026-12-18: Een meerprijs van € 0 krijgt geen eigen regel.**
Zijdeglans en meerdere routes kosten nu niets extra. `priceBreakdown` laat een regel van € 0 weg, en de teksten zeggen "zelfde prijs" in plaats
van "+ € 0". De bedragen blijven als `0` in `lib/pricing.ts`, zodat een latere meerprijs zonder codewijziging terug zichtbaar wordt.
Alternatief: de toeslagen helemaal schrappen; dat vraagt meer codewijzigingen en maakt een terugkeer moeilijker.

**2026-12-18: De meerprijs van een lijst wordt berekend (`frameSurchargeCents` in `lib/pricing.ts`), niet getypt.**
In de editor als zin onder de lijstkeuze ("Een lijst kost + € 44 bij 30 × 40 cm."), in de prijstabel onder de ingelijste prijs en op de
kaarten van `/zone-2`. Niet in de knoppen per kleur, omdat elke kleur dezelfde prijs heeft.

**2026-12-18: Digitale versie en cadeauverpakking zijn verborgen zolang hun prijs `null` is.**
Komt een prijs, dan verschijnt de digitale versie vanzelf weer in de prijstabel, op `/formaten` en in de editor. In het beheer staat
"Cadeauverpakking" alleen nog bij een bestelling die ze echt heeft.

**2026-12-18: `/formaten` noemt nu het papier (Premium, 200 g/m²) en de lijst (hout met plexiglas, klaar om op te hangen).**
Komt uit de productkeuze van 15 december en de gekozen Gelato-codes (`gt_plexiglass`, Ready-to-hang). Daarmee zijn twee gele
"[in te vullen]" weg. De gestructureerde gegevens vermelden nu ook de verzending naar Nederland (inbegrepen).

## Fase 19: naam gesplitst, logo in de mails en op de cadeaubon

**2026-12-18: "Familienaam" overal, ook in het bestelformulier (was "Achternaam").**
De opdracht vraagt "Voornaam" en "Familienaam" "zoals bij het leveradres", maar daar stond sinds fase 14 "Achternaam". Overal hetzelfde woord
is duidelijker, en "familienaam" is het gewone Vlaamse woord. Ook de foutmelding is mee aangepast. Alternatief: "Achternaam" overal; één woord
terugzetten is eenvoudig.

**2026-12-18: Bestaande namen gaan in hun geheel naar de voornaam, de familienaam blijft leeg (migratie 0008).**
Splitsen op een spatie loopt fout bij "Anne Marie" (eerste spatie) en bij "Van den Berg" (laatste spatie); er is geen regel die altijd klopt.
Zo blijft de volledige naam precies wat er stond, en een oude bon zegt hooguit "Voor Lotte Peeters" in plaats van "Voor Lotte". Het gaat
alleen om testgegevens op de preview. Alternatief: de regel van fase 14 (laatste woord = achternaam).

**2026-12-18: Naast voornaam en familienaam blijft de kolom met de volledige naam bestaan (`name`, `buyer_name`, `recipient_name`).**
Zoals bij bestellingen in fase 14: zoeken, beheer en CSV blijven werken zonder elke query aan te passen. De volledige naam komt altijd uit
`fullName()`. De CSV van het contactformulier heeft nu aparte kolommen "voornaam" en "familienaam".

**2026-12-18: Waar de voornaam en waar de volledige naam.**
Voornaam: "Voor …" en "Van …" op de bon, "Dag …" en "Bedankt, …" in de mails, het onderwerp van de mail aan de koper ("… voor Lotte").
Volledige naam: in het beheer, in de mail naar info@taper.be en op de statuspagina na het betalen.
*Aangepast op 2026-12-18 (beslist door Martijn):* op de PDF en in alle mails van de cadeaubon staat bij koper en ontvanger alleen nog de
voornaam, ook in de mail aan de ontvanger ("Jan geeft je een cadeaubon", eerst "Jan Peeters geeft je …"). In het beheer blijven voornaam
en familienaam allebei zichtbaar. Stap 1 op de bon is nu "… en ontwerp een poster van je eigen route", en in de mail "Zo gebruik je de bon:
ontwerp een poster, …" (eerst telkens "maak een poster").

**2026-12-18: Alle vier de naamvelden van de cadeaubon zijn verplicht, net als in het bestelformulier.**
Alternatief: de familienaam van de ontvanger optioneel. Niet gedaan, omdat de opdracht "zoals bij het leveradres" zegt.

**2026-12-18: Oorzaak van het ontbrekende logo in de mails: het adres van de preview.**
`emails/Layout.tsx` laadde het beeld van `siteUrl()`. Op een preview is dat het branch-adres van Vercel (`VERCEL_BRANCH_URL`, zie
`lib/env.ts`), dat achter Deployment Protection zit: een mailprogramma (of de beeldproxy van Gmail) krijgt een inlogpagina in plaats van
een beeld. Lokaal is het `localhost`, ook onbereikbaar. Vastgesteld in de code; de preview zelf is vanuit de container niet bereikbaar.

**2026-12-18: Beelden in mails komen van `EMAIL_ASSET_URL` (standaard `https://www.taper.be`).**
De knoppen en links blijven `siteUrl()` gebruiken: op de preview naar de preview, in productie naar `NEXT_PUBLIC_SITE_URL`. Het beheer
waarschuwt als `EMAIL_ASSET_URL` geen publiek https-adres is, en op productie als `NEXT_PUBLIC_SITE_URL` op localhost of vercel.app staat.
Gevolg: het nieuwe logo is pas zichtbaar in mails als `public/logo/taper-logo-mail.png` op www.taper.be staat, dus na het samenvoegen met
`main`. Alternatief: het logo als bijlage in de mail (CID); werkt zonder publiek adres, maar sommige mailprogramma's tonen het dan ook als
bijlage, en de opdracht vraagt een publiek adres.

**2026-12-18: Het mail-logo is een PNG op gele achtergrond, 384 × 80 px, getoond op 192 × 40.**
Gemaakt met `npx tsx scripts/mail-logo.ts` uit `taper-logo-op-geel.svg`, door de testbrowser getekend, dus precies zoals op de site.
Niet transparant: dezelfde geel als de band, zodat mailprogramma's met donkere modus er geen rand rond tekenen. `alt="Taper"`.

**2026-12-18: Oorzaak van het verkeerde logo op de cadeaubon-PDF: `paint-order` wordt niet ondersteund.**
Het woordmerk heeft een gele rand van 9 eenheden met `paint-order="stroke"`: de browser tekent die rand *onder* de letters, om ze los te
houden van de chevrons. `svg-to-pdfkit` kent `paint-order` niet en tekende de rand *erboven*, waardoor de randen van de binnenste stukken
door de A, P, E en R sneden. Oplossing: `withoutPaintOrder()` in `lib/gift-cards/pdf.ts` maakt er twee paden van (eerst alleen de rand,
dan alleen de letters). Dat geeft hetzelfde beeld, het blijft een vectorlogo en het SVG-bestand van de site verandert niet. Vergeleken op
300 dpi met het logo zoals de browser het toont: gemiddeld 0,3 % verschil, alleen randpixels (`docs/review/fase-19/logo-vergelijking.png`).
Alternatief: een PNG van 300 dpi; niet nodig.

**2026-12-18: Het logo zit in geen enkele andere PDF.**
De poster tekent zijn eigen chevrons en de tekst "TAPER · ZONE 2" (geen `paint-order`), en een bedankkaartje bestaat nog niet
(`lib/gift-note.ts`). Gecontroleerd met een zoekopdracht naar `svg-to-pdfkit`, `/logo/` en `paint-order`.

**2026-12-18: `pdfjs-dist` als ontwikkelpakket, voor de reviewbeelden van PDF's.**
In de container is geen Ghostscript of Poppler. `npx tsx scripts/cadeaubon-review.ts` laat pdf.js de PDF in de testbrowser tekenen op
300 dpi. Wordt niet meegeleverd met de site. Alternatief: Ghostscript in het image van de dev container (groter image, aanpassing aan de
container).

## Twee databases: preview en productie (21 december 2026)

**2026-12-21: `DATABASE_URL` telt niet meer mee voor migraties.**
Vroeger viel `npm run db:migrate:remote` terug op `DATABASE_URL` als `DATABASE_MIGRATION_URL` leeg was. Met twee projecten kan
`DATABASE_URL` naar het ene of het andere project wijzen, afhankelijk van waar je hem kopieerde. Het script gebruikt nu alleen
`DATABASE_MIGRATION_URL_PREVIEW` (terugval: `DATABASE_MIGRATION_URL`) of `DATABASE_MIGRATION_URL_PRODUCTIE`. Dat was in de praktijk al
zo: `DATABASE_URL` is de transaction pooler (6543), en die weigerde het script al. Alternatief: de terugval behouden voor preview; geeft
geen voordeel en wel een kans op verwarring.

**2026-12-21: Productie die naar het preview-project wijst, wordt geweigerd.**
Extra vangnet bovenop de opdracht: als `DATABASE_MIGRATION_URL_PRODUCTIE` en de preview-URL hetzelfde Supabase-project aanwijzen
(zelfde projectcode in host of gebruikersnaam, of anders zelfde host, poort en gebruiker), stopt het script. Zo kan een kopieerfout in
`.env.local` niet ongemerkt de preview als "productie" behandelen. Alternatief: alleen de bevestiging "productie"; die beschermt niet
tegen een verkeerde URL.

**2026-12-21: Openstaande migraties met dezelfde regel als Drizzle.**
Vóór de vraag leest het script (in een alleen-lezen transactie) de laatste `created_at` uit `drizzle.__drizzle_migrations` en toont de
migraties uit het journaal die nieuwer zijn. Dat is precies de regel die de migrator van Drizzle zelf gebruikt
(`node_modules/drizzle-orm/pg-core/dialect.js`). Staat er niets open, dan vraagt het script niets. Alternatief: alle migraties tonen zoals
vroeger; dan zie je niet wat er echt gaat gebeuren.

**2026-12-21: Beheer → Systeem toont database én Supabase-project.**
Naast de host van `DATABASE_URL` (met de projectcode) ook de projectcode uit `NEXT_PUBLIC_SUPABASE_URL` (login en bestanden), met een
waarschuwing als ze verschillen. Zo zie je ook als in Vercel de database van het ene project en de login van het andere staat. De
projectcode is niet geheim (de browser krijgt `NEXT_PUBLIC_SUPABASE_URL` ook); gebruikersnaam en wachtwoord worden nooit getoond.

**2026-12-21: Aparte ontvanger voor het contactformulier (`CONTACT_EMAIL`).**
Beslist door Martijn: `admin@taper.be` krijgt de interne meldingen (`ADMIN_NOTIFY_EMAIL`: nieuwe bestelling, fout bij de drukker),
`info@taper.be` het contactformulier (`CONTACT_EMAIL`). Leeg `CONTACT_EMAIL` valt terug op `ADMIN_NOTIFY_EMAIL`, zodat niets stil
verloren gaat; zijn beide leeg, dan staat de aanvraag alleen in het beheer (met een waarschuwing in de log). Beheer → Systeem toont beide
ontvangers (adressen zijn geen geheimen). Alternatief: één adres voor alles; dan lopen klantvragen en interne meldingen door elkaar.

**2026-12-21: Maximaal 9 routes op één poster; de puntengrens blijft 6000.**
Gevraagd door Martijn (9 lijnt beter uit, 3 × 3). Elk onderdeel krijgt `min(1500, 6000 / aantal)` punten: bij 9 is dat 666
per onderdeel, 5994 in totaal. Dat is ruim genoeg voor een scherpe lijn op een klein kaartje, en de bestelling blijft even
groot. De grens van 14 december blijft dus staan. Alternatief: de grens verhogen naar 6750 (9 × 750); dat maakt elke
bestelling groter zonder zichtbaar verschil.

**2026-12-21: 9e kleur per palet: pruim (licht papier) en limoen (donker papier).**
Gekozen met dezelfde test als de andere acht: contrast ≥ 3:1 op elk papier, ΔE ≥ 20 met de andere kleuren én (nieuw) met
het papier. Pruim `#701a75`: dichtstbijzijnde kleur ΔE 43, contrast minstens 8,2. Limoen `#bef264`: dichtstbijzijnde kleur
ΔE 39, contrast minstens 5,1 (ook op het blauw van Baanronde). Felgroen scoorde wiskundig hoger, maar past niet bij de rustige
huisstijl. De renderer kiest de kleur nu met de lengte van de lijst in plaats van `% 8`.

**2026-12-21: Raster met 9 kaartjes ook liggend in 3 × 3.**
Liggend gaf 9 kaartjes 4 kolommen (4 + 4 + 1): scheef, en de tijden onder de kaartjes werden afgekapt. Met 3 kolommen blijft
het 3 rijen, maar zijn de kaartjes breder en past alles. 7 en 8 kaartjes blijven liggend 4 kolommen (4 + 3, 4 + 4).

**2026-12-21: Eén kaart met 9 etappes: regels van fase 17 ongewijzigd, ook al blokkeert één geval.**
De legende staat staand in 2 kolommen; de 9e etappe opent een 5e rij. Op 30 × 40 staand met een titel op twee regels, een
naam én een boodschap past die rij niet meer, ook niet na verhaal weg en legende op de kleinste maat (kaart zou 38 % worden,
minimum 40 %). De editor zegt dan "Maak de titel … korter" en blokkeert bestellen, zoals de regels voorschrijven. Met een
titel op één regel, zonder naam of boodschap, op 50 × 70, liggend of als raster past alles. Een legende in 3 kolommen past
niet in de breedte (een tijd als "76,0 km · 10:08:00" neemt al bijna een hele kolom in). Alternatieven, voor Martijn om te
kiezen: het minimum voor de kaart iets lager voor meerdere routes, of in de melding ook "kies één kaartje per etappe" voorstellen.
Martijn koos op 21 december 2026 voor het tweede: zie hieronder.

**2026-12-21: Past één kaart met etappes niet, dan stelt de melding ook het raster voor (keuze van Martijn).**
De melding wordt dan bv. "Je poster past niet: er staat te veel tekst op. Maak de titel korter, tot alles past. Of kies
"Raster, één kaartje per etappe": dan past alles." Het raster wordt alleen voorgesteld als het echt past (dezelfde berekening
als de poster, `gridWouldFit` in `lib/poster/fit.ts`), alleen bij etappes in Zone 2 op één kaart, en de editor en de server
geven dezelfde tekst. De regels van fase 17 blijven zoals ze waren. Alternatief: het minimum voor de kaart verlagen (niet gekozen).

## Printumo als testdrukker op de preview (22 december 2026)

**2026-12-22: De API-documentatie van Printumo is niet zelf gelezen.**
`printumo.com` is vanuit de container niet bereikbaar (firewall) en een zoekmachine toont de API-pagina niet. Alles is gebouwd op de
samenvatting in `docs/opdrachten/printumo-preview-2026-12-22.md`. Twee dingen staan daar niet in en zijn een aanname, na te kijken met de
eerste sandbox-order: het adres van de order zelf (`GET /orders/{order_id}`) en de veldnaam van de status daarin (`status`). Klopt dat
niet, dan zie je dat in het beheer bij "Aanroepen" en verandert er niets aan de bestelling. Alternatief: wachten tot de documentatie
leesbaar is.

**2026-12-22: `PRINTUMO_SANDBOX=true` is verplicht.**
Bij Printumo is elke order met een gewone sleutel echt, en na een betaling verstuurt de winkel de order vanzelf. In wat we van de
documentatie hebben, staat geen manier om vooraf na te gaan of een sleutel een sandbox-sleutel is. Daarom drie sloten: nooit op productie,
nooit zonder `PRINTUMO_SANDBOX=true` (anders dry-run), en een order-id dat niet met `sandbox-` begint geeft "drukker onzeker" plus een
interne mail. Dat laatste is een alarm achteraf: het houdt een echte order niet tegen. Alternatief: alleen op de sleutel vertrouwen; één
kopieerfout kost dan geld.

**2026-12-22: PNG met `@resvg/resvg-js`, niet met `sharp`.**
`sharp` zoekt lettertypes via het systeem (fontconfig). Op Vercel staan onze lettertypes daar niet, en dan drukt hij stilletjes een ander
lettertype. resvg krijgt rechtstreeks de bestanden uit `public/fonts` en gebruikt nooit systeemlettertypes. Nieuw pakket (licentie MPL-2.0),
geen externe dienst. Gemeten op 50 × 70: ongeveer 1 seconde, ongeveer 1 MB, piek 0,5 GB geheugen; Vercel geeft standaard 2 GB en 300 seconden (https://vercel.com/docs/functions/limitations). Vergeleken met
de PDF op alle formaten, staand en liggend, in drie lettertypes: gemiddeld hoogstens 0,4 % verschil, alleen randpixels en een paar
pixels in de letterafstand (`npx tsx scripts/png-vergelijking.ts`, beelden in `docs/review/printumo/`, niet in Git).
Alternatieven: `sharp` met een eigen fontconfig (breekbaar), of een browser op de server (zwaar).

**2026-12-22: De link naar het printbestand gaat rechtstreeks naar Supabase.**
De ondertekende link wijst naar Supabase Storage, niet naar de preview. De Vercel-login zit er dus niet tussen. Bij ongeveer 1 MB is 30
seconden ruim genoeg. Met een echte download getest is dat nog niet.

**2026-12-22: Een bestelling blijft bij de drukker waar ze naartoe ging.**
Status ophalen en bevestigen volgen `print_jobs.partner`, niet `PRINT_PARTNER`. Is die koppeling uit, dan zegt het beheer dat in plaats van
een verzonnen status te tonen; dat geldt nu ook voor Gelato, en simuleren kan niet meer op een order die echt verstuurd is. Een PDF van
vóór een omschakeling gaat niet naar Printumo (en een PNG niet naar Gelato): eerst "Printbestand opnieuw maken".

**2026-12-22: Verzendkost van Printumo alleen in de log.**
`GET /shipping_profiles` wordt opgevraagd en het antwoord staat volledig bij "Aanroepen". De vorm van dat antwoord kennen we niet, dus de
code leest er geen bedrag uit. De klant ziet de algemene levertermijn; bij het afrekenen wordt Printumo niet opgeroepen.

**2026-12-22: Een onbekende waarde in `PRINT_PARTNER` stopt de site niet.**
Een tikfout geeft Gelato en een waarschuwing. Bij de andere schakelaars geeft een foute waarde een fout; hier zou dat de live winkel
kunnen platleggen.

## Printumo, vervolg (22 december 2026)

**2026-12-22: Zijdeglans is niet meer te koop, ook niet bij Gelato (Martijn).**
Elke nieuwe poster is mat; de server weigert zijdeglans. De waarde blijft wel in de code en de database bestaan, met de Gelato-codes, zodat
oudere bestellingen leesbaar blijven en hun printbestand en status blijven werken. Een ontwerp met zijdeglans dat nog in een open
browsertab zit, wordt mat; de klant ziet "Mat" in het overzicht vóór het betalen.

**2026-12-22: Naturel hout is bij Printumo Oak Nature, `framing_id` 14 (bevestigd door Martijn).**
Op de site blijft het "naturel hout".

**2026-12-22: Teksten over de drukker staan op één plek, `lib/printer-info.ts`.**
Naam, papier, lijst en soort printbestand per drukker. De site toont altijd de drukker van die omgeving, dus productie toont Gelato.

**2026-12-22: "Klaar om op te hangen" staat er niet bij Printumo.**
Volgens printumo.com hebben hun lijsten klemmen aan de achterkant waarmee je de print zelf in de lijst plaatst. Of de poster al ingelijst
aankomt, is dus onzeker. /formaten toont daar een gele "[in te vullen]". Gelezen via een zoekmachine, want de site zelf is vanuit de
container niet bereikbaar. Alternatief: de belofte laten staan; dat is een claim die misschien niet klopt.

**2026-12-22: Nieuwe status "Wacht op bevestiging" in plaats van "Conceptorder bij drukker" hergebruiken.**
Bij "Conceptorder" staat er iets bij de drukker, hier nog niets. Eén status voor beide zou in het beheer verwarren. Geen migratie nodig: de
status is een tekstveld. De klant ziet "we kijken je poster na voor hij gedrukt wordt".

**2026-12-22: Eén order per bevestiging, met een slot in de database.**
Bij het klikken zet Taper eerst een regel "bezig" in `print_jobs`, terwijl de bestelling op slot staat. Een tweede klik of tab ziet die regel
en stopt, en annuleren kan dan ook even niet. Breekt de poging af, dan wordt ze na 10 minuten "drukker onzeker" met een interne mail (bij de
volgende klik of de dagelijkse taak), nooit een tweede poging. Weigert Printumo duidelijk (bv. een foute postcode), dan blijft de bestelling
wachten en mag je opnieuw bevestigen.

**2026-12-22: `PRINT_MODE=draft` en `live` doen bij Printumo hetzelfde.**
Er zijn geen concepten, en de knop is de controle. Beide werken alleen met `PRINTUMO_SANDBOX=true` en nooit op productie. Of je aan de sleutel
zelf kan zien dat het een sandbox-sleutel is, weten we niet; zie `docs/lancering.md`.

**2026-12-22: Webhook van Printumo: het veld met het ordernummer is een aanname.**
De handtekening is bekend, de inhoud van de melding niet. De code zoekt in `api_image_order_id` en `id`. Herkent ze niets in een echte
melding, dan kijkt ze alle open Printumo-bestellingen na. De inhoud zelf wordt nooit geloofd.

**2026-12-22: De dagelijkse controle draait alleen op productie.**
Vercel voert geplande taken niet uit op een preview. Nu doet ze dus nog niets; op de preview gebruik je "Status ophalen bij drukker".

**Nog in te vullen:** de uitkomst van `scripts/printumo-check.ts` (codes van formaten en lijsten), zodra Martijn die heeft.

## Printumo klaar voor productie (22 december 2026)

**2026-12-22: Twee variabelen openen Printumo op productie.**
`PRINT_PARTNER=printumo` én exact `PRINTUMO_PRODUCTION=ja`. Staat ook `PRINTUMO_SANDBOX` ingevuld, met welke waarde ook, dan blijft het
Gelato met een waarschuwing. Dit vervangt de eerdere regel dat productie altijd Gelato gebruikt.

**2026-12-22: Na terugschakelen naar Gelato blijft de koppeling met Printumo werken om op te volgen.**
Status, webhook en dagelijkse taak hebben alleen de sleutel nodig (en geen `PRINTUMO_SANDBOX`), niet `PRINTUMO_PRODUCTION`. Een nieuwe order
plaatsen kan dan niet. Alternatief: alles uit; dan zie je niet meer wanneer een poster verzonden is.

**2026-12-22: Op productie geen dry-run bij het bevestigen.**
Zonder sleutel of zonder `PRINT_MODE=live` weigert de knop. Anders kwam een echt betaalde bestelling op "In productie" zonder dat er iets
gedrukt wordt.

**2026-12-22: Een sandbox-order op productie is een weigering, geen "drukker onzeker".**
We weten zeker dat er niets gedrukt wordt. De bestelling blijft wachten, er komt een melding en een interne mail, en met de juiste sleutel
mag je opnieuw bevestigen. Vooraf herkennen kan niet, zie `docs/lancering.md`.

**2026-12-22: Een wachtende bestelling zet je bij een omschakeling zelf om.**
Het beheer toont naar welke drukker ze gaat. Het printbestand verschilt (PDF of PNG), dus je maakt het opnieuw en kijkt het na.
Alternatief: automatisch omzetten; dan zou er iets bij Gelato aankomen dat niemand nakeek.

**2026-12-22: Waarschuwing voor verlies bij Gelato op een vaste drempel van € 105.**
De Gelato-kosten in de code zijn zonder verzending en zonder btw (€ 59,17), dus daarmee zou er bij € 99 nooit een waarschuwing komen. Uit
`docs/opdrachten/prijzen-2026-12-22.md` (verlies van € 4,51 bij € 99) volgt dat je rond € 104,55 op nul uitkomt, voor een zwarte of witte
lijst. Bij naturel hout ligt dat enkele euro's hoger. De drempel staat in `lib/print/margin.ts` en is geen verkoopprijs.

## Inloggen met een code (23 december 2026)

**2026-12-23: Het beheer gebruikt een code uit de mail; de inloglink blijft alleen als terugval.**
Vermoedelijk opent een mailscanner de link en is hij daardoor opgebruikt. Een code kan een scanner niet opgebruiken. Alternatief: een
tussenpagina met een knop; dat is meer werk en de link staat dan nog in de mail.

**2026-12-23: Eén melding voor een foute en een verlopen code, behalve na een uur.**
Volgens de documentatie toont Supabase voor beide "expired or is invalid". Is de code meer dan een uur geleden aangevraagd, dan zegt de site
"verlopen", anders "klopt niet of is niet meer geldig". Alternatief: zelf bijhouden welke code verstuurd is; dat mag net niet.

**2026-12-23: Een adres zonder toegang krijgt dezelfde schermen en dezelfde melding als bij een foute code.**
Zo kan niemand uitzoeken wie beheerder is. Supabase wordt voor zo'n adres niet aangesproken.

**2026-12-23: Hoogstens 10 foute codes per bezoeker en 20 per e-mailadres, per kwartier.**
De grens per adres stopt raden vanaf veel computers. Nadeel: iemand die je adres kent, kan je zo tijdelijk buitensluiten. Alternatief: alleen
per bezoeker tellen; dan is raden makkelijker.

**2026-12-23: Lokaal is de code altijd 123456.**
Ze werkt alleen waar de dev-login al werkte: zonder Supabase-sleutels, nooit in een productiebuild en nooit op Vercel. `next dev` toont geen
argumenten van server-acties meer in de terminal, zodat ook daar geen code verschijnt.

**2026-12-23: De site aanvaardt elke code van 6 tot 10 cijfers.**
Supabase stuurde een code van 8 cijfers; de lengte is een instelling per project. Spaties worden genegeerd. Alternatief: de lengte in Supabase
op 6 zetten; dan breekt het inloggen als die instelling ooit verandert.

**2026-12-23: Printumo-formaatcodes nagekeken in de sandbox.** `GET /api/v1/sizes?print_type_id=1` (door Martijn, vanaf zijn Mac;
de Dev Container bereikt printumo.com niet) gaf `"id":62,"name":"70 x 50 cm / 27 x 19″"` en `"id":63,"name":"40 x 30 cm / 15 x 11″"`.
Dat klopt met de codes in de code (50 × 70 = 62, 30 × 40 = 63). Printumo noteert de langste zijde eerst. Lijstcodes
(`framing_id`) hebben geen API-lijst: controle via de testbestelling op de preview.

**2026-12-23: Alleen tekens die elk posterlettertype heeft, komen op de poster.** Emoji zijn beslist geweigerd door Martijn. De lijst met
toegelaten tekens komt uit de lettertypes zelf (`lib/poster/metrics.json`, regels in `lib/poster/text.ts`), zodat een nieuw lettertype ze vanzelf
aanpast. Wat ontbreekt (★, Cyrillisch, Chinees …) valt weg met de melding "Sommige tekens kunnen niet op de poster en zijn weggelaten."
Alternatief: een extra lettertype met emoji; dat past niet bij de stijl en is in PDF en PNG niet gelijk te krijgen.

**2026-12-23: Printumo geeft twee nummers; het order-id staat in `data.order_id`.**
Gezien in het echte antwoord op TP-2026-00021: `data.order_id` is de order (dat bewaren we), `data.id` is het nummer van de aanvraag, voor
`GET /api_image_orders/{id}`. De eerdere veldnaam `api_image_order_id` bestond niet. Geen migratie: het nummer van de aanvraag wordt uit het
bewaarde antwoord in `print_jobs` gelezen.

**2026-12-23: Eén soort "drukker onzeker" lost zichzelf op.**
Heeft Printumo de order aanvaard maar ontbreekt het order-id, dan zoekt "Status ophalen" (en de webhook en de dagelijkse taak) het op en gaat
de bestelling naar "In productie" of verder. Dat leest alleen, er wordt nooit opnieuw besteld, en alleen de laatste poging telt. Alle andere
gevallen, zoals een time-out, blijven mensenwerk. Alternatief: ook dit met de hand oplossen; dan ontbreekt het order-id om op te volgen.

**2026-12-23: De status van een Printumo-order komt zo nodig uit de lijst.**
`GET /orders/{order_id}` geeft 404 voor sandbox-orders (getest door Martijn). Bij een 404 zoekt Taper de order in
`GET /orders?page=N&per_page=250`, nieuwste eerst, hoogstens 4 pagina's (tot 1000 orders). De dagelijkse taak haalt die lijst één keer op voor
alle open bestellingen; alleen een order die er niet in staat, krijgt nog een eigen aanvraag. In "Aanroepen" bewaren we alleen de gezochte
order, nooit de lijst: daar staan gegevens van andere klanten in. Dit vervangt de eerdere aanname over het adres van de order.

**2026-12-23: De webhook-URL van Printumo gaat per order mee.**
Printumo heeft er geen instelling voor in het dashboard. `webhook_url` staat in de body van elke echte order, niet als `PRINTUMO_SANDBOX`
ingevuld is (de sandbox stuurt geen webhooks). Ook niet als het bypass-geheim van Vercel aan de URL zou hangen, dus nooit op een beveiligde
preview, ook niet in een dry-run: zo komt dat geheim nooit bij Printumo of in "Aanroepen". Orders van vóór deze wijziging krijgen geen webhook;
die volgt de dagelijkse taak op.
Nagekeken in de route: de handtekening (HMAC-SHA256 van de ruwe body met de API-sleutel, lowercase hex) klopt met de documentatie, en de drie
topics (`completed`, `failed`, `shipped`) mogen dezelfde behandeling krijgen: de status ophalen, wat bij een tweede pakket niets dubbel doet.
In welk veld het ordernummer staat, blijft een aanname; `order_id` en `id` worden herkend, anders worden alle open bestellingen nagekeken.

**2026-12-23: Nieuwe hero met muur en licht (`HOME_HERO` in `lib/features.ts`), alleen om te testen.**
- *De poster animeren:* de server tekent de gewone, afgewerkte poster en zet er alleen merktekens op (`replay`, uit tenzij gevraagd).
  `lib/poster/replay.ts` verbergt en toont in de browser stukken van die tekening en zet daarna alles exact terug. Zo blijven editor, PDF en PNG
  ongewijzigd (een test vergelijkt de tekening) en ziet wie geen JavaScript of minder beweging heeft meteen de hele poster.
  Alternatief: de poster 60 keer per seconde opnieuw tekenen; dat is trager en vraagt een aparte voortgang in de tekencode.
- *De poster staat even afgewerkt en begint dan te lopen.* Leeg starten zou bij een trage verbinding een lege poster tonen.
- *Het gemiddelde tempo telt niet mee op:* dat is een gemiddelde, geen teller.
- *De slogan in plaats van de zin uit de schets* ("Elke dag opnieuw in een ander licht"), met de zin die er al stond. Het labeltje "Avondlamp" uit de
  schets staat niet op de site, net als de knoppen voor het moment.
- *De muur volgt de klok, niet de donkere modus.* 's Middags blijft de muur dus licht, ook met een donkere site eromheen.
- *Weggelaten met `'scene'`:* het blok met de twee sfeerbeelden en de voorbeeldposter. Kast en lamp staan niet op een gsm, de lamp pas vanaf 1024 px.
- *Met minder beweging is "Opnieuw afspelen" verborgen:* er valt dan niets af te spelen.

**2026-12-23: De hero toont een foto van een kamer in drie lichtstanden, met de echte poster in de lijst.** Vervangt de getekende muur van eerder
vandaag; de keuzes over de animatie blijven gelden.
- *Plaats van de poster:* de opening van de lijst is nagemeten op de helderheid van de drie originelen: x 789 tot 1003, y 138 tot 441, in alle
  drie gelijk (`HERO_OPENING` in `lib/hero-photo.ts`). Foto en poster worden uit dezelfde getallen geplaatst, ook als de foto bijgesneden is.
  De poster staat er als 50 × 70, de verhouding van de opening. Nieuwe foto's: opnieuw meten.
- *Uitsnede:* vanaf 1024 px de hele foto (16:9), op een gsm 4:5 rond de lijst, daartussen 4:3. Onder 1024 px staat de tekst boven de foto, op de
  gewone achtergrond.
- *Laden:* altijd eerst de middagfoto; 's ochtends of 's avonds komt de andere erbij en wisselt ze samen met de tekstkleur, pas als ze geladen is.
  Lukt dat niet, dan blijft de middag staan. Dat is een tweede bestand van minder dan 50 kB (AVIF). Alternatief: een scriptje dat vóór het laden
  het uur kiest; dat bespaart weinig en maakt de code kwetsbaarder.
- *Een eigen script (`npm run hero`)* en niet `npm run sfeer`: dat laatste maakt de lijst van sfeerbeelden, met andere breedtes en plaatsen.
  De kwaliteit staat iets hoger, omdat de originelen klein zijn en een gsm ze vergroot.
- *Contrast:* 's avonds ligt er een zachte donkere laag achter de witte tekst.
- *Label:* "Impressie, gemaakt met AI" staat links onder de foto, zoals bij de sfeerbeelden.

**2026-12-23: Kleinere lettertypes voor de browser (WOFF2), de TTF-bestanden blijven voor de druk.**
- *Tekens:* Latin, Latin-1, Latin Extended-A, €, aanhalingstekens, streepjes, pijlen, en alles wat gedrukt kan worden (`lib/poster/metrics.json`).
  Zo toont het voorbeeld in de editor nooit een andere letter dan de druk. Een test vergelijkt per lettertype elk teken, de breedte en de
  spatiëring met het origineel. Grieks en Cyrillisch vallen op de site terug op het lettertype van het toestel; dat kon al niet gedrukt worden.
- *Vooraf laden:* alleen Inter 400 en 600 en Montserrat 700, plus de cursieve Montserrat op pagina's met de slogan bovenaan.
- *Gewone CSS in plaats van `next/font`:* dat laadt van een lettertype alle diktes vooraf of geen enkele. De maten van het reservelettertype
  zijn overgenomen, zodat er niets verspringt. Site en poster delen nu ook dezelfde bestanden, die vroeger dubbel geladen werden.
- *Bewaren in de browser:* een maand, omdat er geen versie in de bestandsnaam staat. Vervang je een lettertype, geef het bestand dan een nieuwe naam.
- *Nieuw pakket:* `subset-font`, alleen om de bestanden te maken; het draait niet mee op de site. Alternatief: fonttools (Python), dat hier niet
  geïnstalleerd is.

**2026-12-23: Kortingscodes met een eigen bedrag en keuze van de lijst (gekozen door Martijn).**
- *Drie kolommen op `discount_codes`:* `kind` (`eindprijs` of `bedrag`), `amount_cents` en `applies_to` (`zonder_lijst`, `met_lijst`, `beide`).
  De database weigert andere waarden en bedragen buiten € 1 tot € 200. Migratie `0009_kortingscodes_bedrag_en_lijst` voegt alleen toe.
- *Bestaande codes* krijgen via de standaardwaarden eindprijs € 1, zonder lijst. De oude code blijft werken na de migratie, de nieuwe code werkt
  niet zonder. Volgorde dus: eerst de migratie, dan de nieuwe code online.
- *Minimum na korting: € 1.* Bij een bedrag af blijft er altijd minstens € 1 te betalen, zodat er een betaling bij Mollie is. Mollie zelf vraagt
  minstens € 0,02 bij Bancontact (https://docs.mollie.com/docs/bancontact) en € 0,01 bij iDEAL (https://docs.mollie.com/docs/ideal), gelezen op
  23 december 2026. Niet nagekeken: KBC/CBC, Belfius en achteraf betalen.
- *Eindprijs hoger dan de gewone prijs:* de klant betaalt de gewone prijs, nooit meer. De code is dan wel gebruikt.
- *De regel komt altijd uit de database.* De browser krijgt ze alleen om de prijs te tonen; de server rekent opnieuw.
- Alternatief: percentages of codes voor meerdere keren. Niet gevraagd.

**2026-12-23: Eén query tegelijk per databaseverbinding (`max_pipeline: 1`), tegen hangende beheerpagina's.**
- *Oorzaak:* `/beheer/bestellingen/[id]` stelt 6 vragen tegelijk aan de database, over hoogstens 5 verbindingen. postgres.js stuurt een extra vraag dan al
  achter een lopende vraag aan. Supavisor (de pooler van Supabase, poort 6543) vóór versie 2.10 kan het antwoord daarop kwijtraken: de query blijft op
  "active" met "ClientRead" staan en de pagina wacht tot Vercel ze na 300 seconden stopt. Dit staat in de README van postgres.js ("Connection poolers")
  en in https://github.com/supabase/supavisor/issues/1239. Welke versie Supabase bij ons draait, is niet bekend.
- *`prepare: false`* stond al goed. `max` blijft 5: vragen die geen vrije verbinding vinden, wachten even.
- *Tijdslimieten in de site* (`POSTGRES_OPTIONS` in `db/client.ts`): verbinden 10 s, wachten op een verbinding voor een transactie 10 s, elke query 15 s
  (plus hoogstens 5 s om af te breken), ongebruikte verbinding dicht na 20 s. Daarna volgt een foutpagina in plaats van een hangende pagina.
- *`statement_timeout` van 10 s* via migratie `0010_statement_timeout`, op de databaserol. Meegeven bij de verbinding kan niet betrouwbaar: de transaction
  pooler houdt geen sessie bij. De limiet geldt ook voor de SQL-editor van Supabase als die dezelfde rol gebruikt; `db:migrate:remote` zet ze voor zichzelf uit.
  In onze proef maakte ze een query die op "ClientRead" vastzat **niet** los; ze helpt tegen echt trage queries en wachten op een slot.
- Alternatieven: de session pooler (poort 5432) of het pakket `pg`. Het eerste heeft te weinig verbindingen voor Vercel, het tweede is een grotere ingreep.

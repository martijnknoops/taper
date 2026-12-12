# Fase 9: schakelaars in het beheer, prijzen via agents en tracking via Google Tag Manager

**Datum:** 12 december 2026
**Opdrachtgever:** Martijn (goedgekeurd in de chat met Claude)
**Leidend:** `CLAUDE.md`, `STAPPENPLAN.md` en `docs/briefing-taper-zone2.md`. Werk zelfstandig volgens `CLAUDE.md`, commit per stap, tests groen voor je een onderdeel afrondt, werk `docs/voortgang.md` en `docs/beslissingen.md` bij.

---

## Deel A: Twee schakelaars in het beheer, prijzen via agents

### Beslissing (Martijn, 12 december 2026)
Prijzen en andere bedragen worden **niet** beheerbaar in het beheer. Ze blijven in `lib/pricing.ts` en worden aangepast door een agent via Git, met tests en controle door Martijn. Alleen twee operationele schakelaars komen in het beheer, omdat die snel moeten kunnen en geen bedragen raken.

### A1. In het beheer (`/beheer/instellingen`)
1. **Bestelstop:** aan of uit, met een korte tekst voor bezoekers (bv. "Tot 6 januari nemen we geen bestellingen aan."). Als de stop aan staat: de editor blijft werken, bestellen en betalen kan niet, ook niet via een rechtstreekse aanroep van de server-acties of API-routes. Lopende betalingen en webhooks blijven gewoon werken.
2. **Melding op de site:** aan of uit, tekst (max. 200 tekens), optionele link (alleen `https://` of intern). Wordt getoond onder de testbanner op alle publieke pagina's.

Spelregels:
- Alleen beheerders uit `ADMIN_EMAILS`, gecontroleerd op de server bij elke actie. Validatie met Zod.
- Elke wijziging in een nieuwe tabel `settings_events` (wie, welke instelling, oud, nieuw, tijdstip), zichtbaar op de pagina.
- Een wijziging is binnen enkele seconden zichtbaar op de site (cache invalidatie na opslaan).
- **Niet via deze pagina:** bedragen, `SHOP_MODE` en de andere `*_MODE`-schakelaars, sleutels, de GTM-container-ID en alles wat scripts op de site zet.

Klaar als:
- Vitest: validatie, logging, bestelstop weigert nieuwe bestellingen maar niet de webhook van een bestaande betaling.
- Playwright: bestelstop aan blokkeert bestellen (ook een rechtstreeks POST-verzoek) en toont de tekst; melding verschijnt en verdwijnt; zonder login geen toegang.

### A2. Prijzen aanpassen via een agent
Maak `docs/prijzen-aanpassen.md` met de werkwijze voor Martijn en voor elke agent:
1. De agent werkt op een eigen branch (`prijzen/<datum>`), nooit rechtstreeks op `main`.
2. Alleen `lib/pricing.ts` en eventueel teksten die een prijs vermelden (zoek ze op en som ze op) worden aangepast. Bedragen in eurocent.
3. Grenzen die een test bewaakt: posterprijzen tussen € 10 en € 500, verzendkosten en cadeauverpakking tussen € 0 en € 50, digitale versie tussen € 1 en € 50 of `null`. Voeg die test toe (`tests/pricing-limits.test.ts`) zodat een tikfout (bv. € 4,90 in plaats van € 49) faalt.
4. De agent toont een tabel oud/nieuw per prijs, laat `npm test` en de bestelstroom-test draaien en commit met de boodschap "Prijzen: ...".
5. Martijn bekijkt het verschil en pusht of voegt samen. Pas na de push naar `main` (en de deploy) gelden de nieuwe prijzen.
6. Bestaande bestellingen en lopende betalingen behouden hun opgeslagen bedrag. Voeg een test toe die dat bewijst (webhook van een bestelling van vóór de prijswijziging blijft `betaald` worden).

Vul de open prijzen (verzending Nederland, cadeauverpakking, digitale versie) **niet** zelf in; die blijven `TODO` tot Martijn ze kiest.

---

## Deel B: Tracking met Google Tag Manager en toestemming

### Doel
Meten van bezoeken, conversies voor Google Ads en Meta en remarketing, met voorafgaande toestemming volgens de cookiechecklist van de Gegevensbeschermingsautoriteit en met Google Consent Mode v2.

### Architectuur
- **GTM laadt alleen** als `NEXT_PUBLIC_GTM_ID` gezet is en `TRACKING_MODE=live`. Standaard `off`. Nooit op `/beheer`, `/dev` en de API-routes.
- **Consent Mode v2 standaard op "denied"**, in een inline script dat vóór het GTM-script staat: `ad_storage`, `ad_user_data`, `ad_personalization` en `analytics_storage` op `denied`, `security_storage` op `granted`, met `wait_for_update` (500 ms). Lees de actuele documentatie op developers.google.com en support.google.com (Tag Manager, consent mode) voor de exacte syntaxis.
- **De cookiebanner (CMP) wordt via een GTM-template geladen**, niet in de code. Daardoor kan Martijn van CMP wisselen zonder codewijziging. Voorstel: Cookiebot of CookieFirst (keuze door Martijn).
- **Link "Cookie-instellingen"** in de footer die de banner opnieuw opent. Ondersteun via `NEXT_PUBLIC_CMP` (`cookiebot` of `cookiefirst`) de juiste functie van die CMP; lees daarvoor hun documentatie. Zonder CMP verbergen.
- **Google Ads, GA4 en Meta-pixel worden in GTM ingesteld**, niet in de code. De code levert alleen de `dataLayer`-gebeurtenissen.
- De bestaande cookievrije teller blijft bestaan (los van GTM, eigen schakelaar `ANALYTICS_MODE`).

### dataLayer-gebeurtenissen (GA4-e-commerceformaat)
- `view_item`: editor geopend (item = poster, formaat en prijs zoals gekozen).
- `begin_checkout`: naar het besteloverzicht.
- `add_shipping_info`: gegevens ingevuld.
- `add_payment_info`: doorgestuurd naar betalen.
- `purchase`: **alleen op de bedankpagina als de status in de database `betaald` is**, met `transaction_id` = bestelnummer, `value`, `currency` = EUR, `shipping`, `items`. Maximaal één keer per bestelling (bewaar in de database dat het event al geleverd werd en controleer ook in de browser).
- `sign_up`: wachtlijst-inschrijving bevestigd.
- `generate_lead`: contactformulier wedstrijden en clubs verstuurd.

**Nooit in de dataLayer:** e-mail, naam, adres, telefoon, route of coördinaten, verhaaltekst, persoonlijke boodschap, bestelcode uit de URL. Test dit.

### Juridische teksten
Werk het **concept** van het cookiebeleid en het privacybeleid bij: GTM, GA4, Google Ads, Meta-pixel en de CMP als ontvangers, met doel en bewaartermijnen als `TODO`. Blijft een concept tot Martijn het laat nakijken.

### Omgevingsvariabelen (toevoegen aan `.env.example`)
```
TRACKING_MODE=off            # off | live
NEXT_PUBLIC_GTM_ID=          # GTM-XXXXXXX, in te vullen door Martijn in fase 8
NEXT_PUBLIC_CMP=             # cookiebot | cookiefirst | leeg
```

### Klaar als
- Vitest: dataLayer-builders geven correcte waarden in euro; geen persoonsgegevens (test met een bestelling vol gevoelige velden).
- Playwright:
  - zonder `NEXT_PUBLIC_GTM_ID` of met `TRACKING_MODE=off`: geen enkele aanvraag naar googletagmanager.com;
  - met een test-ID (netwerk naar Google onderschept, de container blokkeert het toch): consent-standaard staat vóór het GTM-script en alle vier de signalen staan op `denied`;
  - geen GTM op `/beheer`;
  - `purchase` precies één keer na een betaalde nepbetaling, ook na herladen; geen `purchase` bij mislukt, verlopen of nog wachtend;
  - de footerlink "Cookie-instellingen" is er alleen als een CMP ingesteld is.

---

## Wat Martijn zelf doet (niet Claude Code)
1. CMP kiezen en account aanmaken; banner in het Nederlands (en later Frans) met "Alles weigeren" naast "Alles aanvaarden" op de eerste laag.
2. GTM-container aanmaken; CMP-template, GA4, Google Ads-conversie en Meta-pixel instellen, telkens met consent-voorwaarden; testen met Tag Assistant.
3. `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_CMP` en `TRACKING_MODE=live` instellen in Vercel (fase 8).

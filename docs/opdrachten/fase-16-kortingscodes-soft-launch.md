# Fase 16: kortingscodes voor de soft launch

**Opdrachtgever:** Martijn (chat met Claude, 16 december 2026)
**Branch:** verder op `fase-12-paginas-ux-testkoppeling` (niet naar `main`).
**Regels:** geen sleutels in code, `lib/pricing.ts` niet aanpassen, geen verzonnen claims of beloftes. Commit op de branch; Martijn pusht zelf. Vraag Martijn eerst toestemming voor alles wat de externe database wijzigt (migraties op Supabase).

## Waarom
Martijn wil een soft launch met ongeveer 8 testers op de openbare site, met echte Mollie-betalingen en echte Gelato-orders. Elke tester krijgt een persoonlijke kortingscode en betaalt **€1** voor één poster **zonder lijst**. De echte prijzen blijven overal zichtbaar, zodat de testers die ook beoordelen. Martijn keurt elke Gelato-order zelf goed.

## A. Kortingscodes (nieuw)
Beslissingen van Martijn:
1. **Geldig voor:** één poster **zonder lijst**. Eindbedrag van de bestelling: **€1,00** (100 cent) in totaal, verzending inbegrepen. Werkt niet voor ingelijste posters en niet voor bestellingen met meer dan 1 poster.
   - Formaat (30×40 of 50×70), papier (mat of zijdeglans) en stijl zijn vrij.
   - **Aanname van Claude, door Martijn te bevestigen voor je bouwt:** ook "meerdere routes" (Zone 3, als het actief is) valt binnen de €1. Staat Martijns bevestiging hier niet, vraag het hem dan eerst. **Bevestigd door Martijn op 16 december 2026: ja, ook meerdere routes.**
2. **Gebruik:** één unieke code per tester, die maar één keer werkt, met een vervaldatum.
   - Martijn maakt codes aan in **Beheer** (beveiligd deel): naam van de tester (intern label) en vervaldatum. De code wordt willekeurig gegenereerd, goed leesbaar (geen verwarring tussen 0/O en 1/l/I), lang genoeg om niet te raden, bv. `TAPER-7KQ4-M9XD`. Hoofdletterongevoelig bij invoer.
   - Overzicht in Beheer: code, label, status (ongebruikt / in gebruik / gebruikt / verlopen / uitgeschakeld), aangemaakt op, gebruikt op, gekoppelde bestelling. Knop om een code uit te schakelen. Knop om de code te kopiëren.
3. **Invoer:** een veld **"Kortingscode"** bij het afrekenen. Geen link met code in de URL.
4. **Gelato:** zie B.
5. **Weergave:** volle prijs, korting en totaal €1 in winkelwagen of afrekenstap, op de betaalpagina, in de bevestigingsmail en op de factuur of bestelbevestiging. Toon de korting als een aparte regel, bv. "Kortingscode TAPER-7KQ4-M9XD: -€54,00".

Technisch:
- Nieuwe tabel (bv. `discount_codes`) en kolommen op `orders` voor de toegepaste code, de korting in centen en het oorspronkelijke subtotaal. **Aparte migratie `0005_...`; vraag Martijn toestemming** voor je ze op Supabase draait.
- **Prijs altijd server-side berekenen.** De korting is een aparte laag bovenop `lib/pricing.ts` (dat bestand blijft ongewijzigd): korting = subtotaal min 100 cent. Nooit een bedrag van de client vertrouwen.
- **Dubbel gebruik voorkomen:** reserveer de code bij het aanmaken van de betaling (status "in gebruik", gekoppeld aan de bestelling) in één transactie. Bij betaald (Mollie-webhook): "gebruikt". Bij mislukt, verlopen of geannuleerd: weer vrijgeven. Twee gelijktijdige pogingen met dezelfde code mogen niet allebei slagen; schrijf daar een test voor.
- **Duidelijke foutmeldingen** (in de toon van de site, zonder excuses): code onbekend, verlopen, al gebruikt, uitgeschakeld, alleen geldig voor een poster zonder lijst, alleen geldig voor één poster. Kiest de klant na het invullen alsnog een lijst, dan vervalt de code met een melding.
- **Raden beperken:** maximaal ongeveer 10 foute pogingen per uur per IP-adres of sessie.
- **Mollie:** het bedrag is `1.00` EUR. Controleer in de Mollie-documentatie of er een minimumbedrag per betaalmethode is en noteer wat je vindt in `docs/beslissingen.md`, met link.
- **Btw en factuur:** de bestelling van €1 krijgt dezelfde btw-opsplitsing en factuur als elke andere bestelling, op basis van het betaalde bedrag. Hoe de boekhouder dit wil boeken is een open vraag voor Martijn (zet het in `docs/lancering.md`).
- Kortingscodes zijn geen persoonsgegevens; het label (voornaam van de tester) wel. Toon het label nooit aan de klant.

## B. Gelato: elke bestelling blijft een concept
Martijn keurt elke order zelf goed, ook als iemand aan de volle prijs bestelt. Volgens `lib/print/service.ts` wordt een order nu al alleen als concept aangemaakt en pas echt via de bevestigknop in Beheer. Controleer dat dit ook geldt met `PRINT_MODE=live`, `PAYMENTS_MODE=live` en `SHOP_MODE=live`, en dat er nergens automatisch bevestigd wordt. Voeg een test toe die dat vastlegt. Toon in het bestellingenoverzicht in Beheer of een order met kortingscode is betaald (label "Kortingscode" en de naam van de tester).

## C. Mollie end-to-end, eerst in testmodus
De Mollie-koppeling en de webhook-bypass (`lib/webhooks.ts`) bestaan al. Zet geen sleutels.
- Schrijf in `docs/lancering.md` de stappen voor Martijn om de preview met `PAYMENTS_MODE=test` en een testsleutel (`test_...`) te testen: welke variabelen in Vercel Preview (Secret), dat de automation-bypass actief moet zijn, en wat hij moet zien (betaling, webhook, status "Betaald", mail, Gelato-concept). Test ook een bestelling met kortingscode van €1 en een mislukte betaling (de code moet weer vrijkomen).
- Controleer dat `SHOP_MODE=live` alleen werkt met `PAYMENTS_MODE=live` (staat al in `lib/env.ts`) en dat de testbanner verdwijnt als de winkel live is.

## D. Checklist soft launch in `docs/lancering.md`
Voeg een sectie "Soft launch (8 testers)" toe met, als afvinklijst:
- Mollie-account op naam van de BV aangevraagd en geverifieerd.
- Handelsnaam, bedrijfsadres, ondernemingsnummer (en btw-nummer als dat er is), contactgegevens op de site.
- Algemene voorwaarden, privacybeleid, herroepingsrecht en verzendinfo gecontroleerd.
- Fase 12 tot 16 gemerged naar `main`; prijsopdracht uitgevoerd.
- Testbetaling in Mollie-testmodus geslaagd (zie C).
- Productie: `SITE_MODE`, `SHOP_MODE=live`, `PAYMENTS_MODE=live` met live-sleutel, `PRINT_MODE=live`. `noindex` blijft.
- Eerste live bestelling door Martijn zelf met een kortingscode, Gelato-concept goedgekeurd, poster ontvangen.
- 8 codes aangemaakt met vervaldatum en verstuurd.
- Feedbackformulier en toestemming voor foto's (buiten de webshop; Martijn regelt dat).
- Vraag voor de boekhouder: hoe bestellingen van €1 boeken.
- Na de test: alle ongebruikte codes uitschakelen.

## E. Tests en slot
- Unittests: berekening van de korting, alle weigerredenen, vervaldatum, dubbel gebruik, vrijgeven na mislukte betaling.
- Browsertest: code invullen, totaal wordt €1, lijst kiezen laat de code vervallen.
- Werk `docs/voortgang.md` en `docs/beslissingen.md` bij.
- Slotbericht aan Martijn: wat er gebouwd is, welke migratie op Supabase moet draaien (met toestemming) en de testlijst voor de preview.

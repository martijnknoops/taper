# Fase 14: bevindingen uit de testbestellingen en adresvelden

**Opdrachtgever:** Martijn (chat met Claude, 15 december 2026)
**Branch:** verder op `fase-12-paginas-ux-testkoppeling` (niet naar `main`).
**Regels:** geen sleutels in code, `lib/pricing.ts` niet aanpassen, geen verzonnen claims. Commit op de branch; Martijn pusht zelf.

Context: testbestellingen TP-2026-00001 t.e.m. 00006 op de preview (nepbetaling, Gelato draft). Alles werkte; dit zijn de verbeteringen.

## A. Geen dubbele mails bij een herhaalde betaalmelding
Bij TP-2026-00002 klikte Martijn twee keer op "Mislukt" en kreeg hij twee mails "is niet gelukt". In het echt stuurt Mollie dezelfde webhook soms meer dan eens.
- Maak het verwerken van een betaalstatus **idempotent**: dezelfde statusovergang voor dezelfde bestelling verstuurt maximaal **één** mail per type (bestelbevestiging, interne melding, mislukt, verlopen, geannuleerd). Leg dat vast in de database (bv. unieke sleutel bestelling + mailtype), niet alleen in het geheugen.
- Een tweede melding met dezelfde status verandert niets en geeft gewoon 200 terug.
- Test: dubbele webhook en dubbele klik op de nepbetaalpagina geven één mail.

## B. Geannuleerd is niet hetzelfde als mislukt
TP-2026-00004 (door de klant geannuleerd) staat nu als "Betaling mislukt" met de mail "Je betaling ... is niet gelukt".
- Eigen status "Geannuleerd" in het beheer (badge) en een eigen mail, bv. onderwerp "Je bestelling TP-... is geannuleerd", tekst in de lijn van: je hebt de betaling stopgezet, er is niets aangerekend, je ontwerp staat nog klaar als je later wil bestellen (link). Toon: vriendelijk, kort, geen schuld bij de klant.
- Mislukt en verlopen houden hun eigen tekst.
- Controleer in de Mollie-documentatie welke statussen bestaan (canceled, expired, failed) en dat de mapping klopt; leg vast in `docs/beslissingen.md`.

## C. Markeringen op de poster
1. **Legende:** "Start (privacyzone ingekort)" wordt gewoon **"Start"** op de poster. De uitleg over de ingekorte start blijft in de editor en op `/je-route-exporteren`, niet op het printbestand.
2. **Overlap:** als markers elkaar (bijna) overlappen (bv. start, snelste en zwaarste km vlak bij elkaar), schuif ze zichtbaar uit elkaar met een kort lijntje naar het echte punt, of zet ze naast elkaar. Elke marker uit de legende moet op de poster zichtbaar zijn. Test met de route van TP-2026-00001 (Marathon Duisburg: markers 1, 2 en 3 bij start/finish) en een route waar ze ver uit elkaar liggen.
3. Geldt voor de voorvertoning en het PDF-printbestand (zelfde render).

## D. Voornaam en achternaam apart
Nu is er één veld "Naam"; `splitName` in `lib/integrations/print/gelato-body.ts` gokt de achternaam als het laatste woord. Dat gaat fout bij bv. "Van den Berg" of "De Smet".
- Bestelformulier (`components/checkout/CheckoutForm.tsx`): twee verplichte velden **Voornaam** en **Achternaam** (labels zo, `autocomplete="given-name"` en `"family-name"`).
- Database: aparte kolommen (nieuwe Drizzle-migratie, volgnummer na `0002`). Bestaande testbestellingen: oude naam laten staan of splitsen met de huidige regel, en dat noteren. **De migratie op Supabase draait Martijn zelf** met `scripts/migrate-remote.ts`; schrijf in je slotbericht exact welk commando en wanneer (na de push, vóór de volgende test op de preview).
- Gelato: `firstName`/`lastName` rechtstreeks uit de velden; `splitName` verdwijnt.
- Mollie (als de betaling straks echte adres- of naamgegevens meestuurt): dezelfde twee velden gebruiken.
- Mails, beheer, PDF-factuur of bevestiging: overal de volledige naam als "Voornaam Achternaam".

## E. Busnummer
- Nieuw optioneel veld **"Bus of toevoeging"** naast het huisnummer (voorbeelden in de placeholder: België "bus 3", Nederland "A" of "2-hoog"). Maximaal 10 tekens.
- Als straat en huisnummer nu in één veld staan: splits in **Straat**, **Huisnummer** (verplicht) en **Bus of toevoeging** (optioneel), met `autocomplete="address-line1"` waar passend. Controleer met de Gelato-documentatie of `addressLine1` en `addressLine2` het juiste veld is. Voorstel: `addressLine1` = "Kerkstraat 12 bus 3" (Belgische schrijfwijze) en in Nederland "Kerkstraat 12A" of "Kerkstraat 12-2"; leg de gekozen schrijfwijze vast in `docs/beslissingen.md` met bron.
- Validatie: huisnummer moet een cijfer bevatten; bus vrij tekst. Foutmeldingen in het Nederlands, bij het veld.
- Zelfde migratie als D.

## Klaar als
- Alle tests groen (unit, browser, layout op 10 breedtes licht en donker voor `/bestellen`), typecheck en lint schoon.
- Nieuwe tests voor A, B, C (overlap) en D/E (formulier, Gelato-body met voornaam, achternaam en bus).
- Slotbericht met: het migratiecommando voor Martijn, welke mailteksten veranderd zijn, en een korte testlijst voor de preview.
- `docs/voortgang.md` en `docs/beslissingen.md` bijgewerkt.

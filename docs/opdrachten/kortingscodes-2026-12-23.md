# Opdracht: kortingscodes met eigen bedrag en keuze lijst (23 december 2026)

## Wat Martijn wil (gekozen op 23 december)
Per kortingscode zelf kiezen in Beheer → Kortingscodes:
1. **Soort korting**: de bestaande "vaste eindprijs" (nu altijd € 1) **of** een **vast bedrag af** (bv. € 5).
   Geen percentages.
2. **Geldt voor**: posters **zonder lijst**, **met lijst** of **allebei**.

Wat blijft zoals nu:
- Elke code is persoonlijk en werkt **één keer** (de huidige regels van `codeStatus()` in `lib/orders/discount.ts`).
- De vorm blijft willekeurig `TAPER-XXXX-XXXX`; geen zelfgekozen codes.
- **Bestaande codes blijven werken zoals nu**: eindprijs € 1, alleen zonder lijst.
- Vervaldatum, label (voornaam), uitschakelen, en de combinatie met een cadeaubon.

## Werk
Nieuwe branch vanaf `main`: `kortingscodes/2026-12-23`.

1. **Database** (migratie)
   - Kolommen op `discount_codes`, bv. `kind` ('eindprijs' | 'bedrag'), `amount_cents` (integer) en `applies_to`
     ('zonder_lijst' | 'met_lijst' | 'beide'). Kies zelf de namen, met een CHECK op de toegelaten waarden.
   - Bestaande rijen krijgen: `kind = 'eindprijs'`, `amount_cents = 100`, `applies_to = 'zonder_lijst'`.
   - **Vraag Martijn toestemming vóór je een migratie uitvoert**, eerst op de preview-database
     (`npm run db:migrate:remote -- --doel=preview`). Productie pas na de merge, opnieuw met zijn toestemming.
2. **Rekenen** (`lib/discount.ts`, puur, zelfde regels in de checkout en op de server)
   - Eindprijs: zoals nu (totaal wordt `amount_cents`).
   - Bedrag af: korting = `amount_cents`, maar nooit meer dan het totaal min **€ 1**, zodat er altijd een betaling bij
     Mollie overblijft. Kijk in de documentatie van Mollie na wat het minimumbedrag is en noteer het in
     `docs/beslissingen.md`; klopt € 1 niet, kies dan het juiste minimum en meld het.
   - De regel "één poster per bestelling" blijft voor beide soorten (melding `aantal`).
   - `productProblem()` volgt `applies_to`. Meldingen voor de klant, bv.:
     "Deze kortingscode geldt alleen voor een poster zonder lijst." / "… alleen voor een poster met lijst."
3. **Beheer → Kortingscodes**
   - Bij aanmaken: soort (eindprijs of bedrag af), bedrag in euro (de standaard: € 1 bij eindprijs, € 5 bij bedrag af),
     en "Geldt voor" (zonder lijst / met lijst / allebei; standaard zonder lijst).
   - Controle in het formulier: bedrag tussen € 1 en € 200, in hele euro's of met centen.
   - In de lijst per code een korte samenvatting, bv. "€ 5 korting · met en zonder lijst" of "Eindprijs € 1 · zonder lijst".
4. **Overal waar de korting verschijnt** (overzicht in de checkout, bevestigingsmail, interne melding, Beheer →
   bestelling, export): het juiste bedrag. Kijk na dat er nergens nog "€ 1" vast in een tekst staat.
5. **Tests** (Vitest): beide soorten, de drie keuzes van `applies_to`, het minimum na korting, bestaande codes
   ongewijzigd, en dat de server opnieuw rekent (een gemanipuleerd bedrag in het verzoek telt niet).
   Playwright: een code van € 5 voor met lijst gebruiken in de checkout op de preview-database.
6. `npm run lint`, `npm run typecheck`, `npm test` en de browsertests groen. Docs bijwerken
   (`docs/beslissingen.md`, `docs/lancering.md` bij de kortingscodes). Commit. Martijn pusht zelf.

## Niet doen
- Geen percentages, geen codes voor meerdere keren, geen zelfgekozen codes (niet gevraagd).
- Niets aan prijzen, cadeaubonnen of de drukker.
- Niets in `.env*` lezen of schrijven.

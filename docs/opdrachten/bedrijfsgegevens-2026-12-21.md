# Opdracht: bedrijfsgegevens invullen (21 december 2026)

Bevestigd door Martijn op 21 december 2026. Vul exact deze waarden in, verzin niets bij.

## 1. `lib/company.ts`

| Veld | Waarde |
|---|---|
| `legalName` | `martijnknoops.be BV` |
| `address` | `Elf-Septemberlaan 54, 3660 Oudsbergen` |
| `companyNumber` | `0671.734.797` |
| `vat` | `BE0671.734.797` |
| `email` | `info@taper.be` |

Twee nieuwe velden toevoegen aan `CompanyInfo` (zelfde stijl, `string | null`):

| Veld | Waarde | Waarom |
|---|---|---|
| `phone` | `0032475916609` | Verplicht bij verkoop online (e-mailadres en telefoonnummer). Schrijf het nummer zoals Martijn het gaf. |
| `court` | `Ondernemingsrechtbank Antwerpen, afdeling Hasselt` | Verplicht voor een vennootschap. Martijn controleert dit nog (checklist). |

## 2. `components/legal/Legal.tsx` (CompanyDetails)

- Naam blijft: `Taper (martijnknoops.be BV)`.
- Na Adres: een regel **Rechtsvorm: BV** is niet nodig, die zit in de naam.
- Na Btw: `Ondernemingsrechtbank: …` en `Telefoon: …` (als `tel:`-link). Bij `null` een `<Todo>` zoals bij de andere velden.
- E-mail blijft via `<ContactEmail />`.

Kijk of `/contact` dezelfde gegevens toont of `CompanyDetails` gebruikt; geen dubbele of tegenstrijdige vermelding.

## 3. Tests

- `tests/unit/paginas.test.ts`: de test "alles nog leeg" vervangen door een test die controleert dat de waarden hierboven ingevuld zijn.
- `tests/e2e/paginas.spec.ts` en `tests/e2e/lancering.spec.ts`: verwachtingen van `[in te vullen]` binnen `bedrijfsgegevens` en
  `contact-mail` aanpassen. Andere `[in te vullen]` op de site (foto, levertermijn, voorwaarden) blijven en mogen blijven getest worden.

## 4. Documentatie

- `docs/lancering.md`: bij "In te vullen door Martijn" de rijen voor bedrijfsgegevens en e-mailadres als ingevuld markeren; bij
  "Soft launch, Vooraf" het vinkje voor de bedrijfsgegevens zetten.

## 5. Afronden

`npm run lint`, de unit-tests en de relevante e2e-tests groen, commit op `fase-12-paginas-ux-testkoppeling`. Martijn pusht zelf.

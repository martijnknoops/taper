# Opdracht: Printumo koppelen, alleen op de preview (22 december 2026)

Vraag van Martijn: Printumo kunnen testen als drukker, zonder iets te veranderen aan de live winkel. Die blijft op Gelato.

- Branch: `printumo/2026-12-22`, vanaf `prijzen/2026-12-22` (daar staan de nieuwe prijzen). Niet samenvoegen met `main`.
- Alleen met een **sandbox-sleutel**. Geen echte bestellingen, geen sleutels in code, logs, tests of commits.
- De container heeft geen sleutel nodig: bouwen en testen met nagebootste antwoorden. Martijn zet de sleutel zelf in Vercel.
- Bron voor alles hieronder: https://printumo.com/api-docs (gelezen op 22 december 2026). Lees die eerst opnieuw als dat lukt.

## 1. Kiezen tussen Gelato en Printumo (`lib/env.ts`, `.env.example`)

- `PRINT_PARTNER`: `gelato` (standaard) of `printumo`. `PRINTUMO_API_KEY`: optioneel.
- **Veiligheid:** is `VERCEL_ENV` gelijk aan `production`, dan wint altijd Gelato, met een waarschuwing. Zo kan een foute
  variabele de live winkel niet omzetten.
- Zonder sleutel van de gekozen drukker: mock, zoals nu.
- Voor Printumo is in deze opdracht alleen `PRINT_MODE=draft` toegelaten. `live` valt terug op `mock`, met een waarschuwing.
- Beheer > Systeem toont welke drukker actief is.

## 2. Printbestand als afbeelding (`lib/print/`)

Printumo aanvaardt JPEG, PNG, TIFF, GIF en WebP. PDF staat er niet bij. Gelato blijft de PDF krijgen.

- Maak een PNG uit **dezelfde SVG** als de preview en de PDF (`renderPosterSvg`), met de lettertypes uit `public/fonts`.
- **Zonder afloop** (`bleedMm = 0`): Printumo snijdt vanuit het midden bij tot de verhouding van het formaat.
- 300 dpi is ons eigen uitgangspunt; Printumo noemt geen dpi. 30 × 40 = 3543 × 4724 px, 50 × 70 = 5906 × 8268 px. Liggend: omgekeerd.
- Maximaal 150 MB. Controleer geheugen en duur in een Vercel-functie bij 50 × 70. `sharp` staat nu bij de
  devDependencies. Kies de eenvoudigste oplossing die de lettertypes juist toont en noteer ze in `docs/beslissingen.md`.
- Vergelijk PNG en PDF van dezelfde poster visueel: letters, lijnen, kleuren, staand en liggend.
- Bewaren in de bestaande privé-opslag. Printumo krijgt een ondertekende link (`storage().signedUrl`), geen openbare map.
  De link moet binnen 30 seconden te downloaden zijn. Controleer ook dat hij werkt als de preview met Vercel-login beschermd is.

## 3. Productcodes

Vaste waarden: `print_type_id` 1 (Fine art paper print), `market_id` 3, `passepartout_id` 1 (No border, verplicht bij papier).

| Keuze bij Taper | Veld | Code |
| --- | --- | --- |
| 30 × 40 | `size_id` | 63 |
| 50 × 70 | `size_id` | 62 |
| Geen lijst | `framing_id` | 2 |
| Zwart | `framing_id` | 6 (Black Wood) |
| Wit | `framing_id` | 18 (White Wood) |
| Naturel hout | `framing_id` | 14 (Oak Nature), **nog te bevestigen door Martijn** |

- Liggend heeft geen eigen code: een afbeelding die breder is dan hoog, wordt liggend gedrukt.
- **Zijdeglans:** Printumo biedt voor dit product alleen mat aan. Martijn heeft nog niet beslist of zijdeglans weg mag. Verberg
  de keuze dus niet. Weiger een zijdeglans-bestelling vóór de aanroep, met de melding "Printumo heeft geen zijdeglans".
  Druk nooit stilletjes mat.

## 4. De koppeling (`lib/integrations/print/printumo.ts`)

Zelfde `PrintProvider` als Gelato; `partner` wordt `'gelato' | 'printumo'`.

- Basis: `https://printumo.com/api/v1`, header `Authorization: Bearer <sleutel>`. Antwoord: `{ success, data }` of
  `{ success: false, error, errors }`.
- **`createDraft`:** `POST /api_image_orders` met `line_items` (`image_url`, `print_type_id`, `size_id`, `framing_id`, `market_id`,
  `passepartout_id`, `quantity`) en `shipping_address` (`email`, `first_name`, `last_name`, `address1`, eventueel `address2`,
  `city`, `postcode`, `country_code`, eventueel `phone_number`). Antwoord 202 met `api_image_order_id`: bewaar dat als `externalId`.
  Bewaar ook `warnings`.
- **Geen concept bij Printumo.** Met een gewone sleutel is elke order echt: hij start als `PENDING_PAYMENT` en wordt vanzelf
  betaald als auto-pay aan staat. Zoek uit of je vooraf kan nagaan dat een sleutel een sandbox-sleutel is. Kan dat niet,
  vraag dan een aparte bevestiging via een variabele (bv. `PRINTUMO_SANDBOX=true`), en meld een fout als het order-id
  niet met `sandbox-` begint.
- **`getStatus`:** `GET /api_image_orders/{id}` (`pending`, `processing`, `completed`, `failed`, met `order_id`), daarna de order zelf
  voor status en `fulfillments[].tracking_url`.
- **`quote`:** er is geen offerte-endpoint. Gebruik `GET /shipping_profiles` voor de verzendkost. Is er geen levertermijn, geef dan
  `null`, zodat de algemene termijn getoond wordt. Verzin geen dagen.
- **`confirmDraft`:** weigeren met een duidelijke melding.
- Nooit automatisch opnieuw proberen. Time-out of 5xx is `uncertain`, zoals bij Gelato.

Statussen vertalen:

| Printumo | Taper |
| --- | --- |
| `PENDING_PAYMENT`, `UNFULFILLED` | `bij_drukker_concept` |
| `PRINTING_SCHEDULED`, `PRINTING_STARTED`, `PRINTED` | `in_productie` |
| `PARTIALLY_FULFILLED`, `IN_TRANSIT` | `verzonden` |
| `DELIVERED` | `geleverd` |
| `PRINTING_SCHEDULING_FAILED`, `PRINTING_ERRORED`, `CANCELLED`, `PRINTING_CANCELLED` | `drukker_onzeker` |

## 5. Bestellingen en beheer (`lib/print/service.ts`)

- `partner` staat nu vast op `'gelato'` in `logCall`: gebruik de echte drukker.
- Een status ophalen gebeurt bij de drukker **van die bestelling** (`print_jobs.partner`), niet bij de drukker die nu actief is.
  Anders gaan lopende Gelato-bestellingen fout na een omschakeling.
- `mapGelatoStatus` en `quoteMethods` worden per drukker gekozen.
- Teksten in het beheer noemen de juiste drukker. De controle van Gelato-codes op Beheer > Drukker blijft voor Gelato.
- Alle regels blijven: niets naar de drukker als de bestelling niet betaald is.

## 6. Webhook

De sandbox stuurt geen webhooks, dus de knop "status ophalen" moet volstaan voor deze test. Bouw de webhook nog niet; noteer
in `docs/lancering.md` wat later nodig is: `X-Printumo-Signature` (HMAC-SHA256 over de ruwe body met de API-sleutel, hex), één
poging zonder herhaling, dus ook regelmatig zelf de status ophalen.

## 7. Niet doen

- Geen wijzigingen aan Production, `main`, prijzen, voorwaarden, privacytekst of de teksten over papier. Wordt Printumo echt de
  drukker, dan moeten privacy (nu Gelato), papier (nu 200 g/m²) en levertijd mee; zet dat als open punt in `docs/lancering.md`.
- Geen migratie als `print_jobs.partner` volstaat (dat veld bestaat al).

## 8. Tests

- Vitest: alle 8 combinaties mat (2 formaten × 4 lijstkeuzes), staand en liggend; zijdeglans geweigerd; Gelato ongewijzigd;
  production negeert `PRINT_PARTNER=printumo`; statussen; time-out is onzeker zonder tweede poging; de sleutel staat nergens in
  `print_jobs` of logs; een oude Gelato-bestelling blijft bij Gelato navragen.
- Playwright: de volledige reeks, ook voor de nieuwe prijzen van `prijzen/2026-12-22` (die draaide nog niet).
- Alles groen, lokaal committen, `docs/voortgang.md` bijwerken. Martijn pusht zelf.

## 9. Voor Martijn, na het pushen

1. Printumo: Stores > API > API Keys, sleutel maken met **Sandbox mode** aangevinkt.
2. Vercel, Environment Variables, alleen **Preview** en liefst alleen voor de branch `printumo/2026-12-22`:
   `PRINT_PARTNER=printumo`, `PRINT_MODE=draft`, `PRINTUMO_API_KEY=<sandbox-sleutel>`. Daarna opnieuw deployen.
3. Testbestelling op de preview (mat, met en zonder lijst), met testbetaling. In het beheer: printbestand nakijken, naar de drukker
   sturen, status ophalen. Het order-id moet met `sandbox-` beginnen.

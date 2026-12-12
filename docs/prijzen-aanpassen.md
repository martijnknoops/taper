# Prijzen aanpassen

**Beslissing (Martijn, 12 december 2026):** prijzen en andere bedragen zijn **niet** aan te passen in het beheer. Ze staan op
één plek, `lib/pricing.ts`, en worden aangepast door een agent (zoals Claude Code) via Git, met tests en met controle
door Martijn. Pas na de push naar `main` en de deploy gelden de nieuwe prijzen.

Deze werkwijze is voor Martijn én voor elke agent die een prijs aanpast.

## Voor Martijn: zo vraag je een prijswijziging

Zeg in gewone taal wat er moet veranderen, bijvoorbeeld: _"Zet de 50 × 70 cm ingelijst op € 129 en de verzending naar
Nederland op € 6,95."_ De agent doet de rest en toont je een tabel met oud en nieuw. Jij kijkt het verschil na en pusht.

## Voor de agent: stappen

1. **Eigen branch.** Maak een branch `prijzen/<datum>` (bv. `prijzen/2027-01-15`) vanaf een bijgewerkte `main`. Werk
   **nooit** rechtstreeks op `main`.
2. **Alleen deze bestanden.** Pas `lib/pricing.ts` aan (bedragen in **eurocent**, gehele getallen: € 49 = `4900`,
   € 6,95 = `695`). Pas daarnaast alleen teksten en tests aan die een prijs letterlijk vermelden (lijst hieronder).
   Nergens anders bedragen toevoegen.
3. **Grenzen.** `tests/pricing-limits.test.ts` bewaakt de grenzen en faalt bij een tikfout (bv. `490` in plaats van `4900`):
   - posterprijzen (los en ingelijst): tussen € 10 en € 500;
   - verzendkosten en cadeauverpakking: tussen € 0 en € 50 (cadeauverpakking mag `null` zijn: nog niet te koop);
   - digitale versie: tussen € 1 en € 50, of `null` (nog niet te koop);
   - meerprijs zijdeglans: tussen € 0 en € 50.

   Ligt een gevraagde prijs buiten die grenzen, stop dan en vraag Martijn eerst. De grenzen pas je alleen aan op
   uitdrukkelijke vraag van Martijn.
4. **Tabel oud/nieuw.** Toon per gewijzigde prijs een tabel:

   | Prijs | Oud | Nieuw |
   | --- | --- | --- |
   | 50 × 70 cm ingelijst | € 119 | € 129 |

5. **Tests.** Draai `npm test` (met de grenzentest) en de bestelstroom-test
   `npx playwright test tests/e2e/bestellen.spec.ts tests/e2e/editor.spec.ts`. Alles moet groen zijn.
6. **Commit** lokaal met een boodschap die begint met `Prijzen:`, bv. `Prijzen: 50 × 70 ingelijst naar € 129`.
   Niet pushen: Martijn bekijkt het verschil (`git diff main`) en pusht of voegt samen.
7. **Pas na de push naar `main` en de deploy** op Vercel gelden de nieuwe prijzen op de site.

## Open prijzen (niet zelf invullen)

Deze blijven `TODO` tot Martijn ze kiest:

- verzending naar Nederland (`PRICES.shipping.NL`, nu voorlopig `0` = inbegrepen);
- cadeauverpakking (`PRICES.giftWrap`, nu `null`);
- digitale versie (`PRICES.digital`, nu `null`).

## Waar prijzen voorkomen

Alle prijzen op de site, in de mails en in de betaling komen uit `lib/pricing.ts`. Deze plaatsen vermelden een prijs
of een prijsafspraak **letterlijk** en moeten bij een wijziging meegenomen worden:

| Plaats | Wat | Wanneer aanpassen |
| --- | --- | --- |
| `lib/pricing.ts` | alle bedragen | altijd |
| `components/editor/Editor.tsx` | "incl. btw, levering in België inbegrepen" | als verzending naar België niet meer gratis is |
| `components/checkout/CheckoutForm.tsx`, `emails/OrderMails.tsx` | "inbegrepen" bij verzending als het bedrag 0 is | volgt automatisch |
| `app/(site)/verzending-en-retour/page.tsx` | "België: inbegrepen in de prijs" + TODO Nederland | bij een verzendprijs (juridische tekst: Martijn beslist) |
| `app/(site)/voorwaarden/page.tsx` | "België is inbegrepen" + TODO Nederland | idem |
| `tests/unit/pricing.test.ts` | verwachte bedragen per combinatie | altijd mee bijwerken |
| `tests/e2e/editor.spec.ts`, `tests/e2e/bestellen.spec.ts` | verwachte prijzen (€ 39, € 89, € 119, € 124, € 89,00) | altijd mee bijwerken |
| `docs/briefing-taper-zone2.md`, `STAPPENPLAN.md` | prijzen in de briefing | niet aanpassen (document van Martijn) |

Zoeken naar andere vermeldingen: `grep -rnE "€ ?[0-9]" app components emails lib tests`.

## Bestaande bestellingen

Een bestelling bewaart haar eigen bedragen (`orders.total_cents`, `order_items.unit_price_cents`, `payments.amount_cents`).
Een prijswijziging verandert dus niets aan bestellingen en betalingen die al bestaan: de Mollie-webhook vergelijkt met
het **opgeslagen** bedrag, en "opnieuw betalen" gebruikt ook het opgeslagen bedrag. Dat bewijst
`tests/unit/prijswijziging.test.ts`.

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
   - meerprijs zijdeglans: tussen € 0 en € 50;
   - Zone 3 (los en ingelijst, `PRICES.zone3`): zelfde grenzen als de posterprijzen (€ 10 tot € 500), of `null`;
   - meerprijs meerdere routes (`PRICES.multiRouteSurcharge`): tussen € 0 en € 50, of `null`.

   `null` betekent: nog niet te koop. De editor toont dan "Prijs volgt" zonder bestelknop, en de server weigert de
   bestelling (`NotForSaleError`).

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
- digitale versie (`PRICES.digital`, nu `null`);
- Zone 3, los en ingelijst, per formaat (`PRICES.zone3.poster` en `PRICES.zone3.framed`, nu `null`). **Zone 3 is
  geparkeerd** (fase 11b, `ZONE3_ENABLED = false` in `lib/features.ts`): deze prijzen zijn pas relevant als Zone 3
  terugkomt. Tot dan blijven ze `null`, en ook met een prijs zou een Zone 3-bestelling geweigerd worden;
- meerprijs voor meerdere routes op één poster (`PRICES.multiRouteSurcharge`, nu `null`).

**Zodra Martijn een Zone 3-prijs of de meerprijs kiest**, moeten ook deze testregels mee, want die controleren nu dat
de prijs nog open is:

- `tests/unit/zone3.test.ts`: `expect(PRICES.zone3.poster['30x40']).toBeNull()` en de verwachting "Prijs volgt"
  (de test wordt dan: de juiste prijs en een geslaagde bestelling);
- `tests/unit/zone3-geparkeerd.test.ts`: "de Zone 3-prijzen blijven null" (alleen zolang Zone 3 geparkeerd is);
- `tests/unit/meerdere-routes.test.ts`: `expect(PRICES.multiRouteSurcharge).toBeNull()`;
- `tests/e2e/zone3-routes.spec.ts`: `expectPriceToFollow(...)` op de plaatsen met Zone 3 of meerdere routes.

Een poster met Zone 3 én meerdere routes kost dan de Zone 3-prijs plus de meerprijs (`priceBreakdown` toont beide regels).

## Waar prijzen voorkomen

Alle prijzen op de site, in de mails en in de betaling komen uit `lib/pricing.ts`. Deze plaatsen vermelden een prijs
of een prijsafspraak **letterlijk** en moeten bij een wijziging meegenomen worden:

| Plaats | Wat | Wanneer aanpassen |
| --- | --- | --- |
| `lib/pricing.ts` | alle bedragen | altijd |
| `components/editor/Editor.tsx` | "incl. btw, levering in België inbegrepen"; "Prijs volgt" bij `null` | als verzending naar België niet meer gratis is |
| `components/site/PriceTable.tsx`, `app/(site)/zone-3/page.tsx` | meerdere routes (en Zone 3, alleen als die aan staat): "prijs volgt" of het bedrag | volgt automatisch |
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

# Opdracht: Printumo, vervolg (22 december 2026)

Pas starten **nadat** `docs/opdrachten/printumo-preview-2026-12-22.md` klaar en gecommit is. Zelfde branch:
`printumo/2026-12-22`. Niet samenvoegen met `main`. Beslist door Martijn op 22 december 2026.

Regels die blijven gelden:
- Productie (`VERCEL_ENV=production`) gebruikt altijd Gelato, ook met `PRINT_PARTNER=printumo` (veiligheid uit de vorige opdracht).
- Alleen sandbox-sleutels om te testen. Geen sleutels in code, logs, tests of commits. Niets bestellen bij een echte drukker.
- Geen em-dashes in teksten op de site. Geen claims verzinnen.

## 1. Zijdeglans overal weg (ook bij Gelato)

Printumo heeft alleen mat papier. Beslist: zijdeglans verdwijnt overal, wie de drukker ook is.
- Editor: de keuze mat/zijdeglans verdwijnt; elke poster is mat.
- Prijzen (`lib/pricing.ts`), validatie van bestellingen en van het verhaal: zijdeglans niet meer toegelaten voor nieuwe bestellingen.
- Teksten: /formaten, FAQ, korte feiten (`shortFactsText`/`shortFactsParagraphs`), gestructureerde gegevens, voorwaarden en
  overal waar "zijdeglans" of "mat of zijdeglans kost hetzelfde" staat.
- Gelato-productcodes voor zijdeglans niet meer gebruiken voor nieuwe orders.
- **Bestaande bestellingen met zijdeglans blijven leesbaar** in het beheer en hun printbestand/status blijft werken.

## 2. Papiertekst

- Met Printumo als drukker: "230 g/m² mat fine-art papier" (bron: printumo.com, "Premium natural matte fine art paper",
  230 gsm in Europa). Met Gelato: blijft "200 g/m²".
- Eén plek in de code bepaalt de papiertekst per drukker; /formaten, FAQ, korte feiten en gestructureerde gegevens gebruiken die.
- Opgelet: de publieke site toont de tekst van de drukker die op die omgeving actief is (productie dus Gelato).

## 3. Lijst naturel hout = Oak Nature

- Bevestigd door Martijn: naturel hout = Printumo `framing_id` 14 (Oak Nature).
- De naam op de site blijft **"naturel hout"**.
- Haal "nog te bevestigen" weg uit de code en uit `docs/opdrachten/printumo-preview-2026-12-22.md` (verwijzing in
  `docs/beslissingen.md` volstaat).

## 4. Privacy en /formaten: naam van de drukker

- `app/(site)/privacy/page.tsx` en `app/(site)/formaten/page.tsx` noemen Gelato. Toon de naam van de **actieve** drukker
  (Gelato of Printumo) uit één plek in de code. Printumo: bedrijf uit Nederland; vermeld alleen wat op printumo.com staat
  (lijsten met plexiglas, gemaakt in Italië) en verzin geen vestigingsadres of certificaten.
- Privacy: in de lijst van verwerkers staat de actieve drukker. Doorgifte buiten de EU: Printumo levert vanuit Nederland;
  meer beweren mag niet (blijft een gele `[in te vullen]` als er iets onbekend is).

## 5. Webhook van Printumo (voor de mail "verzonden")

Bron: https://printumo.com/api-docs (lees opnieuw). Bekend uit de vorige opdracht: header `X-Printumo-Signature` =
HMAC-SHA256 over de **ruwe body**, met de API-sleutel als sleutel, hex. Printumo probeert **één keer**, zonder herhaling.
- Route `app/api/webhooks/printumo/route.ts`: handtekening controleren met constante-tijd-vergelijking, anders 401.
  Daarna de status zelf opnieuw ophalen bij Printumo (de body niet blind vertrouwen), dezelfde statusvertaling als `getStatus`,
  en bij `verzonden` de bestaande mail "verzonden" met de tracking-URL (`fulfillments[].tracking_url`).
- Idempotent: dezelfde melding twee keer verwerken mag geen tweede mail geven.
- Omdat Printumo maar één keer probeert: een dagelijkse taak (Vercel cron, bestaand patroon van `/api/cron/cadeaubonnen`,
  zelfde `CRON_SECRET`) die de status ophaalt van alle Printumo-orders die nog niet `geleverd` of geannuleerd zijn.
  Alleen voor bestellingen met `print_jobs.partner = 'printumo'`.
- Beheer → Systeem toont de webhook-URL voor Printumo (zonder geheimen).
- De sandbox stuurt geen webhooks: test met eigen nagebootste, correct ondertekende verzoeken (Vitest) en de knop
  "status ophalen".

## 6. Bevestigen voor er gedrukt wordt (Printumo kent geen concepten)

Bij Gelato maakt Taper een concept en bevestigt Martijn in het beheer. Printumo heeft geen concepten: een order is meteen echt.
- Bij Printumo stuurt Taper na de betaling **niets** naar de drukker. De bestelling krijgt een status zoals
  "Wacht op bevestiging" (zelfde plek in het beheer als het concept bij Gelato), met het printbestand klaar om na te kijken.
- Pas als Martijn in het beheer op bevestigen klikt, maakt Taper de order bij Printumo aan (`POST /api_image_orders`).
  Dubbel klikken of twee tabbladen mogen geen twee orders geven (idempotentie, slot op de bestelling).
- Annuleren voor bevestigen: er gaat niets naar Printumo.
- `PRINT_MODE=live` voor Printumo mag nu gebouwd worden, maar blijft **op productie onmogelijk** door regel bovenaan. Op de
  preview alleen met een sandbox-sleutel (sleutel die niet met de sandbox-prefix begint of een antwoord zonder `sandbox-`:
  weigeren en melden in het beheer, als de API dat onderscheid toelaat; anders noteren in `docs/lancering.md`).
- Status-tijdlijn en interne melding zoals bij Gelato.

## 7. Levertijd

- Printumo heeft geen offerte zoals Gelato: geen "verwachte levering" per bestelling. Toon dan de algemene termijn
  (`GENERAL_DELIVERY`, uiterlijk 14 dagen). Verzin geen dagen.
- Beheer → Drukker: "Levertijden opvragen" en de controle van Gelato-codes alleen tonen als Gelato actief is; bij Printumo
  een korte uitleg.

## 8. Productcodes nakijken (niet aannemen)

- Controleer met de sandbox-API (lijst van formaten/producten) welke `size_id` bij 30 × 40 en 50 × 70 hoort, en welke
  `framing_id` bij zwart, wit en Oak Nature. De container heeft geen sleutel: schrijf een klein script
  (`scripts/printumo-check.ts`) dat Martijn zelf draait met de sandbox-sleutel uit `.env.local`, alleen-lezen, en dat de
  gevonden codes naast de codes in de code toont. Noteer de uitkomst in `docs/beslissingen.md` zodra Martijn het resultaat geeft.

## 9. Tests en afronden

- Vitest: geen zijdeglans meer (nieuw geweigerd, oud leesbaar); papiertekst per drukker; naam drukker in privacy/formaten;
  webhook (geldige en ongeldige handtekening, idempotent, mail één keer); dagelijkse statuscontrole; bevestigen stuurt pas dan
  een order, dubbel bevestigen geeft één order; productie blijft Gelato.
- Playwright: editor zonder zijdeglans, bestellen op de preview met Printumo tot "Wacht op bevestiging".
- `docs/lancering.md`: sectie "Overstap naar Printumo" met wat er bij een echte overstap nog moet (productiesleutel, webhook
  instellen bij Printumo, prijzen, privacy nakijken door jurist).
- Lint en tests groen, commit. Martijn pusht zelf.

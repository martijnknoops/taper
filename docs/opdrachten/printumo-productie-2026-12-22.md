# Opdracht: Printumo klaarmaken voor productie (22 december 2026)

Pas starten **nadat** `docs/opdrachten/printumo-vervolg-2026-12-22.md` klaar en gecommit is. Zelfde branch:
`printumo/2026-12-22`. Niet zelf samenvoegen met `main`: Martijn merget pas als de test op de preview goed is.
Gevraagd door Martijn op 22 december 2026: alles klaarzetten om live naar Printumo over te stappen, zonder te wachten op de
fysieke testprint. Er wordt in deze opdracht niets besteld en geen sleutel gebruikt.

## 1. Het slot op productie: bewust openzetten, niet per ongeluk

Nu gebruikt productie (`VERCEL_ENV=production`) altijd Gelato, ook met `PRINT_PARTNER=printumo`. Vervang dat door:
- Op productie wordt Printumo alleen gebruikt als **beide** gezet zijn: `PRINT_PARTNER=printumo` **en**
  `PRINTUMO_PRODUCTION=ja` (exact die waarde). Anders blijft Gelato, met een duidelijke waarschuwing in Beheer → Systeem.
- Op productie met Printumo: een sleutel die volgens de API een **sandbox**-sleutel is, of orders met `sandbox-` in het id,
  wordt geweigerd (melding in het beheer). Kan de API dat onderscheid niet maken, noteer dat in `docs/lancering.md`.
- `PRINT_MODE=live` met Printumo betekent: Taper houdt elke bestelling vast tot Martijn in het beheer bevestigt (gebouwd in de
  vervolgopdracht). Er gaat nooit automatisch een order naar Printumo.

- Bestaande variabele `PRINTUMO_SANDBOX=true` (preview): op productie met `PRINTUMO_PRODUCTION=ja` moet `PRINTUMO_SANDBOX`
  leeg zijn of ontbreken; staan beide, weiger Printumo en toon een waarschuwing. Pas `lib/env.ts` (regels rond `sandboxConfirmed`)
  en `.env.example` aan.

## 2. Overgang met lopende Gelato-bestellingen

- Bestellingen die al bij Gelato zitten (concept of echt) blijven bij Gelato: status ophalen, bevestigen en webhook van Gelato
  blijven werken op basis van `print_jobs.partner`.
- Een betaalde bestelling die nog **niet** naar een drukker ging op het moment van de overstap: gaat naar de drukker die actief
  is op het moment van bevestigen. Toon in het beheer duidelijk welke drukker dat wordt.
- De Gelato-webhook (`/api/webhooks/gelato`) blijft actief na de overstap.

## 3. Prijzen en teksten bij de overstap

- De prijzen van `prijzen/2026-12-22` (€39 / €49 / €69 / €99) zitten al op deze branch. Ze gelden voor iedereen zodra er
  gemerged wordt. Voeg in Beheer → Systeem een waarschuwing toe als op productie Gelato actief is én de prijs van de ingelijste
  50 × 70 lager is dan de kost bij Gelato (met de kosten uit de code of een vaste drempel van € 105; leg je keuze uit).
- Papiertekst, naam van de drukker in privacy en /formaten en de levertijd volgen al de actieve drukker (vervolgopdracht).

## 4. `docs/lancering.md`: draaiboek "Overstap naar Printumo"

Schrijf het draaiboek, in volgorde, zonder geheimen:
1. Printumo: productiesleutel (geen sandbox), betaalmethode, factuurgegevens van de BV (martijnknoops.be BV, BE0671.734.797).
2. Printumo: webhook naar `https://www.taper.be/api/webhooks/printumo` (de handtekening gebruikt de API-sleutel; geen apart geheim),
   events voor orderstatus en tracking. Exacte namen uit https://printumo.com/api-docs.
3. Vercel, alleen Production: `PRINT_PARTNER=printumo`, `PRINTUMO_PRODUCTION=ja`, `PRINTUMO_API_KEY` (Secret, productiesleutel),
   `PRINT_MODE=live` blijft.
4. Pull request `printumo/2026-12-22` naar `main` mergen.
5. Beheer → Systeem: drukker Printumo, geen waarschuwingen. Beheer → Drukker: uitleg Printumo.
6. Eerste echte bestelling door Martijn zelf (kortingscode), bevestigen, order-id zonder `sandbox-`, status ophalen, mail
   "verzonden" bij verzending.
7. Terug naar Gelato als het misloopt: `PRINT_PARTNER` weghalen of `PRINTUMO_PRODUCTION` weghalen, opnieuw deployen.
   Bestellingen die al bij Printumo zitten, blijven daar opvolgbaar.

## 5. Tests en afronden

- Vitest: productie zonder `PRINTUMO_PRODUCTION=ja` blijft Gelato; met beide variabelen Printumo; sandbox-sleutel of
  `sandbox-`-order op productie geweigerd; lopende Gelato-bestelling blijft bij Gelato; terugschakelen naar Gelato werkt.
- Lint en tests groen, commit. Martijn pusht zelf. Niet mergen.

# Opdracht: Printumo webhook-URL meesturen per order (23 december 2026)

## Context
Printumo heeft **geen instelling voor webhooks in het dashboard**. Volgens https://printumo.com/api-docs geef je de URL mee
als `webhook_url` in de body van `POST /api_image_orders`. Onze body (`lib/integrations/print/printumo-body.ts`) stuurt dat
veld nu niet mee. Echte orders krijgen dus nooit een webhook, en de mail "verzonden" hangt alleen af van de dagelijkse taak.

Wat de documentatie zegt (samengevat door Claude op 23 december):
- Veld: `webhook_url` in de body van `POST /api_image_orders`.
- Topics in de header `X-Printumo-Topic`: `api_image_order/completed`, `api_image_order/failed`, `api_image_order/shipped`
  (`shipped` komt één keer per pakket).
- Handtekening: `X-Printumo-Signature`, HMAC-SHA256 van de ruwe body met de API-sleutel, lowercase hex.
- Elke webhook wordt één keer verstuurd, zonder nieuwe poging. Sandbox-sleutels sturen geen webhooks.

## Werk
Maak een nieuwe branch vanaf `main`: `printumo-webhook/2026-12-23`. De branch `printumo/2026-12-22` is al gemerged.

1. Stuur `webhook_url` mee in de body van `POST /api_image_orders`, met `webhookUrl('/api/webhooks/printumo')` uit
   `lib/webhooks.ts`.
   - **Alleen voor echte orders**, dus niet als `PRINTUMO_SANDBOX` gezet is. De sandbox stuurt toch geen webhooks, en zo
     belandt het bypass-geheim van Vercel nooit bij Printumo.
   - De dry-run moet dezelfde body tonen als de echte client.
2. Controleer `app/api/webhooks/printumo/route.ts` aan de hand van de topics en velden hierboven. In
   `docs/beslissingen.md` (2026-12-22) staat dat het veld met het ordernummer een aanname is. Blijft het een aanname, laat
   het dan zo: de route haalt de echte status toch zelf op. Noteer wel wat je nagekeken hebt.
3. Tests (Vitest):
   - `webhook_url` staat in de body bij een productiesleutel, en ontbreekt bij de sandbox.
   - De URL bevat nooit `x-vercel-protection-bypass`.
4. Werk de docs bij:
   - `docs/lancering.md`, stap "2. Printumo: webhook": geen instelling in het dashboard; de URL gaat per order mee.
   - Beheer → Systeem: de regel over de webhook van Printumo aanpassen ("wordt per order meegestuurd").
   - Een notitie in `docs/beslissingen.md`.
5. `npm run lint`, `npm run typecheck` en `npm test` moeten groen zijn. Commit. Martijn pusht zelf.

## Niet doen
- Geen andere wijzigingen aan Printumo of Gelato.
- Niets in `.env*` lezen of schrijven.

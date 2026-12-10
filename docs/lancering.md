# Lanceringschecklist (fase 8)

Stand van zaken op 10 december 2026, na fase 1 tot en met 7. Elke stap hieronder vraagt toestemming of handelingen van
Martijn (sleutels, geld, de buitenwereld). Claude Code leest of wijzigt `.env.local` en de Vercel-instellingen niet.

Legende: ✅ klaar · 🟡 voorbereid in de code, wacht op Martijn · ⛔ nog te doen

## 0. Vooraf (Martijn)

| Punt | Status | Toelichting |
|---|---|---|
| Domein `taper.be` (en `taper.eu`) registreren | ⛔ | Kost geld; doe je zelf. |
| Merkcheck BOIP/TMview op "Taper" | ⛔ | Briefing punt 2: vóór je geld uitgeeft aan drukwerk. |
| Juridische teksten laten nakijken | 🟡 | `/voorwaarden`, `/privacy`, `/cookies`, `/verzending-en-retour` zijn concepten met `TODO`'s. Claude is geen jurist. |
| Bedrijfsgegevens invullen | 🟡 | Naam, adres, ondernemingsnummer, btw-status (`components/legal/Legal.tsx`). Btw-status bepaalt ook of "incl. btw" klopt. |
| Open prijsvragen | 🟡 | Verzending Nederland (nu € 0, TODO), cadeauverpakking, digitale versie (`lib/pricing.ts`). |
| Tekst en foto "Over Taper" | 🟡 | Nu voorbeeldtekst. |
| Levertermijn | ⛔ | Na keuze/test van Gelato; staat als TODO in voorwaarden en FAQ. |

## 1. Supabase

| Punt | Status | Toelichting |
|---|---|---|
| Project in regio EU | ⛔ | |
| `DATABASE_URL` (transaction pooler), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | ⛔ | Zelf in `.env.local` en Vercel zetten. |
| Migraties op de echte database | 🟡 | `npm run db:migrate:remote` (vraagt bevestiging). Alleen met toestemming. |
| Privé bucket `printbestanden` | ⛔ | Naam instelbaar via `SUPABASE_STORAGE_BUCKET`. |
| Beheerdersaccount aanmaken in Supabase Auth + `ADMIN_EMAILS` | ⛔ | Magic links werken alleen voor bestaande accounts. Redirect-URL `https://<domein>/beheer/auth/callback` toelaten. |
| `APP_SECRET` (min. 32 willekeurige tekens) | ⛔ | Voor ondertekende links en anonieme tellers. |

## 2. Vercel

| Punt | Status | Toelichting |
|---|---|---|
| Project koppelen aan GitHub, eerste deploy met `SHOP_MODE=test` | ⛔ | `npm run build` slaagt lokaal. |
| Na elke wijziging van een `*_MODE` opnieuw deployen | 🟡 | Statische pagina's (zoals de testbanner) worden bij de build bepaald. |
| `NEXT_PUBLIC_SITE_URL` op het Vercel-domein zetten | ⛔ | Bepaalt links in mails, webhooks en sitemap. |

## 3. Resend

| Punt | Status | Toelichting |
|---|---|---|
| Domein `taper.be` verifiëren (SPF, DKIM) | ⛔ | |
| `RESEND_API_KEY`, `EMAIL_MODE=live`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_NOTIFY_EMAIL` | ⛔ | |
| Testmails naar je eigen adres | 🟡 | Alle mails bestaan en zijn getest in nepmodus (voorbeeld in beheer → Uitgaande mails). |

## 4. Mollie (testmodus)

| Punt | Status | Toelichting |
|---|---|---|
| Testsleutel `test_...` + `PAYMENTS_MODE=test` | ⛔ | Een sleutel die niet bij de modus past, valt terug op nepbetalingen. |
| Webhook publiek bereikbaar: testen op de Vercel-preview | ⛔ | `https://<domein>/api/webhooks/mollie`. |
| Alle testmethoden doorlopen, ook mislukt, verlopen, geannuleerd | 🟡 | Stroom volledig getest met de nep-betaalpagina. |

## 5. Gelato

| Punt | Status | Toelichting |
|---|---|---|
| `GELATO_API_KEY`, `PRINT_MODE=draft` | ⛔ | Met `draft` kunnen alleen conceptorders gemaakt worden. |
| Product-UID's invullen in `lib/integrations/print/products.ts` | ⛔ | Nu allemaal `TODO`; zonder UID verstuurt de koppeling niets. |
| Veldnamen van de API controleren | ⛔ | De API-referentie was vanuit de container niet leesbaar; zie `TODO(fase 8)` in `gelato-body.ts`. |
| Eén conceptorder maken en bekijken in het Gelato-dashboard | ⛔ | Controleer ook of het PDF zonder waarschuwing aanvaard wordt (PDF/X-4, zie beslissingen). |
| Webhook instellen met header `X-Taper-Token` = `GELATO_WEBHOOK_SECRET` | ⛔ | URL `https://<domein>/api/webhooks/gelato`. |
| Eén echte testprint naar jezelf met `PRINT_MODE=live` | ⛔ | Kost geld. Bevestigen gebeurt via de knop in het beheer (dubbele bevestiging). |

## 6. Claude API

| Punt | Status | Toelichting |
|---|---|---|
| `ANTHROPIC_API_KEY`, `AI_MODEL` (voorstel: `claude-opus-5-5`), `AI_MODE=live` | ⛔ | Betaalde API. |
| Verhalen testen | 🟡 | Elk getal wordt gecontroleerd; bij twijfel het sjabloon. Limiet per bezoeker: `AI_MAX_REQUESTS_PER_HOUR`. |

## 7. Domein

| Punt | Status | Toelichting |
|---|---|---|
| `taper.be` aan Vercel koppelen, https | ⛔ | Daarna `NEXT_PUBLIC_SITE_URL` en de webhook-URL's bij Mollie en Gelato aanpassen. |

## 8. Live

| Punt | Status | Toelichting |
|---|---|---|
| Mollie-bedrijfsverificatie afgerond, live sleutel, `PAYMENTS_MODE=live` | ⛔ | |
| `SHOP_MODE=live` | ⛔ | Zet de testbanner uit en laat zoekmachines toe (robots). Werkt alleen als betalingen ook live zijn. |
| `ANALYTICS_MODE=live` (optioneel) | ⛔ | Eigen telling zonder cookies. |
| Eén echte bestelling van begin tot eind | ⛔ | |

## Wat al klaar en getest is (fase 1–7)

- Website, wachtlijst met dubbele opt-in, contactformulier.
- Editor met GPX/FIT in de browser, privacyzone, AI-verhaal met cijfercontrole.
- Bestellen, betalen (nep-Mollie), alle klantmails en interne mails.
- Beheer met login, bestellingen, tijdlijn, acties, exports.
- Vector-printbestand en Gelato-dry-run; niets naar de drukker zonder betaling.
- Juridische concepten, foutpagina's, sitemap, robots, Open Graph-afbeelding, analytics zonder cookies (uit).

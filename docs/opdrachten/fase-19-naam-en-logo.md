# Fase 19: naam overal gesplitst, logo in de mails en op de cadeaubon

**Opdrachtgever:** Martijn (testavond 18 december 2026, chat met Claude)
**Branch:** verder op `fase-12-paginas-ux-testkoppeling` (niet naar `main`).
**Regels:** geen sleutels in code, `lib/pricing.ts` niet aanpassen. Commit op de branch; Martijn pusht zelf. Elke nieuwe tabel krijgt RLS in dezelfde migratie. Vraag Martijn eerst toestemming voor elke migratie op Supabase.

## A. Naam altijd gesplitst in voornaam en familienaam
Beslissing van Martijn: elk veld waarin een persoon zijn naam invult, wordt "Voornaam" en "Familienaam", zoals bij het leveradres (fase 14).
- **Cadeaubon** (`components/gift-card/GiftCardForm.tsx` en wat erachter zit): "Je naam" en "Naam van de ontvanger" worden telkens voornaam en familienaam. Gebruik in de PDF en de mails waar het natuurlijk klinkt alleen de voornaam (bv. "Voor Lotte"), elders `fullName()` uit `lib/orders/address.ts`.
- **Contactformulier** (`components/site/ContactForm.tsx`, `lib/contact/service.ts`): "Je naam" wordt voornaam en familienaam. Toon beide in Beheer en in de mail naar info@taper.be.
- Zoek zelf of er nog andere plaatsen zijn waar een persoon één naamveld invult (ook in Beheer en mails) en splits die ook.
- **Niet splitsen** (bevestigd door Martijn op 18 december):
  - "Naam van de sporter" in de editor: dat is tekst die op de poster gedrukt wordt (bv. "Lotte" of "Lotte & Tom"), geen persoonsgegeven voor de bestelling.
  - "Naam van de tester" bij de kortingscodes: een intern label in Beheer.
- Databasewijziging: aparte migratie met RLS waar nodig. Bestaande rijen: zet de oude naam in "voornaam" (of splits op de eerste spatie, kies wat het minst fout gaat en noteer het in `docs/beslissingen.md`). **Vraag Martijn toestemming** voor je de migratie op Supabase draait.

## B. Logo in de mails is niet zichtbaar
Martijn zag in de mails (onder meer "Je bestelling is geannuleerd") geen logo in de gele kop.
- Waarschijnlijke oorzaak (niet zeker): `emails/Layout.tsx` laadt `${siteUrl}/logo/taper-icoon-geel-180.png`. Op de preview is `siteUrl` het preview-adres achter de Deployment Protection van Vercel, dus een mailprogramma krijgt een inlogpagina in plaats van het beeld. Zoek de echte oorzaak eerst uit en noteer ze.
- Oplossing: laad beelden in mails altijd van een publiek adres (bv. een instelbare `EMAIL_ASSET_URL` met standaard `https://www.taper.be`; `public/logo/` staat al op `main`). Toon het **volledige logo** (icoon en woordmerk zoals op de site) als PNG met een `alt`-tekst "Taper", niet het icoon met een getypte "TAPER" ernaast. Geen SVG in mails: veel mailprogramma's tonen die niet. Maak de PNG met voldoende resolutie voor scherpe weergave (2x).
- Controleer dat de knoppen (CTA's) in de mails naar het juiste adres wijzen: op de preview naar de preview, in productie naar www.taper.be.

## B2. Nederlandse toevoeging (geen wijziging)
"Kerkstraat 12-3A" bij toevoeging "3A" is juist (testpunt 25, bevestigd door Martijn). Niet aanpassen.

## C. Logo op de cadeaubon-PDF klopt niet
Op de PDF ziet het woordmerk "TAPER" er anders uit dan op de site: letters (zoals P en E) worden verkeerd getekend. `lib/gift-cards/pdf.ts` tekent `public/logo/taper-logo-op-geel-transparant.svg` met `svg-to-pdfkit`.
- Zet een PDF om naar PNG en vergelijk met het logo op de site. Zoek de oorzaak (bv. iets in de paden dat `svg-to-pdfkit` niet goed tekent).
- Los het op zodat het logo exact hetzelfde is als op de site: liefst de vectorversie gerepareerd, anders een scherpe PNG (minstens 300 dpi op het formaat waarop het gedrukt wordt).
- Kijk ook na of hetzelfde logo elders in PDF's voorkomt (printbestanden, bedankkaartje) en of het daar wel juist is.

## D. Tests en slot
- Unit- en browsertests voor de gesplitste naamvelden (cadeaubon, contact), een test dat de mail-layout een absolute, publieke logo-URL gebruikt, en een visuele controle (PNG) van de cadeaubon-PDF in `docs/review/fase-19/`.
- Werk `docs/voortgang.md` en `docs/beslissingen.md` bij.
- Slotbericht aan Martijn: wat er veranderd is, welke migratie op Supabase moet draaien (met toestemming) en wat hij op de preview en op zijn gsm kan nakijken.

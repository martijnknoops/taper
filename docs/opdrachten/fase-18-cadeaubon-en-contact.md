# Fase 18: cadeaubon kopen en gebruiken, contactformulier voor iedereen

**Opdrachtgever:** Martijn (chat met Claude, 17 december 2026)
**Branch:** verder op `fase-12-paginas-ux-testkoppeling` (niet naar `main`).
**Regels:** geen sleutels in code, `lib/pricing.ts` niet aanpassen, geen verzonnen claims of beloftes. Commit op de branch; Martijn pusht zelf. Elke nieuwe tabel krijgt RLS in dezelfde migratie (`CLAUDE.md`). Vraag Martijn eerst toestemming voor elke migratie op Supabase.
**Wanneer actief:** alleen in winkelmodus (soft launch). In de etalage verandert er niets zichtbaars.

## A. Cadeaubon (beslissingen van Martijn)
1. **Bedrag:** vrij te kiezen door de koper, tussen een minimum en een maximum. Maak minimum en maximum instelbaar in Beheer → Instellingen. **Vraag Martijn welke waarden** voor je ze invult; vul niets zelf in.
2. **Levering:** digitaal. Een PDF in Taper-stijl met bedrag, code, vervaldatum, de persoonlijke boodschap en hoe je de bon gebruikt.
3. **Gebruik:** als code in hetzelfde veld als de kortingscode. Is de bestelling goedkoper dan het saldo, dan blijft het restbedrag op de bon. Is ze duurder, dan betaalt de klant het verschil via Mollie.
4. **Geldigheid:** 1 jaar vanaf de aankoop (keuze van Martijn). Maak de termijn **instelbaar in Beheer** (in maanden) en zet in `docs/lancering.md` een TODO: "Juridisch nakijken: volgens Unizo moet een cadeaubon in België minstens 2 jaar geldig zijn (bron: https://www.unizo.be/advies/als-klanten-goederen-uit-uw-webshop-terugsturen-mag-u-hen-dan-met-waardebons-terugbetalen). Nederland: wet die 2 jaar voorschrijft (Staatsblad 2021, 506); inwerkingtreding nagaan." Toon de vervaldatum altijd duidelijk op de bon, op de pagina en in de mails.
5. **Btw:** niet bouwen. Zet de vraag op de lijst voor de boekhouder (zie D).

### Kopen (`/cadeau`)
- Vervang "De cadeaubon komt er binnenkort" door een bestelformulier: bedrag, naam en e-mail van de koper, naam van de ontvanger, persoonlijke boodschap (optioneel, max. lengte zoals de boodschap op de poster), en **naar wie**: naar de koper zelf, of rechtstreeks naar de ontvanger (e-mailadres ontvanger) **op een gekozen datum** (vandaag of later, maximaal enkele maanden vooruit; stel een redelijke grens voor en noteer ze in `docs/beslissingen.md`).
- Betalen via de bestaande Mollie-koppeling (`PAYMENTS_MODE` mock, test of live). Een cadeaubon kan niet met een kortingscode of een andere cadeaubon betaald worden.
- Na betaling (webhook "paid"): unieke code aanmaken (zelfde leesbaar formaat als de kortingscodes, met een herkenbaar voorvoegsel, bv. `TAPER-BON-…`), PDF maken, mail met PDF naar de koper. Kiest de koper "naar de ontvanger", dan krijgt de ontvanger de mail op de gekozen dag en krijgt de koper een bevestiging dat dat gepland is. Mislukt de betaling: geen code.
- Geplande mails: gebruik een dagelijkse taak (Vercel Cron). **Controleer in de Vercel-documentatie** wat het Hobby-plan toelaat (frequentie) en noteer het met link in `docs/beslissingen.md`. Verstuurd "op de gekozen dag", niet op een vast uur beloven.
- Eén mail per type, net als bij bestellingen (idempotent).
- Pas ook de veelgestelde vraag in `content/vragen.ts` en de tekst op `/cadeau` aan (geen "binnenkort" meer). Geen beloftes die niet gebouwd zijn.

### Gebruiken
- Zelfde veld "Kortingscode" bij het afrekenen (hernoem het label naar iets als "Kortingscode of cadeaubon"). Eén code per bestelling: kortingscode en cadeaubon worden niet gecombineerd (aanname van Claude; meld het Martijn in je slotbericht).
- Saldo bijhouden met een logboek van bewegingen (aankoop, gebruik, vrijgave, handmatige correctie), niet alleen een saldoveld.
- Zelfde aanpak als fase 16: het gebruikte bedrag wordt **gereserveerd** bij het starten van de betaling en **vrijgegeven** bij mislukt, verlopen of geannuleerd. Twee gelijktijdige bestellingen met dezelfde bon mogen samen nooit meer dan het saldo gebruiken; schrijf daar een test voor.
- **Dekt de bon de hele bestelling**, dan is er geen Mollie-betaling: de bestelling gaat meteen naar "Betaald" (met een aparte gebeurtenis in de geschiedenis) en volgt de gewone flow (Gelato-concept, mails).
- Weergave: in afrekenstap, betaalpagina, mails en Beheer zie je het bedrag van de bon als aparte regel en het resterende saldo.
- Foutmeldingen: onbekend, verlopen, saldo op, uitgeschakeld. Raden beperken met de bestaande rate-limit (`lib/security/rate-limit.ts`).

### Beheer
- Overzicht van cadeaubonnen: code, bedrag, saldo, koper, ontvanger, gekochte datum, vervaldatum, status, logboek.
- Knoppen: mail opnieuw versturen, bon uitschakelen (bv. na terugbetaling), handmatige saldocorrectie met verplichte reden.

### Database
- Nieuwe tabellen voor bonnen en hun bewegingen, met RLS. Aparte migratie; **vraag Martijn toestemming** voor je ze op Supabase draait.

## B. Contactformulier voor iedereen (beslissingen van Martijn)
1. **Voor iedereen.** Velden: naam, e-mail, **onderwerp** (Vraag over een bestelling, Cadeaubon, Samenwerking (wedstrijd of club), Iets anders), bestelnummer (optioneel), wedstrijd of club (optioneel, alleen getoond bij "Samenwerking"), bericht (verplicht).
2. **Mail naar info@taper.be** via `ADMIN_NOTIFY_EMAIL` (Martijn zet de waarde in Vercel), met **Reply-To het adres van de afzender**, zodat Martijn gewoon kan antwoorden. Onderwerp van de mail: "[onderwerp]: [naam]".
3. **Bevestigingsmail naar de afzender** met een kopie van het bericht en de melding dat Taper zo snel mogelijk antwoordt (geen termijn beloven).
4. **Spam:** onzichtbaar honeypot-veld en de bestaande rate-limit per IP-adres.
5. Bestaande aanvragen in Beheer blijven werken; toon het onderwerp en bestelnummer in Beheer.
6. Zet in `docs/lancering.md` een TODO voor het privacybeleid: contactaanvragen worden bewaard in de database; bewaartermijn bepalen.

## C. Resend instellen (stappen voor Martijn in `docs/lancering.md`)
Martijn heeft nog geen Resend-account. Schrijf in `docs/lancering.md` de stappen, zonder sleutels:
- account aanmaken, domein `taper.be` toevoegen en de DNS-records (SPF, DKIM, eventueel DMARC) bij de domeinbeheerder zetten; wachten op "Verified";
- API-sleutel aanmaken en als Secret in Vercel zetten (`RESEND_API_KEY`), plus `EMAIL_MODE=live`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `ADMIN_NOTIFY_EMAIL=info@taper.be`;
- testen: contactformulier, bestelmail, cadeaubonmail, en in de mailbox nakijken of de mail niet in spam belandt.
Controleer de Resend-documentatie voor de juiste namen van de records en zet de link erbij.

## D. Vragen voor de boekhouder (`docs/lancering.md`)
Voeg toe of vul aan in een sectie "Vragen voor de boekhouder":
- Btw op cadeaubonnen: bij verkoop of bij gebruik (type voucher), ook voor gebruik door klanten in Nederland.
- Bestellingen van €1 met een kortingscode: hoe boeken.
- Facturen voor particulieren: verplicht of volstaat een bestelbevestiging.
- Btw op bestellingen naar Nederland nu Gelato daar lokaal drukt.

## E. Tests en slot
- Unittests: aankoop, gebruik deels en volledig, restbedrag, vervaldatum, gelijktijdig gebruik, vrijgave na mislukte betaling, bestelling volledig met bon (geen Mollie), geplande verzending.
- Browsertests: cadeaubon kopen met nep-betaling, mail met PDF in "Uitgaande mails", bon gebruiken bij een bestelling; contactformulier met elk onderwerp, honeypot weigert.
- Werk `docs/voortgang.md` en `docs/beslissingen.md` bij.
- Slotbericht aan Martijn: wat er gebouwd is, welke migratie op Supabase moet draaien (met toestemming), de vraag over minimum en maximum van het bedrag, de aanname "één code per bestelling", en de testlijst voor de preview.

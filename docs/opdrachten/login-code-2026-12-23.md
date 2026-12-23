# Opdracht: inloggen op het beheer met een code van 6 cijfers (23 december 2026)

Werk op `printumo/2026-12-22` (wordt later naar `main` gemerged). Gevraagd door Martijn op 23 december 2026.

## Probleem

De inloglink van Supabase geeft `error=access_denied&error_code=otp_expired` ("Email link is invalid or has expired"), ook
bij een verse mail. De mail naar admin@taper.be loopt via de mailbeveiliging van Easyhost (mailprotect) en een doorsturing.
Vermoedelijk opent een scanner de link eerst en gebruikt zo de eenmalige link op. Bron voor de werking:
https://supabase.com/docs/guides/auth/auth-email-passwordless (lees opnieuw; volg wat daar staat).

## Oplossing

1. Na "Stuur me een inlogcode" (knoptekst aanpassen) toont `/beheer/login` een tweede stap: veld voor de **code van 6 cijfers**
   uit de mail, met `verifyOtp({ email, token, type: 'email' })` (exacte API volgens de Supabase-documentatie van de gebruikte
   versie). Daarna dezelfde controle als nu: alleen adressen uit `ADMIN_EMAILS` krijgen toegang.
2. De bestaande link (`/beheer/auth/callback`) mag blijven werken als terugval, maar de code is de hoofdweg.
3. Duidelijke Nederlandse foutmeldingen: verkeerde code, verlopen code (nieuwe aanvragen), te veel pogingen.
4. Geen code in logs, URL's of de database van Taper.
5. Tests (Vitest en Playwright met de mock-auth): code-stap, juiste en foute code, adres buiten `ADMIN_EMAILS` geweigerd.
6. `docs/lancering.md`: stap voor Martijn per Supabase-project (preview `uhbtofbqatmypgzkkxkn` en productie
   `ztkxrwwjrawdrmxadbhv`): Authentication → Email Templates → **Magic Link**: `{{ .Token }}` in de mail zetten (bv.
   "Je inlogcode voor het beheer van Taper: {{ .Token }}"), en de link `{{ .ConfirmationURL }}` weglaten zodat een scanner niets
   kan opgebruiken. Geef de volledige voorgestelde tekst van de mail (Nederlands, zonder em-dashes).
7. Lint en tests groen, commit. Martijn pusht zelf.

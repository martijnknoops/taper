# Opdracht: aparte ontvanger voor het contactformulier (21 december 2026)

Beslist door Martijn op 21 december 2026:
- `admin@taper.be` = beheer: inloggen en interne meldingen (nieuwe bestelling, fout bij de drukker).
- `info@taper.be` = communicatie met klanten: het contactformulier en antwoorden op mails (`EMAIL_REPLY_TO` staat al op info@).

Werk op `fase-12-paginas-ux-testkoppeling`. Geen secrets in code.

## 1. Nieuwe variabele `CONTACT_EMAIL` (`lib/env.ts`, `.env.example`)

- `CONTACT_EMAIL: z.preprocess(emptyToUndefined, z.email().optional())`, zelfde stijl als `ADMIN_NOTIFY_EMAIL`.
- `.env.example`: `CONTACT_EMAIL=   # ontvanger van het contactformulier (bv. info@taper.be); leeg = ADMIN_NOTIFY_EMAIL`.

## 2. Contactformulier (`lib/contact/service.ts`)

- Ontvanger van de interne mail `contact_intern`: `env().CONTACT_EMAIL ?? env().ADMIN_NOTIFY_EMAIL`.
- Beide leeg: zelfde waarschuwing als nu (aanvraag staat wel in het beheer), met beide namen in de tekst.
- Reply-To blijft het adres van de afzender. De bevestiging aan de afzender blijft zoals ze is.
- Interne meldingen over bestellingen (`lib/orders/notifications.ts`) blijven op `ADMIN_NOTIFY_EMAIL`.

## 3. Beheer → Systeem

Toon bij de mails welke ontvangers ingesteld zijn: "Interne meldingen: …" en "Contactformulier: …" (adres tonen is oké,
het zijn geen geheimen), met "terugval op interne meldingen" als `CONTACT_EMAIL` leeg is.

## 4. Documentatie

- `docs/lancering.md`: overal waar `ADMIN_NOTIFY_EMAIL=info@taper.be` staat, wordt het `ADMIN_NOTIFY_EMAIL=admin@taper.be` en
  `CONTACT_EMAIL=info@taper.be`, voor Preview en Production, type Config.
- Tabel met variabelen voor Preview en Production aanvullen.

## 5. Tests

Unit-tests: contact met `CONTACT_EMAIL` gezet, zonder (terugval), en zonder beide. Lint en tests groen, commit. Martijn pusht zelf.

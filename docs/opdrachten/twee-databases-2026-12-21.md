# Opdracht: twee databases, preview en productie (21 december 2026)

Beslist door Martijn op 21 december 2026: preview en productie krijgen elk een eigen Supabase-project.
- **Preview** = het bestaande project (alle testdata, migraties 0000 tot 0008 al uitgevoerd).
- **Productie** = een nieuw, leeg project in EU (Ierland), dat Martijn zelf aanmaakt.

Niets aan de bestaande database wijzigen. Geen migratie uitvoeren: dat doet Martijn zelf, met dit script.

## 1. Migratiescript met een doel (`scripts/migrate-remote.ts`, `db/remote.ts`)

- Verplicht argument: `npm run db:migrate:remote -- --doel=preview` of `--doel=productie`. Zonder geldig doel: stoppen met uitleg.
- `.env.local` krijgt twee variabelen (Claude Code leest dat bestand niet; Martijn vult ze in):
  `DATABASE_MIGRATION_URL_PREVIEW` en `DATABASE_MIGRATION_URL_PRODUCTIE` (beide poort 5432, session pooler of direct).
  Het bestaande `DATABASE_MIGRATION_URL` blijft werken als terugval voor `--doel=preview` (achterwaarts compatibel), nooit voor productie.
- Toon vóór de vraag: het doel in hoofdletters, de host (nooit het wachtwoord) en welke migraties nog niet uitgevoerd zijn.
- Bij `--doel=productie`: laat Martijn `productie` typen in plaats van `ja`.
- Weigering van de transaction pooler (6543) blijft.
- Zelfde doel-argument voor `scripts/check-db-access.ts` (alleen-lezen controle van RLS en rechten).
- Unit-tests voor de keuze van de URL (preview, productie, terugval, ontbrekende variabele, pooler 6543).

## 2. CLAUDE.md

Verwijder de regel "Migraties mogen alleen toevoegen (tabel, kolom, index). Nooit kolommen of tabellen verwijderen of hernoemen
zolang `main` de oude code draait: een migratie geldt meteen voor preview én productie." (toegevoegd door de opdracht
paginas-invullen, nog vóór de keuze voor twee databases). Zet in de plaats:
"Er zijn twee databases: preview en productie. Een nieuwe migratie gaat eerst naar preview (`--doel=preview`), wordt daar getest,
en gaat pas naar productie (`--doel=productie`) vlak vóór of na de merge naar `main`, altijd met toestemming van Martijn.
Migraties zijn bij voorkeur alleen toevoegend; een migratie die iets verwijdert of hernoemt, kondig je vooraf aan met de volgorde
(eerst code, dan migratie, of omgekeerd)."

## 3. `docs/lancering.md`

Nieuwe sectie "Productiedatabase (eenmalig)" met de stappen, zonder geheimen:
1. Supabase: nieuw project, regio EU (Ierland). Databasewachtwoord in een wachtwoordmanager.
2. Storage: privé bucket `printbestanden`.
3. Authentication → Users: beheerdersaccount (zelfde e-mailadres als in `ADMIN_EMAILS`).
4. Authentication → URL Configuration: Site URL `https://www.taper.be` en redirect `https://www.taper.be/beheer/auth/callback`.
5. `.env.local`: `DATABASE_MIGRATION_URL_PRODUCTIE`. Dan `npm run db:migrate:remote -- --doel=productie` (alle migraties).
6. Controle: `npx tsx scripts/check-db-access.ts --doel=productie`.
7. Vercel, alleen **Production**: `DATABASE_URL` (transaction pooler 6543, Secret), `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (Secret), `SUPABASE_STORAGE_BUCKET=printbestanden`.
   Controleer dat de bestaande Supabase-variabelen alleen voor **Preview** gelden.
8. Na de merge: Beheer → Instellingen op productie opnieuw invullen (cadeaubon minimum, maximum, geldigheid, ...): instellingen
   staan in de database en gaan niet mee.
Pas ook de bestaande tekst aan waar staat dat er één Supabase-project is.

## 4. Controle in Beheer → Systeem

Toon bij Database ook de host (zonder wachtwoord) of een herkenbaar deel van de project-ref, zodat Martijn op de preview en op
productie ziet welke database gebruikt wordt.

## 5. Afronden

Lint en tests groen, commit op `fase-12-paginas-ux-testkoppeling`. Martijn pusht zelf. Voer zelf geen migratie uit.

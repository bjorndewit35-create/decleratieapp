# Declaratie-app

Web-app (PWA) voor onkostendeclaraties, te gebruiken op iPhone, Android en computer.

- **Medewerkers** declareren kilometers (kortste route wordt berekend), maaltijden, intermediaire kosten en parkeerkosten (privéauto / auto van de zaak), met foto van de bon en optioneel een projectnummer.
- **Financial controller** keurt goed of af. Goedgekeurd = mee in de loonadministratie van de lopende maand. Maandoverzicht per medewerker per soort, met export naar CSV (Loket), Excel en PDF.
- **Accountmanagers** zien projectkosten na akkoord van de FC, kiezen doorbelasten ja/nee en krijgen per project een overzicht voor de factuur (Excel/PDF), waarna ze de kosten als gefactureerd markeren.

## Workflow

```
concept → ingediend → afgekeurd (reden, medewerker past aan en dient opnieuw in)
                    → goedgekeurd door FC  ──► loonadministratie (maand van goedkeuring)
                         └─ met project: accountmanager
                               → akkoord + doorbelasten ja/nee → gefactureerd
                               → afgekeurd (= niet doorbelasten; uitbetaling blijft)
```

Statussen kunnen alleen via databasefuncties veranderen; elke stap komt in een auditlog.

## Uitproberen (demo-modus)

Zonder Supabase-gegevens draait de app in demo-modus: alle gegevens staan in je browser en je kiest bij het inloggen een rol.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173 en kies Emma (medewerker), Arie (accountmanager) of Fien (financial controller).

### Demo als Claude-artifact

```bash
npm run build:artifact
```

Maakt `dist-artifact/declaraties-demo.html`: één bestand met de complete demo, zonder service worker, met navigatie in het geheugen en zonder printknoppen (printen kan niet in een artifact). Downloads van CSV/Excel lopen daar via de downloads-functie van de Claude-viewer.

## In gebruik nemen

1. **Supabase-project** aanmaken op supabase.com, regio *Central EU (Frankfurt)*.
2. **Database**: voer de bestanden in `supabase/migrations/` op volgorde uit (SQL-editor of `supabase db push`).
   De eerste gebruiker die zich aanmeldt wordt automatisch financial controller.
3. **Inloggen instellen** (Authentication → Providers / URL Configuration):
   - zet *Allow new users to sign up* **uit** (alleen uitnodigen);
   - *Site URL* en *Redirect URLs*: het adres waar de app draait, plus `/wachtwoord`.
4. **Google Maps**: maak in Google Cloud een API-sleutel met *Places API (New)* en *Routes API*, en zet die als secret:
   ```bash
   supabase secrets set GOOGLE_MAPS_API_KEY=...
   ```
5. **Edge Functions** deployen:
   ```bash
   supabase functions deploy maps
   ```
   ```bash
   supabase functions deploy invite-user
   ```
6. **Frontend**: kopieer `.env.example` naar `.env`, vul `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` in en host de map `dist/` na `npm run build` op bijv. Vercel of Netlify (rewrites voor de app staan al in `vercel.json` / `public/_redirects`).
7. Jezelf als eerste gebruiker aanmaken: Supabase → Authentication → *Invite user* met je eigen e-mailadres. Daarna nodig je collega's uit via **Beheer → Gebruikers**.
8. In **Beheer → Instellingen**: kilometertarief, kantooradres (met één tik in te vullen als start- of eindadres), Loket-looncomponent per soort en eventuele maximumbedragen. In **Beheer → Projecten**: importeer je projectlijst (Excel/CSV met Projectnummer, Projectnaam, Klant, Accountmanager).

Op de telefoon: open de app in Safari (iPhone) of Chrome (Android) en kies *Zet op beginscherm*.

## Bonnetjes

Foto's worden op het toestel verkleind (max. 1600 px) en opgeslagen in een afgeschermde Supabase Storage-bucket. Alleen de indiener, de financial controller en de betrokken accountmanager kunnen ze via tijdelijke links bekijken. Na indienen kunnen bonnen niet meer worden verwijderd (fiscale bewaarplicht 7 jaar).

## Tests

```bash
npm test
```
Bedrijfsregels: kilometerbedrag, controles bij indienen, loonoverzicht, Loket-regels, projectimport.

```bash
npm run test:db
```
Migratie, Row Level Security en workflow tegen een tijdelijke lokale PostgreSQL (vereist `psql`/`createdb`).

```bash
npm run test:e2e
```
De hele workflow in demo-modus op iPhone-formaat (vereist een draaiende `npx vite preview --port 4173`).

## Structuur

| Pad | Inhoud |
|---|---|
| `src/pages/` | Schermen per rol |
| `src/lib/rules.ts` | Bedrijfsregels (gedeeld door demo en UI; gelijk aan de databasecontroles) |
| `src/lib/exports.ts` | Excel/CSV-export en projectimport |
| `src/api/` | Supabase-koppeling en demo-modus achter één interface |
| `supabase/migrations/` | Tabellen, RLS, workflowfuncties, opslag bonnetjes |
| `supabase/functions/` | `maps` (adressen + kortste route), `invite-user` |

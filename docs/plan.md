# Plan: Declaratie-app (onkosten declareren, goedkeuren, doorbelasten, loonexport)

## Context
Medewerkers moeten onkosten kunnen declareren vanaf hun telefoon (iPhone én Android), vergelijkbaar met de onkostendeclaratiemodule van Mijn Loket. De financial controller (FC) keurt declaraties goed/af voor uitbetaling via de loonadministratie. Kosten die op een project zijn gemaakt gaan na FC-akkoord naar de accountmanager (AM) van dat project, die bepaalt of ze worden doorbelast aan de eindklant en bij facturatie snel een overzicht per project wil. De FC wil elke maand een overzicht per medewerker en per declaratiesoort voor de verwerking in Loket.

De repository is leeg; dit is een nieuwbouw.

## Gemaakte keuzes
| Onderwerp | Keuze |
|---|---|
| Techniek | Web-app (PWA): via browser, te installeren op beginscherm, geen App Store |
| Stack | React + TypeScript + Vite + Tailwind, `vite-plugin-pwa`; Supabase (EU-regio Frankfurt) voor login, Postgres-database met Row Level Security, opslag van bonnetjes en Edge Functions |
| Inloggen | E-mail + wachtwoord of magic link; FC nodigt medewerkers uit (geen open registratie) |
| Workflow | Medewerker dient in → FC keurt goed/af (goedgekeurd = mee in loonrun) → bij projectkosten: AM keurt goed/af en kiest doorbelasten ja/nee |
| Kilometers | Google Maps: adres-suggesties (Places Autocomplete) + Routes API, kortste afstand van de alternatieven; tarief €0,23/km instelbaar; optie retour |
| Projecten | Import via CSV/Excel (projectnummer, naam, klant, e-mail AM) |
| Maaltijd | Werkelijke kosten + bon verplicht (optioneel maximum per maaltijd instelbaar) |
| Export | Excel/CSV per medewerker per soort, PDF-rapport, en overzicht in de app |

## Rollen
- **Medewerker**: declaraties aanmaken, indienen, status volgen, afgekeurde declaratie aanpassen en opnieuw indienen.
- **Accountmanager**: is ook medewerker; ziet daarnaast projectkosten van zijn/haar projecten na FC-akkoord, keurt goed/af, kiest doorbelasten ja/nee, maakt factuuroverzicht.
- **Financial controller (beheerder)**: alles zien, goed/afkeuren, gebruikers en rollen beheren, projecten importeren, tarieven en looncomponenten instellen, maandexport.

Een gebruiker kan meerdere rollen hebben.

## Declaratiesoorten
| Soort | Velden | Bon |
|---|---|---|
| Kilometers | datum, startadres, eindadres, (tussenstops optioneel), retour ja/nee, berekende km, tarief (vastgelegd op moment van indienen), bedrag, omschrijving/doel rit. Handmatig km aanpassen mag alleen met reden (zichtbaar voor FC) | nee |
| Maaltijdvergoeding | datum, bedrag, omschrijving | verplicht |
| Intermediaire kosten | datum, bedrag, omschrijving, leverancier | verplicht |
| Parkeerkosten privéauto | datum, bedrag, locatie | verplicht |
| Parkeerkosten auto van de zaak | datum, bedrag, locatie, kenteken (optioneel) | verplicht |

Voor elke declaratie: optioneel **projectnummer** (zoeken in geïmporteerde lijst). Bij kiezen van een project wordt de AM automatisch ingevuld; de medewerker kan een andere AM kiezen. Soorten, of een bon verplicht is, en het Loket-looncomponent per soort zijn door de FC instelbaar.

**Bonnetjes**: foto maken met de camera of uit de galerij (`<input type="file" accept="image/*,application/pdf" capture="environment">`), op het toestel verkleind tot ca. 1600px, opgeslagen in een afgeschermde Supabase Storage-bucket. Alleen te bekijken via tijdelijke links door de indiener, FC en betrokken AM. Na indienen niet meer te verwijderen; bewaartermijn 7 jaar (fiscale bewaarplicht).

## Statussen
```
concept → ingediend → afgekeurd_fc (met reden, terug naar medewerker)
                    → goedgekeurd_fc (→ in loonexport van die maand)
                         └─ alleen bij project: wacht_op_am
                               → am_goedgekeurd + doorbelasten ja/nee
                               → am_afgekeurd (= niet doorbelasten; uitbetaling blijft staan)
                               → gefactureerd (AM markeert na facturatie)
```
Elke statuswijziging wordt gelogd (wie, wanneer, opmerking) in een audit-tabel.

## Datamodel (Supabase/Postgres)
- `profiles`: id (= auth user), naam, e-mail, personeelsnummer (Loket), rollen, actief
- `projects`: id, projectnummer (uniek), naam, klant, accountmanager_id, actief
- `expense_types`: code, naam, bon_verplicht, looncomponent_loket, max_bedrag, actief
- `settings`: km-tarief, maaltijdmaximum
- `expenses`: id, medewerker_id, type_code, datum, bedrag, omschrijving, project_id, accountmanager_id, status, fc_beoordeeld_door/op/reden, am_beoordeeld_door/op/reden, doorbelasten (bool), loonperiode (jaar-maand, gezet bij FC-akkoord), gefactureerd_op
- `mileage_details`: expense_id, start_adres, eind_adres, retour, km_berekend, km_gedeclareerd, afwijking_reden, tarief
- `receipts`: expense_id, opslagpad, bestandstype, geüpload_op
- `audit_log`: expense_id, actie, door, op, opmerking

Row Level Security: medewerker ziet alleen eigen declaraties; AM ziet declaraties waar hij/zij AM is en status ≥ goedgekeurd_fc; FC ziet alles.

## Schermen
**Medewerker (mobiel eerst)**
1. Home: knop "Nieuwe declaratie", lijst eigen declaraties met status en filters.
2. Nieuwe declaratie: soort kiezen → formulier per soort → bon toevoegen → opslaan als concept of indienen.
3. Kilometerformulier: adres-autocomplete, live km + bedrag, kaartje van de route.

**Financial controller**
4. Te beoordelen: lijst ingediende declaraties, bon direct bekijken, goed/af (met reden), ook meerdere tegelijk.
5. Maandoverzicht loonadministratie: kies maand → tabel per medewerker × soort met totalen, uitklappen naar details; export Excel, CSV (Loket-import: personeelsnummer, looncomponent, bedrag) en PDF; maand "afsluiten" zodat er niets meer verschuift.
6. Beheer: gebruikers uitnodigen/rollen, projecten importeren (CSV/Excel met voorbeeldscherm en foutmeldingen, upsert op projectnummer), soorten/tarieven/looncomponenten.

**Accountmanager**
7. Te beoordelen projectkosten: goed/af + doorbelasten ja/nee.
8. Projectoverzicht voor facturatie: kies project + periode → per medewerker alle kosten met bonnen, totaal doorbelastbaar; export Excel/PDF; markeer als gefactureerd.

## Technische opbouw
- `src/` React-app met routes per rol; `react-router`, `@tanstack/react-query`, `react-hook-form` + `zod` voor validatie.
- `supabase/migrations/` SQL voor tabellen, RLS-policies en statusovergangen (database-functies, zodat een status niet buiten de workflow om kan worden gezet).
- `supabase/functions/route-distance/` Edge Function die de Google Routes API aanroept (API-sleutel blijft op de server), alternatieven ophaalt en de kortste afstand teruggeeft. Places Autocomplete in de browser met een sleutel die beperkt is tot het eigen domein.
- Exports in de browser: `xlsx` (SheetJS) voor Excel/CSV, `pdfmake` voor PDF; projectimport met `papaparse` + `xlsx`.
- E-mails (uitnodiging, magic link) via Supabase Auth; meldingen bij statuswijziging in fase 2.
- Hosting: Vercel of Netlify (gratis tier volstaat), HTTPS is nodig voor camera en PWA-installatie.

## Fasering
1. **Fase 1 (MVP)**: projectopzet, login + rollen, 5 declaratiesoorten met bon, kilometerberekening, FC-beoordeling, AM-beoordeling + doorbelasten, maandoverzicht met Excel/CSV-export, projectimport.
2. **Fase 2**: PDF-rapporten, projectoverzicht-export voor facturatie, e-mailmeldingen ("je hebt 5 declaraties te beoordelen"), maand afsluiten, bulkacties.
3. **Fase 3 (optioneel)**: bon uitlezen (OCR: bedrag/datum automatisch invullen), favoriete adressen/vaste ritten, offline concept opslaan, rechtstreekse Loket-koppeling via API.

## Wat ik nog van jou nodig heb (kan tijdens de bouw)
- Loket-looncomponentnummers per declaratiesoort en of je een specifiek importformaat in Loket gebruikt (eventueel een voorbeeldbestand).
- Personeelsnummers van medewerkers (of een export uit Loket).
- Voorbeeld van het projectbestand uit jullie systeem (kolomnamen).
- Een Supabase-account/project (EU) en een Google Cloud API-sleutel (Places + Routes), of ik zet de app eerst op met testgegevens en een nep-routeberekening.
- Eventuele maximumbedragen voor maaltijden, en of parkeren auto van de zaak anders behandeld moet worden in de loonexport (vaak onbelaste vergoeding, maar eigen looncomponent).

## Verificatie
- Unit tests (Vitest) voor bedragberekening (km × tarief, retour), statusovergangen en exportopbouw (totalen per medewerker × soort).
- RLS-tests tegen een lokale Supabase (`supabase start`): medewerker A kan declaraties van B niet lezen, AM ziet alleen eigen projecten na FC-akkoord.
- End-to-end met Playwright in mobiele weergave (iPhone- en Pixel-emulatie): declaratie aanmaken met bon → FC keurt goed → AM keurt goed met doorbelasten → maandexport bevat het bedrag → projectoverzicht toont de kosten.
- Handmatig op een echte iPhone en Android-telefoon: installeren op beginscherm, foto maken van een bon, adres-autocomplete.

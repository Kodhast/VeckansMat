# 0034. Ingen förhandsapp, bara skarp drift

- **Status:** Beslutat
- **Datum:** 2026-12-26

## Sammanhang

Varje merge till `main` driftsattes till en egen Worker, `veckansmat-preview`, med egen databas
(0012). Den användes inte: sedan appen började kontrollera Access-token själv (0028) saknade den
hemligheterna och nekade alla. Ägaren vill hålla sig till enbart produktion (#288).

## Beslut

Förhandsappen tas bort. En merge till `main` driftsätter inget, och bara en release når Cloudflare.

## Följder

- Ny kod och nya migreringar möter Cloudflare först vid releasen. Före den finns enhetstesterna mot
  lokal D1, Playwright mot ett bygge i lokal workerd och releasens provkörning.
- En dålig release backas med Rollback i Cloudflare. Databasen backas inte med den, utan med D1:s
  Time Travel, sju dagar bakåt på gratisnivån.
- Det som bara syns i Cloudflare, som schemalagda körningar, Access och Browser Rendering, provas i
  skarp drift.

# 0033. Kodhästs Cloudflare-konto och en egen domän

- **Status:** Beslutat, förhandsappen borttagen i 0034
- **Datum:** 2026-12-26

## Sammanhang

Appen låg i ett eget Cloudflare-konto på en workers.dev-adress (0011), eftersom wrangler skriver
kontots workers.dev-underdomän i de publika Actions-loggarna. Ägaren ville ha adressen
`mat.kodhast.com` (#245) och bytte den samma dag till `veckansmat.kodhast.com`. En egen domän på en Worker kräver att zonen ligger i samma konto, och
zonen `kodhast.com` ligger i Kodhästs. En omdirigering hade fortfarande visat workers.dev-adressen,
och Cloudflare for SaaS kräver betalkort.

## Beslut

- **Appen ligger i Kodhästs konto**, skarp drift på `veckansmat.kodhast.com` och förhandsappen på
  `test.mat.kodhast.com`, som egna domäner i `wrangler.jsonc`.
- **`workers_dev: false` för båda.** Då finns ingen andra adress vid sidan av Access, och wrangler
  har ingen underdomän att skriva i loggarna. Det var skälet till det egna kontot i 0011.
- **Hemligheterna i GitHub heter `KODHAST_CLOUDFLARE_API_TOKEN` och
  `KODHAST_CLOUDFLARE_ACCOUNT_ID`.** Releasen kontrollerar att nyckeln når kontot och zonen.

## Följder

- Slå aldrig på `workers_dev` eller `preview_urls`: då hamnar underdomänen i loggarna.
- Kontots gratisgränser, bland annat Cloudflares webbläsare tio minuter per dygn, delas med ägarens
  andra appar.
- Nyckeln för D1 i Claude-miljön når alla databaser i kontot. Bara `veckansmat` och
  `veckansmat-preview` får röras härifrån.
- Databaserna kopierades från det gamla kontot med sina migreringar, så ingen körs om.
- Access-applikationen är ny och har en ny AUD-tagg (0028).

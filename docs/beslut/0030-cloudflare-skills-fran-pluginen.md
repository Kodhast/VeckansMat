# 0030. Cloudflares skills från pluginen

- **Status:** Beslutat
- **Datum:** 2026-12-01

## Sammanhang

Beslut 0010 kopierade in Cloudflares `wrangler` och `workers-best-practices` i `.claude/skills/`.
Husjakt och hemsida bygger också på Workers, D1 och Pages, men en tråd utan VeckansMat hade inte
skillsen, och en kopia i varje repo vore tre att hålla aktuella. Kopian här var från 2026-10-15
(cloudflare/skills `86505e4`).

## Beslut

Skillsen ligger i pluginen claude-android som `android:wrangler` och
`android:workers-best-practices` (claude-android #106), oförändrade kopior med `SOURCE.md` och
`LICENSE.txt` som förut. Kopiorna här tas bort. Det ersätter platsen för Cloudflares skills i 0010;
Sveltes skills och agenten `svelte-file-editor` ligger kvar här, och resten av 0010 gäller.

## Följder

- Pluginen når alla trådar, versionen är låst i pluginen och en uppdatering syns som en diff där.
- Uppdateringen sker i claude-android; `SOURCE.md` säger hur.
- Skillsen räknas in i skilllistans budget också i Android-trådarna (cirka 400 tecken).

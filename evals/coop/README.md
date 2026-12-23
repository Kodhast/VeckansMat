# Eval: Claude väljer varor hos Coop

Mäter de två prompterna i `src/lib/server/claude/coop-prompt.ts` mot en påhittad
butik i `cases.ts`: 18 rader som ska till rätt avdelning och 21 rader som ska
bli rätt vara. Butiken och raderna är påhittade.

## Köra

    ANTHROPIC_API_KEY=… npm run eval:coop

Kostar omkring 0,2 cent med Haiku 5.5. Den körs för hand före en PR som ändrar
prompterna, materialet eller modellen, aldrig i CI. Modellen är
`claude-haiku-5-5`, eller den som står i `COOP_MODEL`. `COOP_EFFORT=low` prövar
en annan effort än appens.

Tak, delkörningar och kostnadslogg: se [`evals/README.md`](../README.md).

## Bedömning

Varje rad bedöms med regler: rätt avdelning, rätt vara och storlek, säkert där
valet är givet och osäkert där raden är vag eller butiken bara har något
liknande. Viktigast är fel bland de säkra, som ingen blir ombedd att titta på.
Ett enda sådant fäller evalen.

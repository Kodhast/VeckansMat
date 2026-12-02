# 0031. Rösten syns på avbockade rätter

- **Status:** Beslutat
- **Datum:** 2026-12-02

## Sammanhang

Beslut 0029 lät Veckan visa röstknappen bara för en ny rätt, och bara till och med dagen efter
rättens dag. En rätt som ätits förut fick aldrig knappen, så en tidigare röst gick bara att ändra
på rättens sida, och det hittade hushållet inte. Ägaren vill att en avbockad rätt visar sin röst så
att den går att ändra (#233).

## Beslut

En avbockad rad med en rätt visar alltid röstknappen med rättens röst, ny eller inte och oavsett
dag (`canVote`). Tas bocken bort gäller 0029 igen: bara en ny rätt, från dagen efter till och med
dagen efter rättens dag.

Det här ersätter en del av 0029: "Veckan frågar bara för nya rätter, till och med dagen efter"
gäller inte avbockade rätter. Resten av 0029 gäller.

## Följder

- Ingen migrering och ingen ny knapp; servern tog redan emot röster på vilken rätt som helst.
- En avbockad rätt visar knappen så länge Veckan visar veckan, alltså denna och nästa vecka.
- En avbockad rad utan rätt, som "Rester", har ingen knapp.

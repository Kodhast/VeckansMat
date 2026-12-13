# 0029. Röstfrågan försvinner, gemensam röstknapp

- **Status:** Beslutat, avbockade rätter ändrade av 0031; mittens färg ur web-ui 3.14.0 (2026-12-13)
- **Datum:** 2026-12-01

## Sammanhang

Beslut 0022 lät Veckan fråga "Hur var den?" tills någon röstat. Ingen röst räknas redan som Ok, så
en fråga som står kvar i flera dagar är bara brus (#215). Textknappen som bytte läge för varje tryck
tryckte dessutom in i rättens namn. Ägaren vill också att röstning med tre val ser ut och fungerar
likadant i alla Kodhäst-appar (Kodhast/android-ui#138, Kodhast/web-ui#38).

## Beslut

Veckan frågar från att en ny rätt bockats av eller dess dag passerat, till och med dagen efter
rättens dag (`canVote`). Sedan försvinner frågan, också en avgiven röst; rösten finns kvar på
rättens sida och i Rätter, och där går det alltid att rösta.

Man röstar med den gemensamma röstknappen (`kh-vote` i web-ui, `VoteButton` i android-ui): ett tryck
öppnar en liten meny med tre ansikten, positivt = Ny favorit, mitten = Ok och negativt = Aldrig mer.
Ett tryck på det valda ansiktet tar bort rösten (null, som räknas som Ok). Utan röst visar knappen
Kodhästs två prickar. Positivt är diskret grönt och negativt diskret rött (`tema.css`), mitten
är web-ui:s neutrala grå (bibliotekets standard sedan web-ui 3.14.0, 2026-12-13; förut temat). Rätter visar ansiktet (`kh-vote-mark`) för Ny favorit och Aldrig mer.

Det här ersätter två delar av 0022: "fråga tills någon röstat" och "en knapp som byter läge för
varje tryck". Resten av 0022 gäller.

## Följder

- Ingen migrering: `recipe.vote` är som förut, och null betyder fortfarande Ok.
- En rätt som ingen röstade på i tid röstas bara på från rättens sida; ingen påminnelse.
- Söndagens rätt frågar bara på söndagen, om den bockats av, eftersom Veckan byter vecka på måndagen.
- Ansiktena och menyn kommer från web-ui; ändras de där följer appen efter med versionen.

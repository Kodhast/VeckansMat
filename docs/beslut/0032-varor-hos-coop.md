# 0032. Artikelnummer och pris från Coop

- **Status:** Beslutat
- **Datum:** 2026-12-23

## Sammanhang

Den som beställer efter textlistan hittar varan snabbast på dess nummer, och hushållet vill se
priset (#266). Varken nummer eller pris finns i appen förrän varje rad har en vald vara. Coop har
inget dokumenterat API för sina varor. `robots.txt` förbjuder söksidorna men tillåter
avdelningarna.

## Beslut

- **Avdelningssidorna läses i Cloudflares webbläsare**, som erbjudandena i beslut 0023. Det sidan
  själv får från Coop läses av ett skript som lagts in före sidans egna. Appen använder aldrig
  Coops nyckel eller söksidor. Bilder och typsnitt laddas inte.
  Gratisnivån startar högst en ny webbläsare var 20:e sekund, så nästa steg använder den förra.
  Går den inte att använda väntar steget in en ny i omkring 25 sekunder (#274). Appen stänger aldrig
  webbläsaren själv, eftersom ett annat steg kan ha hunnit koppla till den. Cloudflare stänger den
  efter en minut utan arbete, vilket kan kosta upp till en minut av dygnets tio.
- **Butiken kommer av postnumret.** Appen skriver det i Coops egen ruta "Var är du?", som visas när
  en vara läggs i en anonym korg. Korgens kakor sparas och ger samma butik vid nästa läsning. De
  hämtas om efter 30 dagar, eller när Coop visar en annan butik. Appen loggar aldrig in, och korgen
  är inte hushållets.
- **Haiku väljer i två steg** (`COOP_MODEL`): först högst tre avdelningar per rad ur Coops lista,
  sedan en vara bland dem. Den säger om valet är säkert och annars varför. Regler i koden
  (`doubt()`) kan bara göra ett val osäkrare. Prompterna mäts med `npm run eval:coop`.
- **Ett steg per anrop.** Vyn ber om nästa steg tills allt är valt. Varje steg sparas, så den som
  lämnar vyn fortsätter där det slutade.
- **"Hittades inte" kräver att alla varans avdelningar är lästa i veckan** (#308, ägarens ok 2027-01-01).
  Hittar Claude inte varan medan en av dem är oläst står den under "Inte valda än", och Claude
  frågas inte om den igen förrän en avdelning lästs på nytt. En avdelning som misslyckats två
  gånger, med minst tio minuter och högst en vecka emellan, väntas inte längre på. Har ingen av varans avdelningar
  gått att läsa står varan kvar som inte vald, eftersom det då lika gärna kan vara Coop som inte
  svarar.
- **Valet hör till radens text** och minns till nästa lista. En rad med ändrad text är en annan rad.
  Ett val gjort för hand ändras aldrig av appen. En vara som inte längre syns på avdelningssidan
  behåller sitt nummer men hamnar under "Titta extra på". Väljer hushållet den igen slipper det frågan
  tills det byter vara (#309, ägarens ok 2027-01-01). Priset är det som senast lästes och står som
  "gammalt pris" så länge varan inte syns, utan att vyn ber om att hämta nya.
- **Priset är per förpackning, eller per kilo för lösvikt**, utan kampanjer. Ingen radsumma: då
  måste appen räkna ut antal förpackningar ur till exempel "2 msk olivolja".
- **Erbjudanden visas som en etikett** under priset (#279), och följer inte med i texten som skickas:
  flerköp beror på antalet och medlemspris på kortet. Kampanjer är gula. Coops fasta mängdpris, som
  gäller ett år i taget, har bara en ram. En sort som appen inte känner igen visas inte. Medlemspriser visas bara när hushållet räknar med dem.
- **Priser gäller veckan ut.** Coop byter erbjudanden på måndagar. Därefter säger "Gå igenom listan" att de är gamla, och avdelningen
  läses om när Varor hos Coop öppnas. Listan går att skicka ändå. Samma sak gäller priserna från
  den förra butiken när postnumret ändras.
- Postnummer, butik och kakor ligger bara i databasen, aldrig i repot.

## Följder

- En avdelningssida visar de 48 mest köpta varorna. En ovanligare vara hittas inte, och går då inte
  heller att söka fram i appen. Fler sidor per avdelning går att läsa senare om det behövs.
- Sökningen i "Byt vara" gäller avdelningar som appen har läst. Knappen "Leta hos Coop" låter Claude
  välja upp till tre avdelningar efter sökorden och läser dem (#276). Det sker aldrig medan man
  skriver, eftersom det tar av dygnets webbläsartid.
- En lista med 30 nya rader tog 75 sekunder och kostade under en cent mot riktiga coop.se. Gratisnivån
  hos Cloudflare ger 10 minuter webbläsartid per dygn, som delas med erbjudandena.
- Sidorna är odokumenterade och kan ändras utan förvarning. Då säger vyn det, och listan går att
  skicka utan nummer.
- Coops träd av avdelningar har adresser där é och ü saknas. Adressen görs därför av namnen.
- Lokalt och i Playwright är butiken påhittad (`madeUpShop`), utan webbläsare.

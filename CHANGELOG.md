# Versionshistorik

Det hushållet märker, en rad per ändring. Versionen höjs i PR:en som gör ändringen
(se `.claude/skills/release/SKILL.md`).

## 0.34.9

- Trycker du på "Gör om listan" direkt efter att du bockat av något väntar appen tills det är sparat. Förut kunde varan komma tillbaka som ej köpt (#305).
- Byter du vara hos Coop två gånger i rad är det det sista valet som gäller (#305).
- Priser från den förra butiken kan inte längre ligga kvar som veckans när postnumret ändrats mitt i en läsning. Stängs webbläsaren mitt i en läsning av Coop går resten att läsa direkt, i stället för först efter tio minuter (#305).
- Görs listan om på en telefon kan en avbockning eller radering på en annan inte längre träffa fel vara (#306).
- Ändras ett recept efter att du bockat av något kommer nya ingredienser med när listan uppdateras. Förut kunde en saknas. Det som bockats av före den här versionen räknas som förut (#307).
- "Hittades inte" hos Coop betyder nu att varan har letats efter överallt där den kan finnas. Gick en avdelning inte att läsa står varan under "Inte valda än" och prövas igen (#308).
- En vara som inte längre syns på Coops sida går att behålla: tryck "Välj" på den, så frågar appen inte igen. Priset står som gammalt (#309).

## 0.34.8

- Utan nät står appen och det du skrivit kvar, i stället för att Chromes sida om att nätet saknas visas. Den säger till när något inte går utan nät, och hämtar själv det nya när nätet är tillbaka (#302).

## 0.34.7

- Appen står kvar om nätet försvinner precis när den öppnats. Förut kunde den bytas mot Chromes sida om att nätet saknas (#300).

## 0.34.6

- Städat under huven inför nästa stora version av SvelteKit. Inget ska se annorlunda ut eller fungera annorlunda (#295).

## 0.34.5

- Uppdaterade komponenter under huven. Inget ska se annorlunda ut eller fungera annorlunda (#271).
- När Claude föreslår veckan hamnar rättens taggar inte längre i namnet, till exempel "[matlåda]". Dagen får er egen rätt med sitt recept, i stället för en ny tom (#293).

## 0.34.4

- Appens adress är veckansmat.kodhast.com i stället för mat.kodhast.com. Lägg till den på hemskärmen därifrån (#245).

## 0.34.3

- Appen har en ny adress: mat.kodhast.com. Lägg till den på hemskärmen på nytt därifrån (#245).

## 0.34.2

- Listan som skickas har ett mellanslag mellan vara, mängd, artikelnummer och pris i stället för en tabb (#284).

## 0.34.1

- Gå igenom listan visar Coops erbjudande under raden, med varan det gäller, så att antalet går att ändra för till exempel "2 för 99 kr" (#282).

## 0.34.0

- Varorna hos Coop är märkta när de har kampanjpris, medlemspris eller flerköp, till exempel "2 för 99 kr". Priserna läses om från och med varje måndag (#279).

## 0.33.4

- Alla träffar i Byt vara går att scrolla till. Tidigare klipptes listan när den inte fick plats (#278).

## 0.33.3

- Byt vara har knappen Leta hos Coop. Hittar sökningen inte det ni menar, till exempel laktosfri mjölk på raden Mjölk, hämtar appen rätt avdelning från Coop (#276).

## 0.33.2

- Varor hos Coop stannar inte längre efter de första avdelningarna. Får appen ingen ny webbläsare väntar den in en, och är dagens läsning slut står det så (#274).
- Krysset på en persons sida under Inställningar leder tillbaka dit ni kom ifrån. Förut gick kryss och tillbakapil runt mellan samma två sidor. Detsamma gäller efter Spara och Radera, och krysset i Redigera rätt (#268).

## 0.33.1

- Appen är byggd med nyare delar, som täpper till kända säkerhetshål. Coops varor och erbjudanden hämtas som förut (Kodhast/claude-android#124).

## 0.33.0

- Textlistan kan ha artikelnummer och pris från Coop. Lägg till dem under Inställningar → Textlistan och skriv in ert postnummer. I "Gå igenom listan" föreslår Claude sedan en vara hos Coop för varje rad. Det osäkra står först, varje vara har bild och länk till Coop, och valet minns till nästa lista (#266).

## 0.32.0

- Under Inställningar → Textlistan står det som ska vara med och det som inte ska vara med i var sin lista. Dra i prickarna för att ändra ordningen, som blir ordningen i texten ni skickar (#264).

## 0.31.0

- Inköpslistan går att skicka som text, till exempel med sms. "Skicka listan" på Handla öppnar en genomgång där ni ändrar mängder, tar bort och lägger till, och sedan väljer ni app i telefonens delningsruta. Under Inställningar → Textlistan väljer ni om mängden ska vara med (#256).
- Butikernas erbjudanden hämtas på måndagen, när de nya börjar gälla. De hämtades på söndagen (#253).
- Coops erbjudanden går att hämta igen. Coop hade bytt form på dem (#254).

## 0.30.1

- Veckan föreslås av en nyare version av Claude (Sonnet 5.6).

## 0.30.0

- Texten följer telefonens textstorlek igen, och korten, knapparna och raderna växer med den (web-ui 3.14.0 → 3.16.0, Kodhast/web-ui#52, #53, #54). Det här backar 0.29.2, som aldrig släpptes: taggen `text-scale` är tillbaka i `app.html`.
- Portionskortet i Laga låter texten krympa i stället för att trycka ut stegaren vid stor text.
- Verktygsraden längst ned räknar telefonens nedre kant en gång, inte två (web-ui 3.16.0).

## 0.29.2

- Texten följer inte längre telefonens textstorlek. Med taggen växte appens egen text men inte korten, knapparna och raderna från web-ui, så storlekarna blandades. Nu ser appen likadan ut oavsett inställning, som de andra webbapparna (beslut i Kodhast/web-ui#53).

## 0.29.1

- Röstknappens mitten (Ok) är grå i stället för temats färg, så att den inte ser ut som Ny favorit (web-ui 3.13.0 → 3.14.0, Kodhast/web-ui#49). Ny favorit och Aldrig mer är oförändrade.

## 0.29.0

- Veckan: en avbockad rätt visar alltid röstknappen med rättens röst, så att den går att ändra, också en rätt ni ätit förut. Utan bock frågar Veckan som förut bara om nya rätter, till och med dagen efter.

## 0.28.1

- Korten har 16 mellan sig och 12 luft inuti, som i de andra Kodhäst-apparna (web-ui 3.12.0 → 3.13.0, Kodhast/android-ui#145): på Veckor, Rätter, en rätt, Laga, Om, Veckan och Handla. Avstånd inuti korten och mellan sektioner är oförändrade.
- Handla: rutan bakom Mer om hamnar ovanför knappen när den inte ryms under, så att den syns även på varan längst ned.

## 0.28.0

- Plusknappen bredvid flikarna finns på alla fyra flikar och är samma meny överallt (web-ui 3.11.0 → 3.12.0, Kodhast/android-ui#144): Lägg till en vara (öppnar raden i Handla), Ny rätt och Föreslå veckan (går till Veckan och föreslår, eller frågar först om veckan redan har rätter).
- Handla: Uppdatera listan och Gör inköpslistan är tonade knappar, så att plusknappen är vyns enda fyllda.
- Laga: timrarna är appens vanliga meddelanden, staplade längst ned med timerikon och tiden i stora siffror; en klar timer lyser i appens gula ton.

## 0.27.0

- Kontomenyn beter sig som i de andra Kodhäst-apparna (web-ui 3.9.0 → 3.11.0, Kodhast/android-ui#142): menyn tonar in och växer, och Inställningar och Om glider in från höger över flikarna och ut igen. Pilen i Inställningar och Om går ett steg bakåt i historiken (som webbläsarens bakåt) i stället för att lägga till en ny sida, eller till Veckan om vyn öppnades för sig. Rubriken i Om är "Om Veckans mat". Logga ut finns bara i kontomenyn; knappen i Inställningar är borttagen.

## 0.26.0

- Kontomenyn är samma som i de andra Kodhäst-apparna (web-ui 3.8.0 → 3.9.0, Kodhast/android-ui#142): två initialer i avataren ("Anna Berg" blir AB), kontoraden med avatar, namn och e-post, linje, pilar på raderna, "Om Veckans mat" i stället för "Om appen", och Logga ut frågar "Logga ut?" först.
- Ny version: snackbaren säger vilken ("Ny version 0.27.0 finns · Ladda om"), menyn säger det under Om-raden, sidhuvudet har en prick efter versionsnumret och Om har en rad med Ladda om. Appen frågar `version.json` när den startar och när den tas fram igen, högst en gång i timmen.

## 0.25.0

- Handla: ett svep åt vänster på en vara, eller Radera sist i varans ruta, frågar först och raderar sedan för gott. Svepet är rött med papperskorgen, som Radera i de andra Kodhäst-apparna (Kodhast/android-ui#140). Ångra efter borttagning finns inte längre, och ordet Ta bort är bytt mot Radera. web-ui 3.7.0 → 3.8.0.

## 0.24.0

- Röstningen på rätter (#215): ett litet ansikte längst ut på raden öppnar en meny med tre ansikten – glad för Ny favorit, rak mun för Ok och sur för Aldrig mer. Utan röst syns bara två prickar. Tryck på det valda ansiktet tar bort rösten. Samma röstknapp som i de andra Kodhäst-apparna (web-ui 3.6.0 → 3.7.0). Rätter visar ansiktet i stället för tummen, och rättens sida har knappen med rösten utskriven bredvid.
- Veckan: frågan "Hur var den?" försvinner efter dagen efter rättens dag, också om ingen röstat. Sedan röstar man på rättens sida. Knappen täcker inte längre namnet på en avbockad rätt.

## 0.23.1

- Ikonerna kommer från web-ui:s gemensamma uppsättning (Lucide, samma som i Kodhäst-apparna på Android, Kodhast/android-ui#134): plus, kryss, pilar, sök, penna, papperskorg, inställningar och de andra allmänna ikonerna. Rätternas sorter, butikens avdelningar och appens egna ikoner är kvar. Radera bland inställningarna krymper vid tryck i stället för att lyftas, som på Android. web-ui 3.1.0 → 3.6.0.

## 0.23.0

- Veckan: en rätt kan bockas av när den är lagad och äten (#212). Ringen framför rätten bockar av, och rätten stryks över som på en lapp. En ny rätt som bockats av kan röstas på direkt. En avbockad rätt ligger kvar när Claude föreslår veckan igen. Skriver man en annan rätt på dagen försvinner bocken.
- Veckan: håll fingret still på en rätt en stund och dra den sedan till en annan dag (#212). Står det redan en rätt där byter de två plats, och Ångra flyttar tillbaka. Motivering, reserver och erbjudande följer med rätten. Inköpslistan säger inte längre att veckan har ändrats när en rätt bara har flyttats.

## 0.22.0

- En vara på inköpslistan kan få en annan text (#208): Ändra i varans infobubbla öppnar samma ark som mängden, nu med fältet Vara överst. En ändrad text får en penna efter namnet, infobubblan säger vad Claude skrev, och "Som Claude skrev" tar tillbaka den. Varan ligger kvar när listan görs om, precis som en vara med ändrad mängd. Texten i infobubblan syns nu tydligt på den mörka bubblan.

## 0.21.2

- Avataren uppe till höger har en grön plupp när du är inloggad och appen har nät, och en grå ihålig ring när nätet saknas – samma som i alla Kodhäst-appar (web-ui 3.1.0).

## 0.21.1

- En fylld knapp per vy (Kodhast/android-ui#128, web-ui 2.0.0): knappar som inte är vyns huvudhandling är tonade i stället för fyllda – Föreslå veckan, Hämta receptet och Lägg till i sökningen bland rätterna, som delar vyn med plusknappen; Hämta receptet på en rätt utan recept är konturerad bredvid Laga maten. Proven fäller nu en vy med två fyllda knappar.

## 0.21.0

- Appen kontrollerar själv att varje begäran kommer genom Cloudflare Access (#194), så att en lucka i Access inte öppnar appen för andra. Preview-adressen svarar inte förrän den har fått samma inställningar.

## 0.20.0

- En vara vars mängd du ändrat frågar när veckans rätter ändrats sedan (#197): en punkt vid mängden och en rad under namnet säger vad Claude räknar nu, och i arket väljer du "Behåll" eller "Ta Claudes". En notis överst säger hur många varor det gäller och går att stänga. Listan visar inte längre samma vara två gånger när en ny rätt behöver något du redan ändrat, och "Ägg" och "ägg" blir en vara.

## 0.19.3

- Byts en middag i veckoförslaget mot ett alternativ som bygger på ett erbjudande, följer erbjudandet bara med om veckan har färre än två sådana middagar. Annars blir det tre, fler än förslaget själv ger.

## 0.19.2

- − och + i Handla lämnar bråk, intervall och tusental som "1/2 l", "2–3 st" och "1 000 g" orörda i stället för att ändra en del av talet, och "liter", "kilo" och "gram" stegar som "l", "kg" och "g". En vara du skrivit själv får aldrig "Som Claude räknade" när den kommer tillbaka med Ångra.

## 0.19.1

- En dag i veckan håller högst ett rättnamn (100 tecken) och veckans önskemål högst 500 tecken, även när en hel receptsida klistras in. En ändring i Handla för en okänd vecka sparas inte längre innan den avvisas.

## 0.19.0

- Mängden på en vara i Handla går att ändra: tryck på den, så öppnas ett ark med − och + och fritt fält (#163). En ändrad mängd har en penna och ligger kvar när listan görs om; "Som Claude räknade" sätter tillbaka Claudes. En vara utan mängd får "+ mängd".

## 0.18.3

- Appikonen har appens Saffran: ljus saffransgul botten med veckobladets topp, besticket och prickarna i den mörka tonen. Statusfältet har appens bakgrundsfärg, ljus eller mörk efter telefonen.

## 0.18.2

- Appen laddar mycket mindre: de gamla Material-delarna (m3e) är borttagna nu när alla vyer har Kodhästs utseende (#174). "Ny version finns" ser ut som de andra meddelandena.

## 0.18.1

- Varje vara i Handla har ⓘ sist på raden, med Ta bort sist i rutan, så att en vara går att ta bort också med musen på datorn (#174). Ångra finns som förut.

## 0.18.0

- Veckor och Inställningar har Kodhästs utfällbara kort, topprad, rader, fält, stegare, segmentval och reglage, som i Android-apparna (#174). En person raderas med Radera, som frågar först eftersom det inte går att ångra.

## 0.17.0

- Handla har Kodhästs kryssrad, svep, knappar, kort och meddelanden, som i Android-apparna (#174): en vara kryssas med den runda kryssrutan, sveps åt vänster för att tas bort (en tredjedel av raden, eller ett snabbt drag, räcker nu) och kommer tillbaka med Ångra. Raden för en ny vara och butiksväljaren i Inställningar har Kodhästs fält och ark.

## 0.16.0

- Kryssen för ingredienserna i Laga och reglaget Passar till matlådor i en rätt är Kodhästs kryssrad och reglage, som i Android-apparna (#174). En ikryssad ingrediens stryks över, som förut.

## 0.15.0

- Ny rätt, Redigera rätt och Laga har Kodhästs topprad, fält, val, knappar och kort, som i Android-apparna (#174). Laga visar dagen, tiden och portionerna på en rad under rubriken. Reglaget för matlådor och kryssen i Laga byts när Kodhästs kryssrad och reglage finns.

## 0.14.0

- Rätter och sidan för en rätt har Kodhästs sökfält, segmentval, rader, kort och toppraden med tillbakapil, som i Android-apparna (#174). Rättens sort, bas, portioner och tid står som etiketter i ett kort med Laga maten och rösten. De utfällbara korten (sorterna i Rätter, delarna av en rätt, avdelningarna i Handla och Laga) är Kodhästs utfällbara rad.

## 0.13.0

- Veckan har Kodhästs knappar, fält, ark, frågor och meddelanden, som i Android-apparna (#174): pilarna mellan veckorna, Föreslå veckan, önskerutan, frågan före ett nytt förslag, arket Vilka äter, arket med alla rätter, veckans erbjudanden och meddelandet med Ångra när en rätt byts. Rösten på en rätt är samma knapp i Kodhästs form.

## 0.12.0

- Varje rätt på veckans meny har en gryta längst till höger som öppnar Laga för den dagen. Att hålla kvar fingret på rätten, och tipset om det, är borttaget. (#174)

## 0.11.0

- Första steget mot samma utseende som Kodhästs Android-appar (#174): ett nytt sidhuvud med appens ikon, namn och version, som krymper när man rullar; kontot är en meny under bilden med Inställningar, Om appen och Logga ut; flikarna och plusknappen sitter i en gemensam rad längst ned. Ny vy Om appen med versionen, ändringslistan och Kodhästs signatur, som ersätter sidfoten.
- Appen har en fast färg, Saffran, även i ikonen. Färgvalet i Inställningar är borta.

## 0.10.0

- Appen bär Kodhästs signatur, samma som de andra apparna: hästen och "En kodhäst-app" i sidfoten, hästen i de tomma listorna, två prickar framför avsnittsrubrikerna och två prickar i appikonen. Allt i appens egna färger. (#162)
- Föreslå veckan direkt efter att en dag skrivits in frågar nu alltid först om Claude ska fylla i resten eller hela veckan. Förut kunde frågan hoppas över om dagen inte hunnit sparas.

## 0.9.2

- Inget märks i appen. Avsändaren mot butikssidor och receptlänkar pekar på repots nya adress efter flytten till Kodhast. (#165)

## 0.9.1

- Lidls erbjudanden hämtas igen. Lidl hade flyttat sina kampanjsidor, så appen hittade inga. (#157)

## 0.9.0

- Appen har fått en egen ikon, ett veckoblad som någon tagit en tugga av, och går att lägga på hemskärmen som en egen app. (#154)
- Ny vy, Laga, för att laga maten efter receptet vid spisen: stor text, portionerna räknade som för inköpslistan och möjliga att ändra just den gången (mängderna räknas om), ingredienser att bocka av, steg att markera klara, timers för steg som nämner en tid, och skärmen hålls tänd. Nås med knappen Laga maten på rättens sida, eller genom att hålla kvar fingret på en rätt i Veckan. (#137)

## 0.8.4

- Arket Vilka äter i Veckan har nu bara valet av vilka som äter veckan. Kraven, reglerna och länken till dem finns under Inställningar. (#135)

## 0.8.3

- Rubriken överst i Veckan och Handla står nu på två tätt satta rader: veckonumret på den första och "den här veckan" eller "nästa vecka" på den andra. (#133)

## 0.8.2

- Google-bilden syns nu på riktigt. 0.8.1 hämtade namnet men letade efter bilden på fel ställe i svaret från Cloudflare. Saknas bilden frågar appen igen vid nästa besök. (#131)

## 0.8.1

- Google-bilden syns nu i kontoikonen och på Inställningar. I 0.8.0 visades bara första bokstaven, eftersom appen inte fick fram bilden från Cloudflare. (#129)

## 0.8.0

- Uppe till höger i Veckan, Handla, Rätter och Veckor finns en rund ikon med din Google-bild, eller första bokstaven i namnet om bilden saknas. Den öppnar Inställningar, där allt från Hushållet nu finns: personer, regler för varje vecka, hur ofta samma rätt och erbjudanden. Där finns också ditt konto med Logga ut, och färgen, som förut låg under paletten i Rätter. Bilden sparas i appen och hämtas från Google högst en gång i veckan. (#127)

## 0.7.0

- Man kan svepa åt vänster eller höger för att byta mellan Veckan, Handla, Rätter och Veckor, i menyns ordning. Sidan följer fingret och nästa vy glider in från sidan. I Handla tar ett svep åt vänster på en vara fortfarande bort den. (#105)
- I Hushållet finns Erbjudanden: slå på de kedjor ni handlar hos, ICA, Willys och Lidl, och välj butik genom att söka på ort. Appen hämtar butikens erbjudanden direkt och sedan varje måndag morgon, och visar när det senast hämtades och om något gick fel. Medlemspriser räknas med och kan stängas av. (#107)
- Coop finns nu också bland kedjorna i Erbjudanden. Sök på butikens namn, som oftast har orten i sig, och välj den, så hämtas dess erbjudanden som för de andra. (#108)
- Claude väljer en eller två av veckans middagar efter det som är på extrapris i era butiker just nu, när det passar. Hushållets regler, vad var och en inte äter och veckans önskan går alltid först. (#109)
- En rätt som Claude valt för ett erbjudande har en prislapp i Veckan, som "Kycklingfilé 99 kr/kg · ICA". Ett tryck på den, eller på Visa veckans erbjudanden i Hushållet, visar allt man kan laga middag av som är på extrapris nu, det som används i menyn först, och kan visa en kedja i taget. Planeringskortet säger vilka kedjors erbjudanden Claude ser. (#110)

## 0.6.0

- När man öppnar en dag i Veckan visas de rätter hushållet brukar äta direkt, favoriterna först, utan att man behöver skriva något. Under Alla rätter kan man söka och välja bland alla rätter efter sort, och ett nytt namn blir en ny rätt. En dag som redan har en rätt öppnas med texten markerad, så att det man skriver ersätter den. (#103)

## 0.5.0

- En ny rätt får en knapp i Veckan dagen efter: Hur var den? Ett tryck ger tumme upp (Ny favorit), nästa tummen åt sidan (Ok) och nästa tumme ner (Aldrig mer). Samma knapp finns på rättens sida. En rätt med tumme ner föreslår Claude aldrig igen, men den står kvar i Rätter med en liten märkning. (#99)
- Claude föreslår inte samma rätt för ofta. I Hushållet väljer man hur många veckor det minst ska gå innan en rätt kommer igen, 4 från början, och ett kortare värde för favoriter, 2 från början. Claude väljer gärna en favorit som får komma, och favoriter syns med en tumme upp i Rätter och på rättens sida. (#98)
- Appen väntar upp till två minuter på en inköpslista som tar lång tid att göra, i stället för att ge upp efter en minut och börja om. (#96)

## 0.4.0

- Menyknapparna längst ner leder rätt även i Rätter, i stället för att ibland öppna rätten bakom menyn. (#72)
- Ingredienser som Claude gissat står utan de konstiga numren framför, som "3.1". (#71)
- Appen frågar innan en vecka som redan har rätter föreslås om, och om dagar man skrivit in själv ska ligga kvar eller bytas. (#77)
- Varje rätt får en sort, som Soppor, Kött, Fisk eller Vegetariskt, och vad den äts med, som potatis eller pasta. Claude gissar för rätterna som saknar dem, och man kan ändra på rätten. (#82)
- Rättens sida, Ny rätt och Redigera rätt har fått ett lugnare utseende: vita kort på varm bakgrund, ingredienser och steg i kort som kan fällas ihop, numrerade steg, och Spara som ligger kvar överst när man scrollar. (#83)
- Menyn längst ner är en liten ö som svävar över listan, med plats för vyns viktigaste knapp till höger. I Rätter öppnar plusknappen Ny rätt. (#86)
- Handla har fått små avdelningskort som kan fällas ihop, rätterna bakom en vara under en liten info-ikon och plusknappen för en ny vara. Varje vara kan svepas bort åt vänster, med Ångra. Korgen ligger hopfälld längst ned. (#87)
- Rätter visas i ett kort per sort, som Soppor, Kött och Fisk, med hur ofta och när de ätits. Korten kan fällas ihop, och en sökning visar bara sorterna med träffar. (#88)
- Veckan ser ut som en handskriven meny på papper, med lunchen under sin dag och vilka som äter som en rad på menyn. I mörkt läge är menyn ett enkelt kort. (#89)

## 0.3.0

- Rätterna och de gamla veckorna syns i appen, med en meny längst ner för Veckan, Rätter och Veckor. (#21)
- En ny rätt läggs till med namnet och ett tryck, och fylls på med ingredienser, steg och taggar när man vill. En rätt kan markeras som att den passar till matlådor. (#21)
- Appen har bytt färg till terrakotta på vit bakgrund. (#21)
- Var och en kan byta appens färg på sin egen telefon: terrakotta, skiffer, salvia, eukalyptus, oliv eller en egen färg. (#22)
- Ett recept kan läggas till från en länk: appen läser in det från receptsidan, och man kollar och sparar. Har rätten bara ett namn fylls den i, och veckorna den ätits ligger kvar. (#25)
- Ett recept kan också läsas in från foton, till exempel två sidor ur en kokbok, från inklistrad text och från receptsidor som appen inte kunde läsa förut. Claude läser det, och man kollar och sparar. (#26)
- Hushållet: personerna med det de inte äter, regler för varje vecka, hur många nya rätter en vecka får ha och hur många extra portioner som lagas till matlådor. Det används när veckomenyn kommer. (#30)
- Startsidan Veckan visar veckans middagar och helgluncher och fylls i som en lapp: tryck på en dag, skriv eller välj en rätt, och Enter går vidare till nästa dag. Rester, Äta ute och Hämtmat finns som snabbval, och lunch går att lägga till en vardag. Här väljs också vilka som äter. Från onsdag visas nästa vecka. (#31)
- Claude föreslår veckan utifrån hushållets gamla veckor och rätter, vilka som äter och veckans önskemål. Varje dag kan bytas med ett tryck, och ett byte kan ångras. Det som skrivits för hand ligger kvar när hela veckan föreslås på nytt. (#32)
- Ny flik Handla med veckans inköpslista: ingredienserna ur veckans rätter, rätt för rätt, och egna varor. Det man bockar av hamnar i korgen, kan ångras och syns på allas telefoner. (#36)
- Claude gör inköpslistan: räknar om till veckans portioner, slår ihop samma vara från flera rätter och sorterar efter butikens avdelningar, med det som brukar finnas hemma sist. Rätter med bara namn får gissade ingredienser, som skrivs in i rätten och kan rättas. Ändras veckan erbjuder appen att uppdatera listan. (#37)
- Det som ligger i korgen kommer inte tillbaka när listan görs om, även om varan heter något annat den gången eller listan görs utan Claude. (#42)
- En dag som skrivs för hand medan Claude föreslår veckan står kvar, och ändras veckan medan listan görs erbjuder appen att uppdatera den. (#49)
- En bock, en dag, vilka som äter, en egen vara, en ny rätt eller en regel sparas i bakgrunden utan att sidan laddas om, så inget på sidan hoppar. (#43)
- Öppnas appen igen en ny dag visar den rätt vecka direkt, och det som pågår för en vecka syns inte på den andra. (#51)
- Rutan om att en ny version finns kommer tillbaka när en ångra-ruta har tagit dess plats en stund. (#52)
- Tillbaka till Nytt recept efter att ett recept sparats läser inte in länken en gång till. (#52)
- Recept läses bara in från länkar som börjar med https://, så att sidan inte kan ändras på vägen. (#53)

## 0.2.0

- Appen har fått en databas för recept och veckomenyer. Den syns inte i appen än. (#18)

## 0.1.0

- Första versionen: startsidan med appens namn och versionen längst ner. (#3, #5)
- Kommer en ny version medan appen är öppen visas "Ny version finns" med knappen "Ladda om". (#5)

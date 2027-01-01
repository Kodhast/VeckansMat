# 0035. Receptraden känns igen på sin text

- **Status:** Beslutat
- **Datum:** 2027-01-01

## Sammanhang

Enligt 0017 är en vara de receptrader den täcker, och raden pekades ut med sin plats i rätten.
Lades en rad till ovanför en som låg i korgen fick den nya raden den gamlas plats, togs för redan
köpt och saknades på listan. 0017 säger "hellre för mycket på listan än något som saknas"; här blev
det tvärtom. Ägaren godkände planen i #307 2027-01-01.

## Beslut

**Ersätter radens plats i 0017:** en vara täcker en rad när rätten och radens text är desamma.
Texten sparas med varan när listan görs (`shopping_item_source.raw`). Har rätten flera rader med
samma text skiljs de åt med sin ordning sinsemellan (`repeat`), så att två "2 dl grädde" är två.

## Följder

- En ny rad hamnar alltid på listan, och det som ligger i korgen kommer inte tillbaka när bara
  ordningen ändrats.
- Skrivs en rad om är den en ny rad. Ändras "400 g torsk" till "500 g torsk" står torsken på listan
  igen fast den ligger i korgen. Har varan en mängd eller text ändrad för hand står den kvar bredvid
  den nya, utan fråga.
- Rader som sparades innan texten fanns känns igen på sin plats, som förut.
- En vara ändrad för hand (0027) vars rätt fått en rad till för samma vara frågar "Rätterna har
  ändrats". "En ny rätt" sägs bara när det är en ny rätt.

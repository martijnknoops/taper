# Opdracht: bovenste blok van de homepage rustiger (21 december 2026)

Goedgekeurd door Martijn op 21 december 2026. Werk op `fase-12-paginas-ux-testkoppeling`. Geen em-dashes in teksten.

## Probleem

Rechts in het bovenste blok staat de openingszin met daaronder de volledige korte feiten (4 alinea's grijze tekst). Te veel tekst,
en de knoppen staan bijna tegen de laatste zin.

## 1. Rechterkolom van het bovenste blok (`app/(site)/page.tsx`)

Van boven naar onder:
1. Openingszin, iets groter dan nu (zelfde tekst): "Je route op de kaart, met je cijfers en een kort verhaal. Voor jezelf of als cadeau."
2. Vier korte feiten als lijst (`<ul>`, `data-testid="home-feiten"`): op desktop twee kolommen, op gsm één kolom. Rustige stijl
   (geen kaarten, geen schaduwen), klein accentteken of streepje in de huisstijl mag.
   - "Vanaf € 45": bedrag uit `PRICES.poster['30x40']` via `formatEuro` (laagste posterprijs berekenen, niet hardcoderen).
   - "30 × 40 of 50 × 70 cm"
   - "Met of zonder houten lijst"
   - "Gratis geleverd in België en Nederland, binnen 14 dagen": het aantal dagen uit `GENERAL_DELIVERY.maxDays`. Is
     `GENERAL_DELIVERY` null, toon dan "Gratis geleverd in België en Nederland".
3. Knoppen "Maak je poster" en "Geef het cadeau", met duidelijk meer ruimte erboven (ongeveer 32 px; gebruik de bestaande
   spacing-schaal).

`<ShortFacts>` verdwijnt uit dit blok.

## 2. Korte feiten lager op de homepage

- Nieuwe sectie "In het kort" lager op de homepage (na de bestaande secties, vóór de footer of vóór de FAQ als die op de
  homepage staat), met `<ShortFacts>` (de alinea's). Niet verbergen met CSS.
- `/formaten`, `/zone-2` en `/vragen` blijven `<ShortFacts>` tonen zoals nu.

## 3. Controle

- Gsm (375 px) en desktop: geen tekst tegen de knoppen, lijst leesbaar, titel links blijft onderaan uitgelijnd.
- Screenshots van beide breedtes maken en in het verslag vermelden waar ze staan.
- Tests die `data-testid="kort"` op de homepage verwachten, aanpassen (nu in de sectie "In het kort").
- Lint en tests groen, commit. Martijn pusht zelf.

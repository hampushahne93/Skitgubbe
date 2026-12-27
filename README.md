# Vändtia

Kortspelet Vändtia i 3D. Spela mot bottar eller med polarna via en inbjudningslänk. Man kan hoppa in i ett parti som redan är igång.

## Köra på Render
Web Service, Build Command `npm install`, Start Command `npm start`. Inga miljövariabler behövs.

## Köra på egen dator
`npm install` och `npm start`, öppna sedan http://localhost:3000

## Ändra i spelet
Klientkoden ligger i `src/`. Efter en ändring: `npm install --include=dev` och `npm run bundle`. Tester: `npm test`.

## Tack till
- Figurer och rörelser: Microsoft Rocketbox (MIT), se `LICENS-Rocketbox.txt`
- Kortmotiv: Byron Knoll, Vector Playing Cards (public domain)
- 3D-motor: three.js (MIT)
- Möbler, växter och ytmaterial: Poly Haven (CC0)
- Typsnitt: Bricolage Grotesque (SIL Open Font License)

## Regler i den här versionen
Före start får lika kort staplas på de öppna, upp till fyra, och man drar nytt. Lägst kort börjar. 2:an går på allt och samma spelare lägger ett kort till. 10:an och fyra lika i rad vänder högen och ger en ny tur. Kan man inte lägga får man chansa med ett kort från draghögen, annars tar man upp högen. Man får också chansa när bara en 2:a eller 10:a går. Man får inte gå ut på en 2:a eller 10:a. 7:an är ett vanligt kort.
Reglerna finns i `server/rules.js` och `server/room.js`.

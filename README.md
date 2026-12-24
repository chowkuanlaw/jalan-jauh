# Jalan Jauh

A browser driving game on a 24 km Malaysian road: lake, rainforest, kampung, highland pass and sunset coast. Drive freely, race five rivals or run a timed trial.

Jalan Jauh is a Malaysian version of **[Strada](https://github.com/Leonxlnx/Strada)** by Leonxlnx and contributors, used under the [MIT licence](LICENSE). The engine, road, scenery, sound and the three Verona cars are their work.

**[Play it](https://jalan-jauh.vercel.app)**. The landing page is at `/`, the game at `/play`. Link straight to a stage with `/play?stage=1` to `5`, a car with `/play?car=0` to `3`, or a mode with `/play?mode=race` or `trial`.

## What is different here

- Traffic, start position, overtaking and road signs follow **left-hand driving**
- Malaysian yellow diamond warning signs and black number plates with white characters
- Towns rebuilt with shophouses and five-foot ways, timber stilt houses, a surau and menara, a welcome gateway, coconut palms and Malay shop signs
- Six renamed stages: Tasik Kenyir, Hutan Belum, Kampung Muara, Lembah Bertam, Banjaran Titiwangsa and Pantai Senja
- No snow on the mountain pass, green ranges, and km/h by default
- A fourth car, the **Rimau Halilintar LM**, a Le Mans-style racer
- A Merdeka livery in blue, white and red, and the Jalur Gemilang at the final lighthouse

Place names are used for atmosphere. The road is fictional. The shop names are invented. The castle, lighthouse, distant hillside villages, forest trees and the cockpits (steering wheel on the left) are still those of the original game.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake and reverse |
| A D / ← → | Steer |
| Space | Handbrake |
| C | Camera |
| V | Cruise |
| R | Repair |
| P | Photo mode |
| Esc | Menu, including the garage |

Gamepads and touch screens work too.

## Development

Node 22 or later.

```sh
npm install
npm run dev      # local server
npm run build    # production files in dist/
npm test         # 400 checks
```

`npm run build` makes a static site. The private two-player drive needs the original server and is not part of this version.

## Credits

- **Strada** © its contributors, [MIT](LICENSE). The original documentation is in [their repository](https://github.com/Leonxlnx/Strada)
- **Halilintar LM body**: "[FREE Concept Car 039 - public domain (CC0)](https://sketchfab.com/3d-models/free-concept-car-039-public-domain-cc0-f17b9d37e0e34f15b4c2e417a98f5ed6)" by Unity Fan. The author dedicates it to the public domain. Sketchfab lists it under its Free Standard licence. It was converted to the game's format, simplified and given a number plate
- [three.js](THREE-LICENSE.txt) and [qrcode-generator](QR-LICENSE.txt), both MIT
- [Overpass](https://github.com/RedHatOfficial/Overpass) typeface on the landing page, SIL Open Font License

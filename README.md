# Drop It

**A free demolition game that runs in your browser.** Place the charges, pick the order they go off, push the plunger. Get it right and the building comes straight down. Get it wrong and it just stands there while people make fun of you.

### [▶ Play it now: drop-it-game.pages.dev](https://drop-it-game.pages.dev)

No download, no sign-up, no ads. Works best on a computer.

[![Glass Tower coming down, then a giant cat knocking over Brick House](release/trailer/drop-it.gif)](release/trailer/drop-it-wide-trailer.mp4)

[Watch the trailer with sound](release/trailer/drop-it-wide-trailer.mp4) (28 seconds)

## How to play

1. **Pick a building** in the city. New here? The training yard teaches you in a few minutes.
2. **Place charges** on the yellow rings. They fire in the order you place them. Drag across several and they go off together.
3. **Push the plunger** and watch it fall. You can look from the street, the roof, a drone or from inside.
4. **Earn up to three stars.** Land it in the marked zone, spare the houses next door, stay in budget.

## What's in it

- **15 buildings.** Some normal (Harbour House, Brick House, Pencil Office, Glass Tower), some not (an upside-down pyramid, a giant chair, a robot, a mushroom).
- **Chaos mode.** A giant cat, a rubber duck, a bowling ball, a wrecking ball, a meteor, a tornado, a UFO and more.
- **Easy, Normal and Hard.**
- **The building decides.** A load model works out which columns still carry the house after each charge, so your plan is what brings it down.

![The giant cat hits Brick House](release/trailer/drop-it-thumbnail.png)

## How it's built

JavaScript with [three.js](https://threejs.org) for the picture and [Rapier](https://rapier.rs) for the physics. The sounds are made in code. Everything is packed into one HTML file, so the built game also opens with a double click, without internet.

This game was made with the help of AI tools.

### Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
cd pro
npm install
npm run build -- ../drop-it.html   # one file, open it in your browser
npm test                           # rules, load model and levels, takes a few minutes
```

### Where things are

| Folder | What is in it |
|---|---|
| `pro/src/sim` | load model and falling |
| `pro/src/game` | levels, rules, stars, chaos mode |
| `pro/src/look` | buildings, fire, dust, glass, light |
| `pro/src/film` | the cameras that film the fall |
| `pro/src/menu`, `pro/src/ui` | city menu, panels, sounds of the buttons |
| `pro/test` | tests |
| `pro/tools` | checks in a real browser, recording, measuring |
| `roblox` | an unfinished version for Roblox |

## Credits

Photo textures come from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com) (CC0). Fonts are Rubik and Archivo Black (SIL Open Font License). The full list is in [SOURCES.md](SOURCES.md).

# Sources (the web page `release/drop-it-pro.html`)

Every picture, texture, model, sound, font and library in the built page. Checked 2026-12-25 against the esbuild input list of `pro/src/main.js`.

## Photo Textures (`pro/assets/`)

All 1K JPG PBR sets (diffuse, OpenGL normal, roughness) are from Poly Haven (https://polyhaven.com), licence CC0 1.0 (https://polyhaven.com/license), also listed in `pro/assets/SOURCES.md`:

| Files | Asset | Source | Licence |
|---|---|---|---|
| `pro/assets/concrete_diff.jpg`, `concrete_nor.jpg`, `concrete_rough.jpg` | `concrete_wall_004` | https://polyhaven.com/a/concrete_wall_004 | CC0 1.0 |
| `pro/assets/brick_diff.jpg`, `brick_nor.jpg`, `brick_rough.jpg` | `red_brick_03` | https://polyhaven.com/a/red_brick_03 | CC0 1.0 |
| `pro/assets/plaster_diff.jpg`, `plaster_nor.jpg`, `plaster_rough.jpg` | `plastered_wall_04` | https://polyhaven.com/a/plastered_wall_04 | CC0 1.0 |
| `pro/assets/asphalt_diff.jpg`, `asphalt_nor.jpg`, `asphalt_rough.jpg` | `asphalt_02` | https://polyhaven.com/a/asphalt_02 | CC0 1.0 |
| `pro/assets/rubble_diff.jpg`, `rubble_nor.jpg`, `rubble_rough.jpg` | `gravel_floor_02` | https://polyhaven.com/a/gravel_floor_02 | CC0 1.0 |
| `pro/assets/metal_diff.jpg`, `metal_nor.jpg`, `metal_rough.jpg` | `rusty_metal_02` | https://polyhaven.com/a/rusty_metal_02 | CC0 1.0 |
| `pro/assets/wood_diff.jpg`, `wood_nor.jpg`, `wood_rough.jpg` | `wood_floor_worn` | https://polyhaven.com/a/wood_floor_worn | CC0 1.0 |
| `pro/assets/bark_diff.jpg`, `bark_nor.jpg`, `bark_rough.jpg` | `bark_brown_02` | https://polyhaven.com/a/bark_brown_02 | CC0 1.0 |
| `pro/assets/pave_diff.jpg`, `pave_nor.jpg`, `pave_rough.jpg` | `concrete_pavement_02` | https://polyhaven.com/a/concrete_pavement_02 | CC0 1.0 |
| `pro/assets/grass_diff.jpg`, `grass_nor.jpg`, `grass_rough.jpg` | `Grass004` (ambientCG) | https://ambientcg.com/a/Grass004 | CC0 1.0 |
| `pro/assets/grass_tuft.webp` | `Foliage006` (ambientCG) | https://ambientcg.com/a/Foliage006 | CC0 1.0 |
| `pro/assets/leaf_broad.webp` | `LeafSet005` (ambientCG) | https://ambientcg.com/a/LeafSet005 | CC0 1.0 |
| `pro/assets/leaf_conifer.webp` | `LeafSet019` (ambientCG) | https://ambientcg.com/a/LeafSet019 | CC0 1.0 |

## Procedural Textures & Shaders

| Asset | File | Source | Licence |
|---|---|---|---|
| Roof tiles (`clay`, `slate`), chain-link (`mesh`), stained glass (`stained`), painted signs (`bakerySign`, `houseSign`, `siteSign`, `schoolSign`, `shopSign`, `boathouseSign`), broken stone (`broken`), `wallpaper`, `tile`, `parquet`, `panel`, `louvre`, `officeFloor`, `skyGlassTex`, `waterTex` | `pro/src/look/materials.js` | made by our own code | project code |
| World-space weathering, worn asphalt/puddles, mown grass, worn road lines, non-teal neighbour glass & dust-coating shaders | `pro/src/look/materials.js`, `pro/src/look/bodies.js` | made by our own code | project code |
| Dust puff normal/alpha atlas (`puffAtlas`), light shafts | `pro/src/look/fx.js` | made by our own code | project code |
| Moving pictures of fire, smoke and dust: `blast_ball_*`, `blast_torn_*`, `blast_jet_*` (`_light`, `_fire`, `_move`, .webp) | `pro/assets/`, shown by `pro/src/look/blast/fireball.js` | made by our own code: a gas simulation (`pro/tools/look-blast-sim.mjs`) and its packer (`pro/tools/look-blast-pack.mjs`) | project code |
| Blast flash, air bend, glass, window bars, lumps, sparks | `pro/src/look/blast/*.js`, `pro/src/look/post.js` | made by our own code | project code |
| Room behind broken panes (`roomTex`), broken pane shapes (`HOLES`), blast screens with netting (`buildScreens`) | `pro/src/look/site.js` | made by our own code | project code |
| Multi-species volumetric trees, shrubs, wind & blast shock (`buildTrees`), ground kerbs/drains/grass blades (`buildGroundDetails`), menu-city daylight neighbours & procedural facades/roofs (`world/neighbours.js`), street props & shop signs (`world/props.js`), layered blue-hazed skyline & coastal ridges (`world/distance.js`) | `pro/src/look/world/**` | made by our own code | project code |
| Load-band pattern textures (`bandTexture`), delay/load badges (`textSprite`) | `pro/src/look/marks.js` | made by our own code | project code |
| Column/core grid stencil texture (`labelMesh`) | `pro/src/look/view.js` | made by our own code | project code |
| Procedural sky dome & PMREM environment | `pro/src/look/sky.js` | made by our own code | project code |
| Post-processing (SSAO, bloom, ACES filmic tone map, DoF) | `pro/src/look/post.js` | made by our own code | project code |

## 3D Models & Geometry

| Asset | File | Source | Licence |
|---|---|---|---|
| Buildings, facades, curtain-wall skyscrapers, steel outrigger belt trusses, stepped glazed crowns & spire masts, balconies, cores, stairs, interiors, roofs, water tanks & laundry equipment | `pro/src/look/harbour.js`, `pro/src/look/geo.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |
| Shattered slab archetypes, brick rubble heaps, broken faces, bent rebar | `pro/src/look/bodies.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |
| Office-tower shattered spandrel, mullion, furniture & snapped column rebar assemblies | `pro/src/look/bodies.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |
| Site, streets, fence, excavator, water cannon, van, hut, skips, neighbours, trees, skyline, hills, damage scars | `pro/src/look/site.js` | made by our own code (Three.js primitives & `ConvexGeometry`) | project code (Three.js: MIT) |
| Pencil Office dense instanced town district, parks, parking lots, parked cars, tram depot (`buildPencilDistrict`) & Glass Tower civic district, square, office blocks, park, pond, piers, boats & boat house (`buildSkyscraperDistrict`) | `pro/src/look/site.js` | made by our own code (Three.js primitives & `ConvexGeometry`) | project code (Three.js: MIT) |
| Toy charges, load bands, cut caps, selection outlines | `pro/src/look/marks.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |
| Rubble lumps, glass shards, sparks, paper | `pro/src/look/fx.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |

## Sound

| Asset | File | Source | Licence |
|---|---|---|---|
| Blast crack, boom, house echoes, glass rain, groaning, roar and landing (Web Audio oscillators + filtered noise, no recordings) | `pro/src/look/sound.js` | made by our own code | project code |

## Fonts

The lettering of the game is embedded in the page (`build.mjs`), cut down to the characters the game shows. Licence text: `pro/assets/fonts/OFL.txt`.

| Font | File | Source | Licence |
|---|---|---|---|
| Rubik 500 and 700 | `pro/assets/fonts/rubik-500.woff2`, `rubik-700.woff2` | Google Fonts, The Rubik Project Authors (github.com/googlefonts/rubik) | SIL Open Font License 1.1 |
| Archivo Black | `pro/assets/fonts/archivo-black-400.woff2` | Google Fonts, The Archivo Black Project Authors (github.com/Omnibus-Type/ArchivoBlack) | SIL Open Font License 1.1 |
| Signs (stars, ticks, arrows, triangles) | `pro/assets/fonts/signs.ttf` | made by our own code (`pro/tools/make-signs.mjs`) | project code |

Shop signs painted on houses in the world still request system fonts by CSS family name:

| Font stack | Used in | Source | Licence |
|---|---|---|---|
| `Georgia, serif` | `pro/src/look/materials.js` (`sign`) | Host OS / browser system font (not bundled) | not known (depends on host OS/browser) |

## Interface sound and drawings

| Asset | File | Source | Licence |
|---|---|---|---|
| Interface sounds (Web Audio oscillators) | `pro/src/ui/sound.js` | made by our own code | project code |
| Clipboard, plunger, gauge, plan drawings (CSS, canvas) | `pro/index.html`, `pro/src/ui/` | made by our own code | project code |

## Libraries inside the built page

| Library | Version | Parts in the page | Licence | Licence text |
|---|---|---|---|---|
| three.js (© 2010-2026 three.js authors) | 0.188.0 | `three.core.js`, `three.module.js`, addons `ConvexHull`, `ConvexGeometry`, `BufferGeometryUtils` | MIT | `pro/node_modules/three/LICENSE` |
| Rapier (`@dimforge/rapier3d-deterministic-compat`, Dimforge) | 0.21.0 | JavaScript glue and the WebAssembly, as base64 | Apache-2.0 | `pro/node_modules/@dimforge/rapier3d-deterministic-compat/LICENSE` |

Rust crates compiled into Rapier's WebAssembly. Names and versions come from file paths left in the binary, so **the list may be incomplete**. Their licences were **not** read (no licence file is in the npm package); the column is from general knowledge, to be checked at each crate's page on crates.io:

| Crate | Licence (not verified) |
|---|---|
| parry3d 0.31.1, nalgebra 0.35.0 | Apache-2.0 |
| glam 0.33.10, indexmap 2.14.2, hashbrown 0.17.1, smallvec 1.16.2, once_cell 1.21.4, ena 0.14.4, web-time 1.1.0, js-sys 0.3.106 | MIT or Apache-2.0 |
| glamx 0.3.1 | not known |

**Build tools, not shipped:** esbuild 0.28.2 (MIT, `pro/node_modules/esbuild/LICENSE.md`), playwright-core 1.66.1 (tests only).

## Not known or missing

1. Licence texts of three.js and Rapier are inside the built page since 25 December (`pro/build.mjs`, block `licences`). The notices of the Rust crates (below) are still missing.
2. Licences of the Rust crates (above) and whether any has a NOTICE file; the Rust standard library is inside too.
3. System font licences on the player's device (we ship none).
4. Not covered here: the old pages `release/drop-it-live*.html`, the clips and pictures in `release/`, and the Roblox place (it uses Roblox's built-in sound `impact_explosion_03.mp3` and BuilderSans font, under Roblox's terms).


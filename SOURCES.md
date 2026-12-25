# Sources (`pro/src/look`)

Every picture, texture, model, sound, and font used by `pro/src/look`.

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

## Procedural Textures & Shaders

| Asset | File | Source | Licence |
|---|---|---|---|
| Roof tiles (`clay`, `slate`), chain-link (`mesh`), stained glass (`stained`), painted signs (`bakerySign`, `houseSign`, `siteSign`, `schoolSign`, `shopSign`), broken stone (`broken`), `wallpaper`, `tile`, `parquet`, `panel`, `louvre`, `officeFloor` | `pro/src/look/materials.js` | made by our own code | project code |
| World-space weathering & dust-coating shaders | `pro/src/look/materials.js`, `pro/src/look/bodies.js` | made by our own code | project code |
| Dust puff normal/alpha atlas (`puffAtlas`), blast radial glow (`glow`), light shafts | `pro/src/look/fx.js` | made by our own code | project code |
| Tree leaf card (`leaf`), distant skyline facade textures (`bandTex`, `finTex`, `decoTex`, `curtainTex`) | `pro/src/look/site.js` | made by our own code | project code |
| Load-band pattern textures (`bandTexture`), delay/load badges (`textSprite`) | `pro/src/look/marks.js` | made by our own code | project code |
| Column/core grid stencil texture (`labelMesh`) | `pro/src/look/view.js` | made by our own code | project code |
| Procedural sky dome & PMREM environment | `pro/src/look/sky.js` | made by our own code | project code |
| Post-processing (SSAO, bloom, ACES filmic tone map, DoF) | `pro/src/look/post.js` | made by our own code | project code |

## 3D Models & Geometry

| Asset | File | Source | Licence |
|---|---|---|---|
| Buildings, facades, balconies, cores, stairs, interiors, roofs, water tanks & laundry equipment | `pro/src/look/harbour.js`, `pro/src/look/geo.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |
| Shattered slab archetypes, brick rubble heaps, broken faces, bent rebar | `pro/src/look/bodies.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |
| Site, streets, fence, excavator, water cannon, van, hut, skips, neighbours, trees, skyline, hills, damage scars | `pro/src/look/site.js` | made by our own code (Three.js primitives & `ConvexGeometry`) | project code (Three.js: MIT) |
| Toy charges, load bands, cut caps, selection outlines | `pro/src/look/marks.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |
| Rubble lumps, glass shards, sparks, paper | `pro/src/look/fx.js` | made by our own code (Three.js primitives) | project code (Three.js: MIT) |

## Sound

| Asset | File | Source | Licence |
|---|---|---|---|
| Blast booms and collapse rumbles (Web Audio oscillator + filtered noise) | `pro/src/look/sound.js` | made by our own code | project code |

## Fonts

No font files are bundled in `pro/src/look`. Canvas textures request system/browser fonts by CSS family name:

| Font stack | Used in | Source | Licence |
|---|---|---|---|
| `"Arial Narrow", Arial` | `pro/src/look/view.js` (`labelMesh`) | Host OS / browser system font (not bundled) | not known (depends on host OS/browser) |
| `Georgia, serif` | `pro/src/look/materials.js` (`sign`) | Host OS / browser system font (not bundled) | not known (depends on host OS/browser) |
| `Arial` | `pro/src/look/marks.js` (`textSprite`) | Host OS / browser system font (not bundled) | not known (depends on host OS/browser) |

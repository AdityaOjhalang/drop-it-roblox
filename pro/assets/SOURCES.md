# Textures

All from Poly Haven (https://polyhaven.com), licence CC0 (https://polyhaven.com/license), 1K JPG: diffuse, normal (OpenGL), roughness.

| file prefix | asset | page |
|---|---|---|
| concrete | concrete_wall_004 | https://polyhaven.com/a/concrete_wall_004 |
| brick | red_brick_03 | https://polyhaven.com/a/red_brick_03 |
| plaster | plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 |
| asphalt | asphalt_02 | https://polyhaven.com/a/asphalt_02 |
| rubble | gravel_floor_02 | https://polyhaven.com/a/gravel_floor_02 |
| metal | rusty_metal_02 | https://polyhaven.com/a/rusty_metal_02 |
| wood | wood_floor_worn | https://polyhaven.com/a/wood_floor_worn |
| bark | bark_brown_02 | https://polyhaven.com/a/bark_brown_02 |
| pave | concrete_pavement_02 | https://polyhaven.com/a/concrete_pavement_02 |

Ground PBR & foliage alpha cutouts from ambientCG (https://ambientcg.com), licence CC0 1.0 (https://ambientcg.com/license), downscaled and packed as JPG / RGBA WebP:

| file | asset | page |
|---|---|---|
| grass_diff/nor/rough.jpg | Grass004 (lawn grass PBR) | https://ambientcg.com/a/Grass004 |
| grass_tuft.webp | Foliage006 (grass blades alpha) | https://ambientcg.com/a/Foliage006 |
| leaf_conifer.webp | LeafSet019 (conifer needle sprays) | https://ambientcg.com/a/LeafSet019 |

`blast_*.webp` (9 files): made by our own code, `tools/look-blast-sim.mjs` and `tools/look-blast-pack.mjs`. No outside material.

Dust cloud (`src/look/dust/`): own code, its noise is made while the page runs. Photos of real demolitions were only looked at; none is in the page, in Git or in `release/`.

Also drawn by our own code while the page runs, no outside material: the leaf sprays of the broad-leaved trees (`src/look/world/trees.js`), the wear of the car park (patches, oil, tyre marks, wet and dusty places, faded lines: `src/look/world/ground.js`, `src/look/materials.js`), the towers of the far city (`src/look/world/towers.js`, made up, no real building) and the noise that tears the edges of fire and smoke (`src/look/blast/fireball.js`).

// The wreck of the Brick House, for the eye only: the frame of the concrete house (wreck/concrete) with its own material. Bearing walls of brick tear in
// steps along the joints, the front comes off in plates that tip out and burst where they land, into lumps and single bricks. Floors are timber: boards
// break with splinters, many hang a while before they slide. No steel. What it is cut into is in pieces.js; when and how it moves is the same plan.
import * as THREE from 'three';
import { rock } from '../../pieces.js';
import { createConcrete } from '../concrete/index.js';
import { brickRules } from './pieces.js';
import { burst, replan, shed } from './plan.js';

export const isBrick = (o) => (o?.id ?? o?.style) === 'brick-house';

/** a geometry with its colour times this one */
const tinted = (g, c) => { const n = g.attributes.position.count, col = g.attributes.color?.array ?? new Float32Array(n * 3).fill(1); for (let i = 0; i < n * 3; i++) col[i] *= c[i % 3]; g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
const box = (x, y, z, c) => tinted(new THREE.BoxGeometry(x, y, z).toNonIndexed(), c);

const BRICK = {
  rules: brickRules, replan, shed, burst,
  aim: 30, late: 70, // its fall is short: pieces are aimed late too, and none comes loose just before the end
  hold: true, // a front piece that does not go early bends only when its floor breaks
  push: 0.4, // a brick front is heavy and holds badly: it tips and drops near its wall
  hang: 0.4, // timber floors hang on their beams more often than concrete ones on their steel
  /** broken brick: its own red, fresh and lighter where it broke; timber and mortar keep the colour of their piece */
  stone: (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(1.05, 1.55, cState.y);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.1;'); },
  dusty: 'vec3(0.43, 0.34, 0.29)', // red-brown to beige: brick and mortar dust
  hill: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.55) * vec3(1.0, 0.7, 0.58) * 1.4;',
  /** the loose stuff: where a floor is crushed lumps, crumbs and boards; where a piece of wall lands lumps and single bricks jump out of it */
  kinds: (lr) => [
    { geo: tinted(rock(lr, 0.8), [1, 0.56, 0.42]), n: 9, size: [0.25, 1.0], out: [1, 7] },
    { geo: tinted(new THREE.TetrahedronGeometry(0.6, 0), [0.9, 0.62, 0.5]), n: 14, size: [0.1, 0.35], out: [2, 11] },
    { geo: box(1, 0.05, 0.17, [1, 1, 1]), n: 3.6, size: [0.9, 2.4], out: [1, 6], m: 'wood' },
    { geo: box(1, 0.3, 0.48, [1, 0.5, 0.36]), n: 26, size: [0.2, 0.3], out: [1.5, 6], on: ['block', 'wall'] },
    { geo: tinted(rock(lr, 0.7), [1, 0.54, 0.4]), n: 9, size: [0.3, 0.75], out: [1, 4.5], on: ['block', 'wall'] },
  ],
};

/** as createConcrete, for the Brick House */
export const createBrick = (o) => createConcrete({ ...o, kind: BRICK });

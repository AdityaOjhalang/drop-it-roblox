// BLOCKBUSTER: cuts, strong contrast in size: far, inside, street, close, falling, street, and the silence of the first place again.
// All cameras stand to the left and in front of the tower, so the sun is behind it or beside it and the house never changes sides.
import { stillsOf } from './stills.js';
import { TERRACE } from '../look/world/terrace.js';

export const plan = (...a) => stillsOf(moments)(...a);

function moments(f, { roof, when, waves, lean }) {
  const H = f.high, first = waves[0], w = waves[1] ?? waves[0], breaks = when(0.89), rush = when(0.71), out = lean.z, top = roof(rush);
  const { x, z, floor, look } = TERRACE, far = { pos: [x - look[0] * 9, floor + 1.4, z - look[1] * 9], at: [0, H * 0.685, 0], fov: 12.3 };
  // the same place, but the camera has risen over their heads: the dust lies low in the streets, from the first height the roofs hide it
  const over = { pos: [x - look[0] * 12, floor + 2.6, z - look[1] * 12], at: [0, 46, 0], fov: 14 };
  const s = f.floors[first.storey]; // the floor on which the first charges sit
  return [
    { name: 'far', line: 'Half a kilometre away: people on a roof, and the tower', tick: 0, ...far },
    { name: 'inside', line: 'Inside: the charges on a column, the city behind the glass', tick: Math.max(0, first.tick - 6), pos: [10.6, s + 2.0, -1.2], at: [13.2, s + 1.05, -5.0], fov: 60 },
    { name: 'street', line: 'From the street: the charges run through the floors', tick: w.outer + 5, pos: [-69.4, 1.4, 96 + out * 0.3], at: [-22, 42, 0], fov: 56 },
    { name: 'break', line: 'Slow motion: the floors fold', tick: breaks, pos: [-73, 34, 66], at: [-4, 38, out * 0.1], fov: 42 },
    { name: 'falling', line: 'Falling beside the facade, the streets come up', tick: rush, pos: [top[0] - 22, top[1] - 1, top[2] + 21], at: [top[0] - 7, top[1] * 0.38, top[2] * 0.5 + 1], fov: 72 },
    { name: 'dust', line: 'The street: the dust front takes one car after the other', tick: f.land + 172, pos: [-147, 2.9, -46.5], at: [-60, 9, -47.5], fov: 42 },
    { name: 'gap', line: 'Silence. The same roof, the same people, no tower', tick: Math.min(f.end, f.land + 350), ...over },
  ];
}

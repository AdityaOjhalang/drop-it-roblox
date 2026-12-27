// ONE TAKE: a drone, no cut. The city with its highest tower, round the tower while the charges run, back and down with the fall,
// ahead of the dust, and up again to the first view, in which the tower is missing.
// It stays on the sunny side, in front and to the right: over the roof with the water tanks, over the square and the right avenue. No house
// stands in this air between the six places. The longest way, 1 to 2 and 5 to 6, is 130 m in 5 s.
import { stillsOf } from './stills.js';

export const plan = (...a) => stillsOf(moments)(...a);

function moments(f, { roof, when, waves, lean }) {
  const H = f.high, w = waves[1] ?? waves[0], give = when(0.85), sink = when(0.44), out = lean.z; // out: metres that the house comes forward
  const city = { pos: [97.5, H * 0.7, 200], at: [-6, H * 0.45, 0], fov: 64 };
  return [
    { name: 'city', line: 'The city: one tower stands above all others', tick: 0, ...city },
    { name: 'approach', line: 'Gliding round it at half its height, on the sunny side', tick: 0, pos: [84, H * 0.44, 70], at: [-12, H * 0.39, 0], fov: 66 },
    { name: 'charges', line: 'Same flight: the charges jump from floor to floor, round both corners', tick: w.outer + 5, pos: [40, w.y + 3, 104 + out * 0.4], at: [0, w.y + 3, out * 0.1], fov: 64 },
    { name: 'gives way', line: 'Back and down: the shaft folds, the top comes after it', tick: give, pos: [58 + out * 0.3, H * 0.24, 118 + out * 0.6], at: [2, roof(give)[1] * 0.45, out * 0.2], fov: 66 },
    { name: 'wave', line: 'Low over the avenue, ahead of the dust', tick: sink, pos: [70 + out * 0.1, 13, 122 + out * 0.6], at: [12, 27, out * 0.3], fov: 66 },
    { name: 'gap', line: 'Up again to the first view: the tower is missing', tick: Math.min(f.end, f.land + 310), ...city },
  ];
}

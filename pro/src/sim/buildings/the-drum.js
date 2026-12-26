// Pure data. Level 7: a round, empty car park with a ramp winding up in the middle. Who only takes the columns gets a building that hangs in its spiral.
// Measures and numbers are those of the proof (proofs/drum/PROOF.md). The strength of the columns (column.use) is the sensitive one: 3 % weaker and every good plan loses. Every change has to be measured again.
// x+ is east (the park), x- west (the old vault), z+ south, z- north. Axes A to H go around the ring, A in the east, C in the south.
const R = 14.5, block = (id, name, goal, x, z, w, d) => ({ id, name, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, height: 9, goals: [goal] });
export default {
  id: 'the-drum', name: 'The Drum',
  // a round building: columns in two rings, inner and outer are their radii, the floors reach `edge` past them
  ring: { letters: 'ABCDEFGH', storeys: 10, height: 3.2, plate: 0.42, inner: 5.8, outer: 14, edge: 0.5 },
  floorMass: 0.75,
  column: { size: 0.6, mass: 3, use: [1.15, 0.5] }, // use: share of its strength an inner and an outer column carries on the ground floor when the ramp carries nothing. The same column on every floor
  // the spiral: one turn per storey, four quarters per turn, from radius r0 to r1. share: strength of a turn against all columns of its storey together
  ramp: { r0: 2.4, r1: 5, thick: 0.35, mass: 14, share: 1.3, charges: 2 },
  feel: { chain: 0.04, single: 0.6 }, // share of a landing that reaches the supports of a storey whose turn is whole: in a chain of turns, or alone
  ties: { bend: 400, bendColumn: 400, thud: 4, rubble: 0.3, drag: 4, most: 40, calm: 200, barTime: 1.5 },
  sides: { 'x+': 'east', 'x-': 'west', 'z+': 'south', 'z-': 'north' },
  neighbours: [
    block('east', 'Houses in the east', 'down', R + 14, 0, 12, 24), block('west', 'Houses in the west', 'down', -R - 14, 0, 12, 24), block('south', 'Houses in the south', 'down', 0, R + 14, 24, 12), block('north', 'Houses in the north', 'down', 0, -R - 14, 24, 12),
    block('vault-west', 'Houses in the west', 'vault', -R - 9, 0, 12, 24), block('vault-south', 'Houses in the south', 'vault', 0, R + 13, 24, 12), block('vault-north', 'Houses in the north', 'vault', 0, -R - 13, 24, 12),
  ],
  // round: a circle with this radius. Job 2: an old brick vault lies under the west side, only a fifth of the floors may come to rest on it
  zones: { down: { x0: -R - 5, x1: R + 5, z0: -R - 5, z1: R + 5, round: R + 5 }, vault: { x0: -5, x1: R + 25, z0: -R - 5, z1: R + 5 } },
  vault: { name: 'Old vault', x0: -R - 5, x1: -5, z0: -R - 5, z1: R + 5, goals: ['vault'] },
  goals: { down: { two: 85, three: 85, pile: 0.4 }, vault: { two: 80, three: 80, pile: 0.4 } },
  prices: { cut: 1000, push: 1300, remove: { ramp: 600 }, weaken: { column: 250 } },
};

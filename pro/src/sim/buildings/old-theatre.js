// Pure data. Level 6: an old, empty theatre. The front wall must stay, everything behind it must go.
// Measures and numbers are those of the proof (proofs/theatre/PROOF.md), moved so that the house stands around x = z = 0; only the workshop stands closer (4.7 m, so that the order counts more). Every change has to be measured again.
// x: along the street, A to D. z: the street lies in front of the wall (+z), the yard behind the stage tower (-z).
// Rows: 1 back wall of the stage tower, 2 stage opening, 3 middle of the hall, 4 and 5 foyer, then the front wall.
const side = { z0: -14.8, z1: 15.2, height: 12 };
export default {
  id: 'old-theatre', name: 'The old theatre',
  grid: { x: [-10.5, -3.5, 3.5, 10.5], z: [-14, -6, 1, 8, 14], letters: ['A', 'B', 'C', 'D'], numbers: ['1', '2', '3', '4', '5'], storeys: 6, height: 4.5, plate: 0.45 },
  // rows of different height: which axes of a row have a column, and up to which storey
  rows: [{ on: 'ABCD', to: 6, name: 'back wall' }, { on: 'ABCD', to: 6, name: 'stage opening' }, { on: 'AD', to: 4, name: 'hall' }, { on: 'ABCD', to: 4, name: 'foyer' }, { on: 'ABCD', to: 4, name: 'row behind the front' }],
  column: { size: 0.65, mass: 5, use: 0.42, least: 70 }, // use: share of its strength that a column carries at rest
  // floors between two rows. span: one plate across the whole house, on the outer columns. deep: a balcony, this deep, along both side walls
  plates: [
    { id: 'foyer', name: 'Foyer', say: 'foyer', rows: [3, 4], floors: [0, 1, 2, 3], load: 0.9 },
    { id: 'roof', name: 'Hall', say: 'hall roof', rows: [1, 2], floors: [3], load: 0.55, span: true }, { id: 'roof', name: 'Hall', say: 'hall roof', rows: [2, 3], floors: [3], load: 0.55, span: true },
    { id: 'balcony', name: 'Balcony', say: 'balcony', rows: [1, 2], floors: [0, 1], load: 0.8, deep: 4.5 }, { id: 'balcony', name: 'Balcony', say: 'balcony', rows: [2, 3], floors: [0, 1], load: 0.8, deep: 4.5 },
    { id: 'tower', name: 'Stage tower', say: 'stage tower', rows: [0, 1], floors: [1, 3, 5], load: 0.9 },
  ],
  ties: { barTime: 1.2, bend: 400, bendColumn: 400, thud: 4, rubble: 0.3, drag: 4, most: 40, calm: 300 },
  // the wall that is held: one strip per axis, 4 pieces high. extra: stone figures, balcony and canopy that hang out over the street (tonnes, metres in front of the middle of the wall)
  front: {
    name: 'front wall', z: 15.2, width: 7, thick: 0.9, storeys: 4, height: 4.5, density: 2,
    strips: [{ extra: 55, out: 1.2 }, { extra: 200, out: 1.45 }, { extra: 200, out: 1.45 }, { extra: 55, out: 1.2 }],
    tie: { force: 50, tear: 1.8 }, // tonnes until it yields, metres it stretches until it tears
    prop: { force: 60, at: 9, give: 0.5 }, // tonnes, height on the wall, metres until it breaks
    blow: 500, // tonnes x (m/s)^2 / 2 of rubble that the old masonry takes before it cracks
    bond: 60, // tonne metres that a strip can hand to each neighbour
  },
  neighbours: [
    { ...side, id: 'left', name: 'Left house', x0: -30, x1: -20 }, { ...side, id: 'right', name: 'Right house', x0: 20, x1: 30 },
    { id: 'workshop', name: 'Workshop', x0: -14, x1: 14, z0: -33.7, z1: -18.7, height: 6, goals: ['workshop'] },
  ],
  zones: { yard: { x0: -18, x1: 18, z0: -46, z1: 14.6 }, workshop: { x0: -18, x1: 18, z0: -18.7, z1: 14.6 } },
  goals: { yard: { two: 85, three: 90, pile: 0.5 }, workshop: { two: 85, three: 90, pile: 0.5 } },
  prices: { cut: 1000, push: 1300, untie: { tie: 300 }, prop: { prop: 1500 }, weaken: { column: 250 } },
};

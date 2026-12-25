// node tools/load-tall.mjs   the same rules with plain high frames: number of pieces, time, kind of fall
import harbour from '../src/sim/buildings/harbour-house.js';
import { addBuilding, checkPlan, createRun, getBuilding, loadSim } from '../src/sim/index.js';

/** 3 x 3 bays round a core. Strength grows with the number of floors, so the use at rest stays the same. */
export function tall(floors, floorsPerPiece, bay = 5) {
  const k = floors / 6 * (bay * bay) / 25, x = [-1.5, -0.5, 0.5, 1.5].map((v) => v * bay), h = floors * 3.2;
  const c = harbour.columns, col = (o) => ({ ...o, strength: o.strength * k * 1.1, size: 0.6 + floors / 60 });
  return {
    ...harbour, id: `tall-${floors}-${floorsPerPiece.join('')}`, name: `${floors} floors`, taper: 0.25,
    grid: { ...harbour.grid, x, z: x, letters: ['A', 'B', 'C', 'D'], numbers: ['1', '2', '3', '4'], storeys: floors, floorsPerPiece },
    columns: { mass: c.mass, inner: col(c.inner), edge: col(c.edge), corner: col(c.corner) },
    cores: [{ ...harbour.cores[0], bay: [1, 1], strength: 900 * k, mass: 30 }], walls: [], partitions: [], neighbours: [],
    zones: { footprint: { x0: -1.5 * bay - 4, x1: 1.5 * bay + 4, z0: -1.5 * bay - 4, z1: 1.5 * bay + 4 }, carpark: { x0: -20, x1: 20, z0: 0, z1: h + 15 } },
  };
}
const corePrep = (storeys) => storeys.flatMap((s) => [{ id: `S-${s}`, action: 'remove' }, { id: `K1-${s}`, action: 'weaken' }, { id: `K2-${s}`, action: 'weaken' }]);
const cut = (id, delay) => ({ id, type: 'cut', delay: Math.round(delay * 10) / 10 });
/** Middle first on the ground floor and every fourth storey. */
export function tallFold(b) {
  const S = b.grid.storeys, on = [0, ...Array(S).keys()].filter((s, i) => (i === 0 ? true : s > 0 && s % 4 === 0 && s < S - 1));
  const charges = on.flatMap((s, n) => b.members.filter((m) => m.storey === s && m.charges).map((m) => cut(m.id, n * 0.3 + (m.kind === 'core' ? 0 : m.pos[0] * m.pos[2] !== 0 && Math.abs(m.pos[0]) === Math.abs(m.pos[2]) ? 0.7 : 0.4))));
  return { building: b.id, goal: 'footprint', prep: corePrep([...Array(S).keys()]), charges };
}
/** Front row first on the ground floor, the back row stays as the hinge. */
export function tallLay(b) {
  const z = b.grid.z, d = (m) => (m.kind === 'core' ? (m.id[1] === '2' ? 0.7 : 1.4) : (3 - z.indexOf(m.pos[2])) * 0.7);
  return { building: b.id, goal: 'carpark', prep: corePrep([0]), charges: b.members.filter((m) => m.storey === 0 && m.charges && !(m.pos[2] === z[0])).map((m) => cut(m.id, d(m))) };
}
export const tallSets = [[12, [1]], [24, [1]], [24, [1, 1, 1, 1, 2]], [50, [1, 1, 2, 2, 3]], [50, [1, 1, 2, 2, 4, 5]], [50, [1]]];

if (process.argv[1]?.endsWith('load-tall.mjs')) {
  await loadSim();
  for (const [floors, per] of tallSets) {
    const b = addBuilding(tall(floors, per)), rest = Object.entries(checkPlan({ building: b.id, prep: [], charges: [] }).use).filter(([id]) => id[0] !== 'S').map((e) => e[1]);
    console.log(`${floors} floors, per piece ${per}: ${b.bodies.length} pieces, ${b.grid.storeys} storeys, highest use ${Math.round(Math.max(...rest) * 100)} %`);
    for (const [name, plan] of [['none', { building: b.id, prep: [], charges: [] }], ['fold', tallFold(b)], ['lay', tallLay(b)]]) {
      const t = performance.now(), run = createRun(plan); let worst = 0;
      while (!run.done) { const a = performance.now(); run.advance(1); worst = Math.max(worst, performance.now() - a); }
      const x = run.result;
      console.log(`  ${name.padEnd(5)} ${((performance.now() - t) / 1000).toFixed(1)} s for ${(run.ticks / 60).toFixed(1)} s, slowest tick ${worst.toFixed(0)} ms | ${x.how} ${x.side ?? ''} zone ${x.inZonePct.toFixed(0)} % height ${x.heightLeftPct.toFixed(0)} % moved ${x.move.map((v) => v.toFixed(0))} stars ${x.stars} | ${check(plan)}`);
    }
  }
  function check(plan) { const c = checkPlan(plan); return `${plan.charges.length} charges, prep: ${c.warning}`; }
}

// look.html: the view alone, with the load model's building and a ready plan, to look at and to photograph.
import { createView } from './view.js';
import { standIn, BRICK_HOUSE_TABLE, officeTowerTable } from './standin.js';
import * as sim from '../sim/index.js';
import { plans } from '../../tools/load-plans.mjs';

const params = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas');
const floorsAsked = Number(params.get('floors'));
const buildingAsked = params.get('building');
function pickBuilding() {
  if (buildingAsked === 'brick-house') {
    const t = floorsAsked ? { ...BRICK_HOUSE_TABLE, grid: { ...BRICK_HOUSE_TABLE.grid, storeys: floorsAsked } } : BRICK_HOUSE_TABLE;
    return sim.addBuilding(t);
  }
  if (buildingAsked === 'office-tower') return sim.addBuilding(officeTowerTable(floorsAsked || 24));
  return floorsAsked ? standIn(sim.getBuilding(), floorsAsked) : sim.getBuilding();
}
const view = createView(canvas, pickBuilding(), { quality: params.get('q') ?? 'auto', onPick: (id) => choose(id) });
let chosen = null, xray = false, floor = null, slow = false;

function choose(id) {
  if (chosen) view.mark(chosen, null);
  chosen = id;
  if (id) view.mark(id, 'chosen');
  document.querySelector('#chosen').textContent = id ?? '';
}

/** one of the load table's plans: a wedge towards the car park */
export const demoPlan = (name = 'wedge') => plans[name];

async function run(plan = demoPlan()) {
  await sim.loadSim();
  const r = sim.createRun(plan);
  while (!r.done) { r.advance(30); await new Promise((ok) => setTimeout(ok)); }
  view.setRun(r);
  return r;
}

const usePercent = () => Object.fromEntries(Object.entries(sim.liveUse().use).map(([id, u]) => [id, u * 100]));

const actions = {
  floor: () => { floor = floor === null ? 5 : floor === 0 ? null : floor - 1; view.setCut(floor); },
  xray: () => { xray = !xray; view.setXray(xray); view.setUse(xray ? usePercent() : null); },
  inside: () => view.inside(floor ?? 2),
  home: () => view.jump('home'),
  fire: async () => { const r = await run(); view.jump('street'); view.setPose(Math.max(0, r.fireTick - 20)); view.setTime(0.3); view.play(); setTimeout(() => { view.setTime(slow ? 0.25 : 1); view.jump('home'); }, 4500); },
  slow: () => { slow = !slow; view.setTime(slow ? 0.25 : 1); },
  reset: () => view.setRun(null),
};
for (const button of document.querySelectorAll('button')) button.onclick = () => actions[button.dataset.a]();

view.ready.then(() => {
  document.querySelector('#loading').remove();
  window.__look = { view, sim, run, demoPlan, usePercent };
  setInterval(() => { document.querySelector('#stats').textContent = `${view.stats.level}  ${view.stats.frameMs.toFixed(1)} ms  ${view.stats.calls} draws  ${(view.stats.triangles / 1000) | 0}k tris`; }, 500);
});

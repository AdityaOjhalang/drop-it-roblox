// look.html: the view alone, with the load model's building and a ready plan, to look at and to photograph.
import { createView } from './view.js';
import * as sim from '../sim/index.js';

const params = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas');
const view = createView(canvas, sim.getBuilding(), { quality: params.get('q') ?? 'auto', onPick: (id) => choose(id) });
let chosen = null, xray = false, floor = null, slow = false;

function choose(id) {
  if (chosen) view.mark(chosen, null);
  chosen = id;
  if (id) view.mark(id, 'chosen');
  document.querySelector('#chosen').textContent = id ?? '';
}

/** every column and core wall of the two lowest floors, front row last: a first plan to look at */
export function demoPlan() {
  const members = sim.getBuilding().members.filter((m) => m.storey < 2 && (m.kind === 'column' || m.kind === 'core'));
  return {
    goal: 'carpark', prep: [],
    charges: members.flatMap((m) => Array.from({ length: m.charges }, () => ({ id: m.id, type: 'cut', delay: Math.round((3 - Math.round((m.pos[2] + 7.5) / 5)) * 6) / 10 }))),
  };
}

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
  fire: async () => { const r = await run(); view.setPose(Math.max(0, r.fireTick - 60)); view.play(); },
  slow: () => { slow = !slow; view.setTime(slow ? 0.25 : 1); },
  reset: () => view.setRun(null),
};
for (const button of document.querySelectorAll('button')) button.onclick = () => actions[button.dataset.a]();

view.ready.then(() => {
  document.querySelector('#loading').remove();
  window.__look = { view, sim, run, demoPlan, usePercent };
  setInterval(() => { document.querySelector('#stats').textContent = `${view.stats.level}  ${view.stats.frameMs.toFixed(1)} ms  ${view.stats.calls} draws  ${(view.stats.triangles / 1000) | 0}k tris`; }, 500);
});

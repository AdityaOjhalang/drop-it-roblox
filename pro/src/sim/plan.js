import { DELAY_STEP, MAX_DELAY } from '../contract.js';
import { BUILDING } from './building.js';
import { createLoad } from './load.js';
import { LOAD } from './tune.js';

export const prices = {
  remove: { partition: 150, wall: 500, stair: 600 }, weaken: { column: 250, wall: 250, core: 500 }, cut: 1000, push: 1300,
};
const index = new Map(BUILDING.members.map((m, i) => [m.id, i]));
export const memberIndex = (id) => index.get(id);

export function prepared(prep = []) {
  const load = createLoad(BUILDING);
  for (const { id, action } of prep) {
    const i = index.get(id);
    if (action === 'remove') load.gone[i] = 1; else load.weak[i] = LOAD.weaken;
  }
  return load.flow();
}
const table = (load) => Object.fromEntries(BUILDING.members.map((m, i) => [m.id, load.use[i]]));
const base = table(prepared());

export function liveUse(plan = {}) {
  const load = prepared(plan.prep), use = table(load), moved = {};
  for (const id in use) moved[id] = use[id] < 0 ? 0 : use[id] - base[id];
  const nodes = load.loose.length / BUILDING.grid.storeys;
  const loose = [...Array(BUILDING.grid.storeys).keys()].filter((s) => load.loose.slice(s * nodes, (s + 1) * nodes).some(Boolean));
  return { use, moved, loose };
}

function warn(use) {
  const list = Object.entries(use).filter(([id, u]) => u > 0.7 && id[0] !== 'S').sort((a, b) => b[1] - a[1]);
  const top = list.length ? list[0][1] : 0, m = list.length ? BUILDING.members[index.get(list[0][0])].name : '';
  const warning = top > 1 ? 'falls' : top > 0.9 ? 'danger' : top > 0.7 ? 'careful' : 'safe';
  const warningText = {
    safe: 'The prepared building stands safely.', careful: `${m} works hard now: ${Math.round(top * 100)} %.`,
    danger: `${m} is close to its limit: ${Math.round(top * 100)} %. Do not take more away.`,
    falls: `${m} cannot carry this: ${Math.round(top * 100)} %. It will fall before you fire.`,
  }[warning];
  return { warning, warningText, tight: list.map((e) => e[0]) };
}

export function previewPrep(plan, step) {
  const next = liveUse({ prep: [...(plan.prep ?? []).filter((p) => p.id !== step.id), step] });
  const now = liveUse(plan).use, moved = {};
  for (const id in now) moved[id] = next.use[id] < 0 ? 0 : next.use[id] - now[id];
  return { use: next.use, moved, ...warn(next.use) };
}

export function checkPlan(plan) {
  const errors = [], seen = new Set(), count = {};
  let price = 0;
  const prep = plan.prep ?? [], charges = plan.charges ?? [];
  const member = (id) => BUILDING.members[index.get(id)];
  for (const p of prep) {
    const m = member(p.id);
    if (!m) { errors.push(`There is no part called ${p.id}.`); continue; }
    if (!m.prep.includes(p.action)) errors.push(`${m.name}: this cannot be done here.`);
    else price += prices[p.action][m.kind];
    if (seen.has(p.id)) errors.push(`${m.name} is prepared twice.`);
    seen.add(p.id);
  }
  const removed = new Set(prep.filter((p) => p.action === 'remove').map((p) => p.id));
  for (const c of charges) {
    const m = member(c.id);
    if (!m) { errors.push(`There is no part called ${c.id}.`); continue; }
    if (!m.charges || removed.has(c.id)) errors.push(`${m.name} takes no charge.`);
    if (c.type !== 'cut' && c.type !== 'push') errors.push(`${m.name}: unknown charge.`); else price += prices[c.type];
    const steps = c.delay / DELAY_STEP;
    if (!(c.delay >= 0 && c.delay <= MAX_DELAY) || Math.abs(steps - Math.round(steps)) > 1e-6) errors.push(`${m.name}: the delay must be 0 to ${MAX_DELAY} s in steps of ${DELAY_STEP}.`);
    count[c.id] = (count[c.id] ?? 0) + 1;
    if (count[c.id] === m.charges + 1) errors.push(`${m.name} has too many charges.`);
  }
  if (plan.goal && !BUILDING.zones[plan.goal]) errors.push('Unknown goal.');
  const use = errors.length ? base : liveUse({ prep }).use;
  return { ok: !errors.length, errors, price, use, ...warn(use) };
}

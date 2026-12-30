import { DELAY_STEP, MAX_DELAY } from '../contract.js';
import { getBuilding } from './building.js';
import { createLoad } from './load.js';
import { LOAD } from './tune.js';

/** The load after the preparation. building: one house of a street, for every house carries on its own */
export function prepared(plan = {}, building = getBuilding(plan.building)) {
  const load = createLoad(building);
  for (const { id, action } of plan.prep ?? []) {
    const i = building.index.get(id);
    if (i === undefined) continue; // checkPlan reports it
    if (action === 'remove') load.gone[i] = 1; else load.weak[i] = LOAD.weaken;
  }
  return load.flow();
}
const loads = (plan, building) => (building.houses ?? building.towers ?? [building]).map((h) => [h, prepared(plan, h)]);
const table = (list) => Object.fromEntries(list.flatMap(([h, load]) => h.members.map((m, i) => [m.id, load.use[i]])));
const change = (now, then) => Object.fromEntries(Object.keys(now).map((id) => [id, then[id] < 0 ? 0 : then[id] - now[id]]));

export function liveUse(plan = {}) {
  const building = getBuilding(plan.building), list = loads(plan, building), use = table(list), S = building.grid.storeys;
  const isLoose = ([, load], s) => { const nodes = load.loose.length / S; return load.loose.slice(s * nodes, (s + 1) * nodes).some(Boolean); };
  const loose = [...Array(S).keys()].filter((s) => list.some((l) => isLoose(l, s)));
  return { use, moved: change(table(loads({}, building)), use), loose };
}

function warn(building, use) {
  const member = (id) => building.members[building.index.get(id)];
  const list = Object.entries(use).filter(([id, u]) => u > 0.7 && member(id).kind !== 'stair').sort((a, b) => b[1] - a[1]);
  const top = list.length ? list[0][1] : 0, m = list.length ? member(list[0][0]).name : '';
  const warning = top > 1 ? 'falls' : top > 0.9 ? 'danger' : top > 0.7 ? 'careful' : 'safe';
  const warningText = {
    safe: building.houses ? 'All four houses stand safely.' : 'The prepared building stands safely.', careful: `${m} works hard now: ${Math.round(top * 100)} %.`,
    danger: `${m} is close to its limit: ${Math.round(top * 100)} %. Do not take more away.`,
    falls: `${m} ${top > 2 ? 'would have to carry far more than it can' : `cannot carry this: ${Math.round(top * 100)} %`}. It breaks before you fire.`,
  }[warning];
  return { warning, warningText, tight: list.map((e) => e[0]) };
}

export function previewPrep(plan, step) {
  const next = liveUse({ ...plan, prep: [...(plan.prep ?? []).filter((p) => p.id !== step.id), step] });
  return { use: next.use, moved: change(liveUse(plan).use, next.use), ...warn(getBuilding(plan.building), next.use) };
}

export function checkPlan(plan) {
  const building = getBuilding(plan.building), { prices } = building;
  const errors = [], seen = new Set(), count = {};
  let price = 0;
  const prep = plan.prep ?? [], charges = plan.charges ?? [];
  const member = (id) => building.members[building.index.get(id)];
  for (const p of prep) {
    const f = building.fittings?.get(p.id); // a tie or a prop of the wall that must stay
    if (f) {
      if (p.action !== f.action) errors.push(`${f.name}: this cannot be done here.`); else price += prices[f.action][f.kind];
      if (seen.has(p.id)) errors.push(`${f.name} is prepared twice.`);
      seen.add(p.id);
      continue;
    }
    const m = member(p.id);
    if (!m) { errors.push(`There is no part called ${p.id}.`); continue; }
    if (!m.prep.includes(p.action)) errors.push(`${m.name}: this cannot be done here.`);
    else price += prices[p.action][m.kind];
    if (seen.has(p.id)) errors.push(`${m.name} is prepared twice.`);
    seen.add(p.id);
  }
  const removed = new Set(prep.filter((p) => p.action === 'remove' && member(p.id)?.prep.includes('remove')).map((p) => p.id));
  for (const c of charges) {
    const m = member(c.id);
    if (!m) { errors.push(`There is no part called ${c.id}.`); continue; }
    if (!m.charges || removed.has(c.id)) errors.push(`${m.name} takes no charge.`);
    if (c.type !== 'cut' && c.type !== 'push' && !(c.type === 'mega' && plan.chaos)) errors.push(`${m.name}: unknown charge.`); else price += prices[c.type] ?? 0;
    const steps = c.delay / DELAY_STEP;
    if (!(c.delay >= 0 && c.delay <= MAX_DELAY) || Math.abs(steps - Math.round(steps)) > 1e-6) errors.push(`${m.name}: the delay must be 0 to ${MAX_DELAY} s in steps of ${DELAY_STEP}.`);
    count[c.id] = (count[c.id] ?? 0) + 1;
    if (count[c.id] === m.charges + 1) errors.push(`${m.name} has too many charges.`);
  }
  if (plan.goal && !building.goals[plan.goal]) errors.push('Unknown goal.');
  const { use } = liveUse(errors.length ? { building: plan.building } : plan);
  return { ok: !errors.length, errors, price, use, ...warn(building, use) };
}

// What is remembered: the plans, undo and the save. Works without any storage.
import { emptyPlan, findLevel } from './levels.js';

export const KEY = 'dropit-pro-1';
export const newProtect = () => ({ wrap: false, screen: false, water: false, street: false, bet: null });
const clone = (v) => JSON.parse(JSON.stringify(v));

/** storage: localStorage, or anything like it. May be null or throw. */
export function createState(storage) {
  let data = null;
  try { data = JSON.parse(storage.getItem(KEY)); } catch { /* blocked or broken */ }
  if (!data?.plans) data = { level: null, job: null, plans: {}, protect: {}, stars: {}, surcharge: {} };
  if (!data.surcharge) data.surcharge = {};
  const undo = [];
  const api = {
    get level() { return findLevel(data.level); },
    get job() { return api.level.jobs.find((j) => j.id === data.job) ?? api.level.jobs[0]; },
    setJob(level, id) { data.level = level; data.job = id; undo.length = 0; api.save(); },
    start() {
      const { job, level } = api;
      return job.taught ? job.taught.plan() : emptyPlan(job.goal, level.building().grid.storeys);
    },
    get key() { return `${api.level.id}:${api.job.id}`; },
    get plan() { return (data.plans[api.key] ??= api.start()); },
    get protect() { return (data.protect[api.key] ??= newProtect()); },
    get surcharge() { return data.surcharge[api.key] ?? 0; },
    addSurcharge(amount) { data.surcharge[api.key] = api.surcharge + amount; api.save(); },
    clearSurcharge() { if (data.surcharge[api.key]) { data.surcharge[api.key] = 0; api.save(); } },
    stars: (key) => data.stars[key] ?? 0,
    won(key, stars) { data.stars[key] = Math.max(api.stars(key), stars); api.save(); },
    /** call before every change of plan or protection */
    push() {
      undo.push(JSON.stringify([api.plan, api.protect]));
      if (undo.length > 100) undo.shift();
    },
    clearUndo() { undo.length = 0; },
    get canUndo() { return undo.length > 0; },
    undo() {
      const last = undo.pop();
      if (!last) return false;
      [data.plans[api.key], data.protect[api.key]] = JSON.parse(last);
      api.save();
      return true;
    },
    reset() { undo.length = 0; data.plans[api.key] = api.start(); data.protect[api.key] = newProtect(); data.surcharge[api.key] = 0; api.save(); },
    save() { try { storage.setItem(KEY, JSON.stringify(data)); } catch { /* no storage: the game still runs */ } },
    snapshot: () => clone(data),
  };
  return api;
}

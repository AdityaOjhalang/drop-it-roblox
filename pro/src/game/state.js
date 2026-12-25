// What is remembered: the plans, undo and the save. Works without any storage.
import { emptyPlan, findLevel } from './levels.js';

export const KEY = 'dropit-pro-1';
export const newProtect = () => ({ wrap: false, screen: false, water: false, street: false, bet: null });
const clone = (v) => JSON.parse(JSON.stringify(v));

/** storage: localStorage, or anything like it. May be null or throw. */
export function createState(storage, opts = {}) {
  let data = null;
  try { data = JSON.parse(storage.getItem(KEY)); } catch { /* blocked or broken */ }
  if (!data?.plans) data = { level: null, job: null, plans: {}, protect: {}, stars: {}, surcharge: {} };
  if (!data.surcharge) data.surcharge = {};
  const openAll = !!opts.openAll;
  const unlocked = (lv) => !lv.unlock || openAll || (data.stars[lv.unlock.key] ?? 0) >= (lv.unlock.minStars ?? 1);
  if (opts.level && unlocked(findLevel(opts.level))) {
    const picked = findLevel(opts.level);
    if (data.level !== picked.id) { data.level = picked.id; data.job = opts.job ?? picked.jobs[0].id; }
  } else if (data.level && !unlocked(findLevel(data.level))) {
    data.level = null; data.job = null;
  }
  const undo = [];
  const api = {
    get level() { return findLevel(data.level); },
    get job() { return api.level.jobs.find((j) => j.id === data.job) ?? api.level.jobs[0]; },
    isUnlocked: (lv) => unlocked(lv),
    setJob(level, id) {
      const target = findLevel(level);
      if (!unlocked(target)) return false;
      data.level = target.id;
      data.job = id ?? target.jobs[0].id;
      undo.length = 0;
      api.save();
      return true;
    },
    start() {
      const { job, level } = api;
      if (job.taught) return job.taught.plan();
      if (job.start) return job.start();
      return emptyPlan(job.goal, level.building().grid.storeys);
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

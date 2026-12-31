// What is remembered: the plans, undo and the save. Works without any storage.
import { chaosJob } from './chaos.js';
import { emptyPlan, findLevel } from './levels.js';
import { anyNumber, guest, invite } from './surprise.js';
import { dayOf, todayNo } from './today.js';

export const KEY = 'dropit-pro-1';
export const newSettings = () => ({ volume: 1, muted: false, graphics: 'auto', slow: true, help: 'easy' }); // help: how much the desk tells about the charges, 'easy' | 'normal' | 'hard'
export const newProtect = () => ({ wrap: false, screen: false, water: false, street: false, bet: null });
const blank = () => ({ level: null, job: null, plans: {}, protect: {}, stars: {}, surcharge: {} });
const clone = (v) => JSON.parse(JSON.stringify(v));

/** storage: localStorage, or anything like it. May be null or throw. */
export function createState(storage, opts = {}) {
  let data = null;
  try { data = JSON.parse(storage.getItem(KEY)); } catch { /* blocked or broken */ }
  if (!data?.plans) data = blank();
  data = { ...blank(), ...data }; // a damaged save may lack a part
  if (!data.surcharge) data.surcharge = {};
  if (!data.best) data.best = {};
  if (!data.misses) data.misses = {};
  if (!data.secrets) data.secrets = {};
  if (!data.dares) data.dares = {};
  if (!data.stamps) data.stamps = {};
  data.settings = { ...newSettings(), ...(data.settings ?? { muted: !!opts.muted }) }; // a save from before the settings knew only the mute
  if (data.settings.graphics === 'light') data.settings.graphics = 'low';
  if (data.no) { // the surprise building of last time
    const { index } = invite(data.no).building();
    if (data.plans['random:chaos']?.charges.some((c) => !index.has(c.id))) delete data.plans['random:chaos']; // this number was another house in an older version
  }
  const openAll = !!opts.openAll;
  const dareKey = (id) => (id === 'random' ? `random:${guest().no}` : id);
  /** what a second open tab has won since: never lost, never written over */
  const gather = (kept) => {
    for (const [k, n] of Object.entries(kept?.stars ?? {})) if (n > (data.stars[k] ?? 0)) data.stars[k] = n;
    for (const what of ['dares', 'stamps', 'secrets']) data[what] = { ...kept?.[what], ...data[what] };
    for (const [k, o] of Object.entries(kept?.best ?? {})) { const now = data.best[k]; if (!now || (o.damage ?? 0) > (now.damage ?? 0) || (o.stars ?? 0) > (now.stars ?? 0) || (o.stars === now.stars && (o.pay ?? 0) > (now.pay ?? 0))) data.best[k] = o; }
  };
  const unlocked = (lv) => !lv.unlock || openAll || (data.stars[lv.unlock.key] ?? 0) >= (lv.unlock.minStars ?? 1);
  if (opts.level && unlocked(findLevel(opts.level))) {
    const picked = findLevel(opts.level);
    if (data.level !== picked.id) { data.level = picked.id; data.job = opts.job ?? picked.jobs[0].id; }
  } else if (data.level && data.job !== 'chaos' && !unlocked(findLevel(data.level))) {
    data.level = null; data.job = null;
  }
  const undo = [];
  const api = {
    get level() { return findLevel(data.level); },
    get job() { return data.job === 'chaos' ? chaosJob(api.level) : api.level.jobs.find((j) => j.id === data.job) ?? api.level.jobs[0]; },
    isUnlocked: (lv) => unlocked(lv),
    setJob(level, id) {
      const target = findLevel(level);
      if (!unlocked(target) && id !== 'chaos') return false; // chaos: every house is open
      data.level = target.id;
      data.job = id ?? target.jobs[0].id;
      undo.length = 0;
      api.save();
      return true;
    },
    start() {
      const { job, level } = api;
      return { ...emptyPlan(job.goal, level.building().grid.storeys), ...(job.chaos && { chaos: { rocks: [], moon: false } }) };
    },
    get key() { return `${api.level.id}:${api.job.id}`; },
    get plan() { return (data.plans[api.key] ??= api.start()); },
    get protect() { return (data.protect[api.key] ??= newProtect()); },
    get surcharge() { return data.surcharge[api.key] ?? 0; },
    addSurcharge(amount) { data.surcharge[api.key] = api.surcharge + amount; api.save(); },
    clearSurcharge() { if (data.surcharge[api.key]) { data.surcharge[api.key] = 0; api.save(); } },
    stars: (key) => data.stars[key] ?? 0,
    /** pay: { pay, charges } of this result; the best pay with the most stars is kept for the contract sheet */
    won(key, stars, pay) {
      data.stars[key] = Math.max(api.stars(key), stars);
      const old = data.best[key];
      if (pay && stars && (!old || stars > old.stars || (stars === old.stars && pay.pay > old.pay))) data.best[key] = { stars, ...pay };
      api.save();
    },
    best: (key) => data.best[key] ?? null,
    /** chaos: the most damage so far. Returns true for a new record */
    record(key, total) { const more = total > (data.best[key]?.damage ?? 0); if (more) { data.best[key] = { damage: total }; api.save(); } return more; },
    /** the surprise building, what this one cost at most so far, and a new one (or the one of this number) in its place */
    get guest() { return guest(); },
    get here() { return data.here ?? 0; },
    hurt(total) { data.here = Math.max(api.here, total); if (api.isToday) data.today = { day: dayOf(), damage: Math.max(api.bestToday, total) }; api.save(); },
    roll(no) { const lv = invite(no || anyNumber()); data.no = lv.no; data.here = api.isToday ? api.bestToday : 0; delete data.plans['random:chaos']; undo.length = 0; api.save(); return lv; },
    /** the surprise building of today, the same number for every player */
    today: () => api.roll(todayNo()),
    get isToday() { return guest()?.no === todayNo(); },
    /** the most damage done to today's building today, 0 when there is none yet */
    get bestToday() { return data.today?.day === dayOf() ? data.today.damage : 0; },
    /** falls of this job without the goal star since the last time it was met */
    misses: (key) => data.misses[key] ?? 0,
    fell(key, goal) { data.misses[key] = goal ? 0 : api.misses(key) + 1; api.save(); },
    /** something nobody asked for and the player found: job key -> true */
    secret: (key) => !!data.secrets[key],
    found(key) { data.secrets[key] = true; api.save(); },
    /** the dares of the chaos mode: level id -> true; a surprise building: `random:<number>` -> true, so the tick belongs to that number only */
    dared: (id) => !!data.dares[dareKey(id)],
    dare(id) { data.dares[dareKey(id)] = true; api.save(); },
    /** the stamp book: word -> true. stamp() saves it and returns true only the first time */
    stamped: (word) => !!data.stamps[word],
    stamp(word) { if (data.stamps[word]) return false; data.stamps[word] = true; api.save(); return true; },
    get stampCount() { return Object.keys(data.stamps).length; },
    get settings() { return data.settings; },
    set(name, value) { data.settings[name] = value; api.save(); },
    /** the training: 'done', 'skipped' or null; and which first-time lines were already said */
    get trained() { return data.trained ?? null; },
    train(how) { if (data.trained !== 'done') data.trained = how; api.save(); },
    told: (key) => !!data.told?.[key],
    tell(key) { (data.told ??= {})[key] = true; api.save(); },
    /** nothing played yet: the start screen says Play and not Continue */
    get fresh() { return !data.job && !Object.keys(data.plans).length && !Object.keys(data.stars).length; },
    /** all plans, stars and results away; the settings stay */
    wipe() { undo.length = 0; invite(null); const { settings } = data; data = { ...blank(), best: {}, misses: {}, secrets: {}, dares: {}, stamps: {}, settings }; api.save(true); },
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
    save(all = false) { try { if (!all) gather(JSON.parse(storage.getItem(KEY))); } catch { /* nothing to read */ } try { storage.setItem(KEY, JSON.stringify(data)); } catch { /* no storage: the game still runs */ } },
    snapshot: () => clone(data),
  };
  return api;
}

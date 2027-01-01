// Drop It Pro: one screen from the job to the inspection.
import { HalfFloatType, WebGLRenderTarget } from 'three';
import * as sim from './sim/index.js';
import { createView } from './ui/view-source.js';
import { createGround } from './ui/ground.js';
import { createAims } from './ui/aims.js';
import { spring } from './look/spring.js';
import { createLastFrame } from './ui/lastframe.js';
import { createTally } from './ui/tally.js';
import { createPlan } from './ui/plan2d.js';
import { letteringReady } from './ui/type.js';
import { createPushMarks, pushes, strip, tipDone } from './ui/street.js';
import { createFittings, strips, tipBars, tipWords } from './ui/theatre.js';
import { createRingPlan, drumStyle, turns, turnWords } from './ui/drum.js';
import { BAND } from './ui/bands.js';
import { createSound } from './ui/sound.js';
import { createState } from './game/state.js';
import { LEVELS, TRAINING, findLevel } from './game/levels.js';
import { createSchool } from './ui/school.js';
import { telling as tellingTick } from './game/training.js';
import { delayOf } from './game/wave.js';
import { asked, bombFloors, floorsAsked, groupsOf, isRamp, numbered } from './game/order.js';
import { activeNeighbours, brokenWindows, lane, money, protectPrice, rubbleBox, fitPct, score, simPlan } from './game/rules.js';
import { findNeighbourHits, laySideOf, measure, report } from './game/report.js';
import { theatreDone } from './game/theatre.js';
import { cutTurn, drumDone } from './game/drum.js';
import { TOYS, counter, damage, everywhere, medal, medalsOf, surprise } from './game/chaos.js';
import { DARED, dareFor, dareOf } from './game/dares.js';
import { plot } from './sim/toys.js';
import { DICE, createMenu } from './menu/menu.js';
import { createPanels } from './menu/panels.js';
import { jobDrawing } from './menu/drawing.js';
import { createSounds, setLevel, tapAudio } from './menu/sounds.js';
import { createHand, createPlanInk } from './feel/hand.js';
import { createCrew } from './feel/crew.js';
import { createEnding, ENDING, endingOf } from './feel/ending.js';
import { STAMPS, best, createReplay, shotOf, word } from './feel/moment.js';
import { framed, save } from './feel/picture.js';
import { moment } from './game/moment.js';
import { createResult, miss, saidTwice } from './feel/result.js';
import { createRigs } from './feel/rigs.js';
import { createWorks } from './feel/works.js';
import { step as note } from './feel/voices.js';
import { plan as direct, poseAt, tickAt } from './film/director.js';
import { hurry } from './film/wait.js';
import { plan as directStreet } from './film/street.js';
import { plan as directIdeas } from './film/ideas.js';
import { readGround } from './film/ground.js';
import { calm as reduced, setCalm } from './film/motion.js';
import { playTape, stage } from './look/sound.js';
import { lensOf } from './look/cameras.js';
import { savedStep } from './look/quality.js';
import { breath } from './look/breath.js';
import { warmUp } from './look/warm.js';

const $ = (s) => document.querySelector(s);
await letteringReady(); // a canvas keeps the face it was painted with

const phone = () => matchMedia('(max-width:820px),(max-height:520px)').matches;
const sideways = () => matchMedia('(max-height:520px) and (orientation:landscape)').matches;
const isTouch = () => phone() || matchMedia('(pointer: coarse)').matches;

let storage = null;
try { storage = window.localStorage; } catch { /* blocked */ }
const params = new URLSearchParams(location.search);
document.head.insertAdjacentHTML('beforeend', `<style>${drumStyle}</style>`);
tapAudio();
const sound = createSound(), sounds = createSounds(), panels = createPanels({ sounds });
const direct_ = params.get('level') === TRAINING.id; // ?level=training: for the tests
const state = createState(storage, { level: (!direct_ && params.get('level')) || undefined, openAll: params.get('open') === '1', muted: sound.muted });
if (Number(params.get('no')) >= 1) { state.roll(Math.min(99999, Math.floor(Number(params.get('no'))))); state.setJob('random', 'chaos'); } // ?no=48213: the surprise building of a friend
const setSound = () => { const { volume, muted } = state.settings; sound.setMuted(muted); setLevel(volume, muted); };
setSound();
setCalm(state.settings.calm);
{ const click = sound.click; sound.click = () => { if (!panels.justPressed()) click(); }; } // the button has already made its own sound
addEventListener('pointerdown', () => sound.unlock(), true);
addEventListener('keydown', () => sound.unlock(), true);
let story = null; // the first job with its hints, and how often each job was fired

const saved = state;
/** the training plays with a plan of its own, and nothing of it is saved */
const schoolState = () => Object.create(createState(null, { level: TRAINING.id }), { settings: { get: () => saved.settings }, set: { value: saved.set } });

/** One house and everything around it. It loads asleep; `show` wakes it up. The menu makes it and throws it away.
 *  (The body keeps its old indent, so that the history of the lines stays readable.) */
function createGame(levelId, state = levelId === TRAINING.id ? schoolState() : saved) {
let asleep = true, dead = false, away = false, rested = null;
const off = new AbortController(), signal = off.signal;
// everything this game listens to stops with it, and pauses while the city is on the screen
const addEventListener = (type, fn, capture = false) => window.addEventListener(type, (e) => { if (!asleep) fn(e); }, { capture, signal });
const level = findLevel(levelId), firstJob = state.level === level ? state.job : level.jobs[0], prices = level.prices, building = level.building();
const HOUSES = building.houses ?? null; // a street: one of its houses is open at a time (ui.house)
const FRONT = building.front ?? null; // a wall that must stay: its ties and props are prepared, and the order goes by rows
const SCHOOL = !!level.training; // the training: a card says what to do, and only that can be done
let school = null;
const RING = building.ring ?? null; // a round house that hangs in its ramp: a tap cuts a whole turn
let HAS_COLS, NOUN, NOUNS;
const nameParts = (b) => { HAS_COLS = b.members.some((m) => m.kind === 'column'); NOUN = HAS_COLS ? 'column' : 'wall'; NOUNS = HAS_COLS ? 'columns' : 'walls'; };
nameParts(building);
const H = building.grid.height, FLOORS = building.grid.storeys, FLOOR = level.floors;
const xs = building.grid.x, zs = building.grid.z, WIDE = xs[xs.length - 1] - xs[0];
// FLOORS counts the storeys of the model; high up one of them can hold two floors, so heights and floor numbers come from grid.levels
const LEVEL = building.grid.levels, TALL = LEVEL[FLOORS], TOWER = 50; // metres: above this the cameras follow the tower's own measures
const floorNo = (s) => Math.round(LEVEL[s] / H);
/** '8–9' for a storey of two floors, otherwise the floor's number */
const floorTag = (s) => (floorNo(s + 1) - floorNo(s) > 1 ? `${floorNo(s)}–${floorNo(s + 1) - 1}` : floorNo(s) || 'G');
const member = new Map(building.members.map((m) => [m.id, m]));

const canvas = document.createElement('canvas');
canvas.id = 'view';
document.body.prepend(canvas);
const view = createView(canvas, building, { onPick: (id, e) => pick(ui.floor === null || member.get(id)?.kind === 'stair' ? id : hand?.onHouse(e.clientX, e.clientY) ?? id, e), goal: firstJob.goal, quality: params.get('q') ?? state.settings.graphics, storage, px: Number(params.get('px')) || 1 });
// the shaders are made for the picture they will be drawn into; without this most of them would be made twice
const like = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
view.renderer.setRenderTarget(like);
const ground = createGround(view, building);
const aims = createAims(view, building, () => reduced);
const lastFrame = createLastFrame($('#lastcanvas'), building);
const tally = createTally(medalsOf(building), () => sounds.play('stamp'));
const loaded = sim.loadSim();

// ---------------- what the screen is doing (not saved)
const ui = {
  step: 'job', floor: null, house: HOUSES && 0, xray: false, held: false, selected: null, preview: null,
  type: 'cut', mode: 'place', order: [], no: 1, box: null, // mode 'brush': a new order is being picked
  phase: 'idle', run: null, runDamage: null, last: null, lastDamage: null, lastInfo: null, tick: 0, speed: 1, playing: false, slowUntil: 0,
  result: null, cause: -1, showWhy: false, loads: false, beside: true, showLast: false, play: null, betting: false, drawer: 'mid', shake: 0, message: '', carryTip: null,
};
const runsByJob = new Map();
const visitedByJob = new Map();
const award = createResult({ sounds, crowd: sound.crowd, money });
const visited = () => {
  let set = visitedByJob.get(state.key);
  if (!set) visitedByJob.set(state.key, (set = new Set(['job'])));
  return set;
};
const data = () => state.snapshot();
// how far the first job is: 0 new, 2 begun, 3 done
let tutor = 0, shots = {};
try { ({ tutor = 0, shots = {} } = story ?? JSON.parse(storage.getItem('dropit-pro-story')) ?? {}); } catch { /* none */ }
const saveStory = () => { if (SCHOOL) return; story = { tutor, shots }; try { storage.setItem('dropit-pro-story', JSON.stringify({ tutor, shots })); } catch { /* no storage */ } };
const teaching = () => !!state.job.taught && tutor < 3;
/** The tools come one after the other: with which house (its number in LEVELS), or sooner when a result says one needs it. */
const FROM = { look: 1, prepare: 1, push: 4 };
const tool = (name) => (LEVELS.indexOf(level) >= (FROM[name] ?? 1) || saved.told(`tool ${name}`)
  || (name === 'protect' && state.stars('harbour:footprint') > 0)
  || (name === 'prepare' && plan().prep.length > 0) || (name === 'push' && plan().charges.some((c) => c.type === 'push')));
/** the first house: place, order, fire, nothing else */
const simple = () => level === LEVELS[0];
/** Every charge has a number, and they fire in the order they were placed. */
const pace = () => state.job.pace ?? (SCHOOL || simple() ? { gap: 0.3, most: 1.5 } : {});
/** the numbers one can choose, first to last, each with its parts. The ramp of the Drum is none of them: it always goes first */
const queue = () => groupsOf(plan().charges.filter((c) => !isRamp(building, c.id)));
const placed = () => queue().flat().length;
/** what is picked at once for a new order: what went off together. But one or two drags over everything leave no order to choose: then each charge by itself */
const units = () => (ui.single ? queue().flat().map((id) => [id]) : queue());
function number(groups) { plan().charges = numbered(building, plan().charges, pace(), groups); plan().floorExtra.fill(0); }
/** what stands on the charges. While a new order is picked only the picked ones have a number */
function labels() {
  const picked = ui.step === 'charges' && ui.mode === 'brush' ? ui.order : null, first = plan().charges.some((c) => isRamp(building, c.id)) ? 2 : 1;
  return new Map(plan().charges.map((c) => { const k = picked && !isRamp(building, c.id) ? picked.findIndex((ids) => ids.includes(c.id)) : null; return [c.id, k === null ? c.no : k < 0 ? '?' : k + first]; }));
}

/** no budget, no rules: any house, all charges, a meteor (game/chaos.js) */
const chaos = () => !!state.job.chaos, wild = () => (plan().chaos ??= { rocks: [], moon: false });
const rockOf = (kind) => wild().rocks.find((r) => r.kind === kind), aiming = () => ui.aiming && chaos() && !!rockOf('meteor'); // the next click moves the meteor, not a bomb
const plan = () => state.plan;
const protect = () => state.protect;
const budget = () => state.job.budget;
const fired = () => simPlan(plan(), building);
const liveUse = () => sim.liveUse(fired());
const preview = () => sim.previewPrep(fired(), ui.preview);
const price = () => sim.checkPlan(fired()).price + protectPrice(plan(), protect(), prices) + state.surcharge;
const planFloor = () => ui.floor ?? 0;
const inHouse = (id) => !HOUSES || member.get(id).house === ui.house;
/** the part of the building the plan shows: the whole of it, or the open house of a street */
const open = () => (HOUSES ? HOUSES[ui.house] : building);
const onFloor = (id) => member.get(id).storey === planFloor() && inHouse(id);
const delayAt = (c) => delayOf(c, plan().floorExtra, lane(member.get(c.id)));
const countOf = (id) => plan().charges.filter((c) => c.id === id).length;
const prepOf = (id) => plan().prep.find((p) => p.id === id)?.action;
const need = (id) => (member.get(id).charges === 2 && prepOf(id) === 'weaken' ? 1 : member.get(id).charges);
const changed = () => { number(); state.save(); render(); school?.tell('charges', new Set(plan().charges.map((c) => c.id)).size); };
function edit(fn) { state.push(); fn(); changed(); }

// ---------------- plan changes
/** a click or a drag begins: what is placed until it ends gets the next number, all of it the same */
const nextNumber = () => { ui.no = Math.max(0, ...plan().charges.map((c) => c.no)) + 1; };
function addCharge(id) { if (SCHOOL) nextNumber(); plan().charges.push({ id, type: ui.type, no: ui.no }); } // in the training one by one
/** The supports this job asks for get a yellow ring: where matters most, and nobody can guess it. What is left of them: */
const rings = SCHOOL ? () => [] : () => state.job.spots.flat().filter((id) => !isRamp(building, id));
const ringsLeft = () => rings().filter((id) => takes(id) && !full(id));
const ringCharges = () => rings().reduce((n, id) => n + need(id), 0);
/** how much the desk tells: easy has rings and the number for each floor, normal only the number, hard nothing */
const help = () => (SCHOOL || chaos() ? 'hard' : state.settings.help);
const HELP = [['easy', 'Easy', 'Shows every spot'], ['normal', 'Normal', 'Shows how many per floor'], ['hard', 'Hard', 'Shows nothing']];
const helpKeys = () => `<div class="levels">${HELP.map(([k, t, text]) => `<button class="card ${help() === k ? 'now' : ''}" data-act="help ${k}" aria-pressed="${help() === k}"><b>${t}</b>${text}</button>`).join('')}</div>`;
const perFloor = () => floorsAsked(state.job, building, plan().charges, full, inHouse);
/** the floors that still need charges, as far as the desk tells */
const floorsLeft = () => (help() === 'easy' ? new Set(ringsLeft().filter(inHouse).map((id) => member.get(id).storey)) : new Set([...perFloor()].filter(([, n]) => n.have < n.want).map(([f]) => f)));
/** how a turn of the ramp is cut: 'hand', 'charge' or null */
const turnBy = (id) => sim.spiralView(building, plan())[member.get(id).storey].by;
const takes = (id) => member.get(id).charges > 0 && prepOf(id) !== 'remove' && !(member.get(id).kind === 'ramp' && !countOf(id) && turnBy(id)), full = (id) => countOf(id) >= need(id);
const put = (id) => { const n = need(id) - countOf(id); for (let i = 0; i < n; i++) addCharge(id); ink.pop(id, true); }; // a core wall gets both at once
const take = (id) => { plan().charges = plan().charges.filter((c) => c.id !== id); ink.pop(id, false); };
function refuse(id) { if (SCHOOL) { sounds.play('dull'); school.tell('wrong'); return; } if (!inHouse(id)) { setHouse(member.get(id).house); return; } sounds.play('dull'); say(member.get(id).kind === 'ramp' ? 'This turn is cut already.' : member.get(id).charges ? 'That part is already taken out.' : `${member.get(id).name} takes no charge.`); }
// the hand: what it holds now, and what it may do with it
const ink = createPlanInk();
let hand = null, rigs = null, works = null, ending = null, crews = [], marks = null, fittings = null;
const fresh = new Map(); // parts that are being worked on just now: id -> seconds to wait
const inHand = {
  tool: () => (SCHOOL && !['place', 'order'].includes(school?.id) ? null : ui.phase !== 'idle' || ui.betting ? null : ui.step === 'charges' ? (aiming() ? 'aim' : ui.mode !== 'brush' ? ui.type : 'look') : ui.step === 'prepare' ? 'saw' : ui.step === 'look' ? 'look' : null),
  ring: (x, y) => { // full ones too, so that a hand that trembles does not put a second one behind it
    if (ui.step !== 'charges' || ui.mode !== 'place') return null;
    const [near] = rings().filter(onFloor).map((id) => { const p = above(id); return [id, p ? Math.hypot(p[0] - x, p[1] - y) : Infinity]; }).sort((a, b) => a[1] - b[1]);
    return near?.[1] < 22 ? near[0] : null;
  },
  wild: () => chaos(), target: (id) => { edit(() => { rockOf('meteor').storey = member.get(id).storey; }); sounds.play('steel'); }, floor: () => ui.floor, free: (id) => takes(id) && inHouse(id) && (!SCHOOL || id === school.lesson.next), has: full, name: (id) => shortName(id), put, take, refuse, crew: () => !!onSite(),
  begin: () => { state.push(); nextNumber(); ui.preview = null; ui.selected = null; }, done: () => changed(),
};
function setPrep(id, action) {
  edit(() => {
    plan().prep = plan().prep.filter((p) => p.id !== id);
    if (action) plan().prep.push({ id, action });
    if (action === 'remove') plan().charges = plan().charges.filter((c) => c.id !== id);
    // a weakened core wall needs one charge less
    for (const c of [...new Set(plan().charges.map((o) => o.id))]) while (countOf(c) > need(c)) plan().charges.splice(plan().charges.findIndex((o) => o.id === c), 1);
  });
  ui.preview = null;
  if (action && sim.checkPlan(fired()).warning === 'falls') {
    triggerEarlyFall();
    return;
  }
  if (action) work([id], action); else hand.clack(0, true);
  render();
}
/** ties and props of the wall that must stay: done, or undone when all of them are */
function setFittings(list) {
  const undo = list.every((f) => prepOf(f.id)), ids = list.map((f) => f.id);
  edit(() => { plan().prep = plan().prep.filter((p) => !ids.includes(p.id)); if (!undo) plan().prep.push(...list.map((f) => ({ id: f.id, action: f.action }))); });
  if (undo) hand.clack(0, true); else sounds.work(list[0].kind === 'tie' ? 'saw' : 'pole');
}
/** what one sees and hears of it: the saw with its sparks, or the wall that comes down. The loads have moved already */
function work(ids, action) {
  const here = ids.filter((id) => ui.floor === null || member.get(id).storey === ui.floor), boxes = here.map((id) => rigs.boxes(id)[0]).filter(Boolean).slice(0, 3);
  if (action === 'remove' && member.get(ids[0]).kind !== 'stair') { sounds.work('drill'); works.crumble(boxes); sound.crack(0.5); }
  else boxes.forEach((_, i) => sounds.work('saw', { at: i * 0.6, pitch: note(i) }));
  if (action === 'weaken') { here.forEach((id, i) => fresh.set(id, Math.min(i, 2) * 0.6)); works.saw(boxes, 1); }
  else if (member.get(ids[0]).kind === 'stair') { works.saw(boxes, 1); works.crumble(boxes); }
  setTimeout(() => sound.groan(Math.max(...Object.values(liveUse().use))), 250);
}

/** the new order: one click after the other. What went off together stays together. What is not picked yet stays behind in its old order; once more takes the number away */
function choose(id) {
  if (!id) return;
  const all = units(), mine = all.find((ids) => ids.includes(id)), is = (ids) => ids.includes(id);
  if (!mine || (SCHOOL && id !== school.lesson.next)) { sounds.play('dull'); school?.tell('wrong'); return; }
  if (!ui.order.length) state.push();
  ui.order = ui.order.some(is) ? ui.order.filter((ids) => !is(ids)) : [...ui.order, mine];
  number([...ui.order, ...all.filter((ids) => !ui.order.some((o) => o.includes(ids[0])))]);
  sounds.work('tick', { pitch: note(Math.max(0, ui.order.length - 1)), gain: 1.1 }); for (const o of mine) ink.pop(o, true);
  if (ui.order.length === all.length) { ui.mode = 'place'; if (ui.carryTip?.step === 'order') ui.carryTip = null; actions.playorder(); } // all of them: it runs once, to see it
  state.save(); render();
  school?.tell('pick', id);
}

// ---------------- camera
let caught = null; // while it is set, camera() only tells where it would go
const jump = (to, seconds) => { if (caught) caught.to = to; else if (reduced) view.jump(to.follow ? { ...to, follow: undefined } : to, 0.01); else view.jump(to, seconds); };
function camera(name, seconds = name === 'floor' ? 0.55 : 0.7) {
  const portrait = innerWidth / innerHeight < 1;
  const k = portrait ? 1.18 : 1;
  const flat = WIDE / 30, size = Math.max(flat, TALL / 19.2); // how much bigger than a house of six floors
  const own = building.shape?.findLast((p) => p.from <= (ui.floor ?? 0)); // storeys that differ in width: near enough to this one
  const floorScale = own ? 0.2 + Math.max((xs[own.x[1]] - xs[own.x[0]]) / 30, (zs[own.z[1]] - zs[own.z[0]]) / 20) : Math.max(flat, (zs.at(-1) - zs[0]) > 18 ? (zs.at(-1) - zs[0]) / 20 : 0);
  const roofTop = TALL > 100 ? Math.min(TALL + 28, (view.building?.size?.roofTop ?? TALL + 28)) : TALL + 3;
  if (name === 'toys') { // chaos: the house with all that comes at it
    const kinds = (wild().rocks ?? []).map((r) => r.kind), of = (kind) => kinds.includes(kind) && plot(kind, building), rock = kinds.includes('meteor'), ship = of('ufo'), crane = of('wrecker'), wind = of('tornado'), kitty = of('cat'), duck = of('duck');
    const top = Math.max(TALL * 1.12, ship && TALL + ship.lift + 13 + ship.radius * 0.7, crane && crane.pivot(0)[1] + 3, wind && Math.min(wind.high, TALL + 26), kinds.includes('foot') && TALL + 27, rock && TALL + 26, kitty && kitty.head(1.7)[1] + kitty.big, duck && duck.tall), half = Math.max(WIDE * 0.62, (zs.at(-1) - zs[0]) * 0.7, ship && ship.radius * 1.3) + 6;
    const yaw = TALL > 100 ? -0.5 : 0.62, pitch = TALL > 60 ? 0.09 : 0.2, tan = Math.tan(lensOf(pitch, innerWidth / innerHeight, TALL) * Math.PI / 360), dist = Math.max(top * 0.54 / (tan * (!portrait ? 0.9 : ui.step === 'charges' ? 0.55 : 0.62)), half / (tan * innerWidth / innerHeight * 0.9)) + 8, y = top * 0.47;
    jump({ position: [Math.sin(yaw) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist], target: [0, y, 0] }, seconds);
    return;
  }
  if (name === 'home' && chaos() && ui.step !== 'inspect' && !portrait && TALL <= TOWER) { // the whole house, the roof too: bombs go there as well
    const top = Math.min(TALL + 9, view.building?.size?.roofTop ?? TALL) + 2, points = [xs[0], xs.at(-1)].flatMap((x) => [zs[0], zs.at(-1)].flatMap((z) => [0, top].map((y) => [x, y, z])));
    fitPoints(points, 0.66, 0.27, freeArea(name), [0, TALL * 0.45, 0], seconds);
    return;
  }
  if (name === 'home' && chaos() && ui.step !== 'inspect' && portrait && TALL > 100) { camera('toys', seconds); return; } // a tower on a phone: as near as at the plunger
  if (HOUSES && streetCamera(name, seconds, portrait)) return;
  if ((building.golf || building.wobble) && ideaCamera(name, seconds, portrait)) return;
  if (FRONT && theatreCamera(name, seconds, portrait)) return;
  if (RING && ringCamera(name, seconds, portrait)) return;
  const at = (from, to, scale = size) => jump({ position: to.map((v, i) => v + from[i] * scale * k), target: to }, seconds);
  // a tower: the data says how high it is and how far its zone reaches
  if (TALL > TOWER) {
    // result/inspect view of a collapsed skyscraper: frame the actual settled pile (plus front neighbour for lay jobs) tightly in the free picture, never empty sky or fog
    if (TALL > 100 && ui.step === 'inspect' && ui.run && (name === 'home' || name === 'street' || name === 'lay-result')) {
      const zone = building.zones[state.job.goal];
      const rb = ui.result?.rubble ?? zone;
      const pileH = Math.max(18, ((ui.result?.heightLeftPct ?? 18) * TALL) / 100 + 6);
      const x0 = Math.min(rb.x0, zone.x0 * 0.7), x1 = Math.max(rb.x1, zone.x1 * 0.7);
      const frontNb = name === 'lay-result' ? activeNeighbours(building, state.job.goal).filter((n) => n.z0 > zs.at(-1)) : [];
      const z0 = Math.min(rb.z0, zs[0]), z1 = Math.max(rb.z1, name === 'lay-result' ? Math.max(zone.z1, ...frontNb.map((n) => n.z1)) : zone.z1 * 0.75);
      const pts = [];
      for (const x of [x0, x1]) for (const z of [z0, z1]) pts.push([x, 0, z]);
      for (const x of [rb.x0, rb.x1]) for (const z of [rb.z0, rb.z1]) pts.push([x, pileH, z]);
      const yaw = portrait ? 0.42 : (name === 'lay-result' ? 0.88 : -0.44);
      const pitch = portrait ? 0.62 : 0.48;
      const [fx, fy] = portrait ? [0.78, 0.36] : [0.72, 0.78];
      const tanV = lens(pitch), tanH = (tanV * innerWidth) / Math.max(1, innerHeight);
      const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const target = [(x0 + x1) / 2, pileH * 0.35, (z0 + z1) / 2];
      let dist = 120;
      for (let round = 0; round < 6; round++) {
        const rel = pts.map((p) => p.map((v, i) => v - target[i]));
        dist = Math.max(68, ...rel.map((p) => dot(p, back) + Math.max(Math.abs(dot(p, right)) / (tanH * fx), Math.abs(dot(p, up)) / (tanV * fy))));
        for (const [axis, tan] of [[right, tanH], [up, tanV]]) {
          const seen = rel.map((p) => dot(p, axis) / ((dist - dot(p, back)) * tan));
          const shift = ((Math.max(...seen) + Math.min(...seen)) / 2) * dist * tan;
          axis.forEach((v, i) => { target[i] += v * shift; });
        }
      }
      jump({ position: target.map((v, i) => v + back[i] * dist), target }, seconds);
      return;
    }
    if (name === 'home') {
      if (phone() && !sideways()) {
        // on portrait phone, stand close and low with a wide upward lens at a 3/4 corner angle so the tower towers above the drawer with the street at its foot
        const fy = TALL > 100 ? 0.45 : 0.41;
        const blocks = activeNeighbours(building, state.job.goal).filter((n) => n.z0 > zs.at(-1) && n.x0 < xs.at(-1) && n.x1 > xs[0]);
        const side = TALL > 100 ? -50 : -5;
        let d = 40, eye = TALL > 100 ? 2.2 : 4, mid = 0;
        for (; d < 650; d += 3) {
          const flatD = Math.sqrt(Math.max(1, d * d - side * side));
          const inWay = blocks.filter((n) => {
            if (n.z0 >= flatD) return false;
            const rx = side * (n.z0 - zs.at(-1)) / Math.max(1, flatD - zs.at(-1));
            return rx > n.x0 - 2 && rx < n.x1 + 2;
          });
          eye = Math.max(TALL > 100 ? 2.2 : 4, ...inWay.map((n) => (n.height * (flatD - zs.at(-1))) / (n.z0 - zs.at(-1)) + 1.5));
          const near = d - (zs.at(-1) - zs[0]) / 2, up = Math.atan((roofTop - eye) / near), down = Math.atan(-eye / near);
          mid = (up + down) / 2;
          if (Math.tan((up - down) / 2) <= lens(-mid) * fy) break;
        }
        const flatD = Math.sqrt(Math.max(1, d * d - side * side));
        jump({ position: [side, eye, flatD], target: [0, eye + d * Math.tan(mid), 0] }, seconds);
      } else {
        lookUp(seconds);
      }
      return;
    }
    if (name === 'street') {
      // low street-side camera beside the strip: the tower passes across the picture and lands along it.
      // From there the picture goes with the falling mass, and ends above the pile
      const [fx, fy] = freeArea('street'), tight = phone() && !sideways();
      const follow = { fx: tight ? 0.9 : fx, fy, back: tight || TALL > 100, end: tight ? { yaw: TALL > 100 ? -0.22 : 0.12, pitch: 0.62 } : { yaw: TALL > 100 ? -0.38 : 0.3, pitch: TALL > 100 ? 0.44 : 0.36 } };
      const zone = building.zones[state.job.goal];
      const blocks = activeNeighbours(building, state.job.goal).filter((n) => n.z0 > zs.at(-1) && n.x0 < xs.at(-1) && n.x1 > xs[0]);
      if (phone() && !sideways()) {
        // fill the height of the free phone picture during fire/fall from a dramatic low 3/4 street angle
        const fy = TALL > 100 ? 0.64 : 0.64;
        const side = TALL > 100 ? -50 : 13.5;
        let d = 48, eye = TALL > 100 ? 12 : 4.6, mid = 0;
        for (; d < 650; d += 3) {
          const flatD = Math.sqrt(Math.max(1, d * d - side * side));
          const inWay = blocks.filter((n) => {
            if (n.z0 >= flatD) return false;
            const rx = side * (n.z0 - zs.at(-1)) / Math.max(1, flatD - zs.at(-1));
            return rx > n.x0 - 2 && rx < n.x1 + 2;
          });
          eye = Math.max(TALL > 100 ? 12 : 4.6, ...inWay.map((n) => (n.height * (flatD - zs.at(-1))) / (n.z0 - zs.at(-1)) + 1.6));
          const near = d - (zs.at(-1) - zs[0]) / 2, up = Math.atan((roofTop + 0.5 - eye) / near), down = Math.atan(-eye / near);
          mid = (up + down) / 2;
          if (Math.tan((up - down) / 2) <= lens(-mid) * fy) break;
        }
        const flatD = Math.sqrt(Math.max(1, d * d - side * side));
        jump({ position: [side, eye, flatD], target: [0, eye + d * Math.tan(mid), 6], follow }, seconds);
      } else if (TALL > 100) {
        // skyscraper: near and low on the street/square edge at a strong 3/4 angle so sunlit & shadowed glass faces tower over the player
        const side = -48;
        let d = 62, eye = 2.1, mid = 0;
        for (; d < 650; d += 3) {
          const flatD = Math.sqrt(Math.max(1, d * d - side * side));
          const inWay = blocks.filter((n) => {
            if (n.z0 >= flatD) return false;
            const rx = side * (n.z0 - zs.at(-1)) / Math.max(1, flatD - zs.at(-1));
            return rx > n.x0 - 2 && rx < n.x1 + 2;
          });
          eye = Math.max(2.1, ...inWay.map((n) => (n.height * (flatD - zs.at(-1))) / Math.max(1, n.z0 - zs.at(-1)) + 1.5));
          const near = d - (zs.at(-1) - zs[0]) / 2, up = Math.atan((roofTop - eye) / near), down = Math.atan(-eye / near);
          mid = (up + down) / 2;
          if (Math.tan((up - down) / 2) <= lens(-mid) * 0.88) break;
        }
        const flatD = Math.sqrt(Math.max(1, d * d - side * side));
        jump({ position: [side, eye, flatD], target: [0, eye + d * Math.tan(mid), (zone?.z1 ?? 27) * 0.08], follow }, seconds);
      } else {
        const camZ = Math.max(118, (zone?.z1 ?? 78) + 40);
        const eye = blocks.length ? Math.max(4.6, ...blocks.map((n) => (n.height * (camZ - zs.at(-1))) / Math.max(1, n.z0 - zs.at(-1)) + 1.5)) : 4.6;
        const tgtY = (eye + TALL + 3) * 0.46;
        jump({ position: [23.5, eye, camZ], target: [-1.5, tgtY, 14], follow }, seconds);
      }
      return;
    }
    if (name === 'lay-result') { wholeFall(name, Math.max(seconds, 1.2)); return; }
  }
  if (name === 'home') {
    if (portrait) jump({ position: [48 * size, TALL * 1.15, 62 * size], target: [0, TALL * 0.44, 1] }, seconds);
    else at([30, 11, 37], [0, TALL * 0.42, 3]);
  }
  if (name === 'street') {
    // above the fence (z=33, h=2m) and clear of the street trees (z=49) and houses (z=66): ground floor stays fully open
    if (portrait) jump({ position: [30 * size, TALL * 1.4, 62 * size], target: [0, TALL * 0.44, 0] }, seconds);
    else jump({ position: [-4 * size, TALL * 0.74, 46.5 * size], target: [0, TALL * 0.46, 0] }, seconds);
  }
  if (name === 'roof') at([30, 28, 30], [0, TALL * 0.3, 0]);
  if (name === 'drone') at([0.1, 80, 17], [0, 0, 7], Math.min(size, 4.2));
  if (name === 'inside') { const fy = LEVEL[ui.floor ?? 0]; jump({ position: [xs[0] + 1.2, fy + 1.7, 0.6], target: [xs[0] + WIDE * 0.7, fy + 1.6, 0.4] }, seconds); }
  if (name === 'both') { camera('home', seconds); }
  if (name === 'plan') at([0.1, 76, 22], [0, 0, 8]);
  if (name === 'bet') {
    const z = building.zones[state.job.goal];
    const x0 = Math.min(xs[0], z.x0) - 10, x1 = Math.max(xs[xs.length - 1], z.x1) + 10;
    const z0 = Math.min(zs[0], z.z0) - 10, z1 = Math.max(zs[zs.length - 1], z.z1) + 10;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const aspect = innerWidth / Math.max(1, innerHeight);
    const tanV = Math.tan((36 * Math.PI) / 360);
    const h = Math.max(((z1 - z0) / 2) / tanV, ((x1 - x0) / 2) / (tanV * aspect)) * 1.18;
    jump({ position: [cx, h, cz + 0.05], target: [cx, 0, cz] }, seconds);
  }
  if (name === 'floor' && portrait && phone() && building.shape) { // every ring left of the floor ladder
    const y = LEVEL[planFloor()], on = building.members.filter((m) => m.charges > 0 && m.storey === planFloor()).map((m) => [m.pos[0], y + 1.5, m.pos[2]]), side = 76 / innerWidth;
    fitPoints(on, 0.56, 0.72, [0.9 - side, 0.36], [0, y, 0], seconds, -side);
    return;
  }
  if (name === 'floor') at([22, 30, 35], [0, LEVEL[planFloor()], 1], floorScale * (phone() ? 1.18 : 1)); // on a phone the outer rings need room too
  if (name === 'bakery' || name === 'neighbour') {
    const nb = activeNeighbours(building, state.job.goal)[0];
    if (nb) {
      const cx = (nb.x0 + nb.x1) / 2, cz = (nb.z0 + nb.z1) / 2, side = cx < 0 ? 1 : -1;
      if (portrait) jump({ position: [cx + side * 24, Math.max(9, nb.height * 1.4), cz + 28], target: [cx, nb.height * 0.45, cz] }, seconds);
      else jump({ position: [cx + side * 14, Math.max(5.2, nb.height * 0.85), cz + 15], target: [cx, nb.height * 0.45, cz] }, seconds);
    } else {
      camera('home', seconds);
    }
  }
  if (name === 'lay-result' || name === 'carpark-result') {
    const ls = laySideOf(building, state.job.goal);
    if (ls === 'x+') {
      if (portrait) jump({ position: [30 * size, TALL * 1.45, 76 * size], target: [14, 4, 0] }, seconds);
      else jump({ position: [24 * size, TALL * 1.05, 58 * size], target: [12, 5, 0] }, seconds);
    } else if (ls === 'x-') {
      if (portrait) jump({ position: [-30 * size, TALL * 1.45, 76 * size], target: [-14, 4, 0] }, seconds);
      else jump({ position: [-24 * size, TALL * 1.05, 58 * size], target: [-12, 5, 0] }, seconds);
    } else if (ls === 'z-') {
      if (portrait) jump({ position: [56 * size, TALL * 1.6, -70 * size], target: [0, 4, -12] }, seconds);
      else jump({ position: [44 * size, TALL * 1.2, -52 * size], target: [0, 4, -12] }, seconds);
    } else {
      if (portrait) jump({ position: [56 * size, TALL * 2.0, 82 * size], target: [0, 3.0, 11] }, seconds);
      else jump({ position: [44 * size, TALL * 1.45, 56 * size], target: [0, 3.5, 11] }, seconds);
    }
  }
}
// the part of the screen that stays free around the point the camera looks at (half sizes of the picture = 1)
function freeArea(name) {
  if (sideways()) return [0.5, 0.82];
  if (phone()) return [0.7, name === 'lay-result' ? 0.4 : 0.42];
  if (ui.step === 'inspect' || name === 'lay-result') return [0.66, 0.82];
  return ui.step === 'job' || (chaos() && ui.floor === null) ? [0.55, 0.86] : [0.6, 0.66];
}
const lens = (pitch) => Math.tan(((36 + (TALL > 100 ? 40 : 12) * Math.max(0, Math.min(1, (-pitch - 0.05) / (TALL > 100 ? 0.64 : 0.55)))) * Math.PI) / 360); // as the view does it
/** low and near at the far end of the zone, looking up: foot and roof both in the picture */
function lookUp(seconds) {
  const [, fy] = freeArea('home'), blocks = activeNeighbours(building, state.job.goal).filter((n) => n.z0 > zs.at(-1) && n.x0 < xs.at(-1) && n.x1 > xs[0]);
  const roofTop = TALL > 100 ? Math.min(TALL + 28, (view.building?.size?.roofTop ?? TALL + 28)) : TALL + 3;
  // for skyscrapers, stand nearer and lower at a bold 3/4 corner angle so the sunlit & shadowed glass faces tower over the street
  const side = TALL > 100 ? -46 : -6;
  const baseEye = TALL > 100 ? 2.0 : 4;
  let d = TALL > 100 ? 60 : 40, eye = baseEye, mid = 0;
  for (; d < 650; d += 3) {
    const flat = Math.sqrt(Math.max(1, d * d - side * side));
    const inWay = blocks.filter((n) => {
      if (n.z0 >= flat) return false;
      const rx = side * (n.z0 - zs.at(-1)) / Math.max(1, flat - zs.at(-1));
      return rx > n.x0 - 2 && rx < n.x1 + 2;
    });
    // over what stands directly in the sightline, so that the ground floor is not hidden
    eye = Math.max(baseEye, ...inWay.map((n) => (n.height * (flat - zs.at(-1))) / (n.z0 - zs.at(-1)) + 1.5));
    const near = d - (zs.at(-1) - zs[0]) / 2, up = Math.atan((roofTop - eye) / near), down = Math.atan(-eye / near);
    mid = (up + down) / 2;
    if (Math.tan((up - down) / 2) <= lens(-mid) * fy) break;
  }
  const flat = Math.sqrt(Math.max(1, d * d - side * side));
  jump({ position: [side, eye, flat], target: [0, eye + d * Math.tan(mid), 0] }, seconds);
}
/** from the side and above: the standing tower, the whole length it takes on the ground and the end of the zone */
function wholeFall(name, seconds) {
  const zone = building.zones[state.job.goal], portrait = innerWidth < innerHeight;
  const far = Math.max(zone.z1, ...activeNeighbours(building, state.job.goal).filter((n) => n.x0 < xs.at(-1) && n.x1 > xs[0]).map((n) => n.z1));
  const points = [];
  for (const x of [zone.x0, zone.x1]) for (const z of [Math.min(zs[0], zone.z0), far]) points.push([x, 0, z]);
  for (const x of [xs[0], xs.at(-1)]) for (const z of [zs[0], zs.at(-1)]) points.push([x, TALL + 3, z]);
  fitPoints(points, portrait ? 0.62 : 1.2, portrait ? 0.7 : 0.62, freeArea(name), [0, TALL * 0.3, (zs[0] + far) / 2], seconds);
}
/** the camera on this side, as near as all the points allow */
/** aside: the middle of the picture lies so far beside the middle of the screen (half a screen = 1) */
function fitPoints(points, yaw, pitch, [fx, fy], target, seconds, aside = 0) {
  const tanV = lens(pitch), tanH = (tanV * innerWidth) / Math.max(1, innerHeight);
  const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let dist = 200;
  // the distance at which everything fits, then the target moved to the middle of what is seen; a few rounds settle both
  for (let round = 0; round < 6; round++) {
    const rel = points.map((p) => p.map((v, i) => v - target[i]));
    dist = Math.max(...rel.map((p) => dot(p, back) + Math.max(Math.abs(dot(p, right)) / (tanH * fx), Math.abs(dot(p, up)) / (tanV * fy))));
    for (const [axis, tan] of [[right, tanH], [up, tanV]]) {
      const seen = rel.map((p) => dot(p, axis) / ((dist - dot(p, back)) * tan));
      const shift = ((Math.max(...seen) + Math.min(...seen)) / 2) * dist * tan;
      axis.forEach((v, i) => { target[i] += v * shift; });
    }
  }
  right.forEach((v, i) => { target[i] -= v * aside * dist * tanH; });
  jump({ position: target.map((v, i) => v + back[i] * dist), target }, seconds);
}
/** the jobs where the fall is not what counts have no landing zone */
const zoneNow = () => (chaos() || state.job.task ? null : building.zones[state.job.goal]);
/** a ball and its green, or a tower that must stand: both in one picture, from the side */
function ideaCamera(name, seconds, portrait) {
  if (!['home', 'street', 'lay-result', 'both'].includes(name) || chaos()) return false;
  const after = ui.step === 'inspect', wide = !['home', 'both'].includes(name) || after || ui.step === 'job', points = [], box = (x0, y0, z0, x1, y1, z1) => { for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) points.push([x, y, z]); };
  const area = portrait ? [0.9, name === 'street' ? 0.8 : 0.5] : ui.step === 'job' ? [0.6, 0.86] : freeArea(name);
  if (building.wobble) { // it leans to the left or to the right: seen from the front
    const left = after ? ui.result?.heightLeftPct ?? 100 : 100;
    const small = after && phone(); // there the head of the page and the buttons lie over the picture
    box(xs[0] - 3, small ? -6 : 0, zs[0], xs.at(-1) + 3, Math.max(12, TALL * left / 100) + (small ? 16 : 3), zs.at(-1));
    if (left < 60) box(-16, 0, -14, 16, 6, 14);
    fitPoints(points, name === 'home' && !after ? 0.5 : 0.26, name === 'street' ? 0.14 : 0.24, area, [0, TALL / 2, 0], seconds);
    return true;
  }
  const g = building.golf.greens[state.job.goal], R = building.golf.radius, ball = after ? ui.run?.ball.at : null;
  if (!after) box(xs[0], 0, zs[0], xs.at(-1), TALL + R * 2 + (ui.step === 'job' ? 9 : 1), zs.at(-1));
  if (wide) box(g.x - (g.x ? g.hole : 12), 0, g.z - (g.z ? g.hole : 12), g.x + (g.x ? g.hole : 12), after ? 16 : 2, g.z + (g.z ? g.hole + 4 : 12));
  if (after) { box(xs[0], 0, zs[0], xs.at(-1), 7, zs.at(-1)); if (Math.hypot(ball[0], ball[2]) < 95) box(ball[0] - R, 0, ball[2] - R, ball[0] + R, R * 2, ball[2] + R); }
  fitPoints(points, g.x ? 0.16 : 0.98, after ? 0.5 : name === 'street' ? 0.26 : 0.34, area, [g.x / 2, 8, g.z / 2], seconds);
  return true;
}
/** a street: the whole row from the front, or the open house */
function streetCamera(name, seconds, portrait) {
  const near = activeNeighbours(building, state.job.goal)[0], h = HOUSES[ui.house], x = (h.grid.x[0] + h.grid.x.at(-1)) / 2;
  if (name === 'floor') { const k = portrait ? 0.95 : 0.8; jump({ position: [x + 14 * k, LEVEL[planFloor()] + 30 * k, 35 * k], target: [x, LEVEL[planFloor()], 1] }, seconds); return true; }
  if (name === 'inside') { const y = LEVEL[planFloor()]; jump({ position: [h.grid.x[0] + 1, y + 1.7, 0.6], target: [x + 2, y + 1.6, 0.4] }, seconds); return true; }
  if (!['home', 'street', 'lay-result', 'both'].includes(name)) return false;
  const x0 = Math.min(xs[0], near.x0), x1 = Math.max(xs.at(-1), near.x1), high = ui.step === 'inspect' ? 9 : TALL + 3, points = [];
  for (const [px, py] of [[x0, 0], [x1, 0], [xs[0], high], [xs.at(-1), high]]) for (const z of [-6, 8]) points.push([px, py, z]);
  // on a tall screen from the end where the bakery is, so that the row runs away from the eye
  const [yaw, pitch] = portrait ? [near.x0 > 0 ? 1 : -1, ui.step === 'inspect' ? 0.55 : 0.4] : ui.step === 'inspect' ? [0.2, 0.42] : [0.2, 0.4];
  // low in the street, beside the far end of the row: no roof stands before the feet of the houses
  if (name === 'street' && !portrait && ui.step !== 'inspect') { const s = near.x0 > 0 ? -1 : 1; jump({ position: [s * 63, 6, 44], target: [s * 2, 11, 0] }, seconds); return true; }
  fitPoints(points, yaw, pitch, portrait ? [0.96, name === 'street' ? 0.8 : 0.5] : ui.step === 'job' ? [0.62, 0.7] : freeArea(name), [(x0 + x1) / 2, high * 0.4, 0], seconds);
  return true;
}
/** the wall that must stay: always from the street, but so far from the side that one sees what falls behind it */
function theatreCamera(name, seconds, portrait) {
  if (!['home', 'street', 'front', 'lay-result', 'both'].includes(name)) return false;
  const after = ui.step === 'inspect', wide = (FRONT.width * FRONT.strips.length) / 2, top = FRONT.storeys * FRONT.height + 4, points = [];
  for (const x of [-wide, wide]) points.push([x, 0, FRONT.z + 7], [x, top, FRONT.z]);
  if (name !== 'front') for (const x of [xs[0], xs.at(-1)]) points.push([x, 0, zs[0] - (after ? 5 : 1)], [x, after ? 6 : TALL + 1, zs[0]]);
  const [yaw, pitch] = phone() && !after && name !== 'street' ? [0.72, 0.46] : name === 'front' ? [0.72, 0.24] : after ? [0.95, 0.58] : name === 'street' ? [0.9, 0.42] : [0.62, 0.26];
  fitPoints(points, yaw, pitch, portrait ? [0.92, name === 'street' ? 0.8 : 0.46] : name === 'front' ? [0.6, 0.55] : ui.step === 'job' ? [0.58, 0.86] : freeArea(name === 'street' && ui.step === 'fire' ? 'lay-result' : name), [0, 8, 0], seconds);
  return true;
}
/** the round house stands between houses: always over the open corner of the block, so that one sees its foot */
function ringCamera(name, seconds, portrait) {
  if (!['home', 'street', 'lay-result', 'both'].includes(name)) return false;
  const after = ui.step === 'inspect', zone = building.zones[state.job.goal], high = after ? Math.max(5, ((ui.result?.heightLeftPct ?? 30) * TALL) / 100) : TALL + 2, points = [];
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, x = Math.cos(a) * RING.radius, z = Math.sin(a) * RING.radius; points.push([after ? x * 1.2 : x, 0, after ? z * 1.2 : z], [x, high, z]); }
  if (after && zone.x1 > 30) points.push([zone.x1 - 6, 0, 8], [zone.x1 - 6, 0, -8]);
  const pitch = after ? 0.66 : name === 'street' ? 0.27 : portrait ? 0.4 : 0.3;
  fitPoints(points, Math.PI / 4, pitch, portrait ? [0.92, name === 'street' ? 0.8 : 0.46] : ui.step === 'job' ? [0.55, 0.8] : ui.step === 'prepare' ? [0.6, 0.7] : freeArea(name), [0, high * 0.45, 0], seconds);
  return true;
}
function flyToRoom(x, y) {
  if (FRONT && ui.step === 'prepare') return;
  const floor = ui.floor ?? member.get(view.pick(x, y))?.storey ?? 0;
  const hit = onPlane(x, y, LEVEL[floor] + 0.2);
  if (!hit) return;
  const room = building.rooms.find((r) => r.storey === floor && hit.x >= r.x0 && hit.x <= r.x1 && hit.z >= r.z0 && hit.z <= r.z1);
  if (!room) return;
  ui.floor = floor;
  const cx = (room.x0 + room.x1) / 2, cz = (room.z0 + room.z1) / 2;
  view.setCut(floor);
  view.jump({ position: [cx - 2.4, room.y0 + 2.6, cz + 1.6], target: [cx + 2, room.y0 + 1.1, cz - 0.6] }, 1);
  render();
}
const ray = { o: null, d: null };
function onPlane(x, y, height) {
  const r = canvas.getBoundingClientRect(), cam = view.camera;
  const v = cam.position.clone().set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(cam);
  ray.o = cam.position; ray.d = v.sub(cam.position);
  const t = (height - ray.o.y) / ray.d.y;
  return t > 0 ? ray.o.clone().addScaledVector(ray.d, t) : null;
}
function toScreen(pos) {
  const v = view.camera.position.clone().set(...pos).project(view.camera), r = canvas.getBoundingClientRect();
  return v.z < 1 ? [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height] : null;
}

function go(step) {
  if (ui.phase === 'count') return;
  if (ui.step === 'inspect' && step !== 'inspect') leaveFall();
  if (step === 'inspect' && !ui.result) return;
  ui.step = step; ui.preview = null; ui.betting = false; ui.xray = false;
  visited().add(step);
  if (step === 'charges') { ui.selected = null; ui.mode = 'place'; }
  if (ui.phase === 'plunger') leaveFall();
  if (step === 'job') camera('home');
  if (step === 'look') camera(ui.floor === null ? 'home' : 'floor');
  if (step === 'prepare' && (FRONT || RING)) { ui.floor = null; view.setCut(null); camera(FRONT ? 'front' : 'home'); }
  else if (step === 'prepare' || step === 'charges') { if (ui.floor === null && !chaos()) { ui.floor = 0; view.setCut(0); } const spots = step === 'charges' && state.job.task && !plan().charges.length ? rings() : []; if (spots.length && !spots.some(onFloor)) { ui.floor = member.get(spots[0]).storey; view.setCut(ui.floor); } camera(ui.floor === null ? 'home' : 'floor'); }
  if (step === 'protect') camera('home');
  if (step === 'fire') { setFloor(null); fireView(); }
  if (phone()) ui.drawer = FRONT && step === 'prepare' ? 'full' : 'mid'; // the bars and all the ties at one look
  if (FRONT || RING) $('#tray').scrollTop = 0;
  render();
}
const fireView = (seconds) => camera(!chaos() ? 'street' : wild().rocks.some((r) => r.kind !== 'ball') ? 'toys' : 'home', seconds);
function setFloor(f) {
  ui.floor = f === null ? null : Math.max(0, Math.min(FLOORS - 1, f));
  view.setCut(ui.floor);
  if (ui.phase === 'idle' && (ui.step === 'look' || ui.step === 'prepare' || ui.step === 'charges')) camera(ui.floor === null ? 'home' : 'floor');
  render();
}
/** another house of the street comes on the desk */
function setHouse(k) {
  if (!HOUSES || k === ui.house) return;
  ui.house = k; ui.selected = ui.preview = ui.box = null;
  ink.clear(); // what still flashes is on the paper of the other house
  nameParts(HOUSES[k]);
  sound.click();
  if (ui.phase === 'idle' && ui.floor !== null) camera('floor');
  render();
}
/** the house that is charged first, else where the row begins */
const firstHouse = () => { const k = pushes(building, plan()).findIndex(Boolean); return k < 0 ? 0 : k; };
let toast = 0;
function say(text) { ui.message = text; toast = performance.now() + 2600; }

// ---------------- picking in the 3D view
/** the nearest house of the street under the pointer, -1: none */
function houseAt(x, y) {
  onPlane(x, y, 0);
  const top = ui.floor === null ? TALL : LEVEL[ui.floor] + 1.6;
  let best = -1, near = Infinity;
  HOUSES.forEach(({ grid }, k) => {
    let a = 0, b = Infinity;
    for (const [axis, lo, hi] of [['x', grid.x[0] - 0.6, grid.x.at(-1) + 0.6], ['y', 0, top], ['z', grid.z[0] - 0.6, grid.z.at(-1) + 0.6]]) { const u = (lo - ray.o[axis]) / ray.d[axis], v = (hi - ray.o[axis]) / ray.d[axis]; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }
    if (a < b && a < near) { near = a; best = k; }
  });
  return best;
}
function pick(id, e) {
  if (SCHOOL && !['place', 'order'].includes(school?.id)) return;
  if (ui.step === 'inspect' || ui.step === 'fire' || ui.betting) return;
  if (FRONT && ui.step === 'prepare') { const f = building.fittings.get(e && fittings.pick(e.clientX, e.clientY, toScreen)); if (f) setFittings([f]); return; }
  if (RING && ui.step === 'prepare' && id && member.get(id).kind === 'ramp') { actions.turn(member.get(id).storey); return; }
  if (HOUSES) { // a press on another house opens it
    const k = id ? member.get(id).house : e ? houseAt(e.clientX, e.clientY) : -1;
    if (k >= 0 && k !== ui.house) { if (ui.step === 'job') go('look'); setHouse(k); return; }
  }
  if (ui.step === 'charges' && ui.mode === 'brush') { choose(id); return; }
  if (ui.step === 'charges' && id) { hand.start(id); hand.end(); return; }
  ui.selected = id;
  ui.preview = null;
  if (id) { sound.click(); if (ui.step === 'job' && tool('look')) { ui.step = 'look'; visited().add('look'); } }
  render();
}
canvas.addEventListener('dblclick', (e) => { if (ui.step === 'look' || ui.step === 'prepare') flyToRoom(e.clientX, e.clientY); });
let tap = null;
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return;
  const now = performance.now();
  if (tap && now - tap.t < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30 && (ui.step === 'look' || ui.step === 'prepare')) flyToRoom(e.clientX, e.clientY);
  tap = { t: now, x: e.clientX, y: e.clientY };
});

// the bet: a box that lies on the ground from the start. Drag it, pull a corner, or draw a new one beside it. It stays in sight until "Done".
let hold = null;
/** what the finger is on: a corner (the one across stays), the box, or the bare ground */
function betGrip(x, y) {
  const b = protect().bet, p = onPlane(x, y, 0);
  if (!p) return null;
  for (const [cx, cz, ox, oz] of b ? [[b.x0, b.z0, b.x1, b.z1], [b.x1, b.z0, b.x0, b.z1], [b.x0, b.z1, b.x1, b.z0], [b.x1, b.z1, b.x0, b.z0]] : []) {
    const at = toScreen([cx, 0, cz]);
    if (at && Math.hypot(at[0] - x, at[1] - y) < (isTouch() ? 34 : 24)) return { from: { x: ox, z: oz }, cursor: (cx < ox) === (cz < oz) ? 'nwse-resize' : 'nesw-resize' };
  }
  return b && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 ? { move: { ...b }, p, cursor: 'move' } : { from: p, cursor: 'crosshair' };
}
addEventListener('pointerdown', (e) => {
  if (!ui.betting || e.target !== canvas) return;
  hold = betGrip(e.clientX, e.clientY);
  if (!hold) return;
  e.stopPropagation(); e.preventDefault();
  state.push();
  hold.before = protect().bet;
}, true);
addEventListener('pointermove', (e) => {
  if (ui.betting && !hold && e.target === canvas) canvas.style.cursor = betGrip(e.clientX, e.clientY)?.cursor ?? '';
  if (!hold) return;
  const p = onPlane(e.clientX, e.clientY, 0);
  if (!p) return;
  e.stopPropagation();
  const c = (v) => Math.max(-60, Math.min(60, Math.round(v * 2) / 2)), m = hold.move, dx = m && c(p.x - hold.p.x), dz = m && c(p.z - hold.p.z);
  protect().bet = m ? { x0: m.x0 + dx, x1: m.x1 + dx, z0: m.z0 + dz, z1: m.z1 + dz } : { x0: c(Math.min(p.x, hold.from.x)), x1: c(Math.max(p.x, hold.from.x)), z0: c(Math.min(p.z, hold.from.z)), z1: c(Math.max(p.z, hold.from.z)) };
  ground.bet(protect().bet, 'your bet', true);
}, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
  if (!hold) return;
  e.stopPropagation();
  const b = protect().bet;
  if (b && (b.x1 - b.x0 < 3 || b.z1 - b.z0 < 3)) protect().bet = hold.before; // only a tap
  else sound.click();
  hold = null;
  changed();
}, true);

// ---------------- the floor plan
const planCanvas = document.createElement('canvas');
planCanvas.id = 'plan';
const planViews = RING ? [createRingPlan(planCanvas, building)] : (HOUSES ?? [building]).map((b) => createPlan(planCanvas, b, level.front)), paper = () => planViews[ui.house ?? 0];
const planView = { draw: (s) => paper().draw(s), toPlan: (x, y) => paper().toPlan(x, y), toPage: (id) => paper().toPage(id), memberAt: (x, y, f) => paper().memberAt(x, y, f) };
ink.on(planView, planCanvas);
let drag = null;
planCanvas.addEventListener('pointerdown', (e) => {
  planCanvas.setPointerCapture(e.pointerId);
  const p = planView.toPlan(e.clientX, e.clientY), placing = ui.step === 'charges' && ui.mode === 'place';
  // pressed on a part: charges go on (or come off) along the drag. Pressed on the free paper: a box
  const part = placing && hand.onPlan(e.clientX, e.clientY, true);
  drag = { start: [e.clientX, e.clientY], from: p, moved: false, row: !!part, caught: null };
  const row = part && hand.start(part, 'plan');
  if (row) { row.x = e.clientX; row.y = e.clientY; }
});
planCanvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.row) { if (hand.row) hand.along(e.clientX, e.clientY); return; }
  const p = planView.toPlan(e.clientX, e.clientY);
  if (Math.hypot(e.clientX - drag.start[0], e.clientY - drag.start[1]) > 10) drag.moved = true;
  if (!drag.moved || ui.step !== 'charges' || ui.mode === 'brush') return;
  ui.box = [drag.from, p]; catchIn();
});
/** the box that is being drawn: what comes in gets its charge at once, what drops out again gives it back */
function catchIn() {
  const [[ax, az], [bx, bz]] = ui.box, wide = (m) => (m.kind === 'core' ? 2 : 0);
  const inside = building.members.filter((m) => onFloor(m.id) && takes(m.id) && m.kind !== 'ramp'
    && m.pos[0] >= Math.min(ax, bx) - wide(m) && m.pos[0] <= Math.max(ax, bx) + wide(m) && m.pos[2] >= Math.min(az, bz) && m.pos[2] <= Math.max(az, bz)).map((m) => m.id);
  const add = inside.filter((id) => !full(id)), off = [...drag.caught ?? []].filter((id) => !inside.includes(id));
  if (!add.length && !off.length) return;
  if (!drag.caught) { state.push(); nextNumber(); drag.caught = new Set(); }
  add.forEach((id, i) => { put(id); hand.clack(drag.caught.size, true, i * 0.035); drag.caught.add(id); });
  off.forEach((id) => { take(id); drag.caught.delete(id); hand.clack(drag.caught.size, false); });
  changed();
}
planCanvas.addEventListener('pointercancel', () => { drag = null; hand.end(); ui.box = null; render(); });
planCanvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const d = drag;
  drag = null;
  hand.end();
  if (d.row) { render(); return; }
  if (ui.step === 'charges' && ui.mode === 'brush') { choose(planView.memberAt(e.clientX, e.clientY, planFloor())); return; }
  if (d.moved && ui.step === 'charges') { ui.box = null; render(); return; }
  const id = planView.memberAt(e.clientX, e.clientY, planFloor());
  if (ui.step === 'protect') return;
  pick(id);
});

// ---------------- actions of the buttons
function disposeRun(r) {
  try { r?.dispose?.(); } catch { /* already disposed */ }
}

const actions = {
  step: (v) => (v === 'fire' ? actions.firenow() : go(v)),
  floor: (v) => { const f = v === 'all' ? null : Number(v); if (SCHOOL) { if (school.id === 'floor' && f !== 0) setFloor(f); school.tell('floor', f); } else setFloor(f); },
  house: (v) => setHouse(Number(v)),
  floorstep: (v) => setFloor(Math.max(0, (ui.floor ?? (Number(v) > 0 ? -1 : FLOORS)) + Number(v))),
  help: (k) => { state.set('help', k); render(); },
  xray: () => { ui.xray = !ui.xray; render(); },
  room: () => {
    const m = member.get(ui.selected), [x, y, z] = m.pos;
    setFloor(m.storey);
    view.jump({ position: [x - 3.2, LEVEL[m.storey] + 2.1, z + (z > 0 ? -1.8 : 1.8)], target: [x, y, z] }, 1);
  },
  outside: () => { setFloor(null); camera('home'); },
  job: (v) => {
    if (ui.phase === 'count') return;
    const [lv, id] = v.split(' ');
    const prevKey = ui.key ?? state.key; // whose fall is on the screen: show() has set the new job already
    if (lv !== level.id) { menu.back({ level: lv, job: id }); return; } // another house: the way leads through the city
    if (!state.setJob(lv, id)) return;
    ui.key = state.key; ui.type = chaos() ? 'mega' : 'cut'; ui.aiming = false;
    if (plan().charges.some((c) => !c.no)) state.reset(); // a plan from before the numbers
    if (!chaos()) for (const c of plan().charges) if (c.type === 'mega') c.type = 'cut'; // an older save may hold some
    view.setGoal(state.job.goal);
    leaveFall();
    runsByJob.set(prevKey, { run: ui.run, runDamage: ui.runDamage, last: ui.last, lastDamage: ui.lastDamage });
    const saved = runsByJob.get(state.key);
    ui.run = saved?.run ?? null; ui.runDamage = saved?.runDamage ?? null;
    ui.last = saved?.last ?? null; ui.lastDamage = saved?.lastDamage ?? null;
    ui.result = null; ui.carryTip = null; ui.step = 'job'; ui.selected = null; ui.mode = 'place';
    ui.xray = false;
    if (HOUSES) { ui.house = firstHouse(); nameParts(HOUSES[ui.house]); }
    visited().add('job');
    if (chaos()) ui.step = 'charges';
    setFloor(null); camera('home'); $('#tray').scrollTop = 0;
  },
  reset: () => {
    if (ui.phase === 'count') return;
    leaveFall();
    const kept = runsByJob.get(state.key);
    const toDrop = new Set([ui.run, ui.last, kept?.run, kept?.last].filter(Boolean));
    for (const r of toDrop) disposeRun(r);
    runsByJob.delete(state.key); visitedByJob.delete(state.key);
    state.reset();
    if (state.job.taught) { tutor = 2; saveStory(); }
    ui.run = null; ui.runDamage = null; ui.last = null; ui.lastDamage = null; ui.result = null; ui.carryTip = null; ui.step = chaos() ? 'charges' : 'job';
    setFloor(null); camera('home'); changed();
  },
  undo: () => { if (state.undo()) { ui.mode = 'place'; ui.preview = null; sound.click(); render(); } },
  mute: () => { state.set('muted', !state.settings.muted); setSound(); render(); },
  another: () => { if (!['count', 'plunger', 'playing'].includes(ui.phase)) menu.back(null, 'another'); },
  city: () => { if (!['count', 'plunger', 'playing'].includes(ui.phase)) menu.back(); },
  preview: (v) => { const [id, action] = v.split(':'); ui.preview = { id, action }; ui.selected = id; sound.click(); render(); },
  doit: () => setPrep(ui.preview.id, ui.preview.action),
  cancel: () => { ui.preview = null; render(); },
  putback: (v) => setPrep(v, null),
  coreall: () => {
    const coreIds = coreUp().map((m) => m.id);
    if (!coreIds.length) return;
    const allWeak = coreIds.every((id) => prepOf(id) === 'weaken');
    edit(() => {
      if (allWeak) {
        const coreSet = new Set(coreIds);
        plan().prep = plan().prep.filter((p) => !coreSet.has(p.id));
      } else {
        for (const id of coreIds) {
          plan().prep = plan().prep.filter((p) => p.id !== id);
          plan().prep.push({ id, action: 'weaken' });
          while (countOf(id) > need(id)) plan().charges.splice(plan().charges.findIndex((o) => o.id === id), 1);
        }
      }
    });
    ui.preview = null;
    if (!allWeak && sim.checkPlan(fired()).warning === 'falls') {
      triggerEarlyFall();
      return;
    }
    if (allWeak) hand.clack(0, true); else work(coreIds, 'weaken');
    render();
  },
  /** every support of this floor of the open house, or all of them whole again */
  weakenfloor: () => {
    const ids = open().members.filter((m) => m.storey === planFloor() && m.prep.includes('weaken')).map((m) => m.id), undo = ids.every((id) => prepOf(id));
    edit(() => { plan().prep = plan().prep.filter((p) => !ids.includes(p.id)); if (!undo) plan().prep.push(...ids.map((id) => ({ id, action: 'weaken' }))); });
    ui.preview = null;
    if (!undo && sim.checkPlan(fired()).warning === 'falls') { triggerEarlyFall(); return; }
    if (undo) hand.clack(0, true); else work(ids, 'weaken');
    render();
  },
  /** a turn of the ramp: by hand on the first desk, by charge on the second, and the same once more makes it whole */
  turn: (v) => {
    const s = Number(v), id = `R1-${s}`, by = ui.step === 'charges' ? 'charge' : 'hand', next = turnBy(id) === by ? null : by, trial = structuredClone({ goal: plan().goal, prep: plan().prep, charges: plan().charges, floorExtra: plan().floorExtra });
    cutTurn(trial, building, s, next);
    ui.selected = ui.preview = null;
    if (next === 'hand' && sim.checkPlan(simPlan(trial, building)).warning === 'falls') { ui.preview = { id, action: 'remove' }; sounds.play('dull'); render(); return; } // it asks first
    edit(() => cutTurn(plan(), building, s, next));
    if (next === 'hand') work([id], 'remove'); else hand.clack(0, !!next);
  },
  /** the turn that must not go by hand gets its charges instead */
  bycharge: (v) => { edit(() => cutTurn(plan(), building, Number(v), 'charge')); ui.preview = null; hand.clack(0, true); render(); },
  fit: (id) => setFittings([building.fittings.get(id)]),
  fitrow: (s) => setFittings([...building.fittings.values()].filter((f) => f.kind === 'tie' && f.storey === Number(s))),
  type: (v) => { ui.type = v; ui.mode = 'place'; ui.aiming = false; render(); },
  brush: () => { ui.mode = 'brush'; ui.order = []; ui.single = queue().length < 3; ui.selected = null; if (phone()) ui.drawer = 'full'; render(); },
  clearfloor: () => {
    const ids = [...new Set(plan().charges.map((c) => c.id))].filter(onFloor);
    edit(() => ids.forEach(take));
    ids.slice(0, 5).forEach((_, i) => hand.clack(i, false, i * 0.03));
  },
  /** blast when you want: straight to the siren and the plunger. Only an empty or impossible plan says why not */
  firenow: () => { const free = !['count', 'playing'].includes(ui.phase); go('fire'); if (free) allClear(); },
  // ---- chaos
  rock: (kind) => { edit(() => { const w = wild(), on = w.rocks.some((r) => r.kind === kind); w.rocks = w.rocks.filter((r) => r.kind !== kind); if (!on) w.rocks.push({ kind, storey: ui.floor ?? FLOORS >> 1 }); if (kind === 'meteor') ui.aiming = !on; }); sounds.play('steel'); },
  aimrock: (by) => edit(() => { const r = rockOf('meteor'); r.storey = Math.max(0, Math.min(FLOORS - 1, r.storey + Number(by))); }),
  moon: () => { edit(() => { wild().moon = !wild().moon; }); sounds.play('steel'); },
  fillfloor: () => { edit(() => { nextNumber(); for (const m of building.members) if (onFloor(m.id) && takes(m.id) && !full(m.id) && !['partition', 'ramp', 'stair'].includes(m.kind)) put(m.id); }); hand.clack(0, true); },
  fillall: () => { edit(() => { plan().charges = everywhere(building).flatMap((c) => Array.from({ length: need(c.id) }, () => ({ ...c, type: ui.type }))); }); hand.clack(0, true); },
  surprise: () => { const s = surprise(building); edit(() => { plan().charges = s.charges.flatMap((c) => Array.from({ length: need(c.id) }, () => ({ ...c }))); plan().chaos = s.chaos; }); hand.clack(0, true); sounds.play('stamp'); },
  clearall: () => edit(() => { plan().charges = []; plan().chaos = { rocks: [], moon: false }; }),
  back: () => { go('charges'); setFloor(null); },
  /** the same bombs, only huge */
  bigger: () => { for (const c of plan().charges) c.type = 'mega'; ui.type = 'mega'; ui.aiming = false; state.save(); actions.back(); },
  playorder: () => { ui.play = { t0: performance.now(), done: new Set(), rate: 0.45 }; render(); },
  toggle: (v) => {
    edit(() => { protect()[v] = !protect()[v]; });
    const on = protect()[v];
    if (v === 'street') { if (on) sound.horn(0); return; }
    if (!on) { sounds.work('rip'); return; }
    if (v === 'wrap') { const ids = [...new Set(plan().charges.map((c) => c.id))]; ids.forEach((id, i) => { fresh.set(id, Math.min(0.6, i * 0.05)); if (i < 5) sounds.work('cloth', { at: i * 0.12, gain: 1 - i * 0.15 }); }); }
    if (v === 'screen') { works.screen(); [0, 1, 2].forEach((i) => sounds.work('pole', { at: i * 0.2, pitch: note(i) })); }
    if (v === 'water') { works.water(); sounds.work('jet'); }
  },
  bet: () => {
    ui.betting = !ui.betting;
    if (ui.betting) {
      if (!protect().bet) { state.push(); protect().bet = { x0: xs[0] - 4, x1: xs.at(-1) + 4, z0: zs[0] - 4, z1: zs.at(-1) + 4 }; } // a box to begin with, around the house
      setFloor(null); camera('bet', 0.45);
    } else { canvas.style.cursor = ''; camera('home'); }
    render();
  },
  nobet: () => { edit(() => { protect().bet = null; }); if (ui.betting) actions.bet(); },
  clear: () => allClear(),
  cam: (v) => { if (film) cutFilm(); camera(v); },
  skip: () => skipFilm(),
  film: () => {
    const on = !wantsFilm();
    state.set('film', on);
    if (!on && film) { cutFilm(); camera('street'); } else if (on && ui.phase === 'playing' && ui.run?.done && !reduced) rollFilm(makeFilm(ui.run, filmOf(ui.run)), ui.tick);
    render();
  },
  again: () => {
    if (ui.playing && film) return;
    ui.take = (ui.take + 1) % (['glass-tower', 'pencil-office', 'brick-house', 'harbour-house'].includes(building.id) ? 2 : 3); // from another side; after the last one it is the first film again. The Glass Tower and Pencil Office have two films
    ui.showLast = false; ui.loads = false; ui.cause = -1; ui.speed = 1; ui.showing = true;
    view.setRun(ui.run); view.setSiteDamage?.(ui.runDamage);
    ui.tick = 0; ui.playing = true; ui.settled = false;
    stage.now?.town(0, 0.3);
    rollFilm(makeFilm(ui.run, { take: ui.take }));
    render();
  },
  wrapagain: () => { saved.tell('tool protect'); state.push(); protect().wrap = true; changed(); actions.firenow(); },
  slow: () => { ui.speed = ui.speed < 1 ? 1 : 0.25; render(); },
  change: () => {
    const tip = ui.result?.tip;
    const text = ui.result?.tryThis || tip?.text || '';
    if (['prepare', 'protect'].includes(tip?.step)) saved.tell(`tool ${tip.step}`); // she says one needs it: here it is
    const target = tip?.step ?? 'charges';
    if (HOUSES && tip?.meta?.house !== undefined) setHouse(tip.meta.house);
    ui.carryTip = text ? { text, step: target, jobKey: state.key, tip } : null;
    if (target === 'order' || target === 'charges') {
      go('charges');
    } else if (target === 'prepare' || target === 'protect') {
      go(target);
    } else {
      go('charges');
    }
  },
  replay: () => { ui.tick = 0; ui.playing = true; ui.cause = -1; ui.showLast = false; view.setRun(ui.run); view.setSiteDamage?.(ui.runDamage); render(); },
  pause: () => { const cur = activeRun(); if (!cur) return; if (ui.tick >= cur.ticks) actions.replay(); else { ui.playing = !ui.playing; render(); } },
  loads: () => { ui.loads = !ui.loads; render(); },
  moment: () => { ui.showLast = false; ui.cause = -1; view.setRun(ui.run); view.setSiteDamage?.(ui.runDamage); jumpTo(ui.result.moment.tick); ui.playing = false; render(); },
  why: () => { ui.showWhy = !ui.showWhy; render(); const t = $('#tray'), row = $('#tray .details'); if (ui.showWhy && row) t.scrollTop += row.getBoundingClientRect().top - t.getBoundingClientRect().top - 8; },
  beside: () => { ui.beside = !ui.beside; render(); },
  which: (v) => {
    const want = v === 'last' && !!ui.last;
    if (want === ui.showLast) return;
    ui.showLast = want;
    const cur = activeRun();
    if (cur) { view.setRun(cur); view.setSiteDamage?.(want ? ui.lastDamage : ui.runDamage); ui.tick = Math.min(ui.tick, cur.ticks); view.setPose(ui.tick); }
    render();
  },
  picture: () => savePicture(),
  cause: (v) => {
    ui.cause = Number(v);
    ui.showWhy = true;
    ui.showLast = false;
    view.setRun(ui.run);
    view.setSiteDamage?.(ui.runDamage);
    const c = ui.result.causes[ui.cause];
    jumpTo(Math.max(0, c.tick - 6));
    ui.playing = false; ui.loads = true;
    render();
  },
  ball: () => { ui.result.pay = Math.min(ui.result.pay, 0) - prices.ball; ui.result.ball = true; sound.thunder(); ui.shake = 1; render(); },
  emergency: () => { if (!state.surcharge) state.addSurcharge(prices.extraRound); go('charges'); say(`An extra round costs ${money(prices.extraRound)}. The plan is still there.`); },
};
addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const [name, ...rest] = b.dataset.act.split(' ');
  actions[name](rest.join(' '));
});
addEventListener('input', (e) => {
  if (e.target.id === 'time') { ui.playing = false; jumpTo(Number(e.target.value)); $('#playbtn').textContent = 'Play'; }
});

// ---------------- keys
addEventListener('keydown', (e) => {
  if (SCHOOL) { if (e.code === 'Escape') { e.preventDefault(); $('#skipschool')?.click(); } if (e.code === 'Space' && ui.phase !== 'idle' && ui.phase !== 'done') { e.preventDefault(); plunge.key = true; } return; }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); actions.undo(); return; }
  if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) { ui.held = true; render(); } }
  if (e.code === 'PageUp') { e.preventDefault(); setFloor(ui.floor === null || ui.floor === FLOORS - 1 ? null : ui.floor + 1); }
  if (e.code === 'PageDown') { e.preventDefault(); setFloor(ui.floor === null ? FLOORS - 1 : ui.floor - 1); }
  if (e.code === 'Space') { e.preventDefault(); if (ui.phase === 'count' || ui.phase === 'plunger') { plunge.key = true; skip(); } /* held early: the plunger goes down as soon as it is there */ else if (skip() || (film && !e.repeat && skipFilm())) return; else if (ui.phase === 'playing') return; else if (ui.step === 'inspect' && !e.repeat) actions.pause(); }
  if (e.code === 'Enter') skip();
  if (e.code === 'KeyR' && ui.step === 'inspect' && ui.result && !ui.showing && !menu.busy && !e.repeat && !e.ctrlKey && !e.metaKey) actions[ui.result.chaos ? 'back' : 'change'](); // the whole plan is still there
  if (e.code === 'Escape') { e.preventDefault(); if (skipFilm()) return; if (ui.preview) actions.cancel(); else if (ui.betting) actions.bet(); else actions.city(); }
  const cam = { Digit1: 'street', Digit2: 'roof', Digit3: 'drone', Digit4: 'inside' }[e.code];
  if (cam) actions.cam(cam);
});
addEventListener('keyup', (e) => {
  if (e.code === 'Tab') { ui.held = false; render(); }
  if (e.code === 'Space') { if (!SCHOOL) e.preventDefault(); plunge.key = false; }
});

addEventListener('blur', () => { plunge.key = false; }); // the key may come up in another window

// ---------------- the drawer on a phone
$('#desk').addEventListener('transitionend', (e) => { if (e.target.id === 'desk' && !asleep) render(); }, { signal }); // at rest: the ladder takes the room that is left
const drawerHeight = (name) => ({ peek: 168, mid: Math.round(innerHeight * 0.44), full: Math.round(innerHeight * 0.66) }[name]);
panels.drawer($('#grip'), $('#desk'), signal, (h, speed) => {
  const order = ['peek', 'mid', 'full'];
  // thrown: it slides on in that direction; let go slowly: to the nearest stop
  if (h === null) ui.drawer = order[(order.indexOf(ui.drawer) + 1) % 3];
  else ui.drawer = order.reduce((a, b) => (Math.abs(drawerHeight(b) - h - speed * 180) < Math.abs(drawerHeight(a) - h - speed * 180) ? b : a));
  render();
});

// ---------------- firing
// push: how far the hand pushes; at: where the handle is. The spring takes more and more, and near the bottom it gives way
const plunge = { push: 0, at: 0, key: false, drag: null, tooth: 0, gone: false };
const plunger = $('#plunger'), dark = $('#dark'), TEETH = 11;
plunger.addEventListener('pointerdown', (e) => { plunger.setPointerCapture(e.pointerId); plunge.drag = e.clientY - plunge.push * 112; }, { signal });
plunger.addEventListener('pointermove', (e) => { if (plunge.drag !== null) plunge.push = Math.max(0, Math.min(1, (e.clientY - plunge.drag) / 112)); }, { signal });
for (const t of ['pointerup', 'pointercancel']) plunger.addEventListener(t, () => { plunge.drag = null; }, { signal });

function press(dt) {
  if (plunge.key) plunge.push = Math.min(1, plunge.push + dt * 1.8);
  else if (plunge.drag === null) { if (SCHOOL && plunge.push > 0.15 && !plunge.gone) school.tell('up'); plunge.push = Math.max(0, plunge.push - dt * 4); }
  if (plunge.push > 0.85) plunge.gone = true; // it snaps in, also when the hand lets go now
  const p = plunge.push, want = plunge.gone ? 1 : 1 - (1 - p) ** 1.45;
  plunge.at += (want - plunge.at) * (1 - Math.exp(-dt * (want === 1 ? 60 : 24)));
  const tooth = Math.floor(plunge.at * TEETH);
  if (tooth !== plunge.tooth) {
    const down = tooth > plunge.tooth;
    sounds.work('tooth', { pitch: 0.8 + plunge.at * 0.7, gain: down ? 0.5 + plunge.at * 0.6 : 0.2 });
    if (down && !reduced) $('#case').animate([{ translate: '0' }, { translate: `${tooth % 2 ? 1 : -1}px ${1 + plunge.at * 2}px` }, { translate: '0' }], { duration: 70 });
    if (down && plunge.drag !== null) navigator.vibrate?.(8);
    plunge.tooth = tooth;
  }
  plunger.style.setProperty('--at', plunge.at.toFixed(3));
  dark.style.opacity = (0.25 + plunge.at * 0.75).toFixed(3);
  if (plunge.at >= 0.985) fire();
}
/** all is quiet for the half second before the first blast; then the plunger goes */
function putAway() {
  dark.style.opacity = 0;
  slideOut(plunger, '0 340px', () => plunger.classList.remove('down'));
}
/** it leaves the picture the way it came, and is hidden then */
function slideOut(el, to, then) {
  const done = () => { el.hidden = true; then?.(); };
  if (el.hidden || reduced) { done(); return; }
  if (el.leaving) return;
  el.leaving = el.animate([{ translate: '0' }, { translate: to }], { duration: 170, easing: 'cubic-bezier(.5,0,.9,.5)' });
  el.leaving.onfinish = el.leaving.oncancel = () => { el.leaving = null; done(); };
}
/**
 * The browser makes its own shaders for shadows and gradients the first time it paints them, about 100 ms on a fresh profile.
 * So while the siren sounds, a twin of the plunger is painted under the picture of the town, through its whole stroke.
 */
function paintPlunger() {
  const twin = plunger.cloneNode(true);
  twin.hidden = false;
  twin.style.cssText = 'z-index:-1;pointer-events:none';
  document.body.append(twin);
  const t0 = performance.now();
  // picture by picture through the whole stroke: half pixels are painted by other shaders than whole ones
  requestAnimationFrame(function push(now) {
    const k = Math.max(0, now - t0 - 200) / 900, at = Math.min(1, k * 1.2);
    if (k >= 1) { twin.remove(); return; }
    twin.style.setProperty('--at', at.toFixed(3));
    twin.classList.toggle('down', at === 1);
    if (!twin.pushed && at > 0.1) { twin.pushed = true; twin.querySelector('#case').animate([{ translate: '0' }, { translate: '1px 2.5px' }, { translate: '0' }], { duration: 70 }); }
    requestAnimationFrame(push);
  });
}
/** a second try need not hear the countdown again */
function skip() { const c = ui.count; if (ui.phase !== 'count' || !c.again || c.skipped || performance.now() - c.t0 < 250) return false; c.skipped = true; sounds.play('steel'); return true; }
addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#desk,#clip,#top')) skip(); });

function blockers() {
  const check = sim.checkPlan(fired()), list = [];
  if (!check.ok) list.push(check.errors[0]);
  if (!plan().charges.length && !plan().chaos?.rocks.length) list.push('There is no charge yet.');
  if (!protect().street) list.push('The street is still open.');
  return list;
}
async function allClear() {
  if (blockers().length || ui.phase === 'count') return;
  ui.phase = 'count';
  ui.carryTip = null;
    ui.count = { t0: performance.now(), seconds: SCHOOL || chaos() ? 1 : 3, again: shots[state.key] > 0 };
  $('#count').innerHTML = `<i></i><small>ALL CLEAR</small><b></b>${ui.count.again ? `<button class="btn" id="skip">${isTouch() ? 'Tap to skip' : 'Skip · Space'}</button>` : ''}`;
  if (!SCHOOL) sound.siren(2.6);
  stage.now?.town(1, 2); // the street is empty: one hears the town
  clearMarks();
  setFloor(null);
  if (ui.run) {
    if (ui.last && ui.last !== ui.run) disposeRun(ui.last);
    ui.last = ui.run; ui.lastDamage = ui.runDamage;
  }
  ui.run = null; ui.runDamage = null; ui.result = null;
  ui.fired = fired();
  render();
  paintPlunger();
  await loaded;
  ui.run = sim.createRun(ui.fired);
  ui.run.hung = ui.fired.charges;
}
async function triggerEarlyFall() {
  ui.phase = 'playing'; ui.step = 'fire';
  ui.carryTip = null;
  clearMarks();
  setFloor(null);
  if (ui.run) {
    if (ui.last && ui.last !== ui.run) disposeRun(ui.last);
    ui.last = ui.run; ui.lastDamage = ui.runDamage;
  }
  ui.run = null; ui.runDamage = null; ui.result = null;
  ui.fired = { building: building.id, goal: plan().goal, prep: plan().prep.map((o) => ({ ...o })), charges: [] };
  camera('home', 0.6);
  sound.crack(1);
  render();
  await loaded;
  const run = sim.createRun(ui.fired);
  while (!run.done) {
    run.advance(40);
    await new Promise((r) => setTimeout(r, 0));
  }
  run.plan = ui.fired; // the effects want to know the kind of each charge
  run.hung = ui.fired.charges;
  ui.run = run;
  ui.runDamage = { windows: 0, blastTick: 0, hits: findNeighbourHits(building, ui.run, FLOOR, state.job.goal) };
  view.setRun(ui.run);
  view.setSiteDamage?.(ui.runDamage);
  ui.tick = 0; ui.playing = true; ui.speed = 1; ui.event = 0; ui.slowUntil = 0; ui.waits = null; ui.take = -1;
  ui.settled = false;
  if (wantsFilm() && !reduced) rollFilm(makeFilm(run, filmOf(run)));
  sound.thump();
  render();
}
let drySheet = false;
/** The sheet of the result, once a session, really drawn but too pale to be seen. Its paper, stars and buttons need programs of the graphics
    card, and building them under the first result stopped the picture for a tenth of a second */
function rehearseSheet() {
  drySheet = true;
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 .,:%−★☆✓✗', dry = document.createElement('div');
  dry.id = 'tray'; dry.inert = true; dry.className = 'paper inspect landed fresh';
  dry.style.cssText = 'position:fixed;opacity:.004;pointer-events:none;left:0;top:0;width:460px;z-index:9';
  const r = { stars: 1, pay: 1000000, goal: true, down: true, wish: true, clean: false }, row = (ok, i) => `<li class="${ok}"><i>${i}</i><b>Goal</b><span>${abc}</span></li>`, line = `<tr><td>${abc.slice(0, 30)}</td><td>−1</td></tr>`;
  dry.innerHTML = `<p class="verdict">The front wall stands.</p>${award.html(r, (state.job.neighbour ?? level.neighbour))}<p class="tryline"><b>Try this:</b> ${abc}</p><div class="row keys">${btn('', 'Change', 'red big')}${btn('', 'Jobs', 'steel')}${btn('', 'Next: the one after')}</div>
    <ul class="starlist">${row('ok', '✓')}${row('miss', '✗')}</ul><div class="row">${btn('', 'Money', 'on steel small')}${btn('', 'Show why', 'steel small')}</div><table>${line.repeat(4)}<tr class="total"><td>Your pay</td><td>1</td></tr></table><ul class="causes"><li><b>${abc}</b></li></ul>`;
  document.body.append(dry); award.rehearse(dry, r); setTimeout(() => dry.remove(), 1200);
}
/** the same in pieces, so that the countdown goes on */
async function make(run) {
  const mine = () => !dead && ui.run === run && ui.phase === 'count';
  await view.prepare(run);
  if (!mine()) return;
  prepareView();
  await breath(true);
  if (mine()) prepareFilm();
}
/** everything that takes time, while the siren still sounds: the effects, the pieces and the film */
function prepare() { prepareView(); prepareFilm(); }
function prepareView() {
  const firstBlast = ui.run.events.find((e) => e.type === 'blast')?.tick ?? ui.run.fireTick ?? 0;
  ui.runDamage = {
    windows: SCHOOL ? 0 : brokenWindows(ui.fired.charges, protect()),
    blastTick: firstBlast,
    hits: findNeighbourHits(building, ui.run, FLOOR, state.job.goal),
  };
  if (SCHOOL) { ui.picture = null; ui.telling = tellingTick(building, ui.run, ui.runDamage.hits.filter((h) => h.hit > 0.1)); }
  ui.waits = chaos() ? hurry(ui.run, building) : null;
  if (chaos() && !reduced) groundNow(); // the best moment asks for it: made there, it stops the picture for a tenth of a second
  if (chaos()) { const m = measure(building, ui.run, state.job.goal, FLOOR); ui.damage = counter(building, ui.run, m, damage(building, ui.run, m, ui.runDamage.windows)); }
  // the cords and charges as the film's close look shows them: there when everything is drawn once (view.setRun), gone again
  rigs.sync(new Map(ui.fired.charges.map((c) => [c.id, { type: c.type, delay: c.delay }])), 99);
  stage.now?.moon(!!ui.fired.chaos?.moon);
  view.setRun(ui.run);
  rigs.sync(null);
  view.setSiteDamage?.(ui.runDamage);
  ui.take = -1; // "Watch again" begins with the first film
}
function prepareFilm() {
  if (!drySheet && !reduced) rehearseSheet();
  ui.reel = { run: ui.run, film: wantsFilm() && !reduced ? makeFilm(ui.run, filmOf(ui.run)) : null };
}
let fired0 = 0; // when the plunger was down
function fire() {
  fired0 = performance.now();
  ui.phase = 'playing';
  plunger.classList.add('down');
  plunger.style.setProperty('--at', 1);
  plunge.push = plunge.at = plunge.tooth = 0; plunge.key = plunge.gone = false; plunge.drag = null;
  if (ui.reel?.run !== ui.run) prepare();
  ui.tick = 0; ui.playing = true; ui.speed = 1; ui.event = 0; ui.slowUntil = 0;
  if (ui.reel.film) rollFilm(ui.reel.film); else film = null;
  ui.reel = null;
  stage.now?.town(0, 0.4); ui.settled = false; // and now not even that
  sounds.work('bottom'); sounds.work('heart', { at: 0.17 });
  navigator.vibrate?.(35);
  render();
}
function events(from, to) {
  for (const ev of ui.run.events) {
    if (ev.tick < from) continue;
    if (ev.tick >= to) break;
    if (ev.type === 'release' && !ui.slowUntil && ui.phase === 'playing' && state.settings.slow && !reduced) ui.slowUntil = performance.now() + 1800; // once in a fall, for the first floor that lets go. The view makes the sounds and the shake
  }
}
const activeRun = () => (ui.step === 'inspect' && ui.showLast && ui.last ? ui.last : ui.run);
function jumpTo(tick) {
  const cur = activeRun();
  if (!cur) return;
  if (tick < ui.tick) {
    view.setRun(cur); // effects only run forwards
    view.setSiteDamage?.(cur === ui.last ? ui.lastDamage : ui.runDamage);
  }
  ui.tick = Math.max(0, Math.min(tick, cur.ticks));
  view.setPose(ui.tick);
}
let judged = null; // the last fall, judged once: its end is played before its sheet is written
function judge() {
  if (judged?.run === ui.run) return judged;
  const job = state.job, run = ui.run, p = ui.fired;
  const m = measure(building, run, job.goal, FLOOR);
  const first = !(shots[state.key] > 0);
  const betPct = protect().bet ? fitPct(protect().bet, rubbleBox(building, run.pose(run.ticks))) : 0;
  const s = score(job, plan(), p.charges, protect(), { ...m, betPct, betPays: first, price: sim.checkPlan(p).price, surcharge: state.surcharge }, prices);
  const rep = report(building, run, p, m, FLOOR, { job, plan: plan(), protect: protect(), score: s, prices, misses: state.misses(state.key) });
  // every ring is full: then it was the order, never the number
  const MORE = ['more_charges', 'charge_supports', 'charge_ground', 'charge_standing', 'charge_carrying_walls', 'charge_core', 'charge_upper', 'charge_outer', 'charge_front'];
  const again = !s.goal && !m.early && rings().length && !ringsLeft().length && MORE.includes(rep.tip?.kind) ? { kind: 'order_again', step: 'order', text: `Same charges, new order: ${laySideOf(building, job.goal) ? 'the side where it should land first, the far side last' : 'the middle first, the sides last'}.` } : null;
  const empty = s.goal || m.early || job.task || help() !== 'easy' ? 0 : ringsLeft().length, tip = empty ? { kind: 'rings', step: 'charges', text: `${empty} yellow ring${empty > 1 ? 's were' : ' was'} still empty. Put a charge on every ring: those supports carry the house.` } : again ?? rep.tip;
  const result = { ...s, ...m, used: plan().charges.length, title: rep.title, summary: rep.summary, tryThis: empty || again ? tip.text : rep.tryThis, tip, causes: rep.causes, betPct, hasBet: !!protect().bet, first, rubble: rubbleBox(building, run.pose(run.ticks)) };
  result.moment = moment(building, run, result, { fired: p.charges, empty: empty ? ringsLeft() : [], goal: job.goal });
  result.moment.img = sketch(run, result.moment);
  return judged = { run, s, m, result };
}
/** the deciding moment as a small drawing */
function sketch(run, o) {
  const c = document.createElement('canvas'), names = labels();
  createLastFrame(c, building).draw(run, o.tick, o.zone ? zoneNow() : null, { w: 240, h: 190, ids: o.first ? [] : o.ids, marks: o.first ? o.ids : [], label: (id) => names.get(id), body: o.hit?.body ?? -1, near: building.neighbours.find((n) => n.id === o.hit?.id) });
  return c.toDataURL('image/jpeg', 0.9);
}
/** the fall is over. A failed one plays its end first; then the sheet */
function finish(dt) {
  if (chaos() && !reduced && replay(bestShot(), () => { view.cutTo(ui.run.ticks); inspect(); })) { ui.playing = false; ui.replay = true; $('#cams').hidden = $('#tray').hidden = true; return; }
  if (SCHOOL || chaos() || !ending) { inspect(); return; }
  if (!ending.on) {
    const { result: r, run } = judge(), kind = endingOf(miss(r, (state.job.neighbour ?? level.neighbour)), r);
    if (!kind) { inspect(); return; }
    const W = innerWidth, H = innerHeight, side = sideways(), tall = phone() && !side, near = building.neighbours.find((n) => n.id === r.neighbourHits?.find((o) => o.hit > 0.1)?.id);
    ending.start(kind, { building, pose: run.pose(run.ticks), ground: groundNow(), zone: zoneNow(), near: kind === 'next' ? near : null, at: [0, 0], middle: [0, TALL * 0.55, 0],
      box: tall ? { x0: 24, x1: W - 24, y0: 90, y1: H * 0.5 } : { x0: side ? Math.min(360, W * 0.44) + 20 : 520, x1: W - 40, y0: side ? 60 : 130, y1: H - (side ? 20 : 110) }, tall: phone() ? 62 : H * 0.13 });
    ui.ended = 0; ui.endTick = Math.min(ui.tick, run.ticks - 1);
  }
  ui.ended += dt;
  if (ui.ended > ENDING) inspect();
}
function inspect() {
  if (SCHOOL) { graded(); return; }
  if (chaos()) { wrecked(); return; }
  const job = state.job, run = ui.run, p = ui.fired, { s, m, result } = judge();
  ui.result = result;
  if (ending?.on) stage.now?.town(1, 3);
  if (s.goal && job.secret?.met({ plan: p, houses: m.houses })) { ui.result.secret = job.secret.text; state.found(state.key); }
  shots[state.key] = (shots[state.key] ?? 0) + 1;
  const shut = LEVELS.filter((l) => !state.isUnlocked(l));
  state.won(state.key, s.stars, { pay: s.pay, charges: p.charges.length });
  if (shut.some((l) => state.isUnlocked(l))) sounds.work('unlock', { at: 1.5 }); // after the stars and the till
  state.fell(state.key, s.goal);
  if (teaching() && tutor === 2 && s.goal) tutor = 3;
  state.clearSurcharge();
  saveStory();
  stage.now?.hush(0);
  if (!ui.settled) { ui.settled = true; stage.now?.slow(0); stage.now?.town(1, 3); }
  const filmed = film; // its last picture is the first of the result
  film = null;
  ui.phase = 'done'; ui.step = 'inspect'; visited().add('inspect'); ui.playing = ui.tick < run.ticks; ui.loads = false; ui.cause = -1; ui.showWhy = false; ui.showLast = false; ui.speed = 1; ui.drawer = 'mid';
  ui.beside = !!ui.last;
  if (!filmed && reduced) camera(laySideOf(building, job.goal) ? 'lay-result' : ui.last ? 'home' : 'street', 0.01);
  else if (filmed) {
    view.jump({ position: filmed.place.rest.pos, target: filmed.place.rest.at, fov: filmed.place.rest.fov }, 0.01);
  }
  else if (laySideOf(building, job.goal)) camera('lay-result', 1.2);
  else camera(ui.last ? 'home' : 'street', 1.2);
  render();
  award.begin(ui.result);
}
let stampCache = null; // the word of this fall, so wrecked() does not work it out twice
/** the best moment of this fall (feel/moment.js), seen from a low camera in a picture of this shape */
function bestShot(aspect = innerWidth / innerHeight) {
  const run = ui.run, m = measure(building, run, state.job.goal, FLOOR), o = best(building, run, m.neighbourHits), w = word(m, run, o);
  stampCache = { run, word: w };
  return { ...o, run, siteDamage: ui.runDamage, word: w, shot: shotOf(building, run, o, groundNow(), aspect) };
}
const replay = createReplay({ view, sounds, stage: () => stage.now, alive: () => !dead && !asleep && ui.phase === 'playing' });
/** the best moment as a PNG: drawn once more, large, and then everything is back where it was */
function savePicture() {
  const r = ui.result, o = bestShot(16 / 9), was = ui.tick;
  ground.zone(null); ground.bet(null); ground.loads(null); ending?.frame(0, false);
  view.setRun(o.run); view.setSiteDamage?.(o.siteDamage); view.cutTo(o.tick);
  const shot = view.still(o.shot(1), 1600, 900);
  view.setRun(activeRun()); view.setSiteDamage?.(ui.showLast ? ui.lastDamage : ui.runDamage); view.cutTo(was);
  save(framed(shot, { name: level.name, note: r.chaos ? `Damage ${money(r.total)}` : '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), mark: r.chaos && o.word }), `drop-it-${level.id}`);
}
/** chaos: what it cost. The number was counted up during the fall (ui/tally.js) */
function wrecked() {
  if (ui.phase !== 'playing') return;
  const m = measure(building, ui.run, state.job.goal, FLOOR), d = damage(building, ui.run, m, ui.runDamage.windows), top = state.best(state.key)?.damage ?? 0, before = level.no ? state.here : top;
  shots[state.key] = (shots[state.key] ?? 0) + 1;
  const w = stampCache?.run === ui.run ? stampCache.word : word(m, ui.run, best(building, ui.run, m.neighbourHits));
  ui.result = { ...m, ...d, chaos: true, medal: medal(building, d.total), had: medal(building, before).got, stars: 0, causes: [], rubble: rubbleBox(building, ui.run.pose(ui.run.ticks)), record: state.record(state.key, d.total) && top > 0, best: Math.max(before, d.total), stamp: { word: w, fresh: state.stamp(w) } };
  if (level.no) state.hurt(d.total);
  if (dareFor(level)) { ui.result.dare = dareOf(level, building, ui.fired, ui.run, m, d); if (!ui.result.dare) state.dare(level.id); }
  stage.now?.hush(0); ui.settled = true; stage.now?.town(1, 3);
  ui.phase = 'done'; ui.step = 'inspect'; ui.playing = false; ui.loads = false; ui.cause = -1; ui.showWhy = false; ui.showLast = false; ui.beside = false; ui.speed = 1; ui.drawer = 'mid';
  camera('home', ui.replay ? 0.01 : 1.2); ui.replay = false;
  render();
  sounds.play('stamp'); if (d.share > 0.95) sound.crowd(3, 0.05);
}
/** a fall of the training: three short lines, no sheet */
function graded() {
  if (ui.phase !== 'playing') return;
  const m = measure(building, ui.run, state.job.goal, FLOOR), used = price();
  ui.phase = 'done'; ui.playing = false;
  const hit = m.neighbourHits.some((n) => n.hit > 0.1);
  ground.zone(building.zones[state.job.goal], '');
  render();
  setTimeout(() => { if (!dead && !asleep) school.fell(ui.picture, [[m.inZonePct >= state.job.need, 'Goal', `${Math.round(m.inZonePct)} % lies in the yellow zone`], [!hit, 'Street', hit ? 'the huts are hit' : 'nothing next door is hit'], [used <= state.job.wishMaxSpent, 'Wish', `cheap: ${money(used)} of ${money(budget())} spent`]]); }, 1300); // the dust clears a little
}
/** the training: the picture of this moment, from the ground to the roof, with a cross or a tick over each hut */
function photo(hits) {
  view.render(0);
  const c = document.createElement('canvas'), g = c.getContext('2d'), k = canvas.width / innerWidth, b = building.neighbours;
  const spots = b.flatMap((n) => [[n.x0, 0, n.z1], [n.x1, 0, n.z1], [n.x0, n.height, n.z0], [n.x1, n.height, n.z0]]).concat([[0, TALL * 0.8, 0]]).map(toScreen).map((p, i) => p ?? [i % 2 * innerWidth, innerHeight]); // behind the camera: to the edge
  const [xs_, ys] = [0, 1].map((i) => spots.map((p) => p[i])), w = Math.min(innerWidth, Math.max(...xs_) - Math.min(...xs_) + 0.06 * innerWidth), h = Math.max(w / 1.35, Math.max(...ys) - Math.min(...ys) + 24);
  const x0 = Math.max(0, (Math.max(...xs_) + Math.min(...xs_) - w) / 2), y0 = Math.max(0, Math.max(...ys) + 12 - h), f = 480 / w;
  c.width = 480; c.height = Math.round(h * f);
  g.drawImage(canvas, x0 * k, y0 * k, w * k, h * k, 0, 0, c.width, c.height);
  g.lineCap = g.lineJoin = 'round';
  for (const n of b) {
    const p = toScreen([(n.x0 + n.x1) / 2, n.height + 1, 0]), bad = hits.some((o) => o.id === n.id), path = bad ? [[-20, -20], [20, 20], null, [20, -20], [-20, 20]] : [[-22, 0], [-6, 18], [24, -18]];
    for (const [wide, colour] of [[22, '#fff'], [13, bad ? '#e5301a' : '#2f9e44']]) {
      if (!p) break;
      g.lineWidth = wide; g.strokeStyle = colour; g.beginPath();
      path.forEach((q, i) => { if (q) g[i && path[i - 1] ? 'lineTo' : 'moveTo']((p[0] - x0) * f + q[0], (p[1] - y0) * f + q[1]); });
      g.stroke();
    }
  }
  return c.toDataURL('image/jpeg', 0.85);
}
/** back to the standing building, the plan untouched */
function leaveFall() {
  ui.phase = 'idle'; ui.playing = false; ui.showLast = false; ui.showWhy = false; ui.showing = false; film = null;
  view.setRun(null);
  stage.now?.moon(false);
  ending?.stop();
  stage.now?.town(0, 1);
  ground.loads(null);
  $('#lastframe').hidden = true;
  $('#whichTag').hidden = true;
  putAway();
}

// ---------------- the film: from the plunger to the result (src/film/director.js)
let film = null, filmT = 0, grounds = new Map();
const filming = () => !!film && ui.playing;
const wantsFilm = () => !SCHOOL && !chaos() && state.settings.film !== false; // the training: both falls from the same place
/** After the plunger the short film, at once. The whole one with its slow beginning is for "Watch again" */
const filmOf = () => ({ short: true, slow: !!state.settings.slow });
/** the view of the result, before we are there */
function placesOf(run) {
  const job = state.job, was = [ui.step, ui.result, ui.run], m = measure(building, run, job.goal, FLOOR);
  ui.step = 'inspect'; ui.run = run; ui.result = { ...m, rubble: rubbleBox(building, run.pose(run.ticks)) };
  const where = (name) => { caught = {}; camera(name, 1); const { position: pos, target: at } = caught.to; caught = null; return { pos, at, fov: lensOf(Math.asin((pos[1] - at[1]) / Math.hypot(...pos.map((v, i) => v - at[i]))), innerWidth / innerHeight, view.building.size.h) }; };
  // the film of the nephew's plan ends far out as well: a camera that goes to the neighbour from the start sees only dust
  const rest = where(laySideOf(building, job.goal) ? 'lay-result' : ui.last ? 'home' : 'street');
  // round a tower the cloud reaches further than this view: the camera goes back along its line and takes a longer lens
  const far = Math.hypot(...rest.pos.map((v, i) => v - rest.at[i]));
  if (TALL > 100 && far < 150) {
    rest.fov = Math.max(38, Math.atan(Math.tan((rest.fov * Math.PI) / 360) * (far / 150)) * 360 / Math.PI);
    rest.pos = rest.pos.map((v, i) => rest.at[i] + (v - rest.at[i]) * (150 / far));
  }
  if (building.towers) { // several towers: from higher up, over the roofs across the street, else these hide the pile
    const [x, , z] = rest.pos.map((v, i) => v - rest.at[i]), k = Math.hypot(x, z), r = Math.max(far, 95), up = Math.max(0.66, Math.asin((rest.pos[1] - rest.at[1]) / far));
    rest.at[1] = Math.min(rest.at[1], TALL * 0.2); rest.pos = [rest.at[0] + x / k * r * Math.cos(up), rest.at[1] + r * Math.sin(up), rest.at[2] + z / k * r * Math.cos(up)];
  }
  ui.step = 'fire';
  const spots = [where('street').pos, where('home').pos]; // the views of today: they are known to be free
  [ui.step, ui.result, ui.run] = was;
  return { rest, spots };
}
function groundNow() {
  const key = state.job.goal;
  if (!grounds.has(key)) grounds.set(key, readGround(view.renderer, view.scene));
  return grounds.get(key);
}
function makeFilm(run, opts) {
  return (HOUSES ? directStreet : building.golf || building.wobble ? directIdeas : direct)(run, building, { ground: groundNow(), aspect: innerWidth / innerHeight, free: phone() && !sideways() ? [0.86, 0.72] : [0.84, 0.82], ...placesOf(run), why: opts?.only ? [] : null }, opts);
}
function rollFilm(next, tick = 0) {
  film = next; filmT = 0;
  while (filmT < next.seconds && tickAt(next, filmT) < tick) filmT += 1 / 60;
  if (next.movie) { ground.zone(null); ground.bet(null); } // nothing of the game lies in its picture
  view.jump({ film: { at: () => ({ ...poseAt(film ?? next, filmT), t: filmT, movie: !!next.movie }), taken: cutFilm } }, 0);
}
/** the player looks for himself: the fall goes on, the director goes home */
function cutFilm() { film = null; ui.showing = false; stage.now?.slow(0); stage.now?.hush(0); render(); }
/** one press: the result */
function skipFilm() {
  if (ui.showing) { jumpTo(ui.run.ticks); filmT = film.seconds; endShow(); return true; }
  if (ui.phase !== 'playing' || !ui.run?.done || !ui.playing || performance.now() - fired0 < 300) return false;
  putAway(); jumpTo(ui.run.ticks); inspect();
  return true;
}
/** "Watch again" is over: the sheet comes back, the camera already stands there */
function endShow() {
  stage.now?.hush(0);
  if (!ui.settled) { ui.settled = true; stage.now?.slow(0); stage.now?.town(1, 3); }
  const { pos, at, fov } = film.place.rest;
  film = null; ui.showing = false; ui.playing = ui.tick < ui.run.ticks;
  view.jump({ position: pos, target: at, fov }, 0.01);
  lastTray = lastSheet = ''; // the sheet slides in again
  render();
}
/** 0: the film has the whole picture; 1: the picture has made room for the result sheet */
function making() { if (tape) return 0; const [a, b] = film.rest, k = Math.max(0, Math.min(1, (filmT - a) / (b - a))); return k * k * k * (k * (k * 6 - 15) + 10); }

// ---------------- marks in the 3D view
/** from the siren on, the player's charges (or their wraps) stay on the columns until each one fires */
function hang() {
  const fell = ui.phase === 'playing' || ui.step === 'inspect' || (SCHOOL && ui.phase === 'done') ? activeRun() : null;
  const hung = fell ? fell.hung : (ui.phase === 'idle' ? fired() : ui.fired)?.charges, wrapped = protect().wrap;
  const since = fell ? (ui.tick - fell.fireTick) / 60 : -Infinity, pose = wrapped ? fell?.pose(ui.tick) : null;
  const left = new Map(), names = labels();
  for (const c of hung ?? []) {
    if (c.delay <= since) continue;
    // the cloth does not ride on a falling column: it goes when the column does
    const body = pose && view.building.members.get(c.id).body;
    if (pose && view.building.bodies[body].pos.some((v, k) => Math.abs(pose[body * 7 + k] - v) > 0.15)) continue;
    left.set(c.id, { type: c.type, delay: c.delay, no: names?.get(c.id) });
  }
  if ([...shown.values()].some((s) => s !== 'wrapped')) clearMarks();
  for (const id of shown.keys()) if (!wrapped || !left.has(id)) { view.mark(id, null); shown.delete(id); }
  if (wrapped) for (const id of left.keys()) if (!shown.has(id)) { view.mark(id, 'wrapped'); shown.set(id, 'wrapped'); }
  rigs.fall(fell, ui.tick);
  rigs.sync(wrapped || (film?.movie && ui.playing) ? null : left, /* the film has charges of its own look */ ui.phase === 'idle' ? ui.floor ?? 99 : 99); // above every floor: without the tags
}
/** the ties and props of the wall that must stay, as the plan or the fall has them */
function fitted() {
  const fell = ui.phase === 'playing' || ui.step === 'inspect' ? activeRun() : null;
  fittings?.update(plan().prep, ui.step === 'prepare' && ui.phase === 'idle', fell && { run: fell, tick: ui.tick }, ui.floor ?? 99);
}
const shown = new Map();
let rigsOf = '';
function clearMarks() {
  for (const id of shown.keys()) view.mark(id, null);
  shown.clear();
  rigs.fall(null);
  rigs.sync(null);
  works.clear(); fresh.clear();
  view.setUse(null); view.setXray(false); view.setGhost?.(false);
  ground.zone(null); ground.bet(null); ground.house(null);
}
function syncMarks() {
  if (ui.betting) {
    rigs.sync(null);
    for (const id of shown.keys()) view.mark(id, null);
    shown.clear();
    return;
  }
  if (ui.phase === 'count' || ui.phase === 'plunger' || ui.phase === 'playing' || ui.step === 'inspect' || ui.step === 'fire') {
    hang();
    return;
  }
  rigs.fall(null);
  const want = new Map();
  for (const p of plan().prep) if (member.has(p.id)) want.set(p.id, [p.action === 'remove' ? 'removed' : 'weakened']);
  const charges = new Map(), names = labels(), wrapped = protect().wrap && ui.step === 'protect';
  for (const c of plan().charges) charges.set(c.id, { type: c.type, delay: delayAt(c), no: names?.get(c.id) });
  const showCharges = !structure() && !wrapped && (ui.step === 'job' || ui.step === 'charges' || ui.step === 'protect' || ui.step === 'look');
  rigs.sync(showCharges ? charges : null, ui.floor, rigsOf === state.key, !!onSite());
  rigsOf = state.key;
  if (wrapped) for (const id of charges.keys()) want.set(id, ['wrapped']);
  if (ui.selected && !prepOf(ui.selected)) want.set(ui.selected, ['chosen']);
  if (ui.preview) want.set(ui.preview.id, ['chosen']);
  for (const id of shown.keys()) if (!want.has(id)) { view.mark(id, null); shown.delete(id); }
  for (const [id, [st]] of want) {
    if (shown.get(id) === st && !fresh.has(id)) continue;
    view.mark(id, st, { fresh: fresh.get(id) });
    shown.set(id, st);
  }
  fresh.clear();
}
const structure = () => ui.xray || ui.held;
/** the crew works on the open floor while charges are placed */
const onSite = () => !reduced && !away && ui.phase === 'idle' && ui.step === 'charges' && ui.floor !== null;
function syncLoads() {
  const on = ui.phase === 'idle' && !ui.betting && (structure() || (ui.step === 'prepare' && !FRONT));
  const live = ui.preview ? preview() : liveUse();
  view.setGhost?.(ui.phase === 'idle' && ui.betting);
  view.setXray(ui.phase === 'idle' && !ui.betting && structure());
  view.setUse(on ? Object.fromEntries(Object.entries(live.use).map(([id, u]) => [id, u * 100])) : null);
}

// ---------------- drawing the panels
const STEPS = [['job', 'Job'], ['look', 'Look inside'], ['prepare', 'Prepare'], ['charges', 'Charges + order'], ['protect', 'Protect + bet'], ['fire', 'Fire'], ['inspect', 'Inspection']];
const SHORT = { charges: 'Charges', protect: 'Protect' };
const btn = (act, text, cls = '', more = '') => `<button class="btn ${cls}" data-act="${act}" ${more}>${text}</button>`;
const sw = (key, title, text) => `<button class="btn steel switch ${protect()[key] ? 'on' : ''}" data-act="toggle ${key}"><i></i><span>${title}<br><small>${text}</small></span></button>`;
const starText = (n) => `<span class="stars">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span>`;

function loadWords(u) { return u > 1 ? 'too much: it will give way' : u > 0.9 ? 'close to its limit' : u > 0.5 ? 'working hard' : u > 0.43 ? 'working' : 'resting'; }
function memberInfo(id) {
  const m = member.get(id), use = liveUse().use[id];
  if (m.kind === 'stair') return `<div class="info"><b>${m.name}</b><br>It stiffens the core (the thick walls around the stairs). Cut out, the core walls carry less.</div>`;
  if (prepOf(id) === 'remove') return `<div class="info"><b>${m.name}</b><br>Taken out.</div>`;
  if (m.kind === 'ramp') return `<div class="info"><b>Turn ${m.storey} of the ramp</b><br>The ramp goes round once per floor. ${turnBy(id) ? 'This turn is cut: it holds nothing.' : 'A whole turn holds on to its floor, and two whole turns in a row hold the house up.'}</div>`;
  const above = building.grid.floors - floorNo(m.storey);
  const holds = m.kind === 'partition'
    ? (m.charges ? 'It only divides rooms. It holds almost nothing — a charge here is wasted.' : 'It only divides rooms. It holds almost nothing.')
    : `It holds its share of the ${above === 1 ? 'roof' : `${above} floors above`}: about ${Math.round((use * m.strength) / 5) * 5} t of the ${Math.round(m.strength)} t it can carry.`;
  return `<div class="info"><b>${m.name}</b> · load <b>${Math.round(use * 100)} %</b>, ${loadWords(use)}<br>${holds}</div>`;
}

function trayJob() {
  const job = state.job;
  if (SCHOOL) return '';
  const found = job.secret && state.secret(state.key) ? `<p class="quote"><b>${level.mentor} remembers:</b> “${job.secret.text}”</p>` : '';
  const intro = job.intro ? `<p class="quote"><b>${level.mentor}:</b> “${job.intro}”</p>` : '';
  const hintBox = job.hintNotes?.length
    ? `<details class="hints-box"><summary>Hints (${job.hintNotes.length})</summary><ol>${job.hintNotes.map((t) => `<li>${t}</li>`).join('')}</ol></details>`
    : '';
  const first = teaching() && !state.stars(state.key), floors = help() === 'hard' ? '' : bombFloors(job, building, FLOOR);
  // the jobs of this house; the other houses stand in the city
  const jobs = first ? '' : `<div class="jobs">${level.jobs.map((j, i) => `<button class="card ${j === job ? 'now' : ''}" data-act="job ${level.id} ${j.id}" aria-pressed="${j === job}"><b>Job ${i + 1}</b>${starText(state.stars(`${level.id}:${j.id}`))}</button>`).join('')}</div>`;
  const facts = [['Bombs', floors], ['Money', `<b>${money(job.budget)}</b> to spend, the rest is yours`], ['Pay', `<b>${money(job.fee)}</b> when it works`], ['Pile', job.maxHeightPct ? `At most ${Math.round(job.maxHeightPct)} % of the old height` : ''], ['Stars', `★ ${job.task ? 'The goal' : 'It falls as asked'}<br>★ ${job.more ?? 'Nothing breaks next door'}<br>★ ${job.wish}`]];
  return `${jobs}<h2>${job.title}</h2><p class="level-meta">${job.client} · ${job.place}</p>
    <p class="brief">${job.brief}</p>
    ${HOUSES || FRONT || RING ? `<figure class="streetsketch">${jobDrawing(level, job)}</figure>` : ''}
    <dl class="facts">${facts.filter(([, t]) => t).map(([k, t]) => `<dt>${k}</dt><dd>${t}</dd>`).join('')}</dl>
    <p class="ask">How much help do you want?</p>${helpKeys()}${intro}${found}${hintBox}
    <div class="row keys">${btn('step charges', 'Place the charges', 'red big')}${first ? '' : btn('city', 'All contracts', 'steel')}</div>`;
}
function trayLook() {
  const sel = ui.selected;
  const touch = isTouch();
  return `<h2>${HOUSES ? `Look inside: ${open().name}` : 'Look inside: what holds it up?'}</h2>${streetTabs()}
    <div class="row">${btn('xray', touch ? 'Load view' : 'Load view (hold Tab)', structure() ? 'on' : 'steel')}${btn('outside', 'Whole house', 'steel')}${sel ? btn('room', 'Go there', 'steel') : ''}</div>
    ${sel ? memberInfo(sel) : `<p class="note">${touch ? (sideways() ? `Take floors off with the floor ladder. Tap a ${NOUN}. Double tap a floor to step into the room.` : `Take floors off with the floor strip above the drawer. Tap a ${NOUN}. Double tap a floor to step into the room.`) : `Take floors off with the floor list at the right. Click a ${NOUN}. Double click a floor to step into the room.`}</p>`}`;
}
const streetTabs = () => (HOUSES ? strip(building, { goal: state.job.goal, house: ui.house, use: (ui.preview ? preview() : liveUse()).use, plan: plan() }) : '');
/** 'B2' for a column, 'Wall B front' for a wall */
const shortName = (id) => (member.get(id).kind === 'column' ? id.split('-')[0] : member.get(id).name.split(',')[0]);
/** the core walls from the chosen floor up */
const coreUp = () => building.members.filter((m) => m.kind === 'core' && m.prep.includes('weaken') && m.storey >= planFloor());
function prepButtons() {
  const f = planFloor(), out = [];
  const two = (title, text) => `<span>${title}<small>${text}</small></span>`, undo = `Done. ${isTouch() ? 'Tap' : 'Click'} to undo.`;
  const DOES = { stair: 'The core walls then carry a fifth less.', wall: 'Its load moves to the supports beside it.', partition: 'It only divides rooms. Hardly matters.', core: 'Holds half. One bomb breaks it, not two.', weaken: 'Holds half. Its neighbours must help.' };
  const opt = (id, action, text) => { const kind = member.get(id).kind, does = DOES[action === 'weaken' && kind !== 'core' ? 'weaken' : kind]; return prepOf(id) ? btn(`putback ${id}`, two(text, undo), 'on') : btn(`preview ${id}:${action}`, two(`${text} · ${money(building.prices[action][kind])}`, does), ui.preview?.id === id && ui.preview.action === action ? 'on' : 'steel'); };
  const sel = member.get(ui.selected);
  const coreAll = coreUp(), where = f ? `from the ${FLOOR[f]} up` : 'on every floor';
  if (FLOORS > 6 && coreAll.length > 2) {
    const allWeak = coreAll.every((m) => prepOf(m.id) === 'weaken');
    const cost = coreAll.filter((m) => prepOf(m.id) !== 'weaken').length * (building.prices.weaken.core ?? 0);
    out.push(btn('coreall', allWeak ? two(`Weaken the core ${where}`, undo) : two(`Weaken the core ${where} · ${money(cost)}`, 'The thick walls around the stairs: then half as strong.'), allWeak ? 'on' : ''));
  }
  if (HOUSES) {
    const list = open().members.filter((m) => m.storey === f && m.prep.includes('weaken')), left = list.filter((m) => !prepOf(m.id));
    out.push(btn('weakenfloor', left.length ? two(`Weaken all ${NOUNS} here · ${money(left.reduce((s, m) => s + building.prices.weaken[m.kind], 0))}`, 'They hold only half. A weak house falls when the next one leans on it.') : two(`Weaken all ${NOUNS} here`, undo), left.length ? '' : 'on'));
  }
  let core = 0;
  for (const m of building.members) {
    if (!onFloor(m.id)) continue;
    const shortName = HAS_COLS ? (m.kind === 'wall' ? 'gable wall' : 'partition') : m.name.split(',')[0];
    if (m.kind === 'stair') out.push(opt(m.id, 'remove', 'Cut the stairs'));
    if (m.kind === 'wall' && (HAS_COLS || sel?.id === m.id)) out.push(opt(m.id, 'remove', `Take out ${shortName}`));
    if (m.kind === 'partition' && (HAS_COLS || sel?.id === m.id)) out.push(opt(m.id, 'remove', `Take out ${shortName}`));
    if (m.kind === 'core') out.push(opt(m.id, 'weaken', `Weaken core wall ${++core}`));
  }
  if (sel?.kind === 'column') out.push(opt(sel.id, 'weaken', `Weaken ${sel.id.split('-')[0]}`));
  if (sel?.kind === 'wall' && sel.storey === f && !prepOf(sel.id)) out.push(opt(sel.id, 'weaken', `Weaken ${HAS_COLS ? 'gable wall' : sel.name.split(',')[0]}`));
  return out.join('');
}
/** the wall that must stay: its ties and props, and how near it is to tipping */
function trayFront() {
  const { untie, prop } = building.prices;
  const bars = tipBars(building, plan()), first = phone(); // on a phone the bars stand over the ties: one sees them move
  return `${first ? bars : ''}<div id="chargeBox">${strips(building, plan())}<div class="side">${first ? '' : `<h2>Prepare the front wall</h2>${bars}`}<div class="info">${tipWords(building, plan())}</div><p class="note">${isTouch() ? 'Tap' : 'Click'} a tie to cut it (${money(untie.tie)}): the house can then fall without pulling the front wall along. ${isTouch() ? 'Tap' : 'Click'} the street side to set a prop (${money(prop.prop)}): it holds the wall up. Once more undoes it.</p></div></div>`;
}
/** the round house: its ramp unrolled, a tap cuts a turn. A column is chosen in the picture */
function trayRamp() {
  const sel = member.get(ui.selected), column = sel?.kind === 'column' ? sel : null, { weaken, remove } = building.prices, tap = isTouch() ? 'Tap' : 'Click';
  const weak = column && (prepOf(column.id) ? btn(`putback ${column.id}`, `Undo: weaken ${shortName(column.id)}`, 'on') : btn(`preview ${column.id}:weaken`, `Weaken ${shortName(column.id)}, ${FLOOR[column.storey]} · ${money(weaken.column)}`, ui.preview ? 'on' : 'steel'));
  const how = `<p class="note"><b>To weaken a column:</b> ${tap.toLowerCase()} it in the picture.</p>`; // on a phone right under the ramp, where one sees it without scrolling
  let foot = '';
  if (ui.preview) {
    const ramp = member.get(ui.preview.id).kind === 'ramp', s = member.get(ui.preview.id).storey, p = preview(), falls = p.warning === 'falls';
    foot = `<div class="info">${ramp ? `<b>Turn ${s} by hand: the house falls right now, and the contract is lost.</b> The columns there cannot carry it alone.` : falls ? '<b>This breaks supports right now. The contract is lost.</b>' : `${shortName(ui.preview.id)} would carry ${Math.round(p.use[ui.preview.id] * 100)} % of what it can. ${p.warning === 'safe' ? 'Still calm.' : p.warningText}`}
      <div class="row">${ramp ? btn(`bycharge ${s}`, `Cut it by charge · ${money(building.prices.cut * 2)}`) : ''}${btn('doit', ramp ? 'Cut it anyway' : 'Do it', falls ? 'red' : '')}${btn('cancel', 'Leave it', 'steel')}</div></div>`;
  } else if (column) foot = memberInfo(column.id);
  return `<div id="chargeBox"><div class="drumdesk">${phone() ? '' : foot}${turns(building, plan(), 'hand')}${phone() ? (ui.preview ? foot : weak ? `<div class="row">${weak}</div>` : how) : ''}</div><div class="side"><h2>Prepare the ramp</h2><div class="info">${turnWords(building, plan())}</div>
    <p class="note">${tap} a turn to cut it by hand (${money(remove.ramp)}). Once more makes it whole.</p>${phone() && !ui.preview ? foot : ''}
    ${phone() ? '' : weak ? `<div class="row">${weak}</div>` : how}</div></div>`;
}
function trayPrepare() {
  if (FRONT) return trayFront();
  if (RING) return trayRamp();
  let foot = `<p class="note"><b>${isTouch() ? 'Tap' : 'Click'} any ${HAS_COLS ? 'part' : HOUSES ? 'wall' : 'wall or core'}</b> to see what would happen. Nothing is cut until you say so.</p>`;
  if (ui.preview) {
    const p = preview();
    const worst = Object.entries(p.moved).filter(([id, d]) => d > 0.005 && id[0] !== 'S').sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([id]) => `${shortName(id)} ${Math.round((p.use[id] - p.moved[id]) * 100)} → <b>${Math.round(p.use[id] * 100)} %</b>`);
    const warnText = p.warning === 'falls'
      ? '<b>This breaks supports right now. The contract is lost.</b>'
      : p.warning === 'safe' ? 'Still calm.' : p.warningText;
    foot = `<div class="info">${worst.length ? `Loads would move: ${worst.join(' · ')}. ` : 'Hardly any load would move. '}${warnText}
      <div class="row">${btn('doit', 'Do it', p.warning === 'falls' ? 'red' : '')}${btn('cancel', 'Leave it', 'steel')}</div></div>`;
  }
  return `${streetTabs()}<div id="chargeBox"><div id="planslot"></div><div class="side"><h2>Prepare${FLOOR[planFloor()].includes(' to ') ? ':' : ' the'} ${FLOOR[planFloor()]}</h2><p class="note">Optional. A weaker house falls more easily. Too weak, and it falls too early: watch the needle.</p><div class="row does">${prepButtons()}</div><div class="foot">${foot}</div></div></div>`;
}
/** so many charges, their numbers, and the red button */
function trayCharges() {
  if (SCHOOL) return '';
  if (chaos()) return trayChaos();
  const order = ui.mode === 'brush', groups = units().length, n = placed(), want = asked(state.job, building, FLOOR), easy = help() === 'easy', hard = help() === 'hard', left = easy ? ringsLeft() : [],
    floors = floorsAsked(state.job, building, plan().charges, full), lacks = easy ? left.length : hard ? 0 : [...floors.values()].reduce((s, o) => s + Math.max(0, o.want - o.have), 0), done = hard ? [...floors.values()].reduce((s, o) => s + o.have, 0) : want.count - lacks, few = state.job.wishMaxCharges, press = isTouch() ? 'Tap' : 'Click';
  // the buttons are always there: a row that comes with the first charge would push the paper away under the finger
  const fire = `<div class="row keys">${btn('firenow', 'Fire!', !order && !lacks ? 'red big' : 'big', n ? '' : 'disabled')}</div>`;
  const types = tool('push') ? `<div class="row">${btn('type cut', `Cut · ${money(building.prices.cut)}`, ui.type === 'cut' ? 'on' : 'steel')}${btn('type push', `Push · ${money(building.prices.push)}`, ui.type === 'push' ? 'on' : 'steel')}</div>` : '';
  const twice = building.members.some((m) => m.charges === 2 && m.kind !== 'ramp');
  const first = state.job.first && !plan().prep.length && !order ? `<div class="info">${state.job.first}<div class="row">${btn('step prepare', 'Prepare')}</div></div>` : '';
  // the rings of this floor are full: on to the next one
  const to = !order && left.length && !left.some(onFloor) ? member.get(left[0]) : null;
  const next = to ? `<div class="info">${rings().some(onFloor) ? 'This one is done.' : 'Nothing to place here.'}<div class="row">${HOUSES && to.house !== ui.house ? btn(`house ${to.house}`, `Go to ${HOUSES[to.house].name}`) : btn(`floor ${to.storey}`, `Go to ${FLOOR[to.storey].includes(' to ') ? '' : 'the '}${FLOOR[to.storey]}`)}</div></div>` : '';
  const body = order
    ? `<h2>Which one fires first?</h2><p class="note">${press} the charges one after the other: 1, 2, 3 …</p>
      <div class="row"><b>${ui.order.length} of ${groups}</b>${btn('type cut', 'Keep it like this', 'steel')}</div>${fire}`
    : `<h2>${hard ? { stands: 'Where do the holes go?', lean: 'Which columns can go?', golf: 'Send the ball your way' }[state.job.task] ?? 'Bring it down your way' : state.job.ask ?? want.text}</h2><p class="note"><b>${easy ? 'Put one on every yellow ring. Fewer is cheaper, if you dare.' : hard ? 'Choose the floors and the spots yourself.' : `Choose the spots yourself. The ${phone() ? 'floor buttons show' : 'list at the right shows'} how many each floor needs.`}</b> They fire in the order you place them. Drag across several: they go off together. ${few && !(easy && few >= ringCharges()) ? `At most ${few} charges earn the wish star${twice ? '; a thick wall takes two' : ''}.` : ''}</p>${types}${next}
      ${RING && !first ? `<div class="info">${turnWords(building, plan())} The ramp always goes first.</div>` : ''}
      <div class="row"><b>${hard ? `${done} charged` : `${done} of ${want.count} ${easy ? 'rings filled' : 'placed'}`}</b>${btn('clearfloor', FLOORS > 1 && plan().charges.some((c) => !onFloor(c.id)) ? 'Clear this floor' : 'Clear', 'steel', n ? '' : 'disabled')}${btn('brush', 'Change the order', 'steel', n > 1 ? '' : 'disabled')}</div>${fire}`;
  const paper = RING ? `<div class="drumdesk"><div id="planslot"></div>${turns(building, plan(), 'charge')}</div>` : '<div id="planslot"></div>';
  return `${streetTabs()}<div id="chargeBox">${paper}<div class="side">${first}${body}</div></div>`;
}
function trayChaos() {
  const w = wild(), n = new Set(plan().charges.map((c) => c.id)).size, meteor = w.rocks.find((r) => r.kind === 'meteor'), { got, next } = medal(building, level.no ? state.here : state.best(state.key)?.damage), touch = isTouch() ? 'Tap' : 'Click';
  const aim = aiming(), kind = (t, name, text) => `<button class="btn toy ${ui.type === t && !aim ? 'on' : 'steel'}" data-act="type ${t}" aria-pressed="${ui.type === t && !aim}"><b>${name}</b><small>${text}</small></button>`;
  const toy = (act, icon, name, on) => `<button class="btn toy ${on ? 'on' : 'steel'}" data-act="${act}" ${on === null ? '' : `aria-pressed="${on}"`}>${toyIcon(icon)}<b>${name}</b></button>`;
  const fire = btn('firenow', n ? `Fire! · ${n} bomb${n > 1 ? 's' : ''}` : 'Fire!', 'red big', n || w.rocks.length ? '' : 'disabled');
  const slot = ui.floor === null ? '' : RING ? '<div class="drumdesk"><div id="planslot"></div></div>' : '<div id="planslot"></div>';
  return `${ui.floor === null ? '' : streetTabs()}<div id="chargeBox" class="chaosbox">${slot}<div class="side"><div class="chaoshead"><div><h2>Chaos</h2><p class="goal">${next ? `${medalDot(next)} ${next.name} at <b>${money(next.at)}</b>` : `${medalDot(got)} ${got.name}. All medals won.`}</p><p id="dare">${dareLine()}</p></div>${phone() ? fire : ''}</div><p class="note">${touch} the building ${aim ? 'where the meteor must hit' : 'to place bombs'}.${aim || n || RING ? '' : ' Low floors bring down the most: no need to fill them all.'}</p>
    <div class="toys">${kind('mega', 'MEGA', 'big bang')}${kind('cut', 'Bomb', 'breaks one')}${kind('push', 'Push', 'and shoves')}</div>
    <div class="toys four">${TOYS.map(([kind, name]) => toy(`rock ${kind}`, kind, name, w.rocks.some((r) => r.kind === kind))).join('')}${toy('moon', 'moon', 'Moon gravity', !!w.moon)}${ui.floor === null ? toy('fillall', 'bombs', 'Bombs everywhere', null) : toy('fillfloor', 'bombs', 'Fill this floor', null)}</div>
    ${meteor ? `<div class="row aim"><span>Meteor hits: <b>${FLOOR[meteor.storey]}</b></span>${btn('aimrock 1', '▲', 'steel small', 'aria-label="higher"')}${btn('aimrock -1', '▼', 'steel small', 'aria-label="lower"')}</div>` : ''}
    <div class="row">${btn('surprise', 'Surprise me', 'steel')}${btn('clearall', 'Clear', 'steel', n || w.rocks.length || w.moon ? '' : 'disabled')}</div>
    ${phone() ? '' : `<div class="row">${fire}</div>`}</div></div>`;
}
const dareLine = () => { const dare = dareFor(level); return dare ? `<b>Dare:</b> ${dare.text}${state.dared(level.id) ? ` ${DARED}` : ''}` : ''; };
const medalDot = (o, off) => `<i class="medal ${off ? 'off' : o.id}"></i>`;
/** the toys as small drawings, on a field of 32 x 32 */
const ICONS = {
  meteor: '<path d="M30 2 15 11M30 9 19 16M23 1 11 9"/><circle cx="11" cy="20" r="8" class="f"/>', ball: '<circle cx="16" cy="16" r="12" class="f"/><g class="h"><circle cx="13" cy="10" r="1.8"/><circle cx="19" cy="10" r="1.8"/><circle cx="16" cy="15" r="1.8"/></g>',
  wrecker: '<path d="M3 30 21 3M9 30 21 3M21 3v14M5 27h5M9 21h4M13 15h3"/><circle cx="21" cy="22" r="6.5" class="f"/>', ufo: '<path d="M9 11a7 7 0 0 1 14 0M10 19 5 30M22 19l5 11M16 21v8"/><ellipse cx="16" cy="14.5" rx="13.5" ry="4.5" class="f"/>',
  tornado: '<path d="M4 5h24M7 11h19M11 17h12M13 23h7M15 29h3" class="t"/>', foot: '<path d="M8 1v13c0 4-3 6-3 10 0 4 3 5 7 5h13c4 0 5-5 1-7-6-2-10-5-10-10V1z" class="f"/>', cat: '<path d="M4 3l7 5h10l7-5v13c0 8-5 13-12 13S4 24 4 16z" class="f"/><g class="h"><circle cx="11" cy="16" r="2.4"/><circle cx="21" cy="16" r="2.4"/><path d="M14 21h4l-2 2.5z"/></g>', duck: '<circle cx="14" cy="18" r="9" class="f"/><circle cx="20" cy="9" r="5.5" class="f"/><path d="M24 8l7 2-7 2z" class="h"/><circle cx="19" cy="8" r="1.4" class="h"/>',
  moon: '<path d="M21 3a13 13 0 1 0 8 19A11 11 0 0 1 21 3z" class="f"/>', bombs: '<path d="M10 7q0-4 4-5M24 7q0-4 4-5M17 20q0-4 4-5"/><g class="f"><circle cx="9" cy="11" r="5"/><circle cx="23" cy="11" r="5"/><circle cx="16" cy="25" r="5.5"/></g>',
};
const toyIcon = (id) => `<svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[id]}</svg>`;
function trayMess(r) {
  const { got, next } = medal(building, r.best), fresh = r.medal.got && (!r.had || r.medal.got.at > r.had.at), high = r.share < 0.3 && plan().charges.some((c) => c.type === 'mega' && member.get(c.id).storey > 0);
  return `<p class="verdict">${r.title}</p><p class="cost"><small>Damage</small><b id="cost">${money(r.total)}</b>${r.record ? '<i>New record!</i>' : r.best > r.total ? `<i>Record: ${money(r.best)}</i>` : ''}</p>
    <p class="medals">${medalsOf(building).map((o) => `<span class="${got && o.at <= got.at ? '' : 'off'}">${medalDot(o, !got || o.at > got.at)}${o.name}</span>`).join('')}</p>
    <p class="goal">${fresh ? `<b>New medal: ${got.name}!</b> ` : ''}${high ? 'Try lower down.' : next ? `${next.name}: ${money(next.at - r.total)} more.` : 'There is no higher medal.'}</p>
    ${dareFor(level) ? `<p class="goal" id="dare">${r.dare ? `${dareLine()}${state.dared(level.id) ? '' : ` <span style="color:var(--soft)">${r.dare}</span>`}` : `<b style="color:var(--good)">✓ Dare done!</b>`}</p>` : ''}
    ${r.stamp?.fresh ? `<p class="goal">New stamp: ${r.stamp.word} (${state.stampCount} of ${STAMPS.length})</p>` : ''}
    <div class="row keys">${r.share < 0.15 && plan().charges.some((c) => c.type !== 'mega') ? btn('bigger', 'Try MEGA', 'red big') + btn('back', 'Again') : btn('back', 'Again!', 'red big')}${level.no ? btn('another', `${DICE}Another one`) : btn('city', 'Another building')}</div>
    <div class="row">${btn('picture', 'Save picture', 'steel small')}${level.no ? `<span class="note">${level.name}, No. ${level.no}</span>` : ''}</div>
    <table>${r.lines.map(([a, b]) => `<tr><td>${a}</td><td>${money(b)}</td></tr>`).join('')}</table>`;
}
function trayProtect() {
  const wraps = new Set(plan().charges.map((c) => c.id)).size;
  return `<h2>Protect the street</h2><div class="row">
    ${sw('wrap', `Wrap ${NOUNS} · ${money(wraps * prices.wrap)}`, 'mats around the bombs: no flying bits, no broken windows from them')}
    ${sw('screen', `Screen · ${money(prices.screen)}`, `a tall net beside the ${(state.job.neighbour ?? level.neighbour)}: the bang breaks no windows there`)}
    ${sw('water', `Water · ${money(prices.water)}`, 'the cannon sprays the dust down: no cleaning bill')}</div>
    ${state.job.task ? '' : `<div class="row">${btn('bet', ui.betting ? 'Done' : protect().bet ? 'Change the bet' : 'Bet where it lands', ui.betting ? 'on' : '')}
    ${protect().bet ? btn('nobet', 'No bet', 'steel') : ''}</div>
    <p class="note">${protect().bet ? 'The red box on the ground is your bet.' : 'A bet is extra money: put a red box where you think the rubble will lie.'} The better it fits, the more it pays, up to ${money(100 * prices.bet)}. Only for the first firing, and only if the goal is met.</p>`}
    <div class="row keys">${btn('firenow', 'Fire!', wraps ? 'red big' : 'big', wraps ? '' : 'disabled')}</div>`;
}
function trayFire() {
  if (SCHOOL) return '';
  const list = blockers(), over = price() > budget();
  if (ui.phase === 'count') return '<h2>All clear. Stand by.</h2>';
  if (ui.phase === 'plunger') return '<h2>The plunger is yours.</h2>';
  if (ui.phase === 'playing') return `<h2>Watch.</h2><div class="row">${btn('slow', 'Slow motion', ui.speed < 1 ? 'on' : 'steel')}</div>`;
  return `<h2>Ready to fire?</h2>${HOUSES ? strip(building, { goal: state.job.goal, house: -1, use: liveUse().use, plan: plan() }) : FRONT ? tipBars(building, plan()) : RING ? `<div class="info">${turnWords(building, plan())}</div>` : ''}<p>${plan().charges.length} charges · ${money(price())} of ${money(budget())}${over ? ' · <b>over budget</b>' : ''} · street ${protect().street ? 'closed' : '<b>open</b>'}</p>
    ${list.length ? `<div class="info">${list[0]}</div>` : ''}
    <div class="row">${btn('clear', 'All clear — sound the siren', 'red big', list.length ? 'disabled' : '')}</div>`;
}
function trayInspect() {
  const r = ui.result;
  if (!r) return '';
  if (r.chaos) return trayMess(r);
  const headline = r.title || r.summary;
  const second = r.title && r.summary && r.summary.toLowerCase() !== r.title.toLowerCase() ? r.summary : '';
  const hidden = second && (r.moment ? r.moment.text !== second : saidTwice(headline, second)) ? second : ''; // said twice: once large, the rest behind "Show why"
  const o = r.ball ? null : r.moment;
  const picture = o ? `<button class="moment" data-act="moment"><img src="${o.img}" alt=""><span><b>${Math.max(0, (o.tick - ui.run.fireTick) / 60).toFixed(1)} s</b> ${o.text}</span></button>` : '';
  const subSummary = second && !hidden && !o ? `<p class="reason">${second}</p>` : '';
  const whyList = !ui.showWhy ? '' : (hidden ? `<p class="reason">${hidden}</p>` : '') + (r.causes?.length
    ? `<ul class="causes">${r.causes.map((c, i) => `<li><button data-act="cause ${i}" class="${ui.cause === i ? 'now' : ''}"><b>${Math.max(0, (c.tick - ui.run.fireTick) / 60).toFixed(1)} s</b><span>${c.text}</span></button></li>`).join('')}</ul>`
    : '');
  const after = level.jobs[level.jobs.indexOf(state.job) + 1];
  const nextLevel = LEVELS[LEVELS.indexOf(level) + 1], won = !r.ball && r.goal && !teaching();
  const [toLevel, toJob] = after ? [level, after] : r.goal && nextLevel && state.isUnlocked(nextLevel) ? [nextLevel, nextLevel.jobs[0]] : [];
  const next = toJob && r.goal && !teaching() ? btn(`job ${toLevel.id} ${toJob.id}`, `Next: ${toLevel === level ? toJob.title : toLevel.name}`, 'red big') : '';
  const again = btn('change', 'Try again', won && next ? 'steel' : 'red big');
  const stuck = !r.down && !r.ball && !r.task ? `<div class="row">${btn('emergency', `Emergency charges (+${money(prices.extraRound)})`)}${btn('ball', `Wrecking ball (−${money(prices.ball)}, no fee)`, 'steel')}</div>` : '';
  const wrap = r.tip?.kind === 'windows_wrap' && !protect().wrap ? `<div class="row">${btn('wrapagain', `Wrap and fire again · ${money(new Set(plan().charges.map((c) => c.id)).size * prices.wrap)}`)}</div>` : '';
  const cleanReasons = [];
  if (r.early) cleanReasons.push('nobody had closed the street yet');
  else {
    if (!r.down) cleanReasons.push(HOUSES ? `not every house is down` : 'building still stands');
    for (const h of (r.neighbourHits ?? []).filter((x) => x.hit > 0.1)) cleanReasons.push(h.what);
    if (r.windows > 0) cleanReasons.push(`${r.windows} window${r.windows > 1 ? 's' : ''} broken at the ${(state.job.neighbour ?? level.neighbour)}`);
  }
  // the Street line: one short sentence with the worst thing only (the money table has the rest)
  const broke = r.windows > 0 ? `${r.windows} window${r.windows > 1 ? 's' : ''} broken` : '';
  const worst = r.early ? cleanReasons[0] : !r.down ? cleanReasons[0] : (r.neighbourHits ?? []).find((x) => x.hit > 0.1)?.what.replace(/^A piece of (?:the )?(.)/, (_, c) => `The ${c}`).replace(/^The turn/, 'Turn');
  const short = !worst ? (broke && `${broke} at the ${(state.job.neighbour ?? level.neighbour)}`) : broke && `${worst}; ${broke}`.length <= 62 ? `${worst}; ${broke}` : worst;
  const street = short && `${short[0].toUpperCase()}${short.slice(1).replace(/\.$/, '')}.`;
  const why = (r.front ?? r.spiral)?.why;
  const goalDetail = FRONT
    ? (!why ? 'the front wall stands whole, the house is down' : why === 'early' ? 'the front wall tipped before you fired' : why === 'weak' ? 'supports broke before you fired' : ['swing', 'struck'].includes(why) ? 'the front wall is cracked' : why === 'neighbour' ? 'the front wall stands, but a neighbour was hit' : ['hangs', 'stands'].includes(why) ? 'a part of the house still stands' : 'the front wall fell')
    : RING && why && why !== 'neighbour' ? { early: 'it came down before you fired', nothing: 'nothing let go', few: 'too many columns stayed', hangs: 'the house hangs in its ramp', chain: 'whole turns in a row held a part of it', high: `the pile is too high (at most ${Math.round(state.job.maxHeightPct)} %)`, late: 'the ramp let go too late', outer: 'the outer ring went first, it opened outwards', once: 'everything went at once', vault: 'too much fell on the old vault', wrong: 'it fell to the wrong side', wide: `${Math.round(r.inZonePct)} % in the zone, need ${state.job.need} %` }[why]
    : r.early
    ? (r.down ? 'it came down by itself, before you fired' : 'supports broke before you fired')
    : !r.down
      ? (HOUSES ? `${r.houses.filter((h) => !h.down).length} of ${HOUSES.length} houses still stand` : 'it still stands')
      : r.blow ? 'it landed in one blow, the ground shook and the houses next door cracked'
      : r.pileOk === false && r.inZonePct >= state.job.need
        ? `too much stayed up (${Math.round(r.heightLeftPct)} %, at most ${state.job.maxHeightPct} %)`
        : `${Math.round(r.inZonePct)} % in the zone, need ${state.job.need} %`;
  const goalRow = (ok, name, text) => `<li class="${ok ? 'ok' : 'miss'}"><i>${ok ? '★' : '☆'}</i><b>${name}</b><span>${text}</span></li>`;
  const starNote = r.task ? `<ul class="starlist task">${r.task.rows.map((o) => goalRow(...o)).join('')}</ul>` : `<ul class="starlist">${goalRow(r.goal, 'Fall', goalDetail)}${goalRow(r.clean, 'Clean', r.clean ? `no windows broken, ${(r.neighbourHits ?? []).length ? 'only a light touch next door' : 'no damage next door'}${r.goal ? '' : ' (needs the goal)'}` : street)}${goalRow(r.wish, 'Extra', `${state.job.wish}${/charges/.test(state.job.wish) ? ` You used ${r.used}.` : ''}${!r.goal && r.wishRaw ? ' (needs the goal)' : ''}`)}</ul>`;
  const told = !r.ball; // say at once what each star is for
  const tipBlock = !r.ball && r.stars >= 3
    ? `<p class="tryline cleanjob"><b>Clean job.</b>${next ? ' Ready for the next contract.' : ''}</p>`
    : (r.tryThis ? `<p class="tryline"><b>Try this:</b> ${r.tryThis}</p>` : '');
  return `<p class="verdict">${headline}</p>${subSummary}
    ${award.html(r, (state.job.neighbour ?? level.neighbour))}
    ${told ? starNote : sideways() ? '' : picture}
    ${won && r.wish && r.used < ringCharges() ? `<p class="tryline"><b>Only ${r.used} charge${r.used > 1 ? 's' : ''}.</b> Show-off.</p>` : ''}
    ${tipBlock}
    <div class="row keys">${next}${again}${next ? '' : btn('step job', 'Jobs', 'steel')}</div>${wrap}${told || sideways() ? picture : ''}${stuck}
    <div class="row details">${next ? btn('step job', 'Jobs', 'steel small') : ''}${btn('why', 'Details', ui.showWhy ? 'on steel small' : 'steel small')}${reduced ? '' : btn('again', 'Watch again', 'steel small')}${o ? btn('picture', 'Save picture', 'steel small') : ''}</div>
    ${r.ball || !ui.showWhy ? '' : `<table>${r.lines.map(([a, b]) => `<tr><td>${a}</td><td>${money(b)}</td></tr>`).join('')}<tr class="total"><td>Your pay</td><td>${money(r.pay)}</td></tr></table>`}
    ${whyList}
    ${r.secret ? `<p class="quote"><b>${level.mentor}:</b> “${r.secret}”</p>` : ''}
    ${r.hasBet ? `<p><b>Your bet fits ${r.betPct} %.</b> ${r.betPaid ? '' : r.first ? 'It pays only when the goal is met.' : 'It paid only on the first firing.'}</p>` : ''}
    ${r.ball ? `<div class="info">The crane finished it with the ball (−${money(prices.ball)}, no fee). Your pay: <b>${money(r.pay)}</b>.</div>` : ''}`;
}

let lastTray = '', lastAsk = '', lastSheet = '', lastSteps = '';
function render() {
  if (ui.phase === 'idle') protect().street = true; // nobody has to remember the street
  const held = document.activeElement?.closest('#desk,#top,#floors,#cams') && document.activeElement.dataset.act;
  const step = ui.step, root = document.body;
  view.setBought(protect());
  root.classList.toggle('inspect', step === 'inspect');
  root.classList.toggle('school', SCHOOL);
  root.classList.toggle('simple', simple());
  root.classList.toggle('chaos', chaos());
  root.classList.toggle('placing', step === 'charges');
  root.classList.toggle('nodesk', SCHOOL);
  root.classList.toggle('betting', ui.betting);
  root.classList.toggle('showing', !!ui.showing);
  root.classList.toggle('rolling', ui.phase === 'playing' || (SCHOOL && ui.phase === 'done' && ['fire', 'again'].includes(school?.id)));
  $('#betbar').hidden = !ui.betting;
  $('#box').textContent = isTouch() ? 'drag down' : 'drag, or hold Space';
  // clipboard: every visited step keeps its tick
  const v = visited();
  v.add(step);
  const done = {
    job: v.has('job'),
    look: v.has('look') || ui.xray,
    prepare: v.has('prepare') || plan().prep.length > 0,
    charges: v.has('charges') || plan().charges.length > 0,
    protect: !!(protect().wrap || protect().screen || protect().water || protect().bet),
    fire: v.has('fire') || !!ui.result,
    inspect: v.has('inspect'),
  };
  // the list stays the same paper: only a new tick lands and the marker moves
  const steps = STEPS.filter(([id]) => (id === 'inspect' ? ui.result : !['look', 'prepare', 'protect'].includes(id) || tool(id))).map(([id, name]) => `<li><button data-act="step ${id}"><i></i>${phone() ? SHORT[id] ?? name : name}</button></li>`).join('');
  if (steps !== lastSteps) { $('#steps').innerHTML = steps; lastSteps = steps; }
  for (const b of $('#steps').querySelectorAll('button')) { const id = b.dataset.act.slice(5); b.className = `${id === step ? 'now' : ''} ${done[id] ? 'done' : ''} ${id === 'fire' && plan().charges.length ? 'go' : ''}`; }
  if (phone()) { const tab = $('#steps .now'), list = $('#steps'); if (tab) list.scrollLeft = tab.offsetLeft - list.offsetLeft - (list.clientWidth - tab.clientWidth) / 2; }
  $('#tools').innerHTML = `${btn('undo', 'Undo', 'steel', state.canUndo ? '' : 'disabled')}${btn('mute', sound.muted ? 'Sound off' : 'Sound on', 'steel')}${btn('reset', 'Restart', 'steel')}`;
  // tray
  const tray = $('#tray');
  const html = { job: trayJob, look: trayLook, prepare: trayPrepare, charges: trayCharges, protect: trayProtect, fire: trayFire, inspect: trayInspect }[step]()
    + (phone() && !SCHOOL && step !== 'inspect' && step !== 'fire' ? `<div class="row">${btn('undo', 'Undo', 'steel', state.canUndo ? '' : 'disabled')}${btn('mute', sound.muted ? 'Sound off' : 'Sound on', 'steel')}${step === 'job' ? btn('reset', 'Restart', 'steel') : ''}</div>` : '');
  tray.className = `paper ${(step === 'charges' && !(chaos() && ui.floor === null)) || step === 'prepare' ? 'plan' : ''} ${step === 'charges' && chaos() ? `wild ${ui.floor === null ? 'whole' : ''}` : ''} ${step === 'inspect' ? `inspect ${tray.classList.contains('landed') ? 'landed' : ''}` : ''} ${ui.phase === 'playing' ? 'watch' : ''} ${step === 'job' && ui.phase === 'idle' ? 'job' : ''}`;
  if (html !== lastTray && !drag) { // never under the finger: a paper that is put in anew loses the touch
    const scroll = tray.scrollTop;
    // the slider must survive being dragged
    const slider = document.activeElement?.id === 'speed' ? document.activeElement : null;
    if (!slider) {
      tray.innerHTML = html;
      const sheet = `${state.key} ${step} ${step === 'fire' ? ui.phase : ''}`;
      if (sheet !== lastSheet && !reduced) { tray.classList.add('fresh'); tray.addEventListener('animationend', () => tray.classList.remove('fresh'), { once: true, signal }); } // a new sheet on the desk
      lastSheet = sheet;
      const asks = RING && step === 'prepare' && ui.preview ? ui.preview.id : ''; // the question, and what the answer changed: with the ramp in sight
      tray.scrollTop = asks === lastAsk ? scroll : 0;
      lastAsk = asks;
      lastTray = html;
      const slot = $('#planslot');
      if (slot) {
        const wrap = document.createElement('div');
        wrap.id = 'planwrap';
        if (RING || FRONT) wrap.className = RING ? 'ring' : 'front';
        wrap.append(planCanvas, ink.canvas);
        slot.replaceWith(wrap);
      }
    }
  }
  planCanvas.className = ui.mode === 'brush' && step === 'charges' ? 'brush' : '';
  // money and needle
  const total = price();
  const purse = $('#money b'), sum = `${money(total)} / ${money(budget())}`;
  if (purse.textContent !== sum) { if (purse.textContent && !reduced) purse.animate([{ scale: 1.09 }, { scale: 1 }], { duration: 160 }); purse.textContent = sum; }
  $('#money').classList.toggle('over', total > budget());
  const check = sim.checkPlan(ui.preview ? { ...fired(), prep: [...fired().prep.filter((p) => p.id !== ui.preview.id), ui.preview] } : fired());
  const top = Math.max(...Object.entries(check.use).filter(([id]) => id[0] !== 'S').map(([, u]) => u));
  const tips = FRONT && Math.max(...sim.frontView(building, plan()).stand); // here the needle shows the wall that must stay
  $('#needle').style.transform = `rotate(${Math.max(-84, Math.min(88, FRONT ? tips * 110 - 80 : (top - 0.82) * 260))}deg)`;
  $('#gauge span').textContent = { safe: 'Calm', careful: 'Nervous', danger: 'Very nervous', falls: 'Do not touch' }[FRONT ? (tips > 1 ? 'falls' : tips > 0.9 ? 'danger' : tips > 0.6 ? 'careful' : 'safe') : check.warning];
  // floors
  const inPlay = ui.phase !== 'idle' || step === 'inspect';
  $('#floors').hidden = (SCHOOL && school?.id !== 'floor') || inPlay || step === 'fire' || (FRONT && step === 'prepare');
  floorsWidget(FLOORS);
  $('#top').hidden = ui.phase === 'playing' || ui.phase === 'plunger' || ui.phase === 'count';
  tray.hidden = ui.phase === 'plunger' || ui.phase === 'count';
  // cameras
  const cams = ui.phase === 'playing' || (ui.phase === 'plunger' && !phone()) || step === 'inspect';
  $('#cams').hidden = !cams;
  if (cams) $('#cams').innerHTML = ['street', 'roof', 'drone', 'inside'].map((c, i) => btn(`cam ${c}`, phone() ? c : `${i + 1} ${c}`, 'steel')).join('')
    + (ui.phase === 'playing' && !reduced ? btn('film', 'Film', wantsFilm() ? 'on' : 'steel', `aria-pressed="${wantsFilm()}"`) : '')
    + (ui.phase === 'playing' && phone() ? btn('slow', 'Slow', ui.speed < 1 ? 'on' : 'steel') : '')
    + (ui.phase === 'playing' || ui.showing ? btn('skip', isTouch() ? 'Skip' : 'Skip · Space', 'steel') : '');
  // scrubber
  const scrub = $('#scrub');
  scrub.hidden = step !== 'inspect' || !ui.run;
  const cur = activeRun();
  const compare = ui.last
    ? (phone()
      ? `<span class="seg">${btn('which this', 'this time', !ui.showLast ? 'on' : 'steel')}${btn('which last', 'last time', ui.showLast ? 'on' : 'steel')}</span>`
      : btn('beside', 'Last fall', ui.beside ? 'on' : 'steel'))
    : '';
  if (!scrub.hidden) scrub.innerHTML = `${btn('pause', ui.playing ? 'Pause' : 'Play', '', 'id="playbtn"')}<input id="time" type="range" min="0" max="${cur.ticks}" value="${Math.round(Math.min(ui.tick, cur.ticks))}" aria-label="time of the fall">${btn('slow', 'Slow', ui.speed < 1 ? 'on' : 'steel')}${btn('loads', 'Loads', ui.loads ? 'on' : 'steel')}${compare}`;
  $('#lastframe').hidden = !(step === 'inspect' && ui.last && ui.beside && !phone());
  $('#whichTag').hidden = !(step === 'inspect' && phone() && ui.showLast && ui.last);
  const showLegend = !ui.betting && ((ui.phase === 'idle' && (structure() || (step === 'prepare' && !FRONT))) || (step === 'inspect' && ui.loads));
  $('#legend').hidden = !showLegend;
  // drawer: short steps shrink to their content; full/tall steps cap at --drawer
  const sized = phone() && !sideways() && (ui.drawer === 'full' || step === 'prepare' || step === 'charges' || step === 'inspect');
  $('#desk').classList.toggle('sized', sized && ui.phase === 'idle' && step === 'charges');
  let h = drawerHeight(ui.phase === 'plunger' || ui.phase === 'count' || ui.phase === 'playing' ? 'peek' : ui.drawer);
  const keys = (step === 'inspect' ? ui.phase !== 'playing' : RING && step === 'prepare') && ui.drawer === 'mid' && phone() && !sideways() && $(step === 'inspect' ? '#tray .keys' : '.drumdesk .row'); // the verdict down to the main button, or the ramp with the question under it, without scrolling
  if (keys) h = Math.max(h, Math.min(Math.round(innerHeight * 0.66), Math.ceil(keys.getBoundingClientRect().bottom - $('#desk').getBoundingClientRect().top + $('#tray').scrollTop + 8)));
  root.style.setProperty('--drawer', `${h}px`);
  root.style.setProperty('--desk-h', `${$('#desk').offsetHeight}px`);
  root.style.setProperty('--clip-h', `${$('#clip').offsetHeight}px`);
  root.style.setProperty('--side', `${Math.round(Math.min(360, innerWidth * 0.44))}px`);
  if (ui.phase === 'idle' && step !== 'inspect') {
    syncLoads();
    ground.zone(chaos() || (SCHOOL && !['see', 'order', 'again', 'done'].includes(school?.id)) ? null : zoneNow(), 'landing zone');
    ground.bet(step === 'protect' ? protect().bet : null, 'your bet', ui.betting);
    ground.house(ui.betting ? { x0: xs[0] - 0.3, x1: xs[xs.length - 1] + 0.3, z0: zs[0] - 0.3, z1: zs[zs.length - 1] + 0.3 } : null, ui.betting ? 'house' : '');
    view.setCut(ui.floor);
  }
  // the keyboard stays on its button when the sheet is written again
  if (held && document.activeElement?.dataset.act !== held) document.querySelector(`[data-act="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}
let ladder = '';
const floorsKey = (guide, needs) => (guide ? [...needs].map(([f, n]) => `${f}:${n.have}/${n.want}`).join() : '');
function floorsWidget(count) {
  const all = `<button class="roof ${ui.floor === null ? 'now' : ''}" data-act="floor all">All</button>`;
  const guide = ui.step === 'charges' && !SCHOOL && !chaos(), tells = guide && help() !== 'hard', needs = guide ? perFloor() : new Map(), wanted = tells ? floorsLeft() : new Set(chaos() && !RING && !plan().charges.length ? [0] : []); // in chaos mode the ground floor shines until the first bomb: it brings down the most
  // beside each floor: how many charges it has of those it needs; a floor that needs none says so
  const tag = (f) => { const n = needs.get(f) ?? { want: 0, have: 0 }; return !guide ? '' : tells && n.want ? `<small>${n.have} / ${n.want}</small>` : n.have ? `<small>${n.have}</small>` : tells ? '<small>none</small>' : ''; };
  const said = floorsKey(guide, needs) + help() + wanted.size;
  $('#floors').classList.toggle('guide', guide);
  const cls = (f) => (wanted.has(f) ? 'want ' : '') + (tells && !needs.get(f)?.want ? 'none ' : '') + (ui.floor === f ? 'now' : ui.floor !== null && f > ui.floor ? 'lifted' : '');
  const floors = [...Array(count).keys()].reverse();
  const isLadder = count > 8 || (sideways() && !SCHOOL);
  $('#floors').classList.toggle('ladder', isLadder);
  /** the same ladder again: its tags only slide */
  const same = (key) => { const yes = key === ladder && $('#floors').childElementCount > 0; ladder = key; if (yes) $('#floors .roof').className = `roof ${ui.floor === null ? 'now' : ''}`; return yes; };
  if (!isLadder) {
    const order = phone() ? [...Array(count).keys()] : floors;
    if (same(`${order} ${said}`)) { for (const f of order) $(`#floors [data-act="floor ${f}"]`).className = `${f === 0 ? 'ground' : ''} ${cls(f)}`; return; }
    $('#floors').innerHTML = all + order.map((f) => `<button class="${f === 0 ? 'ground' : ''} ${cls(f)}" data-act="floor ${f}">${f === 0 ? 'G' : f}${tag(f)}</button>`).join('');
    return;
  }
  const room = phone() && !sideways() ? innerHeight - $('#desk').offsetHeight - 270 : innerHeight - (sideways() ? 262 : 340);
  // over the full drawer of a phone there is only room for the arrows
  const short = phone() && !sideways() && room < 110, tall = Math.max(110, Math.min(440, room));
  const here = () => (ui.floor === null ? 'all' : floorTag(ui.floor) + (phone() ? tag(ui.floor) : ''));
  // a number at every second floor, on a short ladder at every fourth
  const no = count === FLOORS ? floorNo : (f) => f, every = (2 * tall) / no(count) >= 15 ? 2 : 4, each = count <= 15 && tall / count >= 14;
  if (same(`${count} ${tall} ${short} ${said}`)) {
    [...$('#floors').querySelectorAll('.tower i')].forEach((el, i) => { el.className = cls(floors[i]); });
    for (const b of $('#floors').querySelectorAll('.beside button')) b.classList.toggle('now', b.dataset.act === `floor ${ui.floor}`);
    $('#floors > b').innerHTML = here();
    return;
  }
  // a row of a tower is too low for a number: the floors that count stand beside it as buttons
  const beside = floors.filter((f) => tag(f) && needs.get(f) && !(phone() && f === ui.floor)) /* on a phone the open floor's tag would cover its rings: it stands under the arrows */.map((f) => `<button class="${wanted.has(f) ? 'want ' : ''}${ui.floor === f ? 'now' : ''}" data-act="floor ${f}">${floorTag(f)}${tag(f)}</button>`).join('');
  $('#floors').innerHTML = `${beside ? `<div class="beside">${beside}</div>` : ''}${all}<button data-act="floorstep 1" aria-label="one floor up">▲</button>
    ${short ? '' : `<div class="tower" data-n="${count}" style="height:${tall}px">${floors.map((f) => `<i class="${cls(f)}"${no(f + 1) - no(f) > 1 ? ` style="flex:${no(f + 1) - no(f)}"` : ''}>${each || no(f) % every === 0 ? no(f) || 'G' : ''}</i>`).join('')}</div>`}
    <button data-act="floorstep -1" aria-label="one floor down">▼</button><b>${here()}</b>`;
}
// drag on the ladder; the box stays while its inside is drawn again
let climbing = false;
function climb(e) {
  const tower = $('#floors .tower');
  if (!tower) return;
  // the rows are listed from the roof down, and a row of two floors is twice as high
  const rows = [...tower.children], i = rows.findIndex((o) => o.getBoundingClientRect().bottom >= e.clientY);
  const f = i < 0 ? 0 : rows.length - 1 - i;
  if (f !== ui.floor) setFloor(f);
}
$('#floors').addEventListener('pointerdown', (e) => { if (!e.target.closest('.tower')) return; climbing = true; $('#floors').setPointerCapture(e.pointerId); climb(e); }, { signal });
$('#floors').addEventListener('pointermove', (e) => { if (climbing) climb(e); }, { signal });
for (const t of ['pointerup', 'pointercancel']) $('#floors').addEventListener(t, () => { climbing = false; }, { signal });

// ---------------- the order as light and sound: it runs once
/** → null, or { at, times }: the second the light has reached */
function runOrder(now) {
  const show = ui.play;
  if (!show) return null;
  const times = new Map(plan().charges.map((c) => [c.id, delayAt(c)])), last = Math.max(0, ...times.values()), t = ((now - show.t0) / 1000 - 0.05) * show.rate;
  if (t > last + 0.6 || ui.step !== 'charges' || ui.phase !== 'idle') { ui.play = null; return null; }
  let hit = 0;
  for (const d of new Set(times.values())) if (t >= d && !show.done.has(d)) { show.done.add(d); hit++; }
  if (hit) sounds.work('tick', { pitch: note(show.done.size - 1), gain: 1.1 });
  return { at: t, times };
}

// ---------------- the mentor: one hint, and a finger at the place
// place the pointer beside or above its target so it never lies over text or a button label
function rectsOverlap(a, b) { return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0; }
function textRects(skipEl) {
  const out = [];
  const sel = '#steps button,#tray h2,#tray p,#tray .info,#tray .verdict,#tray .causes button,#tray .btn,#tray table,#scrub .btn,#scrub input,#hint,#top,#floors button';
  for (const el of document.querySelectorAll(sel)) {
    if (el === skipEl || skipEl?.contains(el) || el.hidden || !el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
  }
  return out;
}
function pickSpot(r, el, order) {
  const W = innerWidth, Hh = innerHeight, pad = 6;
  const sz = phone() ? 26 : 56, hw = phone() ? 12 : 18;
  const cands = {
    side: { x: r.right + 8, y: r.top + r.height / 2, cls: 'side', box: { x0: r.right + 8, y0: r.top + r.height / 2 - hw, x1: r.right + sz, y1: r.top + r.height / 2 + hw } },
    'side-l': { x: r.left - 8, y: r.top + r.height / 2, cls: 'side-l', box: { x0: r.left - sz, y0: r.top + r.height / 2 - hw, x1: r.left - 8, y1: r.top + r.height / 2 + hw } },
    down: { x: r.left + r.width / 2, y: r.top - 4, cls: '', box: { x0: r.left + r.width / 2 - hw, y0: r.top - sz, x1: r.left + r.width / 2 + hw, y1: r.top - 4 } },
    up: { x: r.left + r.width / 2, y: r.bottom + 4, cls: 'up', box: { x0: r.left + r.width / 2 - hw, y0: r.bottom + 4, x1: r.left + r.width / 2 + hw, y1: r.bottom + sz } },
  };
  const blocks = textRects(el);
  const inside = (b) => b.x0 >= pad && b.x1 <= W - pad && b.y0 >= pad && b.y1 <= Hh - pad;
  const overlapArea = (b) => blocks.reduce((sum, o) => sum + Math.max(0, Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0)) * Math.max(0, Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0)), 0);
  for (const key of order) {
    const c = cands[key];
    if (inside(c.box) && !blocks.some((b) => rectsOverlap(c.box, b))) return [c.x, c.y, c.cls];
  }
  // fallback: least overlap among candidates that stay inside the viewport
  const fitting = order.map((k) => cands[k]).filter((c) => inside(c.box)).sort((a, b) => overlapArea(a.box) - overlapArea(b.box));
  if (fitting.length) return [fitting[0].x, fitting[0].y, fitting[0].cls];
  const c = cands[order[0]];
  return [Math.max(24, Math.min(W - 24, c.x)), Math.max(60, Math.min(Hh - 24, c.y)), c.cls];
}
const at = (...selectors) => () => {
  for (const selector of selectors) {
    const e = document.querySelector(selector);
    if (!e || e.hidden || !e.getClientRects().length) continue;
    const r = e.getBoundingClientRect();
    if (e.closest('#steps')) return phone() ? pickSpot(r, e, ['down', 'up']) : [r.right + 8, r.top + r.height / 2, 'side'];
    if (e.closest('#floors')) return pickSpot(r, e, phone() && !sideways() ? ['down', 'side-l', 'up'] : ['side-l', 'down', 'up']);
    if (e.closest('#tray') || e.closest('#scrub')) return pickSpot(r, e, ['side', 'side-l', 'up', 'down']);
    return pickSpot(r, e, ['down', 'side', 'side-l', 'up']);
  }
  return null;
};
/** what the training leaves out, said once in the whole game, when it is on the desk for the first time */
const FIRST = {
  look: 'Load view shows which parts work hardest. Red carries the most.',
  prepare: 'A weakened core wall needs one charge less. That saves money.',
  protect: 'Wraps and screen save windows, but cost money. Your choice.',
  push: 'Push also shoves the floors above away, but it shakes more.',
};
let telling = null;
function firstTime() {
  if (SCHOOL || !saved.trained || ui.phase !== 'idle') return null;
  const key = ui.step === 'charges' ? (ui.mode === 'place' && ui.type === 'push' ? 'push' : null) : ui.step === 'prepare' && (FRONT || RING || building.shape) ? null : ui.step;
  if (telling !== key) { telling = FIRST[key] && !saved.told(key) ? key : null; if (telling) saved.tell(key); }
  return telling && FIRST[telling];
}
/** the first job after the training: only where to press */
function trainedHint() {
  const step = ui.step, text = firstTime(), spots = state.job.spots.flat(), n = placed(), spot = spots.find((id) => !full(id)); // these are enough, from about the middle
  if (step === 'inspect') return ui.result.goal ? null : { text: ui.result.down ? 'It fell, but not where it should. Change one thing.' : 'It still stands. Change one thing and fire again.', at: phone() ? at('[data-act="change"]') : null }; // on a PC there is no free place at that button, and it is the red one
  if (step === 'charges' && ui.mode === 'brush') return { text: `${isTouch() ? 'Tap' : 'Click'} the charge that fires first, then the next.` };
  if (help() !== 'easy') return text ? { text } : null;
  if (n < spots.length && step !== 'charges') return { text: text ?? 'Your turn. Start with the charges.', at: at('[data-act="step charges"]') };
  if (n < spots.length) return { text: spot[0] !== 'K' ? 'Now this column beside the stairs.' : 'Place a charge: this wall at the stairs. It carries the most.', at: () => (ui.floor === 0 ? above(spot) : at('#floors button[data-act="floor 0"]')()) };
  return { text: text ?? `They fire 1 to ${queue().length}. Fire it, or change the order.`, at: at('[data-act="clear"]', '[data-act="firenow"]', '[data-act="step fire"]') };
}
function hint() {
  if (SCHOOL) return { text: '', at: () => school.pointer() };
  if (ui.betting) return null;
  if (ui.message && performance.now() < toast) return { text: ui.message };
  if (ui.phase === 'count' || ui.phase === 'playing') return null;
  if (chaos()) return ui.phase === 'plunger' ? { text: isTouch() ? 'Drag the plunger all the way down.' : 'Hold the plunger down.' } : null;
  if (ui.carryTip && ui.carryTip.jobKey === state.key && ui.phase === 'idle' && ui.step !== 'inspect' && ui.step !== 'job') {
    if (ui.carryTip.tip?.kind === 'rings') return ringsLeft().length ? { text: ui.carryTip.text } : null;
    if ((HOUSES || FRONT || RING) && ui.carryTip.tip && ((FRONT ? theatreDone(building, ui.carryTip.tip, plan()) : RING ? drumDone(building, ui.carryTip.tip, plan()) : undefined) ?? tipDone(building, ui.carryTip.tip, plan(), protect()))) return null; // done as she said
    return { text: ui.carryTip.text, at: ui.step === 'prepare' && ui.preview ? at('[data-act^="bycharge"]', '[data-act="doit"]') : ui.carryTip.step === 'order' && ui.mode !== 'brush' ? at('[data-act="brush"]') : null };
  }
  if (!teaching()) { const text = firstTime(); return text ? { text } : null; }
  if (ui.phase === 'plunger') return { text: isTouch() ? 'Drag the plunger all the way down.' : 'Hold the plunger down.', at: null };
  return trainedHint();
}
/** the same rings on the house itself */
function drawRings(ids) {
  const box = $('#rings');
  while (box.childElementCount < ids.length) box.append(document.createElement('i'));
  [...box.children].forEach((el, i) => { const p = above(ids[i]); el.hidden = !p; if (p) el.style.transform = `translate(${p[0]}px,${p[1]}px)`; });
}
const hintEl = $('#hint'), pointerEl = $('#pointer');
function showHint() {
  const h = hint();
  hintEl.hidden = !h;
  if (h && hintEl.textContent !== h.text) hintEl.textContent = h.text;
  hintEl.dataset.who = level.mentor;
  const p = h?.at?.();
  pointerEl.hidden = !p;
  if (p) { pointerEl.style.left = `${p[0]}px`; pointerEl.style.top = `${p[1]}px`; pointerEl.className = p[2] ?? ''; }
}

// ---------------- every frame
let rate = 1; // how fast time goes: it changes softly
/** the fall goes on by dt seconds */
function roll(dt) {
  const cur = activeRun(), from = ui.tick, end = cur.ticks;
  rate += ((film ? ui.speed : ui.speed * (performance.now() < ui.slowUntil ? 0.65 : ui.phase === 'playing' && ui.waits?.[Math.floor(from)] || 1)) - rate) * (1 - Math.exp(-dt * 7));
  if (film) { filmT = Math.min(film.seconds, filmT + dt * rate); ui.tick = tickAt(film, filmT); } else ui.tick = Math.min(end + 90, ui.tick + dt * 60 * rate);
  view.rush?.(rate > 1.3);
  if (!ui.showLast) events(from, ui.tick);
  if (ui.phase === 'playing' || ui.showing) heard(from, dt, end);
  // in a film with cuts the time may leap: what lies between is caught up at once
  view[film?.movie && ui.tick - from > 12 ? 'cutTo' : 'setPose'](Math.min(end, ui.tick));
  if (ui.showing) { if (filmT >= film.seconds) endShow(); }
  else if (ui.step === 'inspect') { if (ui.tick >= end) { ui.tick = end; ui.playing = false; render(); } const t = $('#time'); if (t) t.value = Math.round(ui.tick); }
  else if (film ? filmT >= film.seconds : ui.tick >= end + 60) finish(dt);
}
/** what one hears besides the fall itself: slow motion, held breath, the town that comes back */
function heard(from, dt, end) {
  const now = (ui.tick - from) / Math.max(1e-4, dt * 60); // the speed of time
  stage.now?.slow(ui.tick > 1 && ui.tick < end && now < 0.8 ? 1 - now : 0);
  if (!ui.settled && (film ? filmT > film.seconds - 2.6 : ui.tick >= end)) settle();
  if (film?.breaths) stage.now?.hush(film.breaths.some((b) => ui.tick > b - 38 && ui.tick < b - 1) ? 1 : 0);
}
/** it lies: the last small pieces run down, and the town dares to breathe again */
function settle() {
  ui.settled = true;
  stage.now?.slow(0);
  if (ui.run.events.some((e) => e.type === 'release')) stage.now?.trickle({ dist: view.camera.position.length() });
  stage.now?.town(1, 5);
}
const slide = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } };
/** the picture moves aside for what lies on the screen */
function aside(dt, deskH) {
  // the picture's middle sits in the free part of the screen
  const W = innerWidth, Hh = innerHeight;
  let dx = 0, dy = 0;
  if (filming()) { const k = making(); if (phone() && !sideways()) dy = (drawerHeight('mid') / 2 - 40) * k; else dx = (sideways() ? -Math.min(360, W * 0.44) / 2 : 215) * k; }
  else if (ui.betting || away) { dx = 0; dy = 0; }
  else if (SCHOOL && document.body.classList.contains('nodesk')) { dx = 0; dy = phone() && !sideways() ? -20 : 0; }
  else if (sideways()) dx = ui.phase === 'plunger' || ui.phase === 'count' || (chaos() && ui.phase === 'playing') ? 0 : -Math.min(360, W * 0.44) / 2;
  else if (phone()) dy = deskH / 2 - (ui.step === 'inspect' ? 40 : 12);
  else if (ui.step === 'inspect') dx = 215;
  else if (ui.phase === 'idle' && $('#tray').classList.contains('job')) dx = 130;
  else if (ui.phase === 'idle' && chaos() && ui.floor === null) dx = 130;
  else if (ui.phase === 'idle') { dx = 40; dy = ui.step === 'fire' ? Math.min(70, ($('#tray').offsetHeight || 0) / 2) : Math.min(150, ($('#tray').offsetHeight || 0) / 2); }
  view.offset ??= { x: 0, y: 0 };
  for (const [k, goal] of [['x', dx], ['y', dy]]) {
    const o = slide[k];
    if (o.x !== view.offset[k]) { o.x = view.offset[k]; o.v = 0; } // somebody put it elsewhere
    if (filming() || reduced) { o.x = goal; o.v = 0; } else spring(o, goal, 10, dt);
    view.offset[k] = o.x;
  }
  ui.shake *= Math.exp(-5 * dt);
  const jolt = reduced ? 0 : ui.shake * 14;
  view.camera.setViewOffset(W, Hh, -view.offset.x + (Math.random() - 0.5) * jolt, view.offset.y + (Math.random() - 0.5) * jolt, W, Hh);
}
let lastTime = 0;
function frame(now) {
  if (asleep) return;
  requestAnimationFrame(frame);
  if (byHand) return;
  const dt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 0.016);
  lastTime = now;
  if (ui.run && !ui.run.done) view.busy?.(), ui.run.advance(TALL > TOWER ? 24 : ui.count?.skipped ? 16 : 8); // a tower takes more ticks, and the siren covers only so much
  if (ui.phase === 'count') {
    const c = ui.count, left = c.skipped ? 0 : c.seconds - (now - c.t0) / 1000, n = Math.max(1, Math.ceil(left)), digit = $('#count b');
    $('#count').hidden = false;
    if (digit.textContent !== `${n}`) {
      digit.textContent = n;
      if (!reduced) { digit.classList.remove('hit'); void digit.offsetWidth; digit.classList.add('hit'); }
      if (n <= 3) { sound.beep(false); sounds.work('heart', { gain: 1.1 - n * 0.2 }); }
    }
    dark.style.opacity = Math.min(0.25, ((now - c.t0) / 1000) * 0.2).toFixed(3);
    // the plunger comes up only when everything is ready: on a slow machine the fall is computed later than the siren ends,
    // and getting ready then would stand in the picture at the very press
    if (left <= 0 && ui.run?.done && ui.reel?.run === ui.run && !view.preparing) { slideOut($('#count'), '0 -70vh'); ui.phase = 'plunger'; plunger.hidden = false; plunger.style.setProperty('--at', 0); sound.beep(true); render(); }
    else if (ui.run?.done && ui.making !== ui.run && (c.skipped || left < c.seconds - 0.5)) make(ui.making = ui.run);
  }
  if (ui.phase === 'plunger') {
    press(dt);
  }
  view.mind(ui.phase === 'plunger' ? plunge.at : ui.phase === 'count' ? 0 : null, plan().charges.at(-1)?.id);
  if (ui.phase === 'playing' && !plunger.hidden && (film ? filmT > 0.22 : chaos() ? ui.tick > 14 : ui.tick >= (ui.runDamage?.blastTick ?? 0) - 14)) putAway(); // it has slid out before the first fire
  if (ui.playing && ui.run) roll(dt);
  if (SCHOOL && ui.phase === 'playing' && !ui.picture && ui.tick >= ui.telling) { ui.picture = photo(ui.runDamage.hits.filter((h) => h.hit > 0.1)); if (!reduced) ui.slowUntil = performance.now() + 1200; } // and one has time to see it
  if (ui.step === 'inspect' && ui.run && !ui.showing) {
    const cur = activeRun();
    const lit = !ui.showLast && ui.cause >= 0 ? new Set(ui.result.causes[ui.cause].members) : null;
    ground.loads(ui.loads ? cur : null, Math.min(ui.tick, cur.ticks), lit);
    if (ui.last && ui.beside && !phone()) lastFrame.draw(ui.last, ui.tick, zoneNow());
    ground.zone(zoneNow(), 'landing zone');
    ground.bet(protect().bet, `your bet: ${ui.result.betPct} %`);
  }
  // the order: flashes, never the fall
  const order = runOrder(now), flash = order && new Set([...order.times].filter(([, d]) => order.at >= d && order.at < d + 0.25).map(([id]) => id));
  award.frame(now);
  syncMarks();
  rigs.pulse(order ? order.at : filming() && ui.tick < ui.run.fireTick + 30 ? (ui.tick - ui.run.fireTick) / 60 : null); // the light runs to the first charge
  const secs = now / 1000;
  ending?.frame(dt, !!ui.run && !ui.showing && !ui.showLast && ui.tick >= ui.endTick, ui.phase === 'playing' || !phone());
  school?.frame(now);
  hand.frame(secs, dt, asleep || away);
  crews.forEach((c, k) => c.update(dt, secs, onSite() && k === (ui.house ?? 0) ? ui.floor : null, hand.aim, plan().prep.length));
  marks?.(ui.phase === 'idle' && !ui.betting ? pushes(building, plan()) : null, ui.floor === null);
  tally.frame(chaos() && ui.phase === 'playing' && !ui.replay ? ui.damage(ui.tick) : null, dt);
  ground.glide(dt);
  aims.frame(chaos() && ui.phase === 'idle' && ui.step === 'charges' && ui.floor === null && !away ? wild().rocks : null, secs);
  fitted();
  rigs.update(secs);
  works.update(dt);
  const ringed = help() === 'easy' && ui.step === 'charges' && ui.mode === 'place' && ui.phase === 'idle' ? ringsLeft().filter(onFloor) : [];
  drawRings(ui.floor === null || away ? [] : ringed);
  if (planCanvas.isConnected) {
    const s = plan(), f = planFloor(), names = labels();
    const charges = new Map();
    for (const c of s.charges) charges.set(c.id, { delay: delayAt(c), type: c.type, n: (charges.get(c.id)?.n ?? 0) + 1, no: names?.get(c.id) });
    const live = ui.preview ? preview() : liveUse();
    planView.draw({
      floor: f, charges, flash, box: ui.box, selected: ui.selected,
      removed: new Set(s.prep.filter((p) => p.action === 'remove').map((p) => p.id)), weakened: new Set(s.prep.filter((p) => p.action === 'weaken').map((p) => p.id)),
      wrapped: new Set(), use: structure() || ui.step === 'prepare' ? live.use : null,
      hint: ringed,
      ...(RING && { goal: state.job.goal, chain: sim.spiralView(building, plan()).filter((t) => t.chain).map((t) => t.storey) }),
    });
    ink.draw(secs, { floor: f, links: ui.step === 'charges' ? rigs.links.filter((l) => inHouse(l.a.id) && inHouse(l.b.id)) : [], aim: hand.aim && inHouse(hand.aim) ? hand.aim : null, type: ui.step === 'charges' && ui.mode === 'place' ? ui.type : null, has: full, pulse: order && { at: order.at, time: (id) => order.times.get(id) }, charges: [...charges.keys()].filter(inHouse) });
  }
  // keep --desk-h in sync with the actual drawer height (phone portrait)
  const deskH = ui.phase === 'playing' ? 0 : $('#desk').offsetHeight || 0;
  if (phone() && !sideways()) document.documentElement.style.setProperty('--desk-h', `${deskH}px`);
  aside(dt, deskH);
  sound.update(dt);
  showHint();
  if (ui.message && now > toast) ui.message = '';
}

// For the tests and for clips, picture by picture (see tools/film-perf.mjs): `await film.start(plan, { take, short, only })` fires a plan of
// src/sim in the open job; `film.at(seconds)` draws the picture of that moment and tells the camera.
let byHand = false, tape = null; // tape: a clean picture without room for the sheet, and the sounds written down
const filmHook = {
  async start(p, opts = {}) {
    await loaded;
    byHand = true; view.pause(true);
    leaveFall(); clearMarks(); setFloor(null); marks?.(null);
    ui.last = null; ui.fired = { building: building.id, ...p };
    const run = ui.run = sim.createRun(ui.fired);
    run.hung = ui.fired.charges;
    while (!run.done) run.advance(200);
    ui.phase = 'playing'; ui.step = 'fire';
    ui.runDamage = { windows: 0, blastTick: 0, hits: findNeighbourHits(building, run, FLOOR, state.job.goal) };
    const t0 = performance.now(), next = makeFilm(run, opts), ms = performance.now() - t0;
    if (opts.only) return { ...next, ms };
    view.setRun(run); ui.tick = 0; ui.playing = true; rate = ui.speed = 1; $('#hint').hidden = $('#pointer').hidden = true;
    view.setSiteDamage?.(ui.runDamage);
    rollFilm(next); render(); $('#hint').hidden = true;
    ui.settled = false; tape = opts.tape ? [] : null; stage.now?.tape(tape, () => filmT);
    return { ...next, ms };
  },
  at(t, step = 1 / 60) {
    if (!film) return null;
    if (t < filmT) { view.setRun(ui.run); ui.tick = filmT = 0; }
    const from = filmT, n = Math.max(1, Math.round((t - from) / step));
    for (let i = 1; i <= n; i++) {
      filmT = from + (t - from) * i / n;
      const was = ui.tick;
      ui.tick = tickAt(film, filmT);
      if (tape) heard(was, step, ui.run.ticks);
      view[film.movie && ui.tick - was > 12 ? 'cutTo' : 'setPose'](Math.min(ui.run.ticks, ui.tick));
      aside(step, 0);
      hang(); fitted(); rigs.pulse(ui.tick < ui.run.fireTick + 30 ? (ui.tick - ui.run.fireTick) / 60 : null); rigs.update(filmT);
      view.render(step);
    }
    const { shot, ...pose } = poseAt(film, filmT);
    return { ...pose, shot: shot.name, tick: ui.tick };
  },
  get now() { return film && { t: filmT, shot: poseAt(film, filmT).shot.name }; },
  /** what was heard so far, as a wav file in base64 (start with { tape: true }) */
  sound: (seconds) => playTape(tape, seconds),
  stop() { byHand = false; tape = null; stage.now?.tape(null); film = null; leaveFall(); view.pause(false); go('job'); },
};

addEventListener('resize', () => { if (!dead) { lastTray = ''; if (ui.betting) camera('bet', 0.01); else if (ui.phase === 'plunger' && !SCHOOL) fireView(0.01); render(); } });
const ready = view.ready.then(async () => {
  view.pause(asleep);
  if (dead) { like.dispose(); return; }
  rigs = createRigs(view);
  // a street has a crew in every house: they never walk over the gap
  crews = (HOUSES ? view.building.houses.map((h) => Object.create(view, { building: { value: h } })) : [view]).map((v) => createCrew(v, rigs, { sounds, gone: (id) => prepOf(id) === 'remove' }));
  if (HOUSES) marks = createPushMarks(view, building);
  if (FRONT) fittings = createFittings(view, building);
  works = createWorks(view, building);
  if (!SCHOOL) { ending = createEnding(view, rigs, { sounds, stage: () => stage.now, toScreen, bakery: level.neighbour === 'bakery' }); ending.warm(true); }
  hand = createHand({ view, building, canvas, planView, planCanvas, rigs, sounds, signal, game: inHand });
  // the crew and the charges came after the house: their shaders too are made now, not in the first picture of the game
  like.dispose();
  await warmUp(view.renderer, view.scene, view.camera, () => !dead);
  ending?.warm(false);
  if (!dead && asleep) view.render(0);
});
/** a spot over a part of the open floor */
const above = (id) => { if (!id) return null; const [x, , z] = member.get(id).pos; return toScreen([x, LEVEL[member.get(id).storey] + 1.5, z]); };
// ---------------- the training: what each step puts on the desk
const lessonDesk = {
  touch: isTouch, at, above: (id) => above(id), ready: () => ui.phase === 'plunger',
  after: () => (saved.fresh ? 'Start the first job' : 'Back to the start'),
  leave(how) { saved.train(how); if (['count', 'plunger', 'playing'].includes(ui.phase)) { leaveFall(); $('#count').hidden = true; } menu.trained(); },
  enter(id) {
    if (id === 'look') setTimeout(() => { if (!asleep && school.id === 'look') yard(1.2); }, 450); // when the city has faded
    if (id === 'floor') setTimeout(() => { if (!asleep && school.id === 'floor' && ui.floor === null) yard(0.9); }, 700); // back from wherever one looked
    if (id === 'place') { ui.mode = 'place'; ui.type = 'cut'; setFloor(0); go('charges'); allColumns(); }
    if (id === 'fire') setTimeout(lessonFire, 900);
    if (id === 'order') { leaveFall(); go('charges'); actions.brush(); allColumns(); }
    if (id === 'again') setTimeout(lessonFire, 3900); // the order runs once before
    render();
  },
};
function lessonFire() {
  if (dead || asleep || ui.phase !== 'idle') return;
  go('fire');
  yard(0.9);
  allClear();
}
/** every column of the open floor is in the picture, to be clicked, and none lies under the card */
function allColumns() {
  const top = !phone() ? 7 : sideways() ? 11 : 3;
  fitPoints([-1, 1].flatMap((s) => [xs[0], xs.at(-1)].flatMap((x) => [[x + Math.sign(x) * 1.5, 0, s * (zs.at(-1) + 0.6)], [x + Math.sign(x) * 1.5, s < 0 ? top : 3, s * (zs.at(-1) + 0.6)]])), 0.3, 0.9, [1.12, 0.7], [0, 1, 0], 0.9);
}
/** both falls of the training are seen from here: the house, the zone and the huts */
function yard(seconds) {
  const points = [], wide = innerWidth > innerHeight, x = building.neighbours[1].x1 + (wide ? 2 : 0.5);
  for (const s of [-1, 1]) { points.push([s * x, 0, 7], [s * x, 0, -5], [s * x, 6, 0], [s * 5, TALL + 1, 4], [s * 5, TALL + 1, -4]); }
  fitPoints(points, wide ? 0.25 : 0.4, wide ? 0.3 : 0.42, wide ? [0.94, 0.76] : [1.05, 0.62], [0, 4, 0], seconds);
}
if (SCHOOL) for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) canvas.addEventListener(type, (e) => school?.hand(e), { signal, passive: true });
const api = {
  level, ready, get ending() { return ending; }, get school() { return school; }, ui, state, view, toScreen, planView, floorsWidget, get hand() { return hand; }, get rigs() { return rigs; }, get crew() { return crews[ui.house ?? 0]; }, get tutor() { return tutor; },
  /** wake up in this job. from: the place where the camera of the city stands; it goes on from there */
  show(jobId, from) {
    asleep = away = false;
    lastTime = 0; lastTray = lastSheet = lastSteps = ladder = '';
    window.game = api; window.film = filmHook; // for the browser test
    view.pause(false);
    view.watch(true);
    ui.phase = 'idle';
    state.setJob(level.id, jobId);
    if (state.job.taught && tutor < 2) { state.reset(); tutor = 2; saveStory(); }
    if (SCHOOL) school = createSchool(lessonDesk);
    view.render(0); // fit() sets the canvas aspect before the distances of the camera are worked out
    actions.job(`${level.id} ${jobId}`);
    if (from) { view.setCamera(from.position, from.target); view.offset = { x: 0, y: 0 }; away = true; } // it stands still until the city has faded: arrive()
    else camera('home', 0.01);
    render();
    school?.show();
    requestAnimationFrame(frame);
  },
  /** the city has faded: nearer, to where one works */
  arrive() { if (asleep || !away) return; away = false; if (!SCHOOL && (ui.step === 'job' || (chaos() && ui.floor === null))) { camera('home', reduced ? 0.01 : 1.3); view.firm(); } },
  /** the last picture stays while the city is made; leave() goes on from exactly there */
  rest() { rested = { ...view.offset }; view.pause(true); },
  /** towards the place where the city takes over. Done when the camera is there */
  async leave(to, seconds) {
    if (rested) view.offset = rested;
    rested = null; away = true; view.setCut(null); view.pause(false); view.jump(to, Math.max(0.01, seconds));
    for (const t0 = performance.now(); view.moving && performance.now() - t0 < seconds * 1000 + 1200;) await new Promise((ok) => setTimeout(ok, 16));
    view.pause(true); // only the city is drawn while it fades in
  },
  sleep() { asleep = true; drawRings([]); view.watch(false); stage.now?.town(0, 0.5); dark.style.opacity = 0; works?.clear(); sound.update(10); view.pause(true); },
  dispose() {
    asleep = dead = true;
    school?.dispose(); ending?.stop(); tally.dispose();
    document.body.classList.remove('school', 'nodesk');
    off.abort();
    for (const r of new Set([ui.run, ui.last, ...[...runsByJob.values()].flatMap((o) => [o.run, o.last])])) disposeRun(r);
    // a house that is still loading goes when it is done
    ready.catch(() => {}).then(() => { rigs?.dispose(); view.dispose(); view.renderer.forceContextLoss(); canvas.remove(); });
  },
};
return api;
}

// ---------------- one game at a time, and the city it is reached from
let game = null;
const forget = () => { game?.dispose(); game = null; };
const load = (id) => { if (game?.level !== findLevel(id)) { forget(); game = createGame(id); } return game; };
const enter = (id, job, from) => { document.body.classList.remove('menu'); load(id).show(job, from); };
const menu = createMenu({
  levels: LEVELS, training: TRAINING, state, sounds, setSound,
  host: {
    load, enter,
    has: (id) => game?.level === findLevel(id),
    leave: (to, seconds) => game.leave(to, seconds), rest: () => game.rest(), arrive: () => game.arrive(),
    sleep: () => { game.sleep(); if (game.level === TRAINING) forget(); }, // the next training is a new one
    drop: forget, // another surprise building
    graphics: forget, // the next job is built with the new choice
    wiped() { forget(); story = null; try { storage.removeItem('dropit-pro-story'); } catch { /* no storage */ } },
    step: () => savedStep(storage),
    roomy: () => !matchMedia('(pointer: coarse)').matches,
  },
});
if (direct_) load(TRAINING.id).ready.then(() => { $('#loading').remove(); enter(TRAINING.id, 'fold'); });
else if (params.get('level') || params.get('open') === '1') load(state.level.id).ready.then(() => { $('#loading').remove(); enter(state.level.id, state.job.id); });
else menu.start();
window.menu = menu; // for the browser test

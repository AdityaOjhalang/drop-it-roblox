// Drop It Pro: one screen from the job to the inspection.
import { HalfFloatType, WebGLRenderTarget } from 'three';
import * as sim from './sim/index.js';
import { createView } from './ui/view-source.js';
import { createGround } from './ui/ground.js';
import { createLastFrame } from './ui/lastframe.js';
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
import { delayOf, paint, snapDelay, wave } from './game/wave.js';
import { activeNeighbours, brokenWindows, lane, money, protectPrice, rubbleBox, fitPct, score, simPlan } from './game/rules.js';
import { findNeighbourHits, laySideOf, measure, report } from './game/report.js';
import { everySupport } from './game/floor.js';
import { rowStarts, theatreDone } from './game/theatre.js';
import { cutTurn, drumDone, paintRing, readStroke } from './game/drum.js';
import { createMenu } from './menu/menu.js';
import { createPanels } from './menu/panels.js';
import { jobDrawing } from './menu/drawing.js';
import { createSounds, setLevel, tapAudio } from './menu/sounds.js';
import { createHand, createPlanInk } from './feel/hand.js';
import { createCrew } from './feel/crew.js';
import { createResult, saidTwice } from './feel/result.js';
import { createRigs } from './feel/rigs.js';
import { createWorks } from './feel/works.js';
import { step as note } from './feel/voices.js';
import { plan as direct, poseAt, tickAt } from './film/director.js';
import { plan as directStreet } from './film/street.js';
import { readGround } from './film/ground.js';
import { calm as reduced, setCalm } from './film/motion.js';
import { playTape, stage } from './look/sound.js';
import { lensOf } from './look/cameras.js';
import { savedStep } from './look/quality.js';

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
let asleep = true, dead = false, away = false;
const off = new AbortController(), signal = off.signal;
// everything this game listens to stops with it, and pauses while the city is on the screen
const addEventListener = (type, fn, capture = false) => window.addEventListener(type, (e) => { if (!asleep) fn(e); }, { capture, signal });
const level = findLevel(levelId), firstJob = state.level === level ? state.job : level.jobs[0], prices = level.prices, building = level.building();
const HOUSES = building.houses ?? null; // a street: one of its houses is open at a time (ui.house)
const FRONT = building.front ?? null; // a wall that must stay: its ties and props are prepared, and the order goes by rows
const SCHOOL = !!level.training; // the training: a card says what to do, and only that can be done
let school = null;
const RING = building.ring ?? null; // a round house that hangs in its ramp: a tap cuts a whole turn, and one stroke over the ring is the order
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
const lastFrame = createLastFrame($('#lastcanvas'), building);
const loaded = sim.loadSim();

// ---------------- what the screen is doing (not saved)
const ui = {
  step: 'job', floor: null, house: HOUSES && 0, xray: false, held: false, selected: null, preview: null,
  type: 'cut', scope: 'one', mode: 'place', waveMode: firstJob.waveMode ?? (laySideOf(building, firstJob.goal) ? 'along' : 'start'), per: firstJob.per ?? 0.1, stroke: null, box: null,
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
// how far the first job is: 0 try the nephew's plan, 1 change the order, 2 place your own, 3 done
let tutor = 0, shots = {};
try { ({ tutor = 0, shots = {} } = story ?? JSON.parse(storage.getItem('dropit-pro-story')) ?? {}); } catch { /* none */ }
const saveStory = () => { if (SCHOOL) return; story = { tutor, shots }; try { storage.setItem('dropit-pro-story', JSON.stringify({ tutor, shots })); } catch { /* no storage */ } };
const teaching = () => !!state.job.taught && tutor < 3;
/** The tools come one after the other: with which house (its number in LEVELS), or sooner when a result says one needs it. */
const FROM = { look: 1, prepare: 1, waves: 1, waits: 2, push: 4 };
const tool = (name) => (LEVELS.indexOf(level) >= (FROM[name] ?? 1) || saved.told(`tool ${name}`)
  || (name === 'protect' && state.stars('harbour:footprint') > 0)
  || (name === 'look' && teaching() && saved.trained !== 'done') || (name === 'prepare' && teaching() && tutor === 2 && saved.trained !== 'done') // the old way, for who skipped the training
  || (name === 'prepare' && plan().prep.length > 0) || (name === 'push' && plan().charges.some((c) => c.type === 'push')));
/** the first house: place, order, fire, nothing else */
const simple = () => !SCHOOL && !tool('waves');
/** there and in the training every charge has a number, and they fire in the order they were placed. */
const numbered = () => SCHOOL || simple();
const GAP = 0.3, WHOLE = 1.5; // seconds from one number to the next, and for all of them at most
/** the numbered parts, first to last */
const queue = () => [...new Set(plan().charges.map((c) => c.id))];
function number(ids = queue()) {
  const gap = Math.min(GAP, WHOLE / Math.max(1, ids.length - 1)), all = plan().charges;
  plan().charges = ids.flatMap((id, i) => all.filter((c) => c.id === id).map((c) => ({ ...c, base: snapDelay(i * gap) }))); // both charges of a wall share its number
  plan().stroke = null; plan().seq = true;
}
/** what stands on the charges: null: their seconds. While a new order is picked only the picked ones have a number */
function labels() {
  if (!numbered()) return null;
  const picked = ui.step === 'charges' && ui.mode === 'brush' ? ui.order : null;
  return new Map(queue().map((id, i) => [id, picked ? picked.indexOf(id) + 1 || '?' : i + 1]));
}
const hints = () => state.job.hints;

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
/** the stroke on the paper; in a street every stroke belongs to one house */
const strokeHere = () => { const s = plan().stroke; return s && (!HOUSES || s.house === ui.house) ? s : null; };
const delayAt = (c, times) => times?.get(c.id) ?? delayOf(c, plan().floorExtra, lane(member.get(c.id)));
const countOf = (id) => plan().charges.filter((c) => c.id === id).length;
const prepOf = (id) => plan().prep.find((p) => p.id === id)?.action;
const need = (id) => (member.get(id).charges === 2 && prepOf(id) === 'weaken' ? 1 : member.get(id).charges);
const rowOf = (id) => `${member.get(id).storey} ${member.get(id).pos[2]}`;
const changed = () => { if (numbered()) number(); state.save(); render(); school?.tell('charges', new Set(plan().charges.map((c) => c.id)).size); };
function edit(fn) { state.push(); fn(); changed(); }

// ---------------- plan changes
/** the time a charge gets when it is placed: from the stroke that is already painted */
function baseFor(id) {
  const mate = FRONT && plan().charges.find((c) => rowOf(c.id) === rowOf(id)); // a row goes together
  if (mate) return mate.base;
  const s = strokeHere();
  if (RING) return member.get(id).kind === 'ramp' ? 0 : s ? snapDelay(readStroke(building, s.pts, s.per).time(member.get(id))) : 0.6; // the ramp lets go before the columns
  if (!s) return 0;
  const [x, , z] = member.get(id).pos;
  return snapDelay(wave(s.pts, s.mode, s.per)(x, z) - s.first);
}
function addCharge(id) { plan().charges.push({ id, type: ui.type, base: baseFor(id) }); }
/** how a turn of the ramp is cut: 'hand', 'charge' or null */
const turnBy = (id) => sim.spiralView(building, plan())[member.get(id).storey].by;
const takes = (id) => member.get(id).charges > 0 && prepOf(id) !== 'remove' && !(member.get(id).kind === 'ramp' && !countOf(id) && turnBy(id)), full = (id) => countOf(id) >= need(id);
const put = (id) => { while (!full(id)) addCharge(id); ink.pop(id, true); }; // a core wall gets both at once
const take = (id) => { plan().charges = plan().charges.filter((c) => c.id !== id); ink.pop(id, false); };
function refuse(id) { if (SCHOOL) { sounds.play('dull'); school.tell('wrong'); return; } if (!inHouse(id)) { setHouse(member.get(id).house); return; } sounds.play('dull'); say(member.get(id).kind === 'ramp' ? 'This turn is cut already.' : member.get(id).charges ? 'That part is already taken out.' : `${member.get(id).name} takes no charge.`); }
// the hand: what it holds now, and what it may do with it
const ink = createPlanInk();
let hand = null, rigs = null, works = null, crews = [], marks = null, fittings = null;
const fresh = new Map(); // parts that are being worked on just now: id -> seconds to wait
const inHand = {
  tool: () => (SCHOOL && !['place', 'order'].includes(school?.id) ? null : ui.phase !== 'idle' || ui.betting ? null : ui.step === 'charges' ? (ui.mode !== 'brush' ? ui.type : numbered() ? 'look' : 'brush') : ui.step === 'prepare' ? 'saw' : ui.step === 'look' ? 'look' : null),
  floor: () => ui.floor, free: (id) => takes(id) && inHouse(id) && (!SCHOOL || id === school.lesson.next), has: full, name: (id) => shortName(id), put, take, refuse, crew: () => !!onSite(),
  begin: () => { state.push(); ui.preview = null; ui.selected = null; }, done: () => changed(),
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
function paintStroke(points) {
  const s = { pts: points, mode: ui.waveMode, per: ui.per, ...(HOUSES && { house: ui.house }) };
  edit(() => {
    if (RING) { plan().charges = paintRing(plan().charges, building, points, s.per); plan().stroke = s; ui.play = { t0: performance.now(), done: new Set(), quiet: true }; return; }
    const f = wave(points, s.mode, s.per);
    const mine = plan().charges.filter((c) => inHouse(c.id));
    plan().charges = [...plan().charges.filter((c) => !inHouse(c.id)), ...paint(mine, (id) => member.get(id).pos, points, s.mode, s.per)];
    s.first = mine.length ? Math.min(...mine.map((c) => f(member.get(c.id).pos[0], member.get(c.id).pos[2]))) : 0;
    plan().stroke = s;
    ui.play = { t0: performance.now(), done: new Set(), quiet: true }; // once through, to see it
    // in the taught job the upper floor follows a moment behind
    const follow = teaching() && state.job.taught.follow;
    if (follow && plan().charges.some((c) => member.get(c.id).storey === follow.storey)) plan().floorExtra[follow.storey] = follow.extra;
  });
  sound.click();
}

/** the new order: one click after the other. What is not picked yet stays behind in its old order; once more takes the number away */
function choose(id) {
  if (!id) return;
  if (!countOf(id) || (SCHOOL && id !== school.lesson.next)) { sounds.play('dull'); school?.tell('wrong'); return; }
  if (!ui.order.length) state.push();
  ui.order = ui.order.includes(id) ? ui.order.filter((o) => o !== id) : [...ui.order, id];
  number([...ui.order, ...queue().filter((o) => !ui.order.includes(o))]);
  sounds.work('tick', { pitch: note(ui.order.length - 1), gain: 1.1 }); ink.pop(id, true);
  if (ui.order.length === queue().length) { ui.mode = 'place'; actions.playorder(); } // all of them: it runs once, to see it
  state.save(); render();
  school?.tell('pick', id);
}

// ---------------- camera
let caught = null; // while it is set, camera() only tells where it would go
const jump = (to, seconds) => { if (caught) caught.to = to; else if (reduced) view.jump(to.follow ? { ...to, follow: undefined } : to, 0.01); else view.jump(to, seconds); };
function camera(name, seconds = 0.9) {
  const portrait = innerWidth / innerHeight < 1;
  const k = portrait ? 1.18 : 1;
  const flat = WIDE / 30, size = Math.max(flat, TALL / 19.2); // how much bigger than a house of six floors
  const floorScale = Math.max(flat, (zs.at(-1) - zs[0]) > 18 ? (zs.at(-1) - zs[0]) / 20 : 0);
  const roofTop = TALL > 100 ? Math.min(TALL + 28, (view.building?.size?.roofTop ?? TALL + 28)) : TALL + 3;
  if (HOUSES && streetCamera(name, seconds, portrait)) return;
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
  if (name === 'floor') at([22, 30, 35], [0, LEVEL[planFloor()], 1], floorScale);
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
  return ui.step === 'job' ? [0.55, 0.86] : [0.6, 0.66];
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
function fitPoints(points, yaw, pitch, [fx, fy], target, seconds) {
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
  jump({ position: target.map((v, i) => v + back[i] * dist), target }, seconds);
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
  if (ui.phase === 'count' || ui.phase === 'rewind') return;
  if (ui.step === 'inspect' && step !== 'inspect') leaveFall();
  if (step === 'inspect' && !ui.result) return;
  ui.step = step; ui.preview = null; ui.betting = false; ui.xray = false;
  visited().add(step);
  if (step === 'charges') { ui.selected = null; if (!plan().charges.length || numbered()) ui.mode = 'place'; }
  if (ui.phase === 'plunger') ui.phase = 'idle';
  if (step === 'job') camera('home');
  if (step === 'look') camera(ui.floor === null ? 'home' : 'floor');
  if (step === 'prepare' && (FRONT || RING)) { ui.floor = null; view.setCut(null); camera(FRONT ? 'front' : 'home'); }
  else if (step === 'prepare' || step === 'charges') { if (ui.floor === null) { ui.floor = 0; view.setCut(0); } camera('floor'); }
  if (step === 'protect') camera('home');
  if (step === 'fire') { setFloor(null); camera('street'); }
  if (phone()) ui.drawer = FRONT && step === 'prepare' ? 'full' : 'mid'; // the bars and all the ties at one look
  if (FRONT || RING) $('#tray').scrollTop = 0;
  render();
}
function setFloor(f) {
  ui.floor = f === null ? null : Math.max(0, Math.min(FLOORS - 1, f));
  view.setCut(ui.floor);
  if (ui.phase === 'idle' && (ui.step === 'look' || ui.step === 'prepare' || ui.step === 'charges')) camera(ui.floor === null ? 'home' : 'floor');
  render();
}
/** another house of the street comes on the desk */
function setHouse(k) {
  if (!HOUSES || k === ui.house) return;
  ui.house = k; ui.selected = ui.preview = ui.stroke = ui.box = null;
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
  if (ui.step === 'charges' && ui.mode === 'brush' && numbered()) { choose(id); return; }
  if (ui.step === 'charges' && id) { if (ui.mode === 'place') { hand.start(id); hand.end(); return; } ui.selected = id; }
  else ui.selected = id;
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

// the bet: one drag on the ground draws the outline. It comes before the view's own camera drag.
let betFrom = null;
addEventListener('pointerdown', (e) => {
  if (!ui.betting || e.target !== canvas) return;
  const p = onPlane(e.clientX, e.clientY, 0);
  if (!p) return;
  e.stopPropagation(); e.preventDefault();
  state.push();
  betFrom = p;
}, true);
addEventListener('pointermove', (e) => {
  if (!betFrom) return;
  const p = onPlane(e.clientX, e.clientY, 0);
  if (!p) return;
  e.stopPropagation();
  const c = (v) => Math.max(-40, Math.min(40, Math.round(v * 2) / 2));
  protect().bet = { x0: c(Math.min(p.x, betFrom.x)), x1: c(Math.max(p.x, betFrom.x)), z0: c(Math.min(p.z, betFrom.z)), z1: c(Math.max(p.z, betFrom.z)) };
}, true);
addEventListener('pointerup', (e) => {
  if (!betFrom) return;
  e.stopPropagation();
  betFrom = null;
  const b = protect().bet;
  if (b && (b.x1 - b.x0 < 3 || b.z1 - b.z0 < 3)) protect().bet = null;
  else { ui.betting = false; camera('home'); sound.click(); }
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
  const part = placing && hand.onPlan(e.clientX, e.clientY, true), row = part && hand.start(part, 'plan');
  if (row) { row.x = e.clientX; row.y = e.clientY; }
  drag = { start: [e.clientX, e.clientY], pts: [p], moved: false, row: !!part, caught: null };
});
planCanvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.row) { if (hand.row) hand.along(e.clientX, e.clientY); return; }
  const p = planView.toPlan(e.clientX, e.clientY), last = drag.pts[drag.pts.length - 1];
  if (Math.hypot(e.clientX - drag.start[0], e.clientY - drag.start[1]) > 10) drag.moved = true;
  if (!drag.moved || ui.step !== 'charges' || (ui.mode === 'brush' && numbered())) return;
  if (ui.mode === 'brush') { if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.7) { drag.pts.push(p); if (drag.pts.length % 2) sounds.work('chalk'); } ui.stroke = drag.pts; }
  else { ui.box = [drag.pts[0], p]; catchIn(); }
});
/** the box that is being drawn: what comes in gets its charge at once, what drops out again gives it back */
function catchIn() {
  const [[ax, az], [bx, bz]] = ui.box, wide = (m) => (m.kind === 'core' ? 2 : 0);
  const inside = building.members.filter((m) => onFloor(m.id) && takes(m.id) && m.kind !== 'ramp'
    && m.pos[0] >= Math.min(ax, bx) - wide(m) && m.pos[0] <= Math.max(ax, bx) + wide(m) && m.pos[2] >= Math.min(az, bz) && m.pos[2] <= Math.max(az, bz)).map((m) => m.id);
  const add = inside.filter((id) => !full(id)), off = [...drag.caught ?? []].filter((id) => !inside.includes(id));
  if (!add.length && !off.length) return;
  if (!drag.caught) { state.push(); drag.caught = new Set(); }
  add.forEach((id, i) => { put(id); hand.clack(drag.caught.size, true, i * 0.035); drag.caught.add(id); });
  off.forEach((id) => { take(id); drag.caught.delete(id); hand.clack(drag.caught.size, false); });
  changed();
}
planCanvas.addEventListener('pointercancel', () => { drag = null; hand.end(); ui.stroke = ui.box = null; timeline(); });
planCanvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const d = drag;
  drag = null;
  ui.stroke = null;
  hand.end();
  if (d.row) return;
  if (ui.step === 'charges' && ui.mode === 'brush' && numbered()) { choose(planView.memberAt(e.clientX, e.clientY, planFloor())); return; }
  if (d.moved && ui.step === 'charges') {
    if (ui.mode === 'brush') {
      if (!plan().charges.length) say('Place charges first, then paint their order.');
      else if (d.pts.length > 1) paintStroke(d.pts);
    } else ui.box = null;
    return;
  }
  const id = planView.memberAt(e.clientX, e.clientY, planFloor());
  if (ui.step === 'protect') return;
  if (ui.step === 'charges' && ui.mode === 'brush') { ui.selected = id && countOf(id) ? id : null; if (!id) say('Drag across the plan to paint the order.'); render(); return; }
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
  scope: (v) => { ui.scope = v; render(); },
  xray: () => { ui.xray = !ui.xray; render(); },
  room: () => {
    const m = member.get(ui.selected), [x, y, z] = m.pos;
    setFloor(m.storey);
    view.jump({ position: [x - 3.2, LEVEL[m.storey] + 2.1, z + (z > 0 ? -1.8 : 1.8)], target: [x, y, z] }, 1);
  },
  outside: () => { setFloor(null); camera('home'); },
  job: (v) => {
    if (ui.phase === 'count' || ui.phase === 'rewind') return;
    const [lv, id] = v.split(' ');
    const prevKey = state.key;
    if (lv !== level.id) { menu.back({ level: lv, job: id }); return; } // another house: the way leads through the city
    if (!state.setJob(lv, id)) return;
    if (simple() && !plan().seq && plan().charges.length) state.reset(); // a plan from before the numbers
    view.setGoal(state.job.goal);
    leaveFall();
    runsByJob.set(prevKey, { run: ui.run, runDamage: ui.runDamage, last: ui.last, lastDamage: ui.lastDamage });
    const saved = runsByJob.get(state.key);
    ui.run = saved?.run ?? null; ui.runDamage = saved?.runDamage ?? null;
    ui.last = saved?.last ?? null; ui.lastDamage = saved?.lastDamage ?? null;
    ui.result = null; ui.carryTip = null; ui.step = 'job'; ui.selected = null; ui.mode = 'place';
    ui.waveMode = state.job.waveMode ?? (laySideOf(building, state.job.goal) ? 'along' : 'start'); ui.per = state.job.per ?? ui.per; ui.xray = false;
    if (HOUSES) { ui.house = firstHouse(); nameParts(HOUSES[ui.house]); }
    visited().add('job');
    setFloor(null); camera('home'); $('#tray').scrollTop = 0;
  },
  try: () => { protect().street = true; go('fire'); allClear(); },
  reset: () => {
    if (ui.phase === 'count' || ui.phase === 'rewind') return;
    leaveFall();
    const kept = runsByJob.get(state.key);
    const toDrop = new Set([ui.run, ui.last, kept?.run, kept?.last].filter(Boolean));
    for (const r of toDrop) disposeRun(r);
    runsByJob.delete(state.key); visitedByJob.delete(state.key);
    state.reset();
    if (state.job.taught) { tutor = 2; saveStory(); }
    ui.run = null; ui.runDamage = null; ui.last = null; ui.lastDamage = null; ui.result = null; ui.carryTip = null; ui.step = 'job';
    setFloor(null); camera('home'); changed();
  },
  undo: () => { if (state.undo()) { if (numbered()) ui.mode = 'place'; ui.preview = null; sound.click(); render(); } },
  mute: () => { state.set('muted', !state.settings.muted); setSound(); render(); },
  city: () => { if (!['count', 'plunger', 'playing', 'rewind'].includes(ui.phase)) menu.back(); },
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
  /** a whole row of columns earlier or later; held down it goes on */
  rowtime: (v) => {
    const [z, d] = v.split(' ').map(Number), mine = plan().charges.filter((c) => onFloor(c.id) && member.get(c.id).pos[2] === z), first = Math.min(...mine.map((c) => delayAt(c)));
    if (first + d > -0.01) edit(() => { for (const c of mine) c.base = snapDelay(c.base + d); });
  },
  type: (v) => { ui.type = v; ui.mode = 'place'; render(); },
  brush: () => { ui.mode = 'brush'; ui.order = []; ui.selected = null; if (phone()) ui.drawer = 'full'; render(); },
  wavemode: (v) => { ui.waveMode = v; const s = strokeHere(); if (s) paintStroke(s.pts); else render(); },
  extra: (v) => edit(() => {
    const here = planFloor(), extra = plan().floorExtra;
    if (HOUSES) { extra[ui.house] = snapDelay((extra[ui.house] ?? 0) + Number(v)); return; }
    for (let f = 0; f < FLOORS; f++) {
      if (ui.scope === 'all' || f === here || (ui.scope === 'up' && f > here)) extra[f] = snapDelay((extra[f] ?? 0) + Number(v));
    }
  }),
  nudge: (v) => edit(() => {
    const extra = plan().floorExtra[lane(member.get(ui.selected))];
    for (const c of plan().charges) if (c.id === ui.selected) c.base = snapDelay(Math.max(0, snapDelay(c.base + extra) + Number(v) - extra));
  }),
  uncharge: () => edit(() => { take(ui.selected); hand.clack(0, false); ui.selected = null; }),
  clearfloor: () => {
    const ids = [...new Set(plan().charges.map((c) => c.id))].filter(onFloor);
    edit(() => ids.forEach(take));
    ids.slice(0, 5).forEach((_, i) => hand.clack(i, false, i * 0.03));
  },
  chargefloor: () => {
    const f = planFloor();
    edit(() => {
      if (RING) { plan().charges = [...plan().charges.filter((c) => !onFloor(c.id) || member.get(c.id).kind === 'ramp'), ...everySupport(building, f, plan().prep, ui.type).map((c) => ({ ...c, base: baseFor(c.id) }))]; return; }
      plan().charges = [...plan().charges.filter((c) => !onFloor(c.id)), ...everySupport(open(), f, plan().prep, ui.type)];
      if (strokeHere()) plan().stroke = null;
    });
    [...new Set(plan().charges.map((c) => c.id))].filter(onFloor).forEach((id, i) => { ink.pop(id, true, Math.min(0.5, i * 0.035)); if (i < 12) hand.clack(i, true, i * 0.035); });
  },
  /** blast when you want: straight to the siren and the plunger. Only an empty or impossible plan says why not */
  firenow: () => { const free = !['count', 'playing', 'rewind'].includes(ui.phase); go('fire'); if (free) allClear(); },
  playorder: () => { ui.play = { t0: performance.now(), done: new Set(), rate: numbered() ? 0.45 : 1 }; render(); },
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
    if (ui.betting) { setFloor(null); view.offset = { x: 0, y: 0 }; camera('bet', 0.01); }
    else camera('home');
    render();
  },
  nobet: () => edit(() => { protect().bet = null; }),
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
    ui.take = ((ui.take ?? 0) + 1) % (['glass-tower', 'pencil-office', 'brick-house', 'harbour-house'].includes(building.id) ? 2 : 3); // from another side; the third time it is the first film again. The Glass Tower and Pencil Office have two films
    ui.showLast = false; ui.loads = false; ui.cause = -1; ui.speed = 1; ui.showing = true;
    view.setRun(ui.run); view.setSiteDamage?.(ui.runDamage);
    ui.tick = 0; ui.playing = true; ui.settled = false;
    stage.now?.town(0, 0.3);
    rollFilm(makeFilm(ui.run, { take: ui.take }));
    render();
  },
  slow: () => { ui.speed = ui.speed < 1 ? 1 : 0.25; render(); },
  rewind: () => { ui.phase = 'rewind'; ui.playing = false; ui.showLast = false; camera('home'); render(); },
  change: () => {
    const tip = ui.result?.tip;
    const text = ui.result?.tryThis || tip?.text || '';
    if (['prepare', 'protect'].includes(tip?.step)) saved.tell(`tool ${tip.step}`); // she says one needs it: here it is
    const target = tip?.step ?? 'charges';
    if (HOUSES && tip?.meta?.house !== undefined) setHouse(tip.meta.house);
    ui.carryTip = text ? { text, step: target, jobKey: state.key, tip } : null;
    if (target === 'order') {
      ui.mode = 'brush';
      go('charges');
    } else if (target === 'charges') {
      ui.mode = 'place';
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
  why: () => { ui.showWhy = !ui.showWhy; render(); },
  money: () => { ui.money = !moneyOpen(); render(); },
  beside: () => { ui.beside = !ui.beside; render(); },
  which: (v) => {
    const want = v === 'last' && !!ui.last;
    if (want === ui.showLast) return;
    ui.showLast = want;
    const cur = activeRun();
    if (cur) { view.setRun(cur); view.setSiteDamage?.(want ? ui.lastDamage : ui.runDamage); ui.tick = Math.min(ui.tick, cur.ticks); view.setPose(ui.tick); }
    render();
  },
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
  own: () => {
    leaveFall(); tutor = 2; saveStory(); ui.carryTip = null;
    plan().charges = []; plan().stroke = null; plan().floorExtra = Array(FLOORS).fill(0);
    state.clearUndo(); state.save();
    ui.mode = 'place'; ui.step = 'charges'; visited().add('charges'); setFloor(0); render();
  },
  ball: () => { ui.result.pay = Math.min(ui.result.pay, 0) - prices.ball; ui.result.ball = true; sound.thunder(); ui.shake = 1; render(); },
  emergency: () => { state.addSurcharge(prices.extraRound); go('charges'); say(`An extra round costs ${money(prices.extraRound)}. The plan is still there.`); },
};
addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const [name, ...rest] = b.dataset.act.split(' ');
  actions[name](rest.join(' '));
});
let again = 0;
addEventListener('pointerdown', (e) => {
  const act = e.target.closest?.('[data-act^="rowtime"]')?.dataset.act.slice(8);
  clearInterval(again);
  if (act) { const t0 = performance.now(); again = setInterval(() => { if (performance.now() - t0 > 400) actions.rowtime(act); }, 110); }
});
for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => clearInterval(again));
addEventListener('input', (e) => {
  if (e.target.id === 'speed') { ui.per = (RING ? 2.2 : 0.33) - Number(e.target.value); const s = strokeHere(); if (s) paintStroke(s.pts); }
  if (e.target.id === 'time') { ui.playing = false; jumpTo(Number(e.target.value)); $('#playbtn').textContent = 'Play'; }
});

// ---------------- keys
addEventListener('keydown', (e) => {
  if (SCHOOL) { if (e.code === 'Space' && ui.phase !== 'idle' && ui.phase !== 'done') { e.preventDefault(); plunge.key = true; } return; }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); actions.undo(); return; }
  if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) { ui.held = true; render(); } }
  if (e.code === 'PageUp') { e.preventDefault(); setFloor(ui.floor === null || ui.floor === FLOORS - 1 ? null : ui.floor + 1); }
  if (e.code === 'PageDown') { e.preventDefault(); setFloor(ui.floor === null ? FLOORS - 1 : ui.floor - 1); }
  if (e.code === 'Space') { e.preventDefault(); if (ui.phase === 'count' || ui.phase === 'plunger') { plunge.key = true; skip(); } /* held early: the plunger goes down as soon as it is there */ else if (skip() || (film && !e.repeat && skipFilm())) return; else if (ui.phase === 'playing') return; else if (ui.step === 'inspect' && !e.repeat) actions.pause(); }
  if (e.code === 'Enter') skip();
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
function putAway() { plunger.hidden = true; plunger.classList.remove('down'); dark.style.opacity = 0; }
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
  if (!plan().charges.length) list.push('There is no charge yet.');
  if (!protect().street) list.push('The street is still open.');
  return list;
}
async function allClear() {
  if (blockers().length || ui.phase === 'count') return;
  ui.phase = 'count';
  ui.carryTip = null;
  const short = SCHOOL || (teaching() && tutor === 0) || shots[state.key] > 0; // the long siren only for the first firing of a job
  ui.count = { t0: performance.now(), seconds: SCHOOL ? 1 : short ? 3 : 5, again: shots[state.key] > 0 };
  $('#count').innerHTML = `<i></i><small>ALL CLEAR</small><b></b>${ui.count.again ? `<button class="btn" id="skip">${isTouch() ? 'Tap to skip' : 'Skip · Space'}</button>` : ''}`;
  if (!SCHOOL) sound.siren(short ? 2.6 : 4.4);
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
  ui.tick = 0; ui.playing = true; ui.speed = 1; ui.event = 0; ui.slowUntil = 0; ui.take = 0;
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
  dry.innerHTML = `<p class="verdict">The front wall stands.</p>${award.html(r, level.neighbour)}<p class="tryline"><b>Try this:</b> ${abc}</p><div class="row keys">${btn('', 'Change', 'red big')}${btn('', 'Jobs', 'steel')}${btn('', 'Next: the one after')}</div>
    <ul class="starlist">${row('ok', '✓')}${row('miss', '✗')}</ul><div class="row">${btn('', 'Money', 'on steel small')}${btn('', 'Show why', 'steel small')}</div><table>${line.repeat(4)}<tr class="total"><td>Your pay</td><td>1</td></tr></table><ul class="causes"><li><b>${abc}</b></li></ul>`;
  document.body.append(dry); award.rehearse(dry, r); setTimeout(() => dry.remove(), 1200);
}
/** everything that takes time, while the siren still sounds: the effects, the pieces and the film */
function prepare() {
  const firstBlast = ui.run.events.find((e) => e.type === 'blast')?.tick ?? ui.run.fireTick ?? 0;
  ui.runDamage = {
    windows: SCHOOL ? 0 : brokenWindows(ui.fired.charges, protect()),
    blastTick: firstBlast,
    hits: findNeighbourHits(building, ui.run, FLOOR, state.job.goal),
  };
  // the cords and charges as the film's close look shows them: there when everything is drawn once (view.setRun), gone again
  rigs.sync(new Map(ui.fired.charges.map((c) => [c.id, { type: c.type, delay: c.delay }])), 99);
  view.setRun(ui.run);
  rigs.sync(null);
  view.setSiteDamage?.(ui.runDamage);
  ui.take = 0;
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
    if (ev.type === 'release' && ui.phase === 'playing' && state.settings.slow && !reduced) ui.slowUntil = performance.now() + 1800; // the view makes the sounds and the shake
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
function inspect() {
  if (SCHOOL) { graded(); return; }
  const job = state.job, run = ui.run, p = ui.fired;
  const m = measure(building, run, job.goal, FLOOR);
  const first = !(shots[state.key] > 0);
  const betPct = protect().bet ? fitPct(protect().bet, rubbleBox(building, run.pose(run.ticks))) : 0;
  const s = score(job, plan(), p.charges, protect(), { ...m, betPct, betPays: first, price: sim.checkPlan(p).price, surcharge: state.surcharge }, prices);
  const rep = report(building, run, p, m, FLOOR, { job, plan: plan(), protect: protect(), score: s, prices, misses: state.misses(state.key) });
  const demo = teaching() && tutor === 0 && s.down && !m.early && s.windows > 0; // anything else is the player's own try
  if (teaching() && tutor === 0 && s.goal && !demo) tutor = 1;
  if (simple()) { // there is no brush yet: her advice about the order is a number
    const side = laySideOf(building, state.job.goal), place = (t) => t?.replace(/Paint an? [^.]*order[^.]*\./, side ? 'Fire the side where it should fall first.' : 'Change the order: fire the middle first.');
    rep.tryThis = place(rep.tryThis); if (rep.tip) rep.tip = { ...rep.tip, text: place(rep.tip.text) };
  }
  ui.result = { ...s, ...m, title: rep.title, summary: rep.summary, tryThis: rep.tryThis, tip: rep.tip, causes: rep.causes, betPct, hasBet: !!protect().bet, first, demo, rubble: rubbleBox(building, run.pose(run.ticks)) };
  if (s.goal && job.secret?.met({ plan: p, houses: m.houses })) { ui.result.secret = job.secret.text; state.found(state.key); }
  if (!demo) {
    shots[state.key] = (shots[state.key] ?? 0) + 1;
    state.won(state.key, s.stars, { pay: s.pay, charges: p.charges.length });
    state.fell(state.key, s.goal);
    if (teaching() && tutor === 1 && s.goal) ui.result.learned = true;
    if (teaching() && tutor === 2 && s.goal) { tutor = 3; ui.result.graduated = true; }
  }
  state.clearSurcharge();
  saveStory();
  stage.now?.hush(0);
  if (!ui.settled) { ui.settled = true; stage.now?.slow(0); stage.now?.town(1, 3); }
  const filmed = film; // its last picture is the first of the result
  film = null;
  ui.phase = 'done'; ui.step = 'inspect'; visited().add('inspect'); ui.playing = ui.tick < run.ticks; ui.loads = false; ui.cause = -1; ui.showWhy = false; ui.showLast = false; ui.speed = 1; ui.drawer = 'mid';
  ui.beside = !!ui.last;
  if (!filmed && reduced) camera(demo ? 'neighbour' : laySideOf(building, job.goal) ? 'lay-result' : ui.last ? 'home' : 'street', 0.01);
  else if (filmed) {
    view.jump({ position: filmed.place.rest.pos, target: filmed.place.rest.at, fov: filmed.place.rest.fov }, 0.01);
    if (demo) camera('neighbour', reduced ? 0.01 : 1.8); // then over to the windows
  }
  else if (demo) camera('neighbour', 1.2);
  else if (laySideOf(building, job.goal)) camera('lay-result', 1.2);
  else camera(ui.last ? 'home' : 'street', 1.2);
  render();
  if (!demo) award.begin(ui.result);
}
/** a fall of the training: its last picture and three short lines, no sheet */
function graded() {
  if (ui.phase !== 'playing') return;
  const m = measure(building, ui.run, state.job.goal, FLOOR), used = price();
  ui.phase = 'done'; ui.playing = false;
  const hit = m.neighbourHits.some((n) => n.hit > 0.1);
  ground.zone(building.zones[state.job.goal], '');
  const hits = m.neighbourHits.filter((n) => n.hit > 0.1).map((n) => building.neighbours.find((o) => o.id === n.id));
  render();
  setTimeout(() => { if (!dead && !asleep) school.fell(() => photo(hits), [[m.inZonePct >= state.job.need, 'Goal', `${Math.round(m.inZonePct)} % lies in the yellow zone`], [!hit, 'Street', hit ? 'the huts are hit' : 'nothing next door is hit'], [used <= state.job.wishMaxSpent, 'Wish', `cheap: ${money(used)} of ${money(budget())} spent`]]); }, 1300); // the dust clears a little
}
/** the middle of the picture as it is now, with a red ring round what was hit */
function photo(hits) {
  view.render(0);
  const c = document.createElement('canvas'), W = canvas.width, Hh = canvas.height, spots = [-1, 1].flatMap((s) => [[s * 17, 0, 6], [s * 11, 5, -4]]).map(toScreen), k = W / innerWidth;
  const x0 = Math.max(0, Math.min(...spots.map((p) => p[0])) - 24), x1 = Math.min(innerWidth, Math.max(...spots.map((p) => p[0])) + 24), w = x1 - x0, h = w / 1.7, y0 = toScreen([0, 1.5, 0])[1] - h / 2, f = 560 / w, g = c.getContext('2d');
  c.width = 560; c.height = Math.round(560 / 1.7);
  g.drawImage(canvas, x0 * k, y0 * k, w * k, h * k, 0, 0, c.width, c.height);
  g.lineWidth = 9; g.strokeStyle = '#e5301a';
  for (const n of hits) { const p = toScreen([(n.x0 + n.x1) / 2, n.height * 0.75, (n.z0 + n.z1) / 2]); g.beginPath(); g.arc((p[0] - x0) * f, (p[1] - y0) * f, 62, 0, 7); g.stroke(); }
  return c.toDataURL('image/jpeg', 0.85);
}
/** back to the standing building, the plan untouched */
function leaveFall() {
  ui.phase = 'idle'; ui.playing = false; ui.showLast = false; ui.showWhy = false; ui.showing = false; film = null;
  view.setRun(null);
  stage.now?.town(0, 1);
  ground.loads(null);
  $('#lastframe').hidden = true;
  $('#whichTag').hidden = true;
  putAway();
}

// ---------------- the film: from the plunger to the result (src/film/director.js)
let film = null, filmT = 0, grounds = new Map();
const filming = () => !!film && ui.playing;
const wantsFilm = () => !SCHOOL && state.settings.film !== false; // the training: both falls from the same place
/** the whole film for the first fall of a job and for the first one that reaches its goal, for all others only the short one */
const filmOf = (run) => ({ short: shots[state.key] > 0 && (state.stars(state.key) > 0 || !score(state.job, plan(), ui.fired.charges, protect(), measure(building, run, state.job.goal, FLOOR), prices).goal), slow: !!state.settings.slow });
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
  ui.step = 'fire';
  const spots = [where('street').pos, where('home').pos]; // the views of today: they are known to be free
  [ui.step, ui.result, ui.run] = was;
  return { rest, spots };
}
function makeFilm(run, opts) {
  const key = `${state.job.goal} ${protect().screen}`;
  if (!grounds.has(key)) grounds.set(key, readGround(view.renderer, view.scene));
  return (HOUSES ? directStreet : direct)(run, building, { ground: grounds.get(key), aspect: innerWidth / innerHeight, free: phone() && !sideways() ? [0.86, 0.72] : [0.84, 0.82], ...placesOf(run), why: opts?.only ? [] : null }, opts);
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
  const fell = ui.phase === 'playing' || ui.phase === 'rewind' || ui.step === 'inspect' || (SCHOOL && ui.phase === 'done') ? activeRun() : null;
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
  if (ui.phase === 'count' || ui.phase === 'plunger' || ui.phase === 'playing' || ui.phase === 'rewind' || ui.step === 'inspect' || ui.step === 'fire') {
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
  if (teaching() && tutor === 0) return `<h2>A finished plan lies on the desk</h2><p>All charges go off at the same moment. Fire it and see: the street is already closed.</p>
    <div class="row">${btn('try', 'Try the nephew\'s plan', 'red big')}</div>`;
  const found = job.secret && state.secret(state.key) ? `<p class="quote"><b>${level.mentor} remembers:</b> “${job.secret.text}”</p>` : '';
  const intro = job.intro ? `<p class="quote"><b>${level.mentor}:</b> “${job.intro}”</p>` : '';
  const startNote = job.startNote && !shots[state.key] ? `<div class="info">${job.startNote}</div>` : '';
  const hintBox = job.hintNotes?.length
    ? `<details class="hints-box"><summary>Hints (${job.hintNotes.length})</summary><ol>${job.hintNotes.map((t) => `<li>${t}</li>`).join('')}</ol></details>`
    : '';
  // the jobs of this house; the other houses stand in the city
  const board = [level].map((l) => {
    const totalStars = l.jobs.reduce((sum, j) => sum + state.stars(`${l.id}:${j.id}`), 0);
    const maxStars = l.jobs.length * 3;
    const flCount = l.building().grid.floors;
    const head = `<div class="level-head"><b>${l.name}</b><span class="level-meta">${flCount} floors · ★ ${totalStars} / ${maxStars}</span></div>`;
    return `<div class="sheet level-card">${head}<div class="cards">${l.jobs.map((j, i) => `<button class="card ${l === level && j === job ? 'now' : ''}" data-act="job ${l.id} ${j.id}"><b>${i + 1}. ${j.title}</b>${j.taught ? `With ${l.mentor} beside you` : 'On your own'} ${starText(state.stars(`${l.id}:${j.id}`))}</button>`).join('')}</div></div>`;
  }).join('');
  return `<h2>${job.client} · ${job.place}</h2>
    <p><b>Goal:</b> ${job.brief}${job.maxHeightPct ? ` The pile may be ${Math.round(job.maxHeightPct)} % of the old height at most.` : ''}<br><b>Wish:</b> ${job.wish}<br><b>Budget:</b> ${money(job.budget)} · <b>Fee:</b> ${money(job.fee)}. What you do not spend is yours.</p>
    ${HOUSES || FRONT || RING ? `<figure class="streetsketch">${jobDrawing(level, job)}</figure>` : ''}${intro}${found}${startNote}${hintBox}
    ${teaching() ? `<div class="row">${btn('step charges', 'Place the charges', 'red big')}</div>` : ''}
    ${teaching() && !state.stars(state.key) ? '' : `<h2 class="board">Contracts for this house</h2>${board}
    <div class="row">${btn('city', 'All contracts', 'steel')}</div>`}`;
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
  const opt = (id, action, text) => (prepOf(id) ? btn(`putback ${id}`, `Undo: ${text.toLowerCase()}`, 'on') : btn(`preview ${id}:${action}`, `${text} · ${money(building.prices[action][member.get(id).kind])}`, ui.preview?.id === id && ui.preview.action === action ? 'on' : 'steel'));
  const sel = member.get(ui.selected);
  const coreAll = coreUp(), where = f ? `from the ${FLOOR[f]} up` : 'on every floor';
  if (FLOORS > 6 && coreAll.length > 2) {
    const allWeak = coreAll.every((m) => prepOf(m.id) === 'weaken');
    const cost = coreAll.filter((m) => prepOf(m.id) !== 'weaken').length * (building.prices.weaken.core ?? 0);
    out.push(btn('coreall', allWeak ? `Undo: core ${where}` : `Weaken core ${where} · ${money(cost)}`, allWeak ? 'on' : ''));
  }
  if (HOUSES) {
    const list = open().members.filter((m) => m.storey === f && m.prep.includes('weaken')), left = list.filter((m) => !prepOf(m.id));
    out.push(btn('weakenfloor', left.length ? `Weaken all ${NOUNS} here · ${money(left.reduce((s, m) => s + building.prices.weaken[m.kind], 0))}` : `Undo: weaken all ${NOUNS}`, left.length ? '' : 'on'));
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
  return `${first ? bars : ''}<div id="chargeBox">${strips(building, plan())}<div class="side">${first ? '' : `<h2>Prepare the front wall</h2>${bars}`}<div class="info">${tipWords(building, plan())}</div><p class="note">${isTouch() ? 'Tap' : 'Click'} a tie to cut it (${money(untie.tie)}), and the street side to set a prop (${money(prop.prop)}). Once more undoes it.</p></div></div>`;
}
/** when each row of columns goes, from the back to the front */
function rowTimes() {
  return zs.map((z, j) => {
    const mine = plan().charges.filter((c) => onFloor(c.id) && member.get(c.id).pos[2] === z), t = mine.length ? Math.min(...mine.map((c) => delayAt(c))) : null;
    return t === null ? '' : `<div class="rowtime"><b>${building.grid.numbers[j]}</b><span>${building.grid.rowNames[j]}</span><b>${t.toFixed(1)} s</b>${btn(`rowtime ${z} -0.1`, '−', 'steel', `aria-label="${building.grid.rowNames[j]} earlier"`)}${btn(`rowtime ${z} 0.1`, '+', 'steel', `aria-label="${building.grid.rowNames[j]} later"`)}</div>`;
  }).join('');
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
  let foot = `<p class="note">Loads move at once. Click any ${HAS_COLS ? 'part' : HOUSES ? 'wall' : 'wall or core'} to preview. ${HOUSES ? 'A weak house lets the push through, a firm one stops it.' : 'The core (the thick walls around the stairs) is the strongest part.'}</p>`;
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
  return `${streetTabs()}<div id="chargeBox"><div id="planslot"></div><div class="side"><h2>Prepare${FLOOR[planFloor()].includes(' to ') ? ':' : ' the'} ${FLOOR[planFloor()]}</h2><div class="row">${prepButtons()}</div><div class="foot">${foot}</div></div></div>`;
}
/** the first house: so many charges, their numbers, and the red button */
function traySimple() {
  const n = queue().length, want = state.job.spots?.length, few = state.job.wishMaxCharges, press = isTouch() ? 'Tap' : 'Click';
  const fire = n ? `<div class="row">${btn('firenow', 'Fire!', ui.mode !== 'brush' && n >= (want ?? 1) ? 'red big' : 'big')}</div>` : '';
  const body = ui.mode === 'brush'
    ? `<h2>Which one fires first?</h2><p class="note">${press} the charges one after the other, in the house or on this plan: 1, 2, 3 …</p>
      <div class="row"><b>${ui.order.length} of ${n}</b>${btn('type cut', 'Keep it like this', 'steel')}</div>${fire}`
    : `<h2>${want ? `Place ${want} charges on the ground floor` : 'Place the charges'}</h2><p class="note">${press} a column or a thick wall. They fire in the order you place them. ${few ? `At most ${few} charges earn the wish star; a thick wall takes two.` : ''}</p>
      <div class="row"><b>${want ? `${n} of ${want}` : few ? `${plan().charges.length} of ${few}` : n} placed</b>${n ? btn('clearfloor', 'Clear', 'steel') : ''}${n > 1 ? btn('brush', 'Change the order', 'steel') : ''}</div>${fire}`;
  return `<div id="chargeBox"><div id="planslot"></div><div class="side">${body}</div></div>`;
}
function trayCharges() {
  if (SCHOOL) return '';
  if (simple()) return traySimple();
  const brush = ui.mode === 'brush', f = planFloor(), sel = ui.selected && countOf(ui.selected) ? plan().charges.find((c) => c.id === ui.selected) : null;
  const tools = `<div class="row">${btn('type cut', `Cut · ${money(building.prices.cut)}`, !brush && ui.type === 'cut' ? 'on' : 'steel')}${!tool('push') ? '' : btn('type push', `Push · ${money(building.prices.push)}`, !brush && ui.type === 'push' ? 'on' : 'steel')}${btn('brush', 'Paint order', brush ? 'on' : '')}</div>`;
  if (RING) {
    const one = `<div class="row">${btn('chargefloor', `Charge the ${FLOOR[f]}`)}${btn('clearfloor', 'Clear it', 'steel')}<b>${plan().charges.length} charges</b></div>`;
    const order = `<div class="row">${btn('playorder', 'Play order')}<span>slow</span><input id="speed" type="range" min="0.4" max="1.8" step="0.1" value="${(2.2 - ui.per).toFixed(1)}" aria-label="speed of the wave"><span>fast</span></div>${sel ? `<div class="row"><b>${shortName(sel.id)}: ${delayAt(sel).toFixed(1)} s</b>${btn('nudge -0.1', '− 0.1', 'steel')}${btn('nudge 0.1', '+ 0.1', 'steel')}${btn('uncharge', 'Remove', 'steel')}</div>` : ''}`;
    return `<div id="chargeBox"><div class="drumdesk"><div id="planslot"></div>${turns(building, plan(), 'charge')}</div><div class="side"><h2>Charges · ${FLOOR[f]}</h2>${tools}<div class="info">${turnWords(building, plan())}</div>
      <p class="note">${brush ? 'Drag over the ring: from the middle outwards, round it, or straight across. The ramp always goes first.' : `${isTouch() ? 'Tap' : 'Click'} a column or drag along them. ${isTouch() ? 'Tap' : 'Click'} a turn of the ramp to cut it by charge.`}</p>${brush ? order : one}</div></div>`;
  }
  const floorNote = state.job.taught || HOUSES || FRONT ? '' : `<p class="note">“Charge this floor” charges every support, all at 0.0 s. Which ones, and in which order, is up to you.</p>`;
  let body;
  if (!brush) body = `<p class="note">${ui.type === 'cut' ? `<b>Cut</b> takes a ${NOUN} out cleanly.` : '<b>Push</b> also shoves the floors above away, but shakes more.'} Click a ${NOUN}, or drag a box. ${HOUSES ? 'A house falls to the side that goes first.' : FRONT ? 'What goes first pulls the rest towards it.' : 'A core wall (the thick walls around the stairs) takes two charges, one if weakened.'}</p>
    <div class="row">${state.job.taught && saved.trained !== 'done' ? '' : btn('chargefloor', 'Charge this floor')}${btn('clearfloor', 'Clear this floor', 'steel')}<b>${plan().charges.length} charges</b></div>${floorNote}`;
  else if (FRONT) body = `<p class="note">Drag on the plan. The charges where you start fire first. Or set each row here.</p><div class="rowtimes">${rowTimes() || 'No charge on this floor.'}</div>
    <div class="row">${btn('playorder', 'Play order')}<span>slow</span><input id="speed" type="range" min="0.03" max="0.3" step="0.01" value="${(0.33 - ui.per).toFixed(2)}" aria-label="speed of the wave"><span>fast</span></div>`;
  else body = `<p class="note">Drag on the plan: where the brush starts, fires first.</p>
    <div class="row">${btn('wavemode start', 'In rings', ui.waveMode === 'start' ? 'on' : 'steel')}${btn('wavemode along', 'In rows', ui.waveMode === 'along' ? 'on' : 'steel')}${btn('playorder', 'Play order')}</div>
    <div class="row"><span>slow</span><input id="speed" type="range" min="0.03" max="0.3" step="0.01" value="${(0.33 - ui.per).toFixed(2)}" aria-label="speed of the wave"><span>fast</span></div>
    ${sel ? `<div class="row"><b>${shortName(sel.id)}: ${delayAt(sel).toFixed(1)} s</b>${btn('nudge -0.1', '− 0.1', 'steel')}${btn('nudge 0.1', '+ 0.1', 'steel')}${btn('uncharge', 'Remove', 'steel')}</div>`
    : !tool('waits') ? '' : `<div class="row"><span>${HOUSES ? 'This house' : 'This floor'} waits <b>${(plan().floorExtra[HOUSES ? ui.house : f] ?? 0).toFixed(1)} s</b></span>${btn('extra -0.1', '−', 'steel')}${btn('extra 0.1', '+', 'steel')}${TALL > TOWER ? `${btn('extra -1', '−1 s', 'steel')}${btn('extra 1', '+1 s', 'steel')}` : ''}</div>
    ${HOUSES ? '' : `<div class="row">${[['one', 'This floor'], ['up', 'And all above'], ['all', 'All floors']].map(([k, t]) => btn(`scope ${k}`, t, ui.scope === k ? 'on small' : 'steel small')).join('')}</div>`}`}`;
  return `${streetTabs()}<div id="chargeBox"><div id="planslot"></div><div class="side"><h2>Charges · ${HOUSES ? `${open().name}, ` : ''}${FLOOR[f]}</h2>${tools}${body}</div></div>`;
}
function trayProtect() {
  const wraps = new Set(plan().charges.map((c) => c.id)).size;
  return `<h2>Protect the street</h2><div class="row">
    ${sw('wrap', `Wrap ${NOUNS} · ${money(wraps * prices.wrap)}`, 'holds back flying bits')}
    ${sw('screen', `Screen · ${money(prices.screen)}`, `stops the bang at the ${level.neighbour}`)}
    ${sw('water', `Water · ${money(prices.water)}`, 'no dust cleaning bill')}</div>
    <div class="row">${btn('bet', ui.betting ? 'Drag on the ground…' : protect().bet ? 'Draw the bet again' : 'Bet: draw where it lands', ui.betting ? 'on' : '')}
    ${protect().bet ? btn('nobet', 'No bet', 'steel') : ''}</div>
    <p class="note">The bet is optional. It pays only on the first firing of a job, and only if the goal is met.</p>`;
}
function trayFire() {
  if (SCHOOL) return '';
  const list = blockers(), over = price() > budget();
  if (ui.phase === 'count') return '<h2>All clear. Stand by.</h2>';
  if (ui.phase === 'plunger') return '<h2>The plunger is yours.</h2>';
  if (ui.phase === 'playing') return `<h2>Watch.</h2><div class="row">${btn('slow', 'Slow motion', ui.speed < 1 ? 'on' : 'steel')}</div>`;
  if (ui.phase === 'rewind') return '<h2>Winding back…</h2>';
  return `<h2>Ready to fire?</h2>${HOUSES ? strip(building, { goal: state.job.goal, house: -1, use: liveUse().use, plan: plan() }) : FRONT ? tipBars(building, plan()) : RING ? `<div class="info">${turnWords(building, plan())}</div>` : ''}<p>${plan().charges.length} charges · ${money(price())} of ${money(budget())}${over ? ' · <b>over budget</b>' : ''} · street ${protect().street ? 'closed' : '<b>open</b>'}</p>
    ${list.length ? `<div class="info">${list[0]}</div>` : ''}
    <div class="row">${btn('clear', 'All clear — sound the siren', 'red big', list.length ? 'disabled' : '')}</div>`;
}
/** the money list: open where there is room, until the player says otherwise */
const moneyOpen = () => ui.money ?? (!phone() && innerHeight >= 860);
function trayInspect() {
  const r = ui.result;
  if (!r) return '';
  const headline = r.title || r.summary;
  const second = r.title && r.summary && r.summary.toLowerCase() !== r.title.toLowerCase() ? r.summary : '';
  const hidden = second && saidTwice(headline, second) ? second : ''; // said twice: once large, the rest behind "Show why"
  const subSummary = second && !hidden ? `<p class="reason">${second}</p>` : '';
  const whyList = !ui.showWhy ? '' : (hidden ? `<p class="reason">${hidden}</p>` : '') + (r.causes?.length
    ? `<ul class="causes">${r.causes.map((c, i) => `<li><button data-act="cause ${i}" class="${ui.cause === i ? 'now' : ''}"><b>${Math.max(0, (c.tick - ui.run.fireTick) / 60).toFixed(1)} s</b><span>${c.text}</span></button></li>`).join('')}</ul>`
    : '');
  const whyBtn = r.causes?.length || hidden ? btn('why', ui.showWhy ? 'Hide why' : 'Show why', ui.showWhy ? 'on steel small' : 'steel small') : '';
  if (r.demo) return `<p class="verdict">${headline}</p>${subSummary}<div class="info">It is down, but look at the street: <b>${r.windows} windows</b> broken at the ${level.neighbour}.</div>
    <div class="row">${btn(reduced ? 'replay' : 'again', 'Watch again', 'steel')}${btn('rewind', 'Wind it back', 'red big')}</div>
    ${whyBtn ? `<div class="row">${whyBtn}</div>${whyList}` : ''}`;
  const teach = r.learned && tutor === 1 ? btn('own', phone() ? 'Place your own' : 'Now place your own, with fewer', 'red big') : '';
  const after = level.jobs[level.jobs.indexOf(state.job) + 1];
  const nextLevel = LEVELS[LEVELS.indexOf(level) + 1], done = !r.ball && r.stars >= 3 && !teaching();
  const [toLevel, toJob] = after ? [level, after] : r.goal && nextLevel && state.isUnlocked(nextLevel) ? [nextLevel, nextLevel.jobs[0]] : [];
  const next = toJob && r.goal && !teaching() ? btn(`job ${toLevel.id} ${toJob.id}`, `Next: ${toLevel === level ? toJob.title : toLevel.name}`, done ? 'red big' : '') : '';
  const again = btn('change', 'Change one thing', teach || (done && next) ? 'steel' : 'red big');
  const stuck = !r.down && !r.ball ? `<div class="row">${btn('emergency', `Emergency charges (+${money(prices.extraRound)})`)}${btn('ball', `Wrecking ball (−${money(prices.ball)}, no fee)`, 'steel')}</div>` : '';
  const cleanReasons = [];
  if (r.early) cleanReasons.push('nobody had closed the street yet');
  else {
    if (!r.down) cleanReasons.push(HOUSES ? `not every house is down` : 'building still stands');
    for (const h of (r.neighbourHits ?? []).filter((x) => x.hit > 0.1)) cleanReasons.push(h.what);
    if (r.windows > 0) cleanReasons.push(`${r.windows} window${r.windows > 1 ? 's' : ''} broken at the ${level.neighbour}`);
  }
  // the Street line: one short sentence with the worst thing only (the money table has the rest)
  const broke = r.windows > 0 ? `${r.windows} window${r.windows > 1 ? 's' : ''} broken` : '';
  const worst = r.early ? cleanReasons[0] : !r.down ? cleanReasons[0] : (r.neighbourHits ?? []).find((x) => x.hit > 0.1)?.what.replace(/^A piece of (?:the )?(.)/, (_, c) => `The ${c}`).replace(/^The turn/, 'Turn');
  const short = !worst ? (broke && `${broke} at the ${level.neighbour}`) : broke && `${worst}; ${broke}`.length <= 62 ? `${worst}; ${broke}` : worst;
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
  const goalRow = (ok, name, text) => `<li class="${ok ? 'ok' : 'miss'}"><i>${ok ? '✓' : '✗'}</i><b>${name}</b><span>${text}</span></li>`;
  const starNote = `<ul class="starlist">${goalRow(r.goal, 'Goal', goalDetail)}${goalRow(r.clean, 'Street', r.clean ? `no windows broken, ${(r.neighbourHits ?? []).length ? 'only a light touch next door' : 'no damage next door'}${r.goal ? '' : ' (needs the goal)'}` : street)}${goalRow(r.wish, 'Wish', `${state.job.wish}${!r.goal && r.wishRaw ? ' (needs the goal)' : ''}`)}</ul>`;
  const tipBlock = !r.ball && r.stars >= 3
    ? `<p class="tryline cleanjob"><b>Clean job.</b>${next ? ' Ready for the next contract.' : ''}</p>`
    : (r.tryThis ? `<p class="tryline"><b>Try this:</b> ${r.tryThis}</p>` : '');
  return `<p class="verdict">${headline}</p>${subSummary}
    ${award.html(r, level.neighbour)}
    ${tipBlock}
    <div class="row keys">${teach}${done ? next + again : again}${btn('step job', 'Jobs', 'steel')}${done ? '' : next}</div>${stuck}
    ${starNote}
    <div class="row">${r.ball ? '' : btn('money', 'Money', moneyOpen() ? 'on steel small' : 'steel small')}${whyBtn}${reduced ? '' : btn('again', 'Watch again', 'steel small')}</div>
    ${r.ball ? '' : `<table ${moneyOpen() ? '' : 'hidden'}>${r.lines.map(([a, b]) => `<tr><td>${a}</td><td>${money(b)}</td></tr>`).join('')}<tr class="total"><td>Your pay</td><td>${money(r.pay)}</td></tr></table>`}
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
    protect: v.has('protect') || protect().street,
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
  tray.className = `paper ${step === 'charges' || step === 'prepare' ? 'plan' : ''} ${step === 'inspect' ? `inspect ${tray.classList.contains('landed') ? 'landed' : ''}` : ''} ${ui.phase === 'playing' ? 'watch' : ''} ${step === 'job' && ui.phase === 'idle' && !(teaching() && tutor === 0) ? 'job' : ''}`;
  if (html !== lastTray) {
    const scroll = tray.scrollTop;
    // the slider must survive being dragged
    const slider = document.activeElement?.id === 'speed' ? document.activeElement : null;
    if (!slider) {
      tray.innerHTML = html;
      const sheet = `${state.key} ${step} ${step === 'fire' ? ui.phase : ''}`;
      if (sheet !== lastSheet && !reduced) { tray.classList.add('fresh'); tray.addEventListener('animationend', () => tray.classList.remove('fresh'), { once: true }); } // a new sheet on the desk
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
        if (step === 'charges' && !RING) wrap.insertAdjacentHTML('beforeend', '<div id="timeline"></div>');
        slot.replaceWith(wrap);
      }
    }
  }
  planCanvas.className = ui.mode === 'brush' && step === 'charges' ? 'brush' : '';
  timeline();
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
    ground.zone(SCHOOL && !['see', 'order', 'again', 'done'].includes(school?.id) ? null : building.zones[state.job.goal], 'landing zone');
    ground.bet(step === 'protect' ? protect().bet : null, 'your bet');
    ground.house(ui.betting ? { x0: xs[0] - 0.3, x1: xs[xs.length - 1] + 0.3, z0: zs[0] - 0.3, z1: zs[zs.length - 1] + 0.3 } : null, ui.betting ? 'house' : '');
    view.setCut(ui.floor);
  }
  // the keyboard stays on its button when the sheet is written again
  if (held && document.activeElement?.dataset.act !== held) document.querySelector(`[data-act="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}
let ladder = '';
function floorsWidget(count) {
  const all = `<button class="roof ${ui.floor === null ? 'now' : ''}" data-act="floor all">All</button>`;
  const cls = (f) => (ui.floor === f ? 'now' : ui.floor !== null && f > ui.floor ? 'lifted' : '');
  const floors = [...Array(count).keys()].reverse();
  const isLadder = count > 8 || (sideways() && !SCHOOL);
  $('#floors').classList.toggle('ladder', isLadder);
  /** the same ladder again: its tags only slide */
  const same = (key) => { const yes = key === ladder && $('#floors').childElementCount > 0; ladder = key; if (yes) $('#floors .roof').className = `roof ${ui.floor === null ? 'now' : ''}`; return yes; };
  if (!isLadder) {
    const order = phone() ? [...Array(count).keys()] : floors;
    if (same(`${order}`)) { for (const f of order) $(`#floors [data-act="floor ${f}"]`).className = `${f === 0 ? 'ground' : ''} ${cls(f)}`; return; }
    $('#floors').innerHTML = all + order.map((f) => `<button class="${f === 0 ? 'ground' : ''} ${cls(f)}" data-act="floor ${f}">${f === 0 ? 'G' : f}</button>`).join('');
    return;
  }
  const room = phone() && !sideways() ? innerHeight - $('#desk').offsetHeight - 270 : innerHeight - (sideways() ? 262 : 340);
  // over the full drawer of a phone there is only room for the arrows
  const short = phone() && !sideways() && room < 110, tall = Math.max(110, Math.min(440, room));
  // a number at every second floor, on a short ladder at every fourth
  const no = count === FLOORS ? floorNo : (f) => f, every = (2 * tall) / no(count) >= 15 ? 2 : 4, each = count <= 15 && tall / count >= 14;
  if (same(`${count} ${tall} ${short}`)) {
    [...$('#floors').querySelectorAll('.tower i')].forEach((el, i) => { el.className = cls(floors[i]); });
    $('#floors > b').textContent = ui.floor === null ? 'all' : floorTag(ui.floor);
    return;
  }
  $('#floors').innerHTML = `${all}<button data-act="floorstep 1" aria-label="one floor up">▲</button>
    ${short ? '' : `<div class="tower" data-n="${count}" style="height:${tall}px">${floors.map((f) => `<i class="${cls(f)}"${no(f + 1) - no(f) > 1 ? ` style="flex:${no(f + 1) - no(f)}"` : ''}>${each || no(f) % every === 0 ? no(f) || 'G' : ''}</i>`).join('')}</div>`}
    <button data-act="floorstep -1" aria-label="one floor down">▼</button><b>${ui.floor === null ? 'all' : floorTag(ui.floor)}</b>`;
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
/** times: Map id -> second, while the brush is still drawing */
function timeline(times) {
  const el = $('#timeline');
  if (!el) return;
  const at = new Map();
  for (const c of plan().charges) { const d = delayAt(c, times); at.set(d, (at.get(d) ?? 0) + 1); }
  // a street: who goes when, in one line
  const who = new Map();
  if (HOUSES) HOUSES.forEach((h, k) => { const l = plan().charges.filter((c) => member.get(c.id).house === k).map((c) => delayAt(c, times)); if (l.length) { const t = Math.min(...l); who.set(t, [...(who.get(t) ?? []), h.name]); } });
  if (FRONT) rowStarts(building, plan().charges.map((c) => ({ id: c.id, delay: delayAt(c, times) }))).forEach(({ start }, j) => { if (start !== null) who.set(start, [...(who.get(start) ?? []), building.grid.numbers[j]]); });
  const max = Math.max(2, Math.ceil(Math.max(0, ...at.keys()) + 0.3));
  el.dataset.max = max; el.className = FRONT && who.size ? 'named' : '';
  el.innerHTML = [...Array(max + 1).keys()].map((s) => `<span style="left:${(s / max) * 100}%">${s}s</span>`).join('')
    + [...at].map(([d, n]) => `<i data-d="${d}" style="left:${(d / max) * 100}%;height:${Math.min(22, 4 + n * 2)}px"></i>`).join('')
    + [...who].map(([d, names]) => `<b style="left:${(d / max) * 100}%">${FRONT ? 'row ' : ''}${names.join(' + ')}</b>`).join('') + '<em hidden></em>';
}

// ---------------- the order as light and sound: while the brush draws it goes round and round, "Play order" shows it once
let live = null; // the order the brush would give now
function brushed() {
  const mine = plan().charges.filter((c) => inHouse(c.id));
  if (!(ui.stroke?.length > 1) || !mine.length) return (live = null);
  if (live?.n !== ui.stroke.length || live.pts !== ui.stroke) {
    const times = new Map([...plan().charges, ...RING ? paintRing(mine, building, ui.stroke, ui.per) : paint(mine, (id) => member.get(id).pos, ui.stroke, ui.waveMode, ui.per)].map((c) => [c.id, delayAt(c)]));
    live = { ...(live?.pts === ui.stroke ? live : { t0: performance.now(), done: new Set(), was: 0 }), pts: ui.stroke, n: ui.stroke.length, times };
    timeline(times);
  }
  return live;
}
/** → null, or { at, times, live }: the second the light has reached */
function runOrder(now) {
  const show = brushed() ?? ui.play;
  if (!show) return null;
  const times = live?.times ?? new Map(plan().charges.map((c) => [c.id, delayAt(c)])), last = Math.max(0, ...times.values());
  let t = ((now - show.t0) / 1000 - 0.05) * (show.rate ?? 1);
  if (live) { t = Math.max(0, t) % (last + 0.5); if (t < show.was) show.done.clear(); show.was = t; }
  const head = $('#timeline em'), max = Number($('#timeline')?.dataset.max), over = !live && (t > last + 0.6 || ui.step !== 'charges' || ui.phase !== 'idle');
  if (head) { head.hidden = over; head.style.left = `${Math.max(0, Math.min(1, t / max)) * 100}%`; }
  if (over) { ui.play = null; return null; }
  let hit = 0;
  for (const d of new Set(times.values())) {
    if (t < d || show.done.has(d)) continue;
    show.done.add(d); hit++;
    if (!reduced) $(`#timeline i[data-d="${d}"]`)?.animate([{ transform: 'scale(1)' }, { transform: 'scale(2,1.5)', offset: 0.25 }, { transform: 'scale(1)' }], { duration: 260 });
  }
  if (hit) sounds.work('tick', { pitch: note(show.done.size - 1), gain: live ? 0.35 : show.quiet ? 0.6 : 1.1 });
  return { at: t, times, live: !!live };
}

// ---------------- the mentor: one hint, and a finger at the place
const bandOf = (u) => BAND.findIndex(([t]) => u * 100 <= t);
const BAND_NAME = ['teal', 'yellow', 'orange', 'red'];
function hottestBand(f) {
  const use = liveUse().use;
  const cols = building.members.filter((o) => (HAS_COLS ? o.kind === 'column' : o.kind === 'wall' || o.kind === 'core') && o.storey === f);
  if (!cols.length) return [];
  const top = Math.max(...cols.map((c) => bandOf(use[c.id])));
  return cols.filter((c) => bandOf(use[c.id]) === top);
}
function hottest() {
  const use = liveUse().use;
  return hottestBand(planFloor()).sort((a, b) => use[b.id] - use[a.id])[0]?.id;
}
function isHottest(id) {
  const m = member.get(id);
  if (!m || !(HAS_COLS ? m.kind === 'column' : m.kind === 'wall' || m.kind === 'core')) return false;
  return hottestBand(m.storey).some((c) => c.id === id);
}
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
  if (SCHOOL || !saved.trained || (teaching() && tutor < 2) || ui.phase !== 'idle') return null;
  const key = ui.step === 'charges' ? (ui.mode === 'place' && ui.type === 'push' ? 'push' : null) : ui.step === 'prepare' && (FRONT || RING) ? null : ui.step;
  if (telling !== key) { telling = FIRST[key] && !saved.told(key) ? key : null; if (telling) saved.tell(key); }
  return telling && FIRST[telling];
}
/** the first job after the training: only where to press */
function trainedHint() {
  const step = ui.step, text = firstTime(), spots = state.job.spots, n = queue().length, spot = spots.find((id) => !full(id)); // these are enough, from about the middle
  if (step === 'inspect') return ui.result.goal ? null : { text: 'Read why it fell. Then change one thing.', at: at('[data-act="change"]') };
  if (step === 'charges' && ui.mode === 'brush') return { text: `${isTouch() ? 'Tap' : 'Click'} the charge that fires first, then the next.` };
  if (n < spots.length && step !== 'charges') return { text: text ?? 'Your turn. Start with the charges.', at: at('[data-act="step charges"]') };
  if (n < spots.length) return { text: spot[0] === 'C' ? 'Place a charge: this column in the middle.' : 'Now this wall at the stairs. It carries the most.', at: () => (ui.floor === 0 ? above(spot) : at('#floors button[data-act="floor 0"]')()) };
  return { text: text ?? `They fire 1 to ${n}. Fire it, or change the order.`, at: at('[data-act="clear"]', '[data-act="firenow"]', '[data-act="step fire"]') };
}
function hint() {
  if (SCHOOL) return { text: '', at: () => school.pointer() };
  if (ui.betting) return null;
  if (ui.message && performance.now() < toast) return { text: ui.message };
  if (ui.phase === 'count' || ui.phase === 'playing' || ui.phase === 'rewind') return null;
  if (ui.carryTip && ui.carryTip.jobKey === state.key && ui.phase === 'idle' && ui.step !== 'inspect' && ui.step !== 'job') {
    if ((HOUSES || FRONT || RING) && ui.carryTip.tip && ((FRONT ? theatreDone(building, ui.carryTip.tip, plan()) : RING ? drumDone(building, ui.carryTip.tip, plan()) : undefined) ?? tipDone(building, ui.carryTip.tip, plan(), protect()))) return null; // done as she said
    return { text: ui.carryTip.text, at: ui.step === 'prepare' && ui.preview ? at('[data-act^="bycharge"]', '[data-act="doit"]') : null };
  }
  if (!teaching()) { const text = firstTime(); return text ? { text } : null; }
  if (ui.phase === 'plunger') return { text: isTouch() ? 'Drag the plunger all the way down.' : 'Hold the plunger down.', at: null };
  const step = ui.step, say_ = hints();
  if (tutor === 2) return trainedHint();
  const looking = step === 'job' || step === 'look'; // the hints about looking belong to these steps only
  if (tutor === 0) {
    if (step === 'inspect') return ui.result.demo ? { text: say_.street, at: at('[data-act="rewind"]') } : { text: 'Read why. Then change one thing.', at: at('[data-act="change"]') };
    if (step === 'fire') return { text: 'Sound the siren.', at: at('[data-act="clear"]') };
    return { text: say_.try, at: step === 'job' ? at('[data-act="try"]') : at('[data-act="step job"]') };
  }
  if (tutor === 1) {
    if (step === 'inspect') return ui.result.learned ? { text: ui.result.stars >= 3 ? say_.clean : say_.learned, at: at('[data-act="own"]') } : { text: 'Not yet. Read why, then change one thing.', at: at('[data-act="change"]') };
    if (plan().stroke) {
      if (step === 'job') return null;
      if (step === 'fire') return { text: 'Sound the siren. Then the plunger again.', at: at('[data-act="clear"]') };
      if (!protect().street) return { text: 'Close the street first.', at: at('[data-act="toggle street"]', '[data-act="step protect"]') };
      return { text: 'That is your order. Fire it.', at: at('[data-act="step fire"]') };
    }
    if (looking && !ui.sawFloors) return { text: say_.floors, at: at('#floors button[data-act="floor 0"]', '#floors .tower') };
    if (looking && !ui.sawXray) return { text: say_.loads, at: at('[data-act="xray"]', '[data-act="step look"]') };
    if (looking && !ui.sawColumn) {
      const col = hottest();
      const topName = col ? BAND_NAME[bandOf(liveUse().use[col])] : 'hottest';
      const txt = ui.selected && step === 'look' ? `That one is calmer. Click ${topName === 'orange' ? 'an orange' : `a ${topName}`} column.` : say_.column;
      return { text: txt, at: step === 'look' && col ? () => { const p = toScreen(member.get(col).pos); return p ? [p[0], Math.max(100, p[1] - 8)] : null; } : at('[data-act="step look"]') };
    }
    if (step !== 'charges') return { text: say_.order, at: at('[data-act="step charges"]') };
    if (ui.mode !== 'brush') return { text: 'Next: where the blast starts.', at: at('[data-act="brush"]') };
    return { text: say_.stroke, at: () => { const r = planCanvas.getBoundingClientRect(), tr = $('#tray').getBoundingClientRect(); if (!r.width || r.bottom < tr.top + 10 || r.top > tr.bottom - 10) return null; return [r.left + r.width / 2, r.top + r.height / 2]; } };
  }
  if (step === 'inspect') return ui.result.goal ? null : { text: 'Read why it fell. Then change one thing.', at: at('[data-act="change"]') };
  if ((looking || step === 'prepare' || (step === 'charges' && !plan().charges.length)) && plan().prep.filter((p) => p.action === 'weaken').length < 2) {
    return { text: say_.weaken, at: at('[data-act="doit"]', '[data-act^="preview K1"]', '[data-act^="preview K2"]', '[data-act="step prepare"]') };
  }
  if (plan().charges.length < state.job.taught.ownCharges) return { text: `${say_.own.replace(/\.$/, '')} (${plan().charges.length} placed).`, at: step === 'charges' ? null : at('[data-act="step charges"]') };
  if (!plan().stroke) return { text: 'Next: where the blast starts. The middle is best.', at: at('[data-act="brush"]', '[data-act="step charges"]') };
  if (!protect().street) return { text: 'Close the street.', at: at('[data-act="toggle street"]', '[data-act="step protect"]') };
  return { text: 'Ready. Fire it.', at: at('[data-act="clear"]', '[data-act="step fire"]') };
}
const hintEl = $('#hint'), pointerEl = $('#pointer');
function showHint() {
  ui.sawFloors ||= ui.floor !== null; ui.sawXray ||= structure(); ui.sawColumn ||= !!(ui.selected && isHottest(ui.selected));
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
  rate += ((film ? ui.speed : ui.speed * (performance.now() < ui.slowUntil ? 0.3 : 1)) - rate) * (1 - Math.exp(-dt * 7));
  if (film) { filmT += dt * rate; ui.tick = tickAt(film, filmT); } else ui.tick = Math.min(end + 90, ui.tick + dt * 60 * rate);
  if (!ui.showLast) events(from, ui.tick);
  if (ui.phase === 'playing' || ui.showing) heard(from, dt, end);
  // in a film with cuts the time may leap: what lies between is caught up at once
  view[film?.movie && ui.tick - from > 12 ? 'cutTo' : 'setPose'](Math.min(end, ui.tick));
  if (ui.showing) { if (filmT >= film.seconds) endShow(); }
  else if (ui.step === 'inspect') { if (ui.tick >= end) { ui.tick = end; ui.playing = false; render(); } const t = $('#time'); if (t) t.value = Math.round(ui.tick); }
  else if (film ? filmT >= film.seconds : ui.tick >= end + 60) inspect();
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
/** the picture moves aside for what lies on the screen */
function aside(dt, deskH) {
  // the picture's middle sits in the free part of the screen
  const W = innerWidth, Hh = innerHeight;
  let dx = 0, dy = 0;
  if (filming()) { const k = making(); if (phone() && !sideways()) dy = (drawerHeight('mid') / 2 - 40) * k; else dx = (sideways() ? -Math.min(360, W * 0.44) / 2 : 215) * k; }
  else if (ui.betting || away) { dx = 0; dy = 0; }
  else if (SCHOOL && document.body.classList.contains('nodesk')) { dx = 0; dy = phone() && !sideways() ? -20 : 0; }
  else if (sideways()) dx = ui.phase === 'plunger' || ui.phase === 'count' ? 0 : -Math.min(360, W * 0.44) / 2;
  else if (phone()) dy = deskH / 2 - (ui.step === 'inspect' ? 40 : 12);
  else if (ui.step === 'inspect') dx = 215;
  else if (ui.phase === 'idle' && $('#tray').classList.contains('job')) dx = 130;
  else if (ui.phase === 'idle') { dx = 40; dy = ui.step === 'fire' ? Math.min(70, ($('#tray').offsetHeight || 0) / 2) : Math.min(150, ($('#tray').offsetHeight || 0) / 2); }
  view.offset ??= { x: 0, y: 0 };
  if (ui.betting) { view.offset.x = 0; view.offset.y = 0; }
  else if (filming()) { view.offset.x = dx; view.offset.y = dy; }
  else {
    view.offset.x += (dx - view.offset.x) * Math.min(1, dt * 5);
    view.offset.y += (dy - view.offset.y) * Math.min(1, dt * 5);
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
    if (left <= 0 && ui.run?.done && ui.reel?.run === ui.run && !view.preparing) { $('#count').hidden = true; ui.phase = 'plunger'; plunger.hidden = false; plunger.style.setProperty('--at', 0); sound.beep(true); render(); }
    else if (ui.run?.done && ui.reel?.run !== ui.run && (c.skipped || left < c.seconds - 0.5)) prepare();
  }
  if (ui.phase === 'plunger') {
    press(dt);
  }
  if (ui.phase === 'playing' && !plunger.hidden && (film ? filmT > 0.22 : ui.tick >= (ui.runDamage?.blastTick ?? 0) - 2)) putAway();
  if (ui.playing && ui.run) roll(dt);
  if (ui.phase === 'rewind') {
    ui.tick = Math.max(0, ui.tick - dt * 60 * 4);
    view.setPose(ui.tick);
    if (ui.tick <= 0) {
      if (ui.last && ui.last !== ui.run) disposeRun(ui.last);
      ui.last = ui.run; ui.lastDamage = ui.runDamage; ui.run = null; ui.runDamage = null; ui.result = null;
      tutor = 1; saveStory();
      protect().street = true;
      leaveFall();
      ui.step = 'look';
      visited().add('look');
      render();
    }
  }
  if (ui.step === 'inspect' && ui.run && !ui.showing) {
    const cur = activeRun();
    const lit = !ui.showLast && ui.cause >= 0 ? new Set(ui.result.causes[ui.cause].members) : null;
    ground.loads(ui.loads ? cur : null, Math.min(ui.tick, cur.ticks), lit);
    if (ui.last && ui.beside && !phone()) lastFrame.draw(ui.last, ui.tick, building.zones[state.job.goal]);
    ground.zone(building.zones[state.job.goal], 'landing zone');
    ground.bet(protect().bet, `your bet: ${ui.result.betPct} %`);
  }
  // the order: flashes, never the fall
  const order = runOrder(now), flash = order && new Set([...order.times].filter(([, d]) => order.at >= d && order.at < d + 0.25).map(([id]) => id));
  award.frame(now);
  syncMarks();
  rigs.pulse(order ? order.at : filming() && ui.tick < ui.run.fireTick + 30 ? (ui.tick - ui.run.fireTick) / 60 : null, order?.live ? order.times : undefined); // the light runs to the first charge
  const secs = now / 1000;
  school?.frame(now);
  hand.frame(secs, dt, asleep || away);
  crews.forEach((c, k) => c.update(dt, secs, onSite() && k === (ui.house ?? 0) ? ui.floor : null, hand.aim, plan().prep.length));
  marks?.(ui.phase === 'idle' && !ui.betting ? pushes(building, plan()) : null, ui.floor === null);
  fitted();
  rigs.update(secs);
  works.update(dt);
  if (planCanvas.isConnected) {
    const s = plan(), f = planFloor(), names = labels();
    const charges = new Map();
    for (const c of s.charges) charges.set(c.id, { delay: (order?.live ? order.times.get(c.id) : null) ?? delayAt(c), type: c.type, n: (charges.get(c.id)?.n ?? 0) + 1, no: names?.get(c.id) });
    const live = ui.preview ? preview() : liveUse();
    planView.draw({
      floor: f, charges, flash, stroke: ui.stroke ?? (ui.step === 'charges' && ui.mode === 'brush' ? strokeHere()?.pts : null), box: ui.box, selected: ui.selected,
      removed: new Set(s.prep.filter((p) => p.action === 'remove').map((p) => p.id)), weakened: new Set(s.prep.filter((p) => p.action === 'weaken').map((p) => p.id)),
      wrapped: new Set(), use: structure() || ui.step === 'prepare' ? live.use : null,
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

addEventListener('resize', () => { if (!dead) { lastTray = ''; if (ui.betting) camera('bet', 0.01); render(); } });
const ready = view.ready.then(() => {
  view.pause(asleep); like.dispose();
  if (dead) return;
  rigs = createRigs(view);
  // a street has a crew in every house: they never walk over the gap
  crews = (HOUSES ? view.building.houses.map((h) => Object.create(view, { building: { value: h } })) : [view]).map((v) => createCrew(v, rigs, { sounds, gone: (id) => prepOf(id) === 'remove' }));
  if (HOUSES) marks = createPushMarks(view, building);
  if (FRONT) fittings = createFittings(view, building);
  works = createWorks(view, building);
  hand = createHand({ view, building, canvas, planView, planCanvas, rigs, sounds, signal, game: inHand });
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
/** on a phone: every column of the open floor is in the picture, to be tapped, and sideways none lies under the card */
function allColumns() {
  if (!phone()) return;
  const top = sideways() ? 11 : 3;
  fitPoints([-1, 1].flatMap((s) => [xs[0], xs.at(-1)].flatMap((x) => [[x + Math.sign(x) * 1.5, 0, s * (zs.at(-1) + 0.6)], [x + Math.sign(x) * 1.5, s < 0 ? top : 3, s * (zs.at(-1) + 0.6)]])), 0.3, 0.9, [1.12, 0.7], [0, 1, 0], 0.9);
}
/** both falls of the training are seen from here: the house, the zone and the huts */
function yard(seconds) {
  const points = [], wide = innerWidth > innerHeight, x = wide ? 17 : 13.5;
  for (const s of [-1, 1]) { points.push([s * x, 0, 7.5], [s * x, 0, -5], [s * x, 5, 0], [s * 9, TALL + 1, 5], [s * 9, TALL + 1, -5]); }
  fitPoints(points, wide ? 0.3 : 0.5, wide ? 0.42 : 0.62, wide ? [0.94, 0.62] : [1.12, 0.6], [0, 4, 0], seconds);
}
if (SCHOOL) for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) canvas.addEventListener(type, (e) => school?.hand(e), { signal, passive: true });
const api = {
  level, ready, get school() { return school; }, ui, state, view, toScreen, planView, floorsWidget, get hand() { return hand; }, get rigs() { return rigs; }, get crew() { return crews[ui.house ?? 0]; }, get tutor() { return tutor; },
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
    if (from) { view.setCamera(from.position, from.target); view.offset = { x: 0, y: 0 }; away = true; setTimeout(() => { if (asleep || !away) return; away = false; if (ui.step === 'job') camera('home', reduced ? 0.01 : 1.3); }, reduced ? 0 : 420); } // it stands still while the city fades
    else camera('home', 0.01);
    render();
    school?.show();
    requestAnimationFrame(frame);
  },
  /** towards the place where the city takes over */
  leave(to, seconds) { away = true; view.setCut(null); view.jump(to, Math.max(0.01, seconds)); },
  sleep() { asleep = true; view.watch(false); stage.now?.town(0, 0.5); dark.style.opacity = 0; works?.clear(); sound.update(10); view.pause(true); },
  dispose() {
    asleep = dead = true;
    school?.dispose();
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
const load = (id) => { if (game?.level.id !== id) { forget(); game = createGame(id); } return game; };
const enter = (id, job, from) => { document.body.classList.remove('menu'); load(id).show(job, from); };
const menu = createMenu({
  levels: LEVELS, training: TRAINING, state, sounds, setSound,
  host: {
    load, enter,
    has: (id) => game?.level.id === id,
    leave: (to, seconds) => game.leave(to, seconds),
    sleep: () => { game.sleep(); if (game.level === TRAINING) forget(); }, // the next training is a new one
    graphics: forget, // the next job is built with the new choice
    wiped() { forget(); story = null; try { storage.removeItem('dropit-pro-story'); } catch { /* no storage */ } },
    step: () => savedStep(storage),
    roomy: () => !matchMedia('(pointer: coarse)').matches,
  },
});
if (direct_) load(TRAINING.id).ready.then(() => { $('#loading').remove(); enter(TRAINING.id, 'fold'); });
else if (params.get('level') || params.get('open') === '1') load(state.level.id).ready.then(() => { $('#loading').remove(); enter(state.level.id, state.job.id); });
else { $('#loading').remove(); menu.start(); }
window.menu = menu; // for the browser test

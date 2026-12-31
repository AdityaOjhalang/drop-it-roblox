// The best moment of a fall: the toy at its work or the house coming down in fire, a camera that sees it, a short slow replay and one honest word for it.
// It only reads what the simulation and the report say; the picture to keep is made in picture.js.
import { calm } from '../film/motion.js';
import { stamp } from './picture.js';
import { TOYS } from '../game/chaos.js';

const { abs, atan, cos, exp, hypot, max, min, PI, sin } = Math;
const BEFORE = 80, ROLL = 2.5, HOLD = 1.1; // ticks before the moment; seconds of slow motion; seconds the last picture stands
const HURT = 0.1; // from here on a neighbour is really hit (game/report.js)

const spot = (r, tick) => [0, 1, 2].map((i) => r.track[tick * 3 + i]);
const second = (r, tick) => (tick - r.start) / 60; // of a big toy (sim/toys.js)
/** the toys that really did something: no meteor that fell beside the house, no foot that only met the ground */
export const struck = (run) => (run.rocks ?? []).filter((r) => r.hit && (r.kind === 'meteor' ? spot(r, r.hit - 1)[1] > 2 : r.kind === 'foot' ? r.hit < r.start + Math.round(r.land * 60) || under(run, r) : true));
/** a piece of the house lies under the sole as it lands */
function under(run, r) {
  const p = run.pose(r.hit), [x, , z] = spot(r, r.hit), [w, d] = r.along ? [r.wide / 2, r.length / 2] : [r.length / 2, r.wide / 2];
  for (let i = 0; i < p.length; i += 7) if (p[i + 1] > -20 && abs(p[i] - x) < w && abs(p[i + 2] - z) < d) return true;
  return false;
}
const SHOW = { foot: 1, ufo: 1, meteor: 1, tornado: 0.9, wrecker: 0.8, ball: 0.7, cat: 1, duck: 1 }; // what one would rather see

/** @returns {{ tick: number, kind: string, toy?: object, with?: object[], at?: number[], from?: number[] }} the tick to see, and what is there. kind: a toy, 'blast', 'hit' (a neighbour) or 'fall' */
export function best(building, run, hits = []) {
  const bodies = building.bodies, all = bodies.reduce((s, b) => s + b.mass, 0), start = (run.fireTick ?? 0) + 6, last = run.ticks - 6, known = new Map();
  const fall = (t) => { // how fast the weight comes down, in m/s
    if (t < 6 || t > last) return 0;
    if (!known.has(t)) { const a = run.pose(t - 6), b = run.pose(t + 6); known.set(t, bodies.reduce((s, o, i) => s + (b[i * 7 + 1] < -20 ? 0 : o.mass * max(0, a[i * 7 + 1] - b[i * 7 + 1]) * 5), 0) / all); }
    return known.get(t);
  };
  const toys = struck(run);
  const first = run.pose(0), H = building.grid.levels.at(-1);
  const home = (t) => { const p = run.pose(t); return exp(-bodies.reduce((s, o, i) => s + o.mass * hypot(p[i * 7] - first[i * 7], p[i * 7 + 1] - first[i * 7 + 1], p[i * 7 + 2] - first[i * 7 + 2]), 0) / all / (H * (toys.length ? 0.6 : 0.4))); }; // 1: all of it is where it was; one still knows the house
  if (toys.length) {
    const standing = (t) => { const p = run.pose(max(0, min(run.ticks, t))); return bodies.reduce((s, o, i) => s + (p[i * 7 + 1] > first[i * 7 + 1] * 0.6 ? o.mass : 0), 0) / all; };
    const front = building.grid.z.at(-1);
    let top = null;
    for (const r of toys) {
      let tick = { meteor: r.hit + 14, foot: r.hit + (H > 100 && spot(r, r.hit)[1] > H - 4 ? -18 : 7), ufo: r.start + 216, tornado: r.start + 200, cat: r.start + 186, duck: r.lands && r.start + Math.round((r.lands[0] + 0.2) * 60) }[r.kind]; // a tower has machines on its roof: the foot meets them first; the cat in the middle of the swipe (3.1 s); the duck just after its first landing
      if (!tick) { // a ball: it is still at the house, and the house gives way
        let most = -1;
        for (let t = r.hit + 8; t < min(last, r.hit + 460); t += 4) { const p = spot(r, t), k = (1.05 - exp(-fall(t) / max(5, H / 16))) * (r.kind === 'ball' ? 1 + 0.4 * near(building, p) : p[2] < front - 1 ? 0.7 : max(0, 1 - max(0, p[2] - front - r.radius) / 12)) * home(t); if (k > most) { most = k; tick = t; } }
      }
      tick = min(run.ticks, tick ?? r.hit);
      const others = toys.filter((o) => o !== r && tick > o.hit - 40 && !(o.gone && tick > o.gone) && !(o.end && second(o, tick) > o.end - 1) && near(building, spot(o, tick)) > 0.5 && spot(o, tick)[1] < H + 45);
      const worth = SHOW[r.kind] * (0.25 + standing(tick - 15)) + others.length * 0.4;
      if (!top || worth > top.worth) top = { worth, tick, kind: r.kind, toy: r, with: others, at: spot(r, r.kind === 'meteor' ? r.hit - 1 : tick) };
    }
    return top;
  }
  // bombs: it comes down while the fire still burns
  const fires = run.events.filter((e) => e.type === 'blast' && e.body >= 0), burns = (e, t) => (t < e.tick + 4 ? 0 : max(0, min(1, (46 - t + e.tick) / 22))) * (e.boost ? 1 : 0.4), mega = fires.some((e) => e.boost);
  let top = { tick: min(run.ticks, start), kind: 'blast' }, score = -1;
  for (let t = start; t < last; t += 3) {
    let fire = 0, from = null, hit = null;
    for (const e of fires) { const k = burns(e, t); if (k > fire) { fire = k; from = [e.x, e.z]; } }
    if (!run.moon && !mega) for (const h of hits) if (h.hit > HURT) { const k = (0.45 + 0.5 * min(1, h.hit)) * exp(-(((t - h.tick - 5) / 16) ** 2)); if (k > (hit?.k ?? 0.2)) hit = { k, at: h.pos }; }
    const f = (1 - exp(-fall(t) / (run.moon ? 1 : 3))) * home(t), bang = f * (1 + 1.4 * fire) + 0.15 * fire * home(t), side = hit ? f * 0.6 + hit.k : 0;
    if (max(bang, side) > score) { score = max(bang, side); top = side > bang ? { tick: t, kind: 'hit', at: hit.at } : { tick: t, kind: fire > 0.2 ? 'blast' : 'fall', from: fire > 0.2 && fires.length < 6 ? from : undefined }; }
  }
  return top;
}
/** 1: at the house, 0: far away */
const near = ({ grid: { x, z } }, p) => max(0, 1 - max(0, x[0] - p[0], p[0] - x.at(-1), z[0] - p[2], p[2] - z.at(-1)) / 30);

const ONE = { meteor: 'DIRECT HIT', wrecker: 'KNOCK KNOCK', ufo: 'TAKEAWAY', tornado: 'WINDY', foot: 'SQUISH', cat: 'BAD KITTY', duck: 'QUACK' };
const TWO = { // for collectors: the kinds in the order of the alphabet
  'ball meteor': 'ROCK AND ROLL', 'ball wrecker': 'HAVING A BALL', 'ball ufo': 'BOWLING ALIEN', 'ball tornado': 'SPIN BOWLING', 'ball foot': 'FOOTBALL', 'ball cat': 'PLAYTIME', 'ball duck': 'BATH TIME',
  'meteor wrecker': 'HEAVY METAL', 'meteor ufo': 'SPACE JUNK', 'meteor tornado': 'BAD WEATHER', 'foot meteor': 'ROCK BOTTOM', 'ufo wrecker': 'TOW AWAY ZONE',
  'tornado wrecker': 'MOOD SWINGS', 'foot wrecker': 'SWING DANCE', 'tornado ufo': 'GOING UP', 'foot ufo': 'UPS AND DOWNS', 'foot tornado': 'TOENADO',
  'cat foot': 'PAWS AND TOES', 'cat meteor': 'CATASTROPHE', 'cat tornado': 'HAIRBALL', 'cat ufo': 'CATNAPPED', 'cat wrecker': 'BALL OF YARN', 'cat duck': 'WRONG BIRD',
  'duck foot': 'DUCK FOOT', 'duck meteor': 'DUCK AND COVER', 'duck tornado': 'BIRD STRIKE', 'duck ufo': 'LUCKY DUCK', 'duck wrecker': 'SITTING DUCK',
};
/** the word for these toys, or nothing */
export const named = (kinds) => (kinds.length > 7 ? 'WHOLE TOY BOX' : kinds.length > 3 ? 'OVERKILL' : kinds.length > 2 ? "THREE'S A CROWD" : TWO[[...kinds].sort().join(' ')] ?? ONE[kinds[0]]);
const toyName = (k) => TOYS.find(([id]) => id === k)?.[1] ?? k;
/** all 49 words, in order, with how to get each. From ONE and TWO, plus the fixed ones of word() */
export const STAMPS = [
  ...Object.entries(ONE).map(([k, word]) => ({ word, hint: `${toyName(k)} alone` })),
  ...Object.entries(TWO).map(([k, word]) => ({ word, hint: k.split(' ').map(toyName).join(' + ') })),
  { word: 'OVERKILL', hint: 'Four to seven toys' },
  { word: 'WHOLE TOY BOX', hint: 'All the toys' },
  { word: "THREE'S A CROWD", hint: 'Three toys' },
  { word: 'OOPS', hint: 'Break the house next door' },
  { word: 'STILL STANDING?', hint: 'Bring down less than 3%' },
  { word: 'STRIKE!', hint: 'Ball alone, over 90% down' },
  { word: 'NOT A STRIKE', hint: 'Ball alone, 90% or less down' },
  { word: 'BYE', hint: 'Moon gravity, no toys' },
  { word: 'TIMBER!', hint: 'Tip it over whole, no MEGA' },
  { word: 'FLATTENED', hint: 'Over 90% down, under 35% high' },
  { word: 'DOWN!', hint: 'Over 90% down, no toys' },
  { word: 'NEARLY!', hint: '60 to 90% down, no toys' },
  { word: 'HALF DONE', hint: 'Over 25% down, under 60%' },
  { word: 'A BIT OFF', hint: '3 to 25% down, no toys' },
];

/** one word, and it must be true. m: measure() of the report; o: what best() found */
export function word(m, run, o) {
  const hit = (m.neighbourHits ?? []).some((n) => n.hit > HURT), down = m.fallenPct, kinds = struck(run).map((r) => r.kind);
  if (down < 3) return hit ? 'OOPS' : 'STILL STANDING?';
  if (kinds.length === 1 && kinds[0] === 'ball') return down > 90 ? 'STRIKE!' : 'NOT A STRIKE';
  if (kinds.length) return named(kinds);
  if (run.moon) return 'BYE';
  if (hit && o.kind === 'hit') return 'OOPS';
  if (down > 90 && run.result?.how === 'laid' && !run.events.some((e) => e.boost)) return 'TIMBER!';
  if (down > 90 && m.heightLeftPct < 35) return 'FLATTENED';
  return down > 90 ? 'DOWN!' : down > 60 ? 'NEARLY!' : down > 25 ? 'HALF DONE' : 'A BIT OFF';
}

/** the box one wants to see at this tick: the toy and the house, round the hit, or the whole house as it is just now */
function focus(building, run, o, tick) {
  const pose = run.pose(tick), axes = [[], [], []];
  building.bodies.forEach((_, i) => { if (pose[i * 7 + 1] > -20) for (let k = 0; k < 3; k++) axes[k].push(pose[i * 7 + k]); });
  const [x, y, z] = axes.map((a) => a.sort((p, q) => p - q)), cut = (a, k) => a[Math.round((a.length - 1) * k)];
  const { x: gx, z: gz, levels } = building.grid, H = levels.at(-1), out = o.toy && o.kind !== 'ball' ? 3 : 10; // what flies further than this from its place does not count
  const house = { x0: max(cut(x, 0.04) - 2, gx[0] - out), x1: min(cut(x, 0.96) + 2, gx.at(-1) + out), y0: 0, y1: min(cut(y, 0.96) + 2, H + 5), z0: max(cut(z, 0.04) - 2, gz[0] - out), z1: min(cut(z, 0.96) + 2, gz.at(-1) + out) };
  if (!(house.x1 > house.x0 + 8)) Object.assign(house, { x0: gx[0], x1: gx.at(-1) });
  if (!(house.z1 > house.z0 + 8)) Object.assign(house, { z0: gz[0], z1: gz.at(-1) });
  if (o.toy) {
    const box = { ...house };
    for (const r of [o.toy, ...o.with]) if (near(building, r === o.toy ? o.at : spot(r, tick)) > 0.5) {
      const [a, b, c] = r === o.toy ? o.at : spot(r, tick), long = r.along ? [r.wide / 2, r.length / 2] : [r.length / 2, r.wide / 2];
      const [w, d, low, high] = { foot: [...long, 0, r.length * 0.46], ufo: [r.radius, r.radius, 0, r.radius * 0.5], tornado: [r.radius * 0.9, r.radius * 0.5, b, min(r.high, H + 10)], meteor: [8, 4, 8, 8], cat: [r.radius + 1, r.radius + 1, r.radius, r.radius], duck: [r.radius + 1, r.radius + 1, r.radius, r.radius * 1.7] }[r.kind] ?? [r.radius + 1, r.radius + 1, r.radius, r.radius * 2];
      if (r === o.toy && (r.kind === 'foot' || r.kind === 'ufo')) box.y0 = max(0, (r.kind === 'foot' ? b - max(20, r.length * 0.65) : building.grid.levels[r.storey] - 5)); // of a tower only the top
      if (r === o.toy && r.kind === 'meteor') box.y0 = max(0, b - max(20, H * 0.25));
      grow(box, a - w, b - low, c - d); grow(box, a + w, b + high, c + d);
      if (r.kind === 'cat' && r.head) { const h = r.head(second(r, tick)); grow(box, h[0] - r.big, h[1] - r.big, h[2] - r.big); grow(box, h[0] + r.big, h[1] + r.big, h[2] + r.big); } // the paw and the head
    }
    return { house, box };
  }
  if (!o.at) return { house, box: house };
  // the hit, and beside it the house it came from
  const r = max(9, min(26, H * 0.3)), m = middle(house), [a, b, c] = o.at.map((v, k) => v + max(-r * 0.7, min(r * 0.7, (m[k] - v) * 0.5)));
  return { house, box: { x0: a - r, x1: a + r, y0: max(0, b - r), y1: b + r * 0.8, z0: c - r, z1: c + r } };
}
const grow = (b, x, y, z) => Object.assign(b, { x0: min(b.x0, x), x1: max(b.x1, x), y0: max(0, min(b.y0, y)), y1: max(b.y1, y), z0: min(b.z0, z), z1: max(b.z1, z) });
const middle = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
const corners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.x1 : b.x0, i & 2 ? b.y1 : b.y0, i & 4 ? b.z1 : b.z0]);
const TOP = 0.86; // of half a picture: over it is the title. Below, the stamp needs its place
/** where to look from there and with which lens, so that the whole box is in the picture between the title and the stamp. low: how far down it may reach */
function frame(pos, box, aspect, low, turns = 2) {
  const c = corners(box), m = middle(box), l = hypot(...m.map((v, k) => v - pos[k]));
  let f = m.map((v, k) => (v - pos[k]) / l), half = 1;
  for (let n = 0; n <= turns; n++) {
    const h = hypot(f[0], f[2]) || 1e-6, r = [-f[2] / h, 0, f[0] / h], u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]];
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of c) {
      const a = p[0] - pos[0], b = p[1] - pos[1], d = p[2] - pos[2], z = max(2, a * f[0] + b * f[1] + d * f[2]), x = (a * r[0] + d * r[2]) / z, y = (a * u[0] + b * u[1] + d * u[2]) / z;
      x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y);
    }
    half = max((x1 - x0) / 2 / aspect / 0.94, (y1 - y0) / (TOP + low));
    if (n === turns) break;
    const dx = (x0 + x1) / 2, dy = (y0 + y1) / 2 - half * (TOP - low) / 2;
    f = f.map((v, k) => v + r[k] * dx + u[k] * dy); const s = hypot(...f); f = f.map((v) => v / s);
  }
  return { at: pos.map((v, k) => v + f[k] * l), fov: atan(half) * 360 / PI };
}

const HIGH = { foot: 0.7, ufo: 0.35, tornado: 0.25, meteor: 0.2, cat: 0.5, duck: 0.5 }; // how high in the box the camera likes to be
/** A camera close by that really sees it: ground is the table of film/ground.js. @returns (k 0..1) => { pos, at, fov } */
export function shotOf(building, run, o, ground, aspect) {
  const { box, house } = focus(building, run, o, o.tick), at = middle(box), size = max(hypot(box.x1 - box.x0, box.z1 - box.z0) / 2, (box.y1 - box.y0) * 0.6), low = o.toy ? 0.42 : 0.5, tall = box.y1 - box.y0;
  const high = (x, z) => { const i = Math.floor(x - ground.x0), j = Math.floor(z - ground.z0); return i < 0 || j < 0 || i >= ground.w || j >= ground.h ? 99 : ground.data[j * ground.w + i] * ground.unit; };
  const roomy = ([x, y, z]) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (high(x + a, z + b) > y - 0.8) return false; return true; };
  const poses = [o.tick - BEFORE, o.tick - 40, o.tick].map((t) => run.pose(max(0, t)));
  const safe = (p) => poses.every((pose) => building.bodies.every((b, i) => hypot(pose[i * 7] - p[0], pose[i * 7 + 1] - p[1], pose[i * 7 + 2] - p[2]) > hypot(...b.size) / 2 + 4));
  /** nothing of the town in between; for a hit and a ball not the house itself either */
  const sees = (a, b, own) => {
    const l = hypot(...b.map((v, k) => v - a[k])), n = Math.ceil(l);
    for (let i = 2; i < n - 4; i++) { const [x, y, z] = a.map((v, k) => v + (b[k] - v) * i / n); if (high(x, z) > y || (own && x > house.x0 && x < house.x1 && z > house.z0 && z < house.z1 && y < house.y1)) return false; }
    return true;
  };
  const looks = [at, ...[box.x0, at[0], box.x1].map((x) => [x, box.y0 + 1, box.z1]), ...corners(box).map((p) => p.map((v, k) => at[k] + (v - at[k]) * 0.7))], behind = !!o.at;
  // a charge at a wall is seen from that side, one in the middle from the front
  const { x: gx, z: gz } = building.grid, [sx, sz] = o.from ? [o.from[0] / gx.at(-1), o.from[1] / gz.at(-1)] : [0, 0], face = abs(sx) > 0.8 && abs(sx) > abs(sz) ? sx * PI / 2 : sz < -0.6 ? PI : 0;
  const levels = o.kind in HIGH ? [2, 6, ...[0.15, 0.35, 0.6, 0.85].map((k) => box.y0 + tall * k)] : [2, 3.5, 6, 10, 16, 26], want = box.y0 + tall * (HIGH[o.kind] ?? 0);
  const fenced = (p) => { const l = hypot(at[0] - p[0], at[2] - p[2]); for (let d = 2; d < 14; d++) if (high(p[0] + (at[0] - p[0]) * d / l, p[2] + (at[2] - p[2]) * d / l) > p[1] - 0.12 * d - 0.3) return true; return false; };
  let pick = null;
  for (let a = 0; a < 32; a++) for (const far of [1.25, 1.6, 2.1, 2.8, 3.6]) for (const y of levels) {
    const w = a / 32 * 2 * PI;
    if (o.toy && cos(w) < 0.2) continue; // the face of the house is at the front
    const pos = [at[0] + sin(w) * size * far, y, at[2] + cos(w) * size * far], { fov } = frame(pos, box, aspect, low, 1);
    if (fov > 78 || !roomy(pos) || !safe(pos)) continue;
    const worth = looks.filter((p) => sees(pos, p, behind && !o.toy)).length / looks.length * 7 + (sees(pos, o.at ?? at, behind) ? 2 : 0) + cos(w - 0.6) * (o.kind === 'meteor' ? 0.4 : 1.1) + (o.from ? cos(w - face) * 1.6 : 0) - (o.kind in HIGH ? abs(y - want) / tall * 3 : y / max(6, box.y1 * 0.25)) - (high(pos[0], pos[2]) > 2 ? 2.5 : 0) - (fenced(pos) ? 1.5 : 0) - far * 0.35 - max(0, fov - 62) / 20; // the sun stands at the front right
    if (!pick || worth > pick.worth) pick = { worth, pos };
  }
  const pos = pick?.pos ?? [at[0] + size * 1.5, max(20, size, box.y0 + tall / 2), at[2] + size * 3], end = frame(pos, box, aspect, low, 5), was = o.toy ? end : frame(pos, focus(building, run, o, max(0, o.tick - BEFORE * 0.6)).box, aspect, low, 5);
  const fov = max(20, min(84, end.fov)), wide = min(84, max(was.fov, fov * 1.12));
  return (k) => { const e = k * k * (3 - 2 * k); return { pos, at: was.at.map((v, i) => v + (end.at[i] - v) * e), fov: wide + (fov - wide) * e }; };
}

/** the replay before the damage sheet. host: { view, sounds, stage(), alive() } */
export function createReplay({ view, sounds, stage, alive }) {
  /** o: { run, siteDamage, tick, shot, word }; done: called once, at its end or at any press */
  return function play(o, done) {
    if (calm) return false;
    const from = max(0, o.tick - BEFORE), cover = document.createElement('div'), clock = [from], off = new AbortController();
    // quicker at first, then slower and slower into the moment
    for (let i = 1, n = ROLL * 60; i <= n; i++) clock.push(from + (o.tick - from) * (1 - (1 - i / n) ** 1.5));
    cover.id = 'replay'; cover.style.cssText = 'position:fixed;inset:0;z-index:7;cursor:pointer;touch-action:none;overflow:hidden';
    cover.innerHTML = '<b class="paper" style="position:absolute;left:50%;top:14px;translate:-50% 0;padding:8px 16px;font:var(--t-button);white-space:nowrap">Best moment</b>';
    document.body.append(cover);
    let t = 0, last = 0, mark = null, over = false;
    const k = () => min(1, t / ROLL);
    const end = () => { if (over) return; over = true; off.abort(); cover.remove(); stage()?.slow(0); if (alive()) done(); };
    cover.addEventListener('click', end);
    window.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); if (['Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); if (!e.repeat) end(); } }, { capture: true, signal: off.signal });
    view.setRun(o.run); view.setSiteDamage?.(o.siteDamage);
    view.jump({ film: { at: () => o.shot(k()) } }, 0);
    view.cutTo(from);
    stage()?.slow(0.6);
    requestAnimationFrame(function step(now) {
      if (over) return;
      if (!alive()) { end(); return; }
      t += last ? min(0.05, (now - last) / 1000) : 0; last = now;
      const x = k() * (clock.length - 1), i = Math.floor(x);
      view.setPose(clock[i] + ((clock[i + 1] ?? clock[i]) - clock[i]) * (x - i));
      if (t >= ROLL && !mark) {
        mark = stamp(o.word, min(innerWidth * 0.86, innerHeight * 1.1, 760));
        mark.style.cssText += ';position:absolute;left:50%;top:76%;translate:-50% -50%';
        cover.append(mark);
        mark.animate([{ scale: 2.4, opacity: 0 }, { scale: 0.94, opacity: 1, offset: 0.7 }, { scale: 1 }], { duration: 190, easing: 'ease-in' });
        sounds.play('stamp'); navigator.vibrate?.(30);
      }
      if (t > ROLL + HOLD) { // a press that comes a moment too late must not hit the sheet
        const late = document.createElement('div'); late.style.cssText = 'position:fixed;inset:0;z-index:7'; document.body.append(late); setTimeout(() => late.remove(), 450);
        end();
      } else requestAnimationFrame(step);
    });
    return true;
  };
}

// The best moment of a fall: when most goes on, a low camera close by, a short slow replay and one honest word for it.
// It only reads what the simulation and the report say; the picture to keep is made in picture.js.
import { calm } from '../film/motion.js';
import { stamp } from './picture.js';

const { abs, atan, cos, exp, hypot, max, min, PI, sin, tan } = Math;
const BEFORE = 80, ROLL = 2.5, HOLD = 1.1; // ticks before the moment; seconds of slow motion; seconds the last picture stands
const HURT = 0.1; // from here on a neighbour is really hit (game/report.js)

/** @returns {{ tick: number, kind: 'fall'|'hit'|'meteor'|'ball'|'blast', at?: number[], from?: number[] }} the tick with the most going on, and where */
export function best(building, run, hits = []) {
  const bodies = building.bodies, all = bodies.reduce((s, b) => s + b.mass, 0), start = (run.fireTick ?? 0) + 6, events = [];
  for (const h of hits) if (h.hit > HURT) events.push({ kind: 'hit', tick: h.tick + 5, worth: 0.45 + 0.5 * min(1, h.hit), at: h.pos });
  for (const r of run.rocks ?? []) if (r.hit) events.push({ kind: r.kind, tick: r.hit + (r.kind === 'meteor' ? 7 : 12), worth: r.kind === 'meteor' ? 2.5 : 0.7, at: [0, 1, 2].map((i) => r.track[(r.hit - 1) * 3 + i]) });
  for (const e of run.events) if (e.type === 'blast' && e.body >= 0) events.push({ kind: 'blast', tick: e.tick + 6, worth: e.boost ? 1.1 : 0.2, from: [e.x, e.z] });
  const falls = []; // how much weight comes down how fast
  for (let t = start; t < run.ticks - 6; t += 3) {
    const a = run.pose(t - 6), b = run.pose(t + 6);
    falls.push([t, bodies.reduce((s, o, i) => s + (b[i * 7 + 1] < -20 ? 0 : o.mass * max(0, a[i * 7 + 1] - b[i * 7 + 1]) * 5), 0) / all]);
  }
  const most = max(0.01, ...falls.map((f) => f[1])), scale = min(1, most / 1.5) / most; // a few stones that drop are no fall
  let top = { tick: min(run.ticks, start), kind: 'blast' }, score = -1;
  for (const [t, fall] of falls) {
    let main = null;
    for (const e of events) { const k = e.worth * exp(-(((t - e.tick) / 16) ** 2)); if (k > (main?.k ?? fall * scale * 0.5)) main = { k, e }; }
    const sum = fall * scale + (main?.k ?? 0);
    if (sum > score) { score = sum; top = { tick: main && main.k > 0.4 * main.e.worth ? max(t, main.e.tick) : t, kind: main?.e.kind ?? 'fall', at: main?.e.at, from: main?.e.from }; }
  }
  return { ...top, tick: min(run.ticks, top.tick) };
}

/** one word, and it must be true. m: measure() of the report; o: what best() found */
export function word(m, run, o) {
  const hit = (m.neighbourHits ?? []).some((n) => n.hit > HURT), down = m.fallenPct;
  if (o.kind === 'meteor' && down >= 3 && o.at[1] > 2) return 'DIRECT HIT';
  if (hit) return 'OOPS';
  if (down < 3) return 'STILL STANDING?';
  if (down > 90 && run.rocks?.some((r) => r.kind === 'ball' && r.hit)) return 'STRIKE!';
  if (down > 90 && run.result?.how === 'laid') return 'TIMBER!';
  if (down > 90 && m.heightLeftPct < 35) return 'FLATTENED';
  return down > 90 ? 'DOWN!' : down > 60 ? 'NEARLY!' : down > 25 ? 'HALF DONE' : 'A BIT OFF';
}

/** the box one wants to see at this tick: round the hit, or the whole house as it is just now */
function focus(building, run, o, tick) {
  const pose = run.pose(tick), axes = [[], [], []];
  building.bodies.forEach((_, i) => { if (pose[i * 7 + 1] > -20) for (let k = 0; k < 3; k++) axes[k].push(pose[i * 7 + k]); });
  const [x, y, z] = axes.map((a) => a.sort((p, q) => p - q)), cut = (a, k) => a[Math.round((a.length - 1) * k)];
  const { x: gx, z: gz, levels } = building.grid, out = 10; // what flies further than this from its place does not count
  const house = { x0: max(cut(x, 0.04) - 2, gx[0] - out), x1: min(cut(x, 0.96) + 2, gx.at(-1) + out), y0: 0, y1: min(cut(y, 0.96) + 2, levels.at(-1) + 5), z0: max(cut(z, 0.04) - 2, gz[0] - out), z1: min(cut(z, 0.96) + 2, gz.at(-1) + out) };
  if (!(house.x1 > house.x0 + 8)) Object.assign(house, { x0: gx[0], x1: gx.at(-1) });
  if (!(house.z1 > house.z0 + 8)) Object.assign(house, { z0: gz[0], z1: gz.at(-1) });
  if (!o.at) return { house, box: house };
  // the hit, and beside it the house it came from
  const r = max(9, min(26, building.grid.levels.at(-1) * 0.3)), m = middle(house), [a, b, c] = o.at.map((v, k) => v + max(-r * 0.7, min(r * 0.7, (m[k] - v) * 0.5)));
  return { house, box: { x0: a - r, x1: a + r, y0: max(0, b - r), y1: b + r * 0.8, z0: c - r, z1: c + r } };
}
const middle = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
const corners = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.x1 : b.x0, i & 2 ? b.y1 : b.y0, i & 4 ? b.z1 : b.z0]);
/** the lens that takes the whole box in from there */
function lens(pos, at, box, aspect) {
  const d = at.map((v, k) => v - pos[k]), l = hypot(...d), f = d.map((v) => v / l), h = hypot(f[0], f[2]) || 1e-6, r = [-f[2] / h, 0, f[0] / h], u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]];
  let half = 0;
  for (const p of corners(box)) { const e = p.map((v, k) => v - pos[k]), dot = (q) => e[0] * q[0] + e[1] * q[1] + e[2] * q[2], z = max(2, dot(f)); half = max(half, abs(dot(u)) / z, abs(dot(r)) / z / aspect); }
  return atan(half) * 360 / PI;
}

/** A low camera close by that really sees it: ground is the table of film/ground.js. @returns (k 0..1) => { pos, at, fov } */
export function shotOf(building, run, o, ground, aspect) {
  const first = focus(building, run, o, max(0, o.tick - BEFORE * 0.6)), last = focus(building, run, o, o.tick), { box, house } = last, at = middle(box), size = max(hypot(box.x1 - box.x0, box.z1 - box.z0) / 2, (box.y1 - box.y0) * 0.6);
  const high = (x, z) => { const i = Math.floor(x - ground.x0), j = Math.floor(z - ground.z0); return i < 0 || j < 0 || i >= ground.w || j >= ground.h ? 99 : ground.data[j * ground.w + i] * ground.unit; };
  const roomy = ([x, y, z]) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (high(x + a, z + b) > y - 0.8) return false; return true; };
  const poses = [o.tick - BEFORE, o.tick - 40, o.tick].map((t) => run.pose(max(0, t)));
  const safe = (p) => poses.every((pose) => building.bodies.every((b, i) => hypot(pose[i * 7] - p[0], pose[i * 7 + 1] - p[1], pose[i * 7 + 2] - p[2]) > hypot(...b.size) / 2 + 4));
  /** nothing of the town in between; for a hit not the house itself either */
  const sees = (a, b) => {
    const l = hypot(...b.map((v, k) => v - a[k])), n = Math.ceil(l);
    for (let i = 2; i < n - 4; i++) { const [x, y, z] = a.map((v, k) => v + (b[k] - v) * i / n); if (high(x, z) > y || (o.at && x > house.x0 && x < house.x1 && z > house.z0 && z < house.z1 && y < house.y1)) return false; }
    return true;
  };
  const looks = [at, ...corners(box).map((p) => p.map((v, k) => at[k] + (v - at[k]) * 0.7))];
  // a charge at a wall is seen from that side, one in the middle from the front
  const { x: gx, z: gz } = building.grid, [sx, sz] = o.from ? [o.from[0] / gx.at(-1), o.from[1] / gz.at(-1)] : [0, 0], face = abs(sx) > 0.8 && abs(sx) > abs(sz) ? sx * PI / 2 : sz < -0.6 ? PI : 0;
  let pick = null;
  for (let a = 0; a < 32; a++) for (const far of [1.25, 1.6, 2.1, 2.8, 3.6]) for (const y of [2, 3.5, 6, 10, 16, 26]) {
    const w = a / 32 * 2 * PI, pos = [at[0] + sin(w) * size * far, y, at[2] + cos(w) * size * far], fov = lens(pos, at, box, aspect);
    if (fov > 84 || !roomy(pos) || !safe(pos)) continue;
    const worth = looks.filter((p) => sees(pos, p)).length / looks.length * 7 + (sees(pos, o.at ?? at) ? 2 : 0) + cos(w - 0.6) * (o.kind === 'meteor' ? 0.4 : 1.1) + (o.from ? cos(w - face) * 1.6 : 0) - y / max(6, box.y1 * 0.25) - far * 0.35 - max(0, fov - 62) / 20; // the sun stands at the front right
    if (!pick || worth > pick.worth) pick = { worth, pos, fov };
  }
  pick ??= { pos: [at[0] + size * 1.5, max(20, size), at[2] + size * 3], fov: 60 };
  const from = middle(first.box), wide = min(84, max(pick.fov, lens(pick.pos, from, first.box, aspect))), end = max(26, pick.fov * 0.94);
  return (k) => { const e = k * k * (3 - 2 * k); return { pos: pick.pos, at: from.map((v, i) => v + (at[i] - v) * e), fov: wide + (end - wide) * e }; };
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
        mark = stamp(o.word, min(innerWidth * 0.86, 760));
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

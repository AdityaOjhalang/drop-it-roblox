// How the hall of the theatre comes apart, for the eye only: painted boards rain down, the big lamp drops, the curtain sinks and billows, golden
// rails and rows of red seats tumble, and all of it comes to lie on the rubble. Each piece has a row of its own in the table of poses (bodies.js).
// Worked out once from the run; then every picture only depends on the tick, so slow motion, pause and going back show the same.
import * as THREE from 'three';
import { seeded } from './geo.js';

/** let: metres its floor sinks until it lets go (least, and up to so much more); most: its highest speed; spin: turns; thick: how high it lies over the rubble */
const KIND = {
  deck: { let: [0.04, 0.6], most: 22, spin: 2.4, thick: 0.4 },
  plaster: { let: [0.1, 0.9], most: 13, spin: 3.2, thick: 0.4 }, lamp: { let: [0.05, 0], most: 30, spin: 0.7, thick: 0.9 }, cloth: { let: [0.1, 0.25], most: 6.5, spin: 0, thick: 0.5 },
  rail: { let: [0.4, 1.4], most: 26, spin: 2.2, thick: 0.6 }, seats: { let: [0.7, 1.3], most: 26, spin: 1.6, thick: 0.45 }, post: { let: [0.15, 0.5], most: 28, spin: 1.8, thick: 0.35 }, arch: { let: [0.3, 1.2], most: 26, spin: 1.7, thick: 0.5 },
};
/** the lamps of the hall still burn when its roof opens: from outside, in daylight, its red and gold has to be stronger than for eyes inside */
const GLOW = { velvet: [0.35, 1.5], gilt: [0.3, 1], hallPaper: [0.12, 1], theatreSky: [0.12, 0.45] };

const { sin, cos, exp, min, max, hypot, PI } = Math, G = 9.8;

/** pieces: [{ kind, host, at, seam? }]. seam: a body beside the host; the piece lets go when that one falls and the host stands. start() gives it its rows */
export function createFalls(building, pieces) {
  const list = building.bodies, slabs = list.map((b, i) => i).filter((i) => list[i].kind === 'slab'), wide = slabs.filter((i) => list[i].size[0] > 20); // wide: the roof of the hall, drawn as boards and trusses
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), v = V(), w = V(), q = Q(), q1 = Q(), e = new THREE.Euler();
  let M = null, data = null, first = 0, N = 0, run = null, plan = null, last = 0;
  const write = (k, p, r, dust) => { const o = (first + k) * 16, at = pieces[k].at; data.set([p.x, p.y, p.z, 1, r.x, r.y, r.z, r.w, at[0], at[1], at[2], 1, 0, dust, 0, 0], o); };

  function make() {
    const r = seeded(1931), end = run.pose(run.ticks), out = [], fell = slabs.filter((i) => !wide.includes(i) && list[i].pos[1] - end[i * 7 + 1] > 1.2);
    const point = (t, i, at, to) => { const p = run.pose(t), o = i * 7, b = list[i].pos; return to.set(at[0] - b[0], at[1] - b[1], at[2] - b[2]).applyQuaternion(q.set(p[o + 3], p[o + 4], p[o + 5], p[o + 6])).add(w.set(p[o], p[o + 1], p[o + 2])); };
    last = 0;
    pieces.forEach(({ kind, host, at, seam }, k) => {
      const K = KIND[kind], cloth = kind === 'cloth', own = cloth ? seeded(Math.round(at[0] * 100) + 5000) : r, lets = K.let[0] + own(K.let[1]), b = list[host].pos;
      const dice = [r(), r(), r(), r(), r(), r(), r()];
      let t0 = 0;
      const gone = (i, t) => { const p = run.pose(t), o = i * 7; return list[i].pos[1] - p[o + 1] > lets || p[o + 3] ** 2 + p[o + 5] ** 2 > 0.004 + lets * 0.004; };
      if (seam !== undefined && gone(host, run.ticks)) { out.push(null); return; }
      for (; t0 <= run.ticks; t0 += 2) if (gone(seam ?? host, t0)) break;
      if (t0 > run.ticks) { out.push(null); return; }
      const from = point(t0, host, at, V()).clone(), vel = from.clone().sub(point(max(0, t0 - 2), host, at, V())).multiplyScalar(30), pose = run.pose(t0), o = host * 7;
      vel.y = min(vel.y, 0); vel.x += (dice[0] - 0.5) * 1.6; vel.z += (dice[1] - 0.5) * 1.6;
      // the piece of the house it comes to lie on: mostly the highest there
      const x = from.x + vel.x * 0.9, z = from.z + vel.z * 0.9, away = (i) => max(0, Math.abs(end[i * 7] - x) - list[i].size[0] / 2, Math.abs(end[i * 7 + 2] - z) - list[i].size[2] / 2);
      const can = fell.filter((i) => list[i].pos[1] < at[1] + 0.7 && away(i) < 1.5).sort((a, c) => end[c * 7 + 1] - end[a * 7 + 1]), on = can[dice[2] < 0.75 ? 0 : (dice[3] * can.length) | 0] ?? -1;
      const lies = q1.setFromEuler(e.set((kind === 'seats' ? (dice[4] < 0.4 ? 0.3 : -1.4) : cloth ? PI / 2 : 0) + (dice[5] - 0.5) * 0.9, dice[6] * 6.28, (dice[3] - 0.5) * 0.9, 'YXZ')).clone();
      const lift = K.thick * (0.7 + dice[4] * 0.6), rest = V().set(x, 0.05 + lift * 0.6, z), turn = lies.clone();
      if (on >= 0) { // its place on that piece, seen from the piece
        const c = on * 7, s = list[on].size, back = Q().set(end[c + 3], end[c + 4], end[c + 5], end[c + 6]).invert();
        rest.set(max(-s[0] * 0.45, min(s[0] * 0.45, x - end[c])), lift + 0.15, max(-s[2] * 0.45, min(s[2] * 0.45, z - end[c + 2]))).applyQuaternion(back);
        turn.premultiply(back);
      }
      const one = { t0, from, vel, q0: Q().set(pose[o + 3], pose[o + 4], pose[o + 5], pose[o + 6]), axis: V().set(dice[4] - 0.5, dice[5] - 0.5, dice[6] - 0.5).normalize(), spin: K.spin * (0.5 + dice[3]), k: G / K.most, most: K.most, cloth, on, rest, turn, wave: at[0] * 0.5, high: at[1] };
      // down to where it touches
      let t1 = t0 + 1;
      for (; t1 < run.ticks + 400; t1++) { air(one, t1, v); const c = on * 7, floor = on >= 0 ? run.pose(min(t1, run.ticks))[c + 1] + lift : 0.3; if (v.y <= max(0.2, on >= 0 && floor > from.y - 0.5 ? end[c + 1] + lift : floor)) break; }
      one.t1 = t1; last = max(last, t1 + 20);
      out.push(one);
    });
    return out;
  }
  /** where it is in the air: it falls ever faster, up to the speed the air allows */
  function air(o, t, to) {
    const s = (t - o.t0) / 60, g = (1 - exp(-o.k * s)) / o.k;
    to.set(o.from.x + o.vel.x * g, o.from.y - o.most * s + (o.vel.y + o.most) * g, o.from.z + o.vel.z * g);
    if (o.cloth) to.z += min(1.3, s * 1.4) * sin(s * 5 + o.high * 0.7 + o.wave);
    return to;
  }
  const spun = (o, t, to) => { const s = (t - o.t0) / 60; return o.cloth ? to.setFromEuler(e.set(min(1, s) * 0.8 * cos(s * 5 + o.high * 0.7 + o.wave), min(0.6, s * 0.4) * sin(s * 3 + o.wave), 0)) : to.setFromAxisAngle(o.axis, o.spin * s * min(1, s)).multiply(o.q0); };
  const p = V(), rot = Q(), c = V(), qc = Q();

  return {
    count: pieces.length,
    start(row, table, bodies, materials) { first = row; data = table; N = bodies; M = materials; this.setRun(null); },
    setRun(next) {
      run = next; plan = run?.done ? make() : null;
      for (const [name, glow] of Object.entries(GLOW)) M[name].emissiveIntensity = glow[+!!plan];
      pieces.forEach((o, k) => write(k, p.set(...o.at), rot.identity(), 0));
    },
    /** what comes down between two ticks, for the ear: { deck: how many, ... } */
    touched(from, to) { const out = {}; plan?.forEach((o, k) => { if (o && o.t1 > from && o.t1 <= to) out[pieces[k].kind] = (out[pieces[k].kind] ?? 0) + 1; }); return out; },
    /** true: something still moves */
    pose(tick) {
      if (!plan) return false;
      for (const i of wide) { data[i * 16 + 11] = 1; data[(i + N) * 16 + 11] = 0; }
      const swing = max(0, tick - run.fireTick) / 60;
      pieces.forEach(({ kind, host, at }, k) => {
        const o = plan[k];
        if (!o || tick < o.t0) { // it still hangs where it was
          const n = host * 16, b = list[host].pos;
          rot.set(data[n + 4], data[n + 5], data[n + 6], data[n + 7]); p.set(at[0] - b[0], at[1] - b[1], at[2] - b[2]).applyQuaternion(rot); p.x += data[n]; p.y += data[n + 1]; p.z += data[n + 2];
          if (kind === 'lamp' && at[1] > 13.5) { const a = min(0.09, swing * 0.05) * sin(swing * 3); rot.premultiply(q.setFromAxisAngle(v.set(1, 0, 0), a)); p.z -= 2.8 * sin(a); }
          write(k, p, rot, 0);
          return;
        }
        const t = min(tick, o.t1);
        air(o, t, p); spun(o, t, rot);
        if (tick > o.t1) { // it lies on a piece of the house and goes on with it
          const s = min(1, (tick - o.t1) / 16), ease = s * (2 - s);
          c.copy(o.rest); qc.copy(o.turn);
          if (o.on >= 0) { const n = (data[o.on * 16 + 11] > 0 ? o.on : o.on + N) * 16; q.set(data[n + 4], data[n + 5], data[n + 6], data[n + 7]); c.applyQuaternion(q); c.x += data[n]; c.y += data[n + 1]; c.z += data[n + 2]; qc.premultiply(q); }
          p.lerp(c, ease); rot.slerp(qc, ease);
        }
        write(k, p, rot, 0.32 * min(1, hypot(tick - o.t0) / 90));
      });
      return tick < last;
    },
  };
}

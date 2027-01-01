// A failed drop gets its own short end before the sheet: people run in, look at what happened, and one of them says it.
// They only walk where the ground is free, and stay until the player goes on.
import { createCrew } from './crew.js';

export const ENDING = 2.8; // seconds until the sheet
const LINES = { // what is said, one of them each time
  up: ['… so. When does it start?', 'Is it … thinking about it?', 'Well. The paint fell off.'],
  early: ['I didn’t press anything!', 'That was not me!'],
  hill: ['Nice. A new hill.', 'I ordered a hole, not a hill.'],
  walk: ['The yellow zone is over HERE!', 'So close. Well. Not close.'],
  fell: ['It was fine a second ago!', 'Nobody breathe … too late.'],
  more: ['That is it? It did not even notice.', 'I have seen cheese with more holes.'],
  golf: ['FORE!', 'It was the wind.'],
  front: ['That was the bit we wanted to keep!', 'My beautiful front!'],
};
const CRY = { bakery: ['My bread!', 'My cakes!'], 'music school': ['My piano!', 'That was my drum kit!'], 'office block': ['My meeting!'], 'boat house': ['My boat!'], 'tram depot': ['My tram!'], workshop: ['My workshop!'], 'corner shop': ['My shop!'] };
const HOUSE = ['My flowers!', 'I was in the bath!', 'My window!'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Which end a fall gets, or null for none. kind: what the sheet's drawing says (result.js miss) */
export const endingOf = (kind, r) => (kind === 'early' ? kind : r.neighbourHits?.some((n) => n.hit > 0.1) ? 'next' : ['next', 'wish', 'putt'].includes(kind) ? null : kind);

export function createEnding(view, rigs, { sounds, stage, toScreen, bakery }) {
  const workers = createCrew(view, rigs, { sounds, gone: () => false }), town = createCrew(view, rigs, { sounds, gone: () => false, town: bakery ? 'baker' : 'plain' });
  const bubble = document.querySelector('#say');
  let on = null, clock = 0;

  /** free places on the ground that one sees well, the best one first */
  function places({ building, pose, ground, box, near, tall }) {
    const lies = new Float32Array(ground.w * ground.h); // how high the house or its rubble reaches over every square metre
    building.bodies.forEach((b, i) => {
      const [x, y, z, a, , c] = pose.slice(i * 7, i * 7 + 6), flat = 1 - 2 * (a * a + c * c) > 0.97, r = Math.hypot(...b.size) / 2, [w, h, d] = flat ? b.size.map((v) => v / 2) : [r * 0.8, r * 0.8, r * 0.8];
      if (y < -20) return;
      for (let q = Math.max(0, Math.floor(z - d - ground.z0)); q <= Math.min(ground.h - 1, z + d - ground.z0); q++) for (let p = Math.max(0, Math.floor(x - w - ground.x0)); p <= Math.min(ground.w - 1, x + w - ground.x0); p++) lies[q * ground.w + p] = Math.max(lies[q * ground.w + p], y + h);
    });
    const high = (x, z) => { const i = Math.round(x - ground.x0), j = Math.round(z - ground.z0); return i < 0 || j < 0 || i >= ground.w || j >= ground.h ? 99 : Math.max(lies[j * ground.w + i], ground.data[j * ground.w + i] * ground.unit); };
    const open = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (high(x + a, z + b) > 0.4) return false; return true; };
    const eye = view.camera.position, out = [];
    const seen = (x, z) => { const n = Math.ceil(Math.hypot(x - eye.x, z - eye.z)); for (let k = 1; k < n - 1; k++) { const t = k / n; if (high(x + (eye.x - x) * t, z + (eye.z - z) * t) > 0.6 + (eye.y - 0.6) * t) return false; } return true; };
    for (let x = -70; x <= 70; x++) for (let z = -60; z <= 110; z++) {
      const foot = toScreen([x, 0, z]), head = foot && toScreen([x, 2, z]);
      if (!head || foot[0] < box.x0 || foot[0] > box.x1 || foot[1] > box.y1 || head[1] < box.y0) continue;
      const size = (foot[1] - head[1]) / tall, off = near ? Math.hypot(Math.max(near.x0 - x, x - near.x1, 0), Math.max(near.z0 - z, z - near.z1, 0)) / 12 : Math.abs(foot[0] - (box.x0 + box.x1) / 2) / (box.x1 - box.x0) * 2.5;
      if (size < 0.25) continue;
      out.push({ x, z, bad: Math.abs(Math.log(size)) + off, size });
    }
    out.sort((a, b) => a.bad - b.bad);
    const good = []; for (const p of out) { if (open(p.x, p.z) && seen(p.x, p.z)) good.push(p); if (good.length > 60) break; }
    return { good, open };
  }

  return {
    get on() { return !!on; }, get kind() { return on?.kind; },
    /** at: what they look at; near: the neighbour that was hit; box: the free part of the screen; tall: how many pixels a man should measure */
    start(kind, { at, zone, near, ...rest }) {
      const { good, open } = places({ ...rest, near });
      const apart = [];
      for (const p of good) if (apart.length < 2 && apart.every((q) => { const d = Math.hypot(p.x - q.x, p.z - q.z); return d > 1.6 && d < 5; })) apart.push(p);
      const line = kind === 'next' ? pick(CRY[near?.name.toLowerCase()] ?? HOUSE) : pick(LINES[kind]);
      const cast = apart.map((p, i) => { // they come in from a side where nothing lies
        const from = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * Math.PI / 4).map((a) => [p.x + Math.cos(a) * 5, p.z + Math.sin(a) * 5]).filter(([x, z]) => open(x, z) && open((x + p.x) / 2, (z + p.z) / 2));
        const to = near ? [(near.x0 + near.x1) / 2, (near.z0 + near.z1) / 2] : view.camera.position.toArray().filter((_, k) => k !== 1), d = (q) => Math.hypot(q[0] - to[0], q[1] - to[1]);
        return { to: [p.x, p.z], from: from.sort((a, b) => d(a) - d(b))[0] ?? [p.x, p.z], wait: i * 0.25, size: Math.min(1.5, Math.max(1, 0.8 / p.size)) };
      });
      const look = kind === 'walk' && zone ? [(zone.x0 + zone.x1) / 2, (zone.z0 + zone.z1) / 2] : at;
      // nobody can be seen from here: the house speaks for itself, or somebody next to the camera
      const { box } = rest, voice = cast.length ? null : kind === 'up' ? rest.middle : [(box.x0 + box.x1) / 2, box.y1 - 10];
      on = { kind, voice, cast, look, line: voice && kind === 'up' ? pick(['Hello.', 'Nope.', 'I like it here.']) : line, t: 0, near, said: false };
      if (kind === 'up') { // an awkward silence
        stage()?.town(0, 0.4); sounds.work('cricket', { at: 1.0 }); sounds.work('cricket', { at: 2.1 });
      }
    },
    /** shown: the fall lies and nobody looks at another moment; talk: the sheet is not there yet */
    frame(dt, shown, talk) {
      if (!on) return;
      clock += dt; on.t += dt;
      const { kind, cast, look, t } = on, folk = kind === 'next';
      const list = !shown ? [] : cast.map((o, i) => {
        const k = Math.max(0, Math.min(1, (t - o.wait) / 0.75)), run = k > 0 && k < 1 ? 1 : 0, x = o.from[0] + (o.to[0] - o.from[0]) * k, z = o.from[1] + (o.to[1] - o.from[1]) * k;
        const aim = run ? o.to : look, upset = !run && i === 0 && t < 3.6 && ['next', 'early', 'front'].includes(kind);
        return { x, y: 0, z, yaw: Math.atan2(aim[0] - x, aim[1] - z), run, joy: upset ? (t * 2.4) % 1 : -1, point: kind === 'walk' && i === 0, size: o.size * Math.min(1, Math.max(0, t - o.wait) / 0.12) };
      });
      const seats = list.length ? (folk ? [list[0], list[1]] : [list[0], undefined, list[1]]) : [];
      (folk ? town : workers).act(dt, clock, seats);
      const who = cast[0], p = shown && talk && t > 0.85 && (on.voice ? t < ENDING && (on.voice.length > 2 ? toScreen(on.voice) : on.voice) : toScreen([who.to[0], 2.25 * who.size, who.to[1]]));
      if (p && !on.said) { on.said = true; bubble.textContent = on.line; sounds.work('mutter', { pitch: folk ? 1.5 : 1 }); }
      if (bubble.hidden === !!p) bubble.hidden = !p;
      if (p) { const w = bubble.offsetWidth / 2 + 8, x = Math.max(w, Math.min(innerWidth - w, p[0])); bubble.style.translate = `${x}px ${Math.max(bubble.offsetHeight + 12, p[1])}px`; bubble.style.setProperty('--tail', `${p[0] - x}px`); }
    },
    stop() { if (!on) return; on = null; workers.act(0, 0, []); town.act(0, 0, []); bubble.hidden = true; },
    /** both casts for one drawn picture, so that their programs exist before the first end */
    warm(yes) { for (const c of [workers, town]) c.act(0, 0, yes ? [{ x: 0, y: 0, z: 0, yaw: 0, size: 1 }] : []); },
  };
}

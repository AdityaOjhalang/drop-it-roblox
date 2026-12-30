// A row of towers (dominoes, bowling pins): which one knocked over which, in game words. The numbers come from explain.js, as for one building.
import { TICK_HZ } from '../contract.js';
import { explain } from './explain.js';
const { max, min, round } = Math;
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], SMALL = 1.5; // m: a tower whose weight moved less than this fell straight down
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** the logs of all towers in one, with the numbers of the whole building */
export function towerLog({ towers, grid }, houses) {
  const nz = grid.z.length, all = grid.x.length * nz;
  return houses.flatMap((h, k) => {
    const { members0, bodies0, corner: [i, j], grid: own } = towers[k], z = own.z.length, N = own.x.length * z;
    const node = (n) => (n < 0 ? n : (Math.floor(n % N / z) + i) * nz + n % N % z + j + Math.floor(n / N) * all);
    return h.log.map((l) => ({ ...l, ...(l.member !== undefined && { member: l.member + members0 }), ...(l.body !== undefined && { body: l.body + bodies0 }), ...(l.joint && { joint: { ...l.joint, a: l.joint.a + bodies0, b: l.joint.b + bodies0, node: node(l.joint.node) } }) }));
  }).sort((a, b) => a.tick - b.tick);
}

export function explainTowers(facts) {
  const { BUILDING, houses, poses, tick, stride, LEAD } = facts, { towers, piece: [one, many] } = BUILDING, n = towers.length, join = (f) => houses.flatMap((h) => [...f(h)]);
  const r = explain({ ...facts, load: { gone: join((h) => h.load.gone), weak: join((h) => h.load.weak), use: join((h) => h.load.use) }, absent: join((h) => h.absent), smashed: join((h) => h.smashed), joints: [],
    early: houses.some((h) => h.early), mass: houses.reduce((s, h) => s + h.mass, 0), knocks: houses[0].knocks.map((_, t) => houses.reduce((s, h) => s + h.knocks[t], 0)) });
  const sec = (t) => max(0, (t - LEAD) / TICK_HZ), clock = (t) => `${sec(t).toFixed(1)} s`;
  const list = towers.map((t, k) => {
    const { log, knock } = houses[k], at = (i) => tick * stride + (t.bodies0 + i) * 7, slabs = t.bodies.map((b, i) => i).filter((i) => t.bodies[i].kind === 'slab');
    const move = [0, 2].map((a) => slabs.reduce((s, i) => s + poses[at(i) + a] - t.bodies[i].pos[a], 0) / slabs.length), booms = log.filter((l) => l.type === 'boom'), start = log.find((l) => l.type === 'release')?.tick ?? null;
    const place = [0, 2].map((a) => slabs.reduce((s, i) => s + t.bodies[i].pos[a], 0) / slabs.length), legs = t.members.filter((m) => m.storey === 0).map((m) => m.id);
    return { k, move, place, booms, start, hit: knock.tick || null, by: knock.tick ? knock.by : null, down: start !== null, legs, cut: new Set(booms.map((l) => t.members[l.member].id)).size, name: `${one} ${k + 1}` };
  });
  const down = list.filter((o) => o.down), kept = list.filter((o) => !o.down), own = list.filter((o) => o.booms.length), pushed = down.filter((o) => o.hit !== null && !o.booms.length);
  r.towers = { down: down.length, why: null, tower: null, order: down.sort((a, b) => a.start - b.start).map((o) => o.k) };
  if (r.early) return r;

  // --- why the rest still stands ---------------------------------------------------------------
  const The = (o) => `The ${o.k ? o.name : `first ${one}`}`;
  function reason() {
    if (!own.length) return ['none', 0, 'Nothing was charged, so nobody had a reason to fall.', `Charge the legs of the first ${one}.`];
    const a = own[0], rest = kept.filter((o) => o !== a), way = [0, 1].map((i) => rest.reduce((s, o) => s + o.place[i], 0) / max(1, rest.length) - a.place[i]), far = max(0.1, Math.hypot(...way)), towards = (a.move[0] * way[0] + a.move[1] * way[1]) / far;
    if (!a.down) return ['few', a.k, `${The(a)} lost ${COUNT[a.cut] ?? a.cut} of its ${COUNT[a.legs.length] ?? a.legs.length} legs. It did not even blink.`, 'Charge all of its legs on the ground floor.'];
    const stopped = kept.find((o) => o.hit !== null);
    if (a.k || pushed.length && !stopped) return ['middle', a.k, `A push goes one way only. ${cap(COUNT[kept.length])} ${kept.length > 1 ? `${many} were` : `${one} was`} behind it and watched.`, `Start with the first ${one}, at the end.`];
    if (a.cut < a.legs.length) return ['few', a.k, `${The(a)} sat down slowly on its last legs. The next one did not notice.`, 'Charge all of its legs on the ground floor.'];
    if (max(...a.booms.map((l) => l.tick)) - min(...a.booms.map((l) => l.tick)) < 12) return ['once', a.k, `${The(a)} lost all its legs at once and dropped straight down. It pushed nobody.`, 'Use two numbers: first the legs next to the others, then the legs behind them.'];
    if (towards < -SMALL) return ['wrong', a.k, `${The(a)} fell the wrong way, with its back to the others.`, 'It falls to the side that loses its legs first. Start with the legs next to the others.'];
    if (stopped) return ['weak', stopped.k, `${cap(stopped.name)} was hit and stayed on its feet.`, `Take the legs of the first ${one} side by side: first the ones next to the others, then the ones behind.`];
    return ['straight', a.k, `${The(a)} came down on its own feet and did not reach the next one.`, 'Take its legs side by side: first the ones next to the others, then the ones behind.'];
  }
  const num = COUNT[n], last = down.at(-1);
  if (kept.length) {
    const [why, tower, text, advice] = reason();
    Object.assign(r.towers, { why, tower });
    r.title = down.length ? `${cap(COUNT[down.length])} of ${num} ${many} came down.` : `All ${num} ${many} still stand.`;
    r.summary = text; r.advice = advice;
  } else {
    r.how = 'laid';
    r.title = own.length === 1 && BUILDING.strike ? `Strike! All ${num} ${many} are down.` : `All ${num} ${many} are down.`;
    r.summary = own.length === 1 ? `You touched one ${one}. The other ${COUNT[n - 1]} did the rest themselves, in ${clock(last.start)}.` : 'Everything lies on the ground.';
    r.advice = own.length > 1 ? `Try it with charges on one ${one} only.` : 'Do it again. Nobody gets tired of this.';
  }

  // --- causes ------------------------------------------------------------------------------------
  const causes = [], add = (t, text, members = []) => causes.push({ tick: t, text, members });
  for (const o of own) add(o.booms[0].tick, `${cap(o.name)}: ${o.booms.length} charge${o.booms.length > 1 ? 's' : ''}.${o.down ? '' : ' It still stands.'}`, o.legs);
  for (const o of list) if (o.hit !== null && (o.start === null || o.start >= o.hit)) add(o.hit, `At ${clock(o.hit)} ${list[o.by].name} hit ${o.name}.${o.down ? ` ${((o.start - o.hit) / TICK_HZ).toFixed(1)} s later its legs broke and it went over too.` : ' It held.'}`, o.legs);
  add(tick - 1, kept.length ? r.summary : `At ${clock(last.start)} the last one, ${last.name}, let go.`, (kept[0] ?? last).legs);
  for (const h of r.neighbours) if (h.first?.text) add(h.first.tick, h.first.text);
  r.causes = causes.sort((a, b) => a.tick - b.tick);
  return r;
}

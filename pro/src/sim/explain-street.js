// What happened in a street, house by house: plain numbers, then a chain of causes in game words. It only says what the poses and the logs show.
import { TICK_HZ } from '../contract.js';
import { G } from './load.js';
const { abs, max, min, round } = Math;
const COUNT = ['none', 'one', 'two', 'three', 'four'], SMALL = 1.5; // m: a house whose weight moved less than this fell straight down
const say = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function explainStreet({ plan, check, BUILDING, houses, poses, tick, stride, hits, LEAD }) {
  const sec = (t) => (t - LEAD) / TICK_HZ, clock = (t) => `${max(0, sec(t)).toFixed(1)} s`;
  const goal = plan.goal ?? Object.keys(BUILDING.goals)[0], zone = BUILDING.zones[goal];
  const list = houses.map((h, k) => {
    const { bodies, members, grid, bodies0, id, name } = BUILDING.houses[k], H = grid.levels.at(-1);
    const at = (i, t = tick) => t * stride + (bodies0 + i) * 7, slabs = bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab');
    const mass = slabs.reduce((s, i) => s + bodies[i].mass, 0), high = (t) => max(...slabs.map((i) => poses[at(i, t) + 1])) / H, left = high(tick);
    const release = h.log.find((l) => l.type === 'release'), start = release?.tick ?? 0, { knock } = h;
    let land = start;
    if (release) while (land < tick && high(land) > left + 0.08) land += 2;
    const move = slabs.reduce((s, i) => s + (poses[at(i)] - bodies[i].pos[0]) * bodies[i].mass, 0) / mass;
    const reach = max(...slabs.map((i) => (move > 0 ? poses[at(i)] - grid.x.at(-1) : grid.x[0] - poses[at(i)])));
    const booms = h.log.filter((l) => l.type === 'boom'), ground = members.map((m, i) => i).filter((i) => members[i].storey === 0 && members[i].strength);
    return {
      id, name, down: !!release && left < 0.5, left, move, reach, start: release ? sec(start) : null, land: release ? sec(land) : null, storey: release?.storey ?? null,
      cause: !release ? null : booms.length && (!knock.tick || start < knock.tick) ? 'charges' : knock.tick && knock.tick <= start ? knock.by : 'preparation',
      hit: knock.tick ? sec(knock.tick) : null, by: knock.tick ? knock.by : null, hitY: knock.y, force: knock.most, impulse: knock.impulse, early: h.early, mass: bodies.reduce((s, b) => s + b.mass, 0),
      charges: booms.length, used: ground.reduce((s, i) => s + h.rest[i], 0) / ground.length, // share of its strength that a ground floor support carried after the preparation
      thick: members[ground[0]].kind === 'column' ? bodies[members[ground[0]].body].size[0] : 0, wasted: h.log.filter((l) => l.type === 'wasted').length,
      h, k, bodies, members, grid, ground, booms, ticks: { start: release ? start : null, hit: knock.tick || null, land: release ? land : null },
    };
  });
  const the = (o) => `the ${o.name}`, The = (o) => `The ${o.name}`, floor = (o, s) => o.grid.names[s], way = (o) => (o.move < 0 ? 'left' : 'right');
  const straight = (o) => o.down && abs(o.move) < SMALL, legs = (o) => (o.thick ? 'columns' : 'walls');
  const ids = (o) => o.ground.map((i) => o.members[i].id);
  const down = list.filter((o) => o.down), kept = list.filter((o) => !o.down), early = list.filter((o) => o.early);

  // --- why a house still stands ---------------------------------------------------------------
  const usual = (o) => { const rest = list.filter((x) => x !== o).map((x) => x.used).sort((a, b) => a - b); return rest[rest.length >> 1]; }; // the middle one of the others
  function reason(o) {
    if (o.charges && o.ticks.hit === null) return { why: 'few', text: `${The(o)} had ${o.charges} charge${o.charges > 1 ? 's' : ''} and still stands: the ${legs(o)} that are left carry it.`, advice: `Charge more rows of ${the(o)} next to each other. Only the last row stays: it is the hinge the house turns on.` };
    if (o.ticks.hit !== null) {
      const by = list[o.by], head = `${The(o)} stopped the row: `;
      if (by.storey > 1) return { why: 'high', by: o.by, text: `${head}${the(by)} was cut on the ${floor(by, by.storey)}, so the part that fell was too short and too light.`, advice: `Cut ${the(by)} on the ground floor: its whole length has to fall.` };
      if (straight(by)) return { why: 'straight', by: o.by, text: `${head}${the(by)} fell straight down, so only loose rubble reached it.`, advice: `Give ${the(by)} an order. The side it should fall to goes first, then row by row.` };
      if (o.used < 0.85 * usual(o)) return { why: 'firm', by: o.by, text: `${head}${o.thick > max(...list.filter((x) => x !== o).map((x) => x.thick)) ? 'its columns are thicker and' : `its ${legs(o)} are`} only ${round(o.used * 100)} % used. The push was not enough.`, advice: `Weaken the ${legs(o)} on the ground floor of ${the(o)}.` };
      return { why: 'weak', by: o.by, text: `${head}the push of ${the(by)} was not enough.`, advice: `Weaken the ${legs(o)} on the ground floor of ${the(o)}, or give it its own push.` };
    }
    const near = [list[o.k - 1], list[o.k + 1]].filter((x) => x?.down), turned = near.find((x) => (x.move < 0) !== (o.k < x.k) && !straight(x));
    if (turned) return { why: 'away', by: turned.k, text: `${The(turned)} fell to the ${way(turned)}, away from ${the(o)}.`, advice: `A push goes one way only. ${The(o)} needs a push from another side, or its own charges.` };
    if (near.length) return { why: 'straight', by: near[0].k, text: `${The(near[0])} fell straight down and did not reach ${the(o)}.`, advice: `Give ${the(near[0])} an order. The side it should fall to goes first, then row by row.` };
    return { why: 'alone', text: `Nothing reached ${the(o)}.`, advice: `Something has to push ${the(o)}: a house next to it, or its own charges.` };
  }
  const why = new Map(kept.map((o) => [o, reason(o)]));
  const stopped = kept.find((o) => o.ticks.hit !== null), first = stopped ?? kept.find((o) => why.get(o).why === 'few') ?? kept.find((o) => why.get(o).why !== 'alone') ?? kept[0];

  // --- the neighbours -------------------------------------------------------------------------
  const owner = (n) => list[BUILDING.bodies[n.first].house];
  for (const n of hits) if (n.tick) n.text = `${The(owner(n))} ${n.hit > 0.1 ? 'fell on' : 'only scratched'} the ${n.name.toLowerCase()}.`;
  const hurt = hits.filter((n) => n.hit > 0.1).sort((a, b) => b.hit - a.hit);

  // --- causes ---------------------------------------------------------------------------------
  const causes = [], add = (t, text, members = []) => causes.push({ tick: t, text, members });
  for (const o of early) { const l = o.h.log.find((x) => x.type === 'over') ?? { use: 1 }; add(LEAD, `The preparation took too much from ${the(o)}: ${legs(o)} on the ${floor(o, 0)} had to carry ${round(l.use * 100)} %. It gave way before you fired.`, ids(o)); }
  for (const o of list) {
    if (o.booms.length) {
      const spots = o.booms.map((l) => ({ t: l.tick, m: o.members[l.member] })), t0 = min(...spots.map((s) => s.t)), t1 = max(...spots.map((s) => s.t)), head = spots.filter((s) => s.t < t0 + 6);
      const x = head.reduce((s, c) => s + c.m.pos[0], 0) / head.length - (o.grid.x[0] + o.grid.x.at(-1)) / 2, once = t1 - t0 < 12;
      const which = once ? 'all at the same moment' : abs(x) < 1 ? 'the middle first' : `the ${x < 0 ? 'left' : 'right'} side first`;
      add(t0, `${The(o)}: ${spots.length} charge${spots.length > 1 ? 's' : ''} on the ${floor(o, head[0].m.storey)}, ${which}.${o.cause === 'charges' ? ` ${o.down ? (straight(o) ? 'It fell straight down.' : `It fell to the ${way(o)}.`) : 'Only its upper part came down.'}` : ''}`, [...new Set(spots.map((s) => s.m.id))]);
    }
    if (o.ticks.hit !== null && (o.ticks.start === null || o.ticks.start >= o.ticks.hit)) {
      const wait = o.ticks.start === null ? '' : ` ${((o.ticks.start - o.ticks.hit) / TICK_HZ).toFixed(1)} s later it let go on the ${floor(o, o.storey)}${!o.down || straight(o) ? '' : (o.move < 0) === (o.by > o.k) ? ` and fell to the ${way(o)} too` : ' and went down between its neighbours'}.`;
      add(o.ticks.hit, `At ${clock(o.ticks.hit)} ${the(list[o.by])} hit ${the(o)}, ${round(o.hitY)} m up.${wait || ` ${The(o)} held.`}`, ids(o));
    }
  }
  for (const n of hits) if (n.tick) add(n.tick, `At ${clock(n.tick)} t${n.text.slice(1)}`);
  for (const o of kept) if (o === first || why.get(o).why !== 'alone') add(tick - 1, why.get(o).text, ids(o));
  if (!kept.length) add(max(...list.map((o) => o.ticks.land)), `At ${clock(max(...list.map((o) => o.ticks.land)))} the last of the ${COUNT[list.length]} houses lay on the ground.`);
  causes.sort((a, b) => a.tick - b.tick);

  // --- the whole ------------------------------------------------------------------------------
  let all = 0, fallen = 0, inside = 0;
  BUILDING.bodies.forEach((b, i) => {
    const o = list[b.house], p = tick * stride + i * 7;
    if (o.h.absent[i - BUILDING.houses[b.house].bodies0]) return;
    all += b.mass;
    if (!o.down && b.pos[1] - poses[p + 1] < 1) return;
    fallen += b.mass;
    if (poses[p] > zone.x0 && poses[p] < zone.x1 && poses[p + 2] > zone.z0 && poses[p + 2] < zone.z1) inside += b.mass;
  });
  let peak = 0, sum = 0; // the hardest quarter second on the ground, in weights of the street
  const knocks = list[0].h.knocks.map((_, t) => houses.reduce((s, h) => s + h.knocks[t], 0));
  knocks.forEach((v, t) => { sum += v - (t >= 15 ? knocks[t - 15] : 0); peak = max(peak, sum); });
  const win = !early.length && !kept.length && !hurt.length;
  const chain = (o) => { const next = list.filter((x) => x.cause === o.k); return next.map((x) => [x, ...chain(x)]).sort((a, b) => b.length - a.length)[0] ?? []; };
  const pushes = list.filter((o) => typeof o.cause !== 'number' && o.down).map((o) => [o, chain(o)]).filter(([, c]) => c.length);
  const story = say(pushes.map(([o, c]) => c.map((x, i) => `${i && i === c.length - 1 ? 'and ' : ''}${the(i ? c[i - 1] : o)}${i ? '' : ' pushed'} ${the(x)}`).join(', ')));
  const title = early.length ? `${The(early[0])} gave way before you fired.`
    : win ? `All ${COUNT[list.length]} houses came down.`
      : !kept.length ? `All ${COUNT[list.length]} houses came down, but the ${hurt[0].name.toLowerCase()} was hit.`
        : `${down.length ? `${cap(COUNT[down.length])} of ${COUNT[list.length]} houses came down.` : `All ${COUNT[list.length]} houses still stand.`}`;
  const summary = early.length ? 'The preparation took too much away.' : hurt.length ? `${hurt[0].text.slice(0, -1)}: there is no other house between them to take the fall.` : kept.length ? why.get(first).text : story ? `${cap(story)}.` : 'Every house fell by its own charges.';
  const advice = early.length ? `Weaken less in ${the(early[0])}.`
    : hurt.length ? `Nothing may fall towards the ${hurt[0].name.toLowerCase()}. Let ${the(owner(hurt[0]))} fall the other way.`
      : kept.length ? why.get(first).advice : 'The row is down. Try it with fewer charges.';
  const side = down.length ? (down.reduce((s, o) => s + o.move, 0) < 0 ? 'x-' : 'x+') : null;
  return {
    how: !down.length ? 'stands' : kept.length ? 'partly' : 'laid', title, summary, advice, side, first: null, causes,
    inZonePct: inside / all * 100, fallenPct: fallen / all * 100, heightLeftPct: max(...list.map((o) => o.left)) * 100, shock: min(100, peak / 0.25 / (all * G) / 5 * 100),
    neighbours: hits.map(({ id, name, hit, text, ...n }) => ({ id, name, hit, first: text ? { body: n.first, member: BUILDING.bodies[n.first].member, tick: n.tick, text } : null })),
    standing: kept.flatMap((o) => o.members.filter((m, i) => o.h.load.gone[i] === 0 && m.strength).map((m) => m.id)), early: early.length > 0, price: check.price, stars: win ? 3 : kept.length || early.length ? 0 : 1,
    /** house by house, and the one that decided a row that did not go through: { house, why, by } */
    houses: list.map(({ h, k, bodies, members, grid, ground, booms, ...o }) => ({ ...o, why: why.get(list[k])?.why ?? null })),
    stop: kept.length ? { house: first.k, why: why.get(first).why, by: why.get(first).by ?? null } : null,
  };
}

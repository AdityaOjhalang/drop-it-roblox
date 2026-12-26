// Turns the facts of a run into a result and a chain of causes in game words. It only says what the log shows.
import { G } from './load.js';
const { abs, max, min, sqrt, round } = Math;
const SHOCK_FULL = 5; // times its own weight on the ground, over a quarter second, counts as shock 100

const TURN = { 'x+': 'to the right', 'x-': 'to the left', 'z+': 'to the front', 'z-': 'to the back' };

export function explain({ plan, check, BUILDING, load, log, poses, tick, stride, absent, smashed, knocks, mass, hits, early, LEAD, joints }) {
  const SIDE = { ...TURN, ...BUILDING.sides }; // where that side leads to, in the words of this building
  const { bodies, members, grid } = BUILDING, S = grid.storeys, NZ = grid.z.length, NODES = grid.x.length * NZ;
  const half = [grid.x.at(-1), grid.z.at(-1)], long = half[0] >= half[1] ? 0 : 1, high = grid.levels[S]; // the building stands around x = z = 0
  const goal = plan.goal ?? Object.keys(BUILDING.goals)[0], zone = BUILDING.zones[goal], G0 = BUILDING.goals[goal];
  const at = (i, t = tick) => t * stride + i * 7;
  const fired = (t) => max(t, LEAD); // what gives way before the first charge counts as 0.0 s, as on the page
  const sec = (t) => ((fired(t) - LEAD) / 60).toFixed(1);

  const { belts } = BUILDING, charged = [...new Set(log.filter((l) => l.type === 'boom').map((l) => members[l.member].storey))].sort((a, b) => a - b);
  const under = belts ? charged.filter((s) => belts.over[s] >= 0) : []; // charged storeys close under a belt, or the belt itself
  const uncut = belts && charged.length ? [...new Set(belts.section)].filter((k) => !log.some((l) => l.type === 'open' && l.section === k)) : []; // sections that lost no storey of their own
  const real = (list) => (belts ? list.reduce((n, s) => n + round((grid.levels[s + 1] - grid.levels[s]) / grid.height), 0) : list.length); // joined storeys count as the floors they are
  const sectionName = (k) => ['below the lower belt', 'between the two belts', 'above the upper belt'][k];

  // --- measure ------------------------------------------------------------------------------
  let all = 0, fallen = 0, inside = 0, dx = 0, dz = 0, top = 0;
  const still = new Uint8Array(bodies.length);
  bodies.forEach((b, i) => {
    if (absent[i]) return;
    const p = at(i), up = 1 - 2 * (poses[p + 3] * poses[p + 3] + poses[p + 5] * poses[p + 5]);
    all += b.mass;
    dx += b.mass * (poses[p] - b.pos[0]); dz += b.mass * (poses[p + 2] - b.pos[2]);
    if (!smashed[i]) top = max(top, poses[p + 1] + b.size[1] / 2 * max(0, up));
    if (!smashed[i] && b.pos[1] - poses[p + 1] < 1 && up > 0.94) { still[i] = 1; return; }
    fallen += b.mass;
    // a floor plate counts by quarters
    const points = b.kind === 'slab' ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, 0]];
    for (const [u, w] of points) {
      const q = poses, x = u * b.size[0] / 4, z = w * b.size[2] / 4;
      const tx = 2 * q[p + 4] * z, ty = 2 * (q[p + 5] * x - q[p + 3] * z), tz = -2 * q[p + 4] * x;
      const wx = q[p] + x + q[p + 6] * tx + q[p + 4] * tz - q[p + 5] * ty, wz = q[p + 2] + z + q[p + 6] * tz + q[p + 3] * ty - q[p + 4] * tx;
      if (wx > zone.x0 && wx < zone.x1 && wz > zone.z0 && wz < zone.z1) inside += b.mass / points.length;
    }
  });
  dx /= all; dz /= all;
  const fallenPct = fallen / all * 100, inZonePct = inside / all * 100;
  // hardest knock: force on the ground over a quarter second, in weights of the building
  let peak = 0, sum = 0, peakTick = 0;
  for (let t = 0; t < knocks.length; t++) {
    sum += knocks[t] - (t >= 15 ? knocks[t - 15] : 0);
    if (sum > peak) { peak = sum; peakTick = t; }
  }
  // charges that fire together shake the ground as well
  const booms = log.filter((l) => l.type === 'boom');
  let most = 0, mostTick = 0;
  for (const b of booms) { const n = booms.filter((o) => o.tick >= b.tick && o.tick < b.tick + 6).length; if (n > most) { most = n; mostTick = b.tick; } }
  const blastShock = max(0, most - 6) * 2;
  const shock = min(100, peak / 0.25 / (mass * G) / (BUILDING.shockFull ?? SHOCK_FULL) * 100 + blastShock);
  // did the middle go before the outside?
  const when = (list) => { let s = 0; for (const i of list) { let t = 0; while (t < tick && bodies[i].pos[1] - poses[at(i, t) + 1] < 1) t++; s += t; } return s / list.length; };
  const roof = bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab' && bodies[i].storey === grid.storeys - 1);
  const outer = (i) => abs(bodies[i].pos[long * 2]) > half[long] - 0.75 * (long ? grid.z[1] - grid.z[0] : grid.x[1] - grid.x[0]);
  const lead = (when(roof.filter(outer)) - when(roof.filter((i) => !outer(i)))) / 60;
  const standing = members.filter((m, i) => !load.gone[i] && still[m.body]).map((m) => m.id);
  const coreStands = members.filter((m) => m.kind === 'core' && standing.includes(m.id));
  // a piece of the stair core that stands upright, about a storey high or more
  const stub = members.some((m) => m.kind === 'core' && !smashed[m.body] && 1 - 2 * (poses[at(m.body) + 3] ** 2 + poses[at(m.body) + 5] ** 2) > 0.94 && poses[at(m.body) + 1] + bodies[m.body].size[1] / 2 > 0.8 * grid.levels[1]);
  const away = abs(dx) > abs(dz) ? (dx > 0 ? 'x+' : 'x-') : (dz > 0 ? 'z+' : 'z-');
  const far = sqrt(dx * dx + dz * dz);
  const burst = log.find((l) => l.type === 'burst');
  const slender = high > 6 * max(half[0], half[1]); // more than three times as high as wide
  const tower = slender ? lying() : null; // a slender building: did it go over like a tree, and in how many sections?
  const stump = !!tower?.over && fallenPct >= 10 && fallenPct < 80;
  // lying down means that the weight left the old outline on that side
  const past = (i) => { const k = away[0] === 'x' ? 0 : 2; return (away[1] === '+' ? 1 : -1) * poses[at(i) + k] > half[k / 2]; };
  const outside = bodies.reduce((a, b, i) => a + (!absent[i] && past(i) ? b.mass : 0), 0) / all;
  const lies = far > 0.17 * high && outside >= 0.2;
  // how many whole floors still stand, from the ground up
  const bears = (m) => ['column', 'core', 'wall'].includes(m.kind);
  let base = 0;
  const holds = (s) => { const all = members.filter((m) => m.storey === s && bears(m)); return all.filter((m) => standing.includes(m.id)).length >= 0.8 * all.length; };
  while (base < S && holds(base)) base++;
  const release = log.filter((l) => l.type === 'release');
  const what = (l) => members[l.member];
  const supports = members.filter((m) => m.storey === 0 && ['column', 'core', 'wall'].includes(m.kind)).length;
  const out = log.filter((l) => ['blast', 'fail', 'crushed', 'toppled'].includes(l.type) && what(l).kind !== 'partition' && what(l).kind !== 'stair');
  const side4 = (pts) => { // where a group lies in the plan, as seen from the car park
    const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, z = pts.reduce((s, p) => s + p[2], 0) / pts.length;
    if (abs(x) < half[0] * 0.27 && abs(z) < half[1] * 0.32) return 'middle';
    return abs(x) / half[0] > abs(z) / half[1] ? (x < 0 ? 'x-' : 'x+') : z > 0 ? 'z+' : 'z-';
  };
  // the floor where it began: its supports in the order in which they gave way
  const floorOut = out.filter((l) => release.length && what(l).storey === release[0].storey), before = floorOut.filter((l) => l.tick <= release[0].tick);
  const quick = floorOut.filter((l) => l.tick <= fired(floorOut[0].tick) + 15); // within a quarter second
  const group = !early && before.length && before.length <= 0.65 * supports ? before : quick;
  const first = !group.length ? null : group.length > 0.65 * supports ? 'all' : side4(group.map((l) => what(l).pos)); // a side, 'middle', or 'all' at once
  const inwards = lead > 0.12 || first === 'middle' && floorOut.at(-1).tick - floorOut[0].tick >= 30; // the middle went before the outside
  const props = members.filter((m) => release.length && m.storey === release[0].storey && bears(m) && standing.includes(m.id)); // what is left on the floor where it began
  const block = fallenPct >= 80 && top > 0.8 * high && !lies;
  const how = stump ? 'partly' : tower?.over && fallenPct >= 80 && top <= 0.8 * high ? 'laid' : tower && booms.length && booms.at(-1).tick - booms[0].tick > 15 && fallenPct >= 80 && far <= 0.17 * high && !burst ? 'folded' : fallenPct < 10 ? 'stands' : fallenPct < 80 && coreStands.some((m) => m.storey > 0 && m.storey >= base) ? 'turned' : base || fallenPct < 80 || block && props.length ? 'partly' : block ? 'tall' : lies ? 'laid' : inwards && !burst ? 'folded' : 'dropped';

  const side = tower?.side ?? (far > 1 ? away : null);
  /** Follows the roof on its way down: which way it leaned, and whether a lower part leaned less at the same time (two sections). */
  function lying() {
    const blown = [...new Set(log.filter((l) => l.type === 'blast').map((l) => members[l.member].storey))].sort((a, b) => a - b), free = blown.filter((s) => !under.includes(s)), cut = free.length ? free : blown, upper = cut.at(-1) ?? 0;
    const tilt = (list, t) => { let x = 0, z = 0, y = 0, h = 0; for (const i of list) { const q = poses, k = at(i, t); x += 2 * (q[k + 3] * q[k + 4] - q[k + 6] * q[k + 5]); z += 2 * (q[k + 4] * q[k + 5] + q[k + 6] * q[k + 3]); y += 1 - 2 * (q[k + 3] * q[k + 3] + q[k + 5] * q[k + 5]); h += q[k + 1]; } const n = list.length; return { x: x / n, y: y / n, z: z / n, h: h / n }; };
    const plates = (s) => bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab' && bodies[i].storey === s), roof = plates(S - 1), low = plates(max(0, upper - 1));
    let over = false, side = null, bend = 0, t = 0;
    for (; t < tick; t += 6) {
      const a = tilt(roof, t), b = tilt(low, t);
      if (a.h < 0.35 * high) break;
      if (!over && a.y < 0.9) { over = true; side = abs(a.x) > abs(a.z) ? (a.x > 0 ? 'x+' : 'x-') : a.z > 0 ? 'z+' : 'z-'; } // 26 degrees
      bend = max(bend, 1 - (a.x * b.x + a.y * b.y + a.z * b.z) / sqrt((a.x * a.x + a.y * a.y + a.z * a.z) * (b.x * b.x + b.y * b.y + b.z * b.z)));
    }
    if (!over && far > 0.08 * high) { over = true; side = away; } // it broke up before the roof leaned, but the weight went to one side
    if (belts && over) { side = away; over = far > 0.08 * high; } // in sections every one leans its own way: only the weight counts
    const k = side === null || side[0] === 'x' ? 0 : 2, sign = side?.[1] === '-' ? -1 : 1;
    // how far the tower lies out, from its old front wall: the last 3 % of the weight do not count
    const spots = bodies.map((b, i) => [sign * poses[at(i) + k] + b.size[1] / 2, absent[i] ? 0 : b.mass]).sort((a, b) => b[0] - a[0]);
    let rest = all * 0.03, reach = 0; for (const [v, m] of spots) { rest -= m; if (rest < 0) { reach = v; break; } }
    return { over, side, upper, cut, sections: upper > 0 && cut.length > 1 && cut[0] < upper - 1 && bend > 0.06 ? 2 : 1, reach: reach - half[k / 2], k, sign }; // 0.06: 20 degrees
  }

  // --- words --------------------------------------------------------------------------------
  const causes = [];
  const say = (t, text, ids = []) => causes.push({ tick: t, text, members: [...new Set(ids)] });
  const crossing = (m) => m.short;
  const list = (ms) => { const n = [...new Set(ms.map(crossing))]; return n.length > 4 ? `${n.slice(0, 3).join(', ')} and ${n.length - 3} more` : n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]; };
  const place = (pts) => ({ middle: 'in the middle', 'x-': 'on the left', 'x+': 'on the right', 'z+': 'at the front', 'z-': 'at the back' })[side4(pts)];
  const floorsBelow = (n) => (n === 1 ? `The ${grid.names[0]}` : n === 2 ? `The ${grid.names[0]} and the ${grid.names[1]}` : `The lowest ${real([...Array(n).keys()])} floors`);
  const noun = members.some((m) => m.kind === 'column') ? 'columns' : 'walls';
  const idle = log.filter((l) => l.type === 'boom' && what(l).kind === 'partition'), idleText = `${list(idle.map(what))} only divide${new Set(idle.map((l) => l.member)).size > 1 ? '' : 's'} rooms`;

  if (early) {
    const at = release[0]?.tick ?? 0, over = log.filter((l) => l.type === 'over' && l.tick <= at);
    say(at, `The preparation took too much away. ${over.length ? `${what(over[0]).name} had to carry ${over[0].use > 2 ? 'far more than it can' : `${round(over[0].use * 100)} %`}.` : ''} ${release.length ? 'The building moved' : 'Supports broke'} before you fired.`, over.map((l) => what(l).id));
  }
  for (const l of log.filter((e) => e.type === 'held')) if (!load.gone[l.member]) say(l.tick, `One charge was not enough for the ${crossing(what(l)).toLowerCase()} on the ${grid.names[what(l).storey]}. Weaken it first, or use two.`, [what(l).id]);

  if (base && release.length) say(tick, `${floorsBelow(base)} still ${base > 1 ? 'stand' : 'stands'}${log.some((l) => l.type === 'boom' && what(l).storey < base) ? '' : ': nothing was charged there'}.`, members.filter((m) => m.storey < base && bears(m)).map((m) => m.id));

  if (idle.length) say(idle[0].tick, `${idleText}. No weight stood on ${new Set(idle.map((l) => l.member)).size > 1 ? 'them' : 'it'}, so ${idle.length > 1 ? 'these charges' : 'this charge'} changed nothing.`, idle.map((l) => what(l).id));
  if (under.length) {
    const belt = belts.over[under[0]], on = under.map((s) => grid.names[s]).join(' and the '), more = under.length > 1;
    say(log.find((l) => l.type === 'boom' && what(l).storey === under[0]).tick, `The ${grid.names[belt]} is a belt: big braces join the core with the outer columns. The cut${more ? 's' : ''} on the ${on} lay close under ${more ? 'the belts' : 'it'}, and there the load goes across to every support that is left. So ${more ? 'these cuts' : 'this cut'} did not break the tower into sections.`, members.filter((m) => m.storey === belt && bears(m)).map((m) => m.id));
  }
  if (uncut.length && fallenPct >= 80) say(release[0].tick, `The belts stop a collapse. The part ${uncut.map(sectionName).join(' and the part ')} lost no floor of its own, so nothing broke ${uncut.length > 1 ? 'these parts' : 'it'} up on the way down.`, members.filter((m) => uncut.includes(belts.section[m.storey]) && bears(m) && belts.storeys.includes(m.storey)).map((m) => m.id));
  if (!release.length) {
    const blown = log.filter((l) => l.type === 'blast').map(what);
    if (blown.length) {
      const busy = members.map((m, i) => [m, load.use[i]]).filter(([m, u]) => u > 0.6 && m.kind !== 'stair' && m.kind !== 'partition').sort((a, b) => b[1] - a[1]);
      const best = members.map((m, i) => [m, load.use[i]]).filter(([m]) => m.kind !== 'stair' && m.kind !== 'partition').sort((a, b) => b[1] - a[1])[0];
      say(tick, `${list(blown)} went, but the neighbours took the load. ${best[0].name} works hardest now: ${round(best[1] * 100)} %. Nothing went over 100 %.`, [...blown.map((m) => m.id), ...(busy.length ? busy : [best]).slice(0, 5).map(([m]) => m.id)]);
      if (!under.length) say(tick, 'Take more supports next to each other, so that the load has nowhere to go.', busy.slice(0, 5).map(([m]) => m.id));
    } else if (!plan.charges?.length) say(tick, early ? 'The supports beside them took over the load, so the rest still stands. But nobody may go in there again.' : 'Nothing was fired, so it stands.');
  } else {
    // 1. what started it
    const r = release[0], s = r.storey;
    // the first charges may lie on another floor than the one that gave way: then they started it
    const blasts = before.some((l) => l.type === 'blast') ? [] : log.filter((l) => l.type === 'blast' && l.tick <= r.tick), s1 = blasts.length ? what(blasts[0]).storey : s;
    const starters = blasts.length ? blasts.filter((l) => what(l).storey === s1) : group;
    const over = log.filter((l) => l.type === 'over' && what(l).kind !== 'partition' && l.tick <= r.tick + 2 && what(l).storey === s1 && !starters.some((o) => o.member === l.member)).sort((a, b) => b.use - a.use);
    if (!early && before.length) {
      const first = starters.map(what), wide = first.length > 0.65 * supports;
      const t0 = fired(starters[0].tick), start = starters.filter((l) => fired(l.tick) <= t0 + 3).map(what), later = starters.filter((l) => fired(l.tick) > t0 + 3); // a twentieth of a second counts as together
      const opening = wide && !later.length ? `${first.length >= supports ? 'All' : 'Almost all'} supports on the ${grid.names[s1]} went at the same moment.`
        : `${list(start)} went first, ${later.length || !wide ? place(start.map((m) => m.pos)) : 'almost all supports'}, on the ${grid.names[s1]}${later.length ? `, then ${list(later.map(what))} within ${max(0.1, (fired(later.at(-1).tick) - t0) / 60).toFixed(1)} s` : ''}.`;
      const next = over.slice(0, 3).map(what), one = new Set(next.map((m) => m.short)).size === 1;
      say(starters[0].tick, `${opening}${over.length ? ` Then ${list(next)} had to hold their weight${over[0].use > 2 ? `: far too much for ${one ? 'it' : 'them'}` : `, up to ${round(over[0].use * 100)} % of what ${one ? 'it' : 'they'} can`}. So the building began to move.` : belts && s1 !== s ? ` The floors above stayed up at first. Then the ${grid.names[s]} gave way.` : ' Nothing was left near them to take the load, so the floors above came down.'}`, [...first.map((m) => m.id), ...over.slice(0, 5).map((l) => what(l).id)]);
    }
    // 2. where it bent first
    const hinge = log.filter((l) => l.type === 'hinge' && l.joint.node >= 0).slice(0, 6);
    if (hinge.length) {
      const n = hinge[0].joint.node % NODES;
      say(hinge[0].tick, `The floors bent near ${grid.letters[(n - n % NZ) / NZ]}${grid.numbers[n % NZ]}, where the sinking part hung on the part that still stood. It pulled that part along.`, members.filter((m) => m.nodes.includes(n) && m.storey === s).map((m) => m.id));
    }
    // 3. which side lost its support last: that is what turns a building
    const left = members.filter((m, i) => m.storey === s && standing.includes(m.id) && ['column', 'core', 'wall'].includes(m.kind));
    if (left.length && how !== 'stands') {
      const cores = left.filter((m) => m.kind === 'core'), show = cores.length ? cores : left;
      const alone = show.length > 1 ? 'still stood' : 'still stood alone';
      const held = bodies.some((b, i) => b.kind === 'slab' && b.storey === s && still[i]);
      say(tick, held && (how === 'turned' || how === 'partly') ? `${list(show)} on the ${grid.names[s]} ${alone}. The part ${place(show.map((m) => m.pos))} stayed up on ${show.length > 1 ? 'them' : 'it'}, and the rest hangs on it or tore off.`
        : `${list(show)} on the ${grid.names[s]} ${alone} at the end, but no floor rests on ${show.length > 1 ? 'them' : 'it'} any more.`, show.map((m) => m.id));
    }
    if (floorOut.length > 3 && fallenPct >= 80) {
      const k = max(1, Math.floor(floorOut.length / 4)), a = floorOut.slice(0, k).map(what), z = floorOut.slice(-k).map(what);
      const gap = (fired(floorOut.at(-1).tick) - fired(floorOut[0].tick)) / 60, late = floorOut.at(-1), lateM = what(late);
      const wa = place(a.map((m) => m.pos)), wz = place(z.map((m) => m.pos));
      if (burst && burst.storey === s) say(floorOut[0].tick, `${round(min(1, burst.share) * 100)} % of the supports on the ${grid.names[s]} went at the same moment. No part fell first, so nothing pulled the rest inwards.`, floorOut.map((l) => what(l).id));
      else if (gap < 0.25) say(floorOut[0].tick, `All supports on the ${grid.names[s]} went within ${gap.toFixed(1)} s. No part fell first, so nothing pulled the rest inwards.`, floorOut.map((l) => what(l).id));
      else if (how === 'laid') say(late.tick, `${lateM.name} held longest: ${gap.toFixed(1)} s after the first one. ${side4(a.map((m) => m.pos)) === side ? `The supports ${wa} were already gone, so the building turned over the last ones ${wz} and went ${SIDE[side]}.` : `The first supports went ${wa}, but the weight slid ${SIDE[side]}.`}`, z.map((m) => m.id));
      else say(late.tick, `${lateM.name} ${late.type === 'blast' ? 'went last' : 'gave way last'}, ${gap.toFixed(1)} s after the first one. ${inwards ? 'By then the middle was already falling, so the outer walls were pulled inwards.' : 'The rest was already on its way down.'}`, z.map((m) => m.id));
    }
    // 4. the upper floors
    const crushed = log.filter((l) => l.type === 'crushed' && what(l).kind !== 'partition'), floors = new Set(crushed.map((l) => what(l).storey));
    if (crushed.length > 5) say(crushed[0].tick, `As the falling part came down, its ${noun} broke floor by floor, on ${real([...floors])} ${floors.size > 1 ? 'floors' : 'floor'}.`, crushed.slice(0, 12).map((l) => what(l).id));
    if (how !== 'stands' && how !== 'turned' && how !== 'laid' && !base && top > G0.block * high) say(tick, `The upper floors stayed in one piece, ${top.toFixed(0)} m high. Charges on an upper floor would break them up.`);
    if (blastShock > 20) say(mostTick, `${most} charges fired at the same moment. That shook the ground hard. Delays make it softer.`);
    else if (shock > 55) say(peakTick, `A lot of weight landed at the same moment, ${sec(peakTick)} s after the start. That shook the ground hard. ${how === 'laid' ? '' : 'Longer delays make it softer.'}`);
    // 5. what the falling pieces did
    for (const b of log.filter((l) => l.type === 'burst')) say(b.tick, `The ${grid.names[b.storey]} landed flat, all at once. Both ends of the building tore off and were thrown outwards.`);
    const whole = members.filter((m) => m.kind === 'core' && !smashed[m.body] && !still[m.body]);
    const parts = new Set(whole.map((m) => m.storey)).size;
    if (whole.length && fallenPct >= 80 && how !== 'laid') {
      const p = at(whole[0].body), q = poses, up = 1 - 2 * (q[p + 3] * q[p + 3] + q[p + 5] * q[p + 5]);
      const lx = 2 * (q[p + 3] * q[p + 4] - q[p + 6] * q[p + 5]), lz = 2 * (q[p + 4] * q[p + 5] + q[p + 6] * q[p + 3]);
      const dir = TURN[abs(lx) > abs(lz) ? (lx > 0 ? 'x+' : 'x-') : lz > 0 ? 'z+' : 'z-'];
      const untouched = whole.filter((m) => load.weak[members.indexOf(m)] === 1).length;
      // floors that are still tied to the core and lie at least two storeys up
      const hang = joints.filter((j) => j.alive && [[j.a, j.b], [j.b, j.a]].some(([c, f]) => bodies[c].kind === 'core' && !smashed[c] && bodies[f].kind === 'slab' && poses[at(f) + 1] > grid.levels[2])).length;
      const one = parts >= S * 0.8;
      if (one || hang > 1) say(tick, `${one ? `The core came down in one piece${up < 0.94 ? ` and tipped ${dir}` : ''}.` : `The core of ${parts > 1 ? `${parts} upper floors` : 'one upper floor'} did not break.`}${untouched > whole.length / 2 ? ` It was never weakened ${one ? 'on the upper floors, so it did not break' : 'there'}.` : ''}${hang > 1 ? ' Pieces of floor still lean on it.' : ''}`, whole.map((m) => m.id));
    }
    const roofYaw = roof.reduce((a, i) => a + 2 * poses[at(i) + 4] * poses[at(i) + 6], 0) / roof.length;
    if (abs(roofYaw) > 0.12 && floorOut.length) say(tick, `The top turned ${roofYaw > 0 ? 'to the left' : 'to the right'} while it fell. ${what(floorOut.at(-1)).name} held on longest and the rest swung around it.`, [what(floorOut.at(-1)).id]);
    // 6. charges that came too late
    const wasted = log.filter((l) => l.type === 'wasted');
    if (wasted.length > 2) say(wasted[0].tick, `${wasted.length} charges went off after their support had already given way: ${list(wasted.map(what))}. You can save them.`, wasted.map((l) => what(l).id));
  }
  for (const n of hits) if (n.hit > 0.01 && n.first < 0) {
    n.text = `The ground shook and the walls of the ${n.name.toLowerCase()} cracked. The whole building landed on the ${grid.names[n.shaken]} in one blow. Delays make many small blows of it.`;
    say(n.tick, n.text);
  } else if (n.hit > 0.01) {
    const b = bodies[n.first], name = b.kind === 'slab' ? `A floor from the ${b.storey + 1 < S ? grid.names[b.storey + 1] : 'roof'} ${place([b.pos])}` : b.member ? `${b.kind === 'column' ? 'Column ' : ''}${members.find((m) => m.id === b.member).name},` : 'A piece';
    const tore = log.filter((l) => l.type === 'tear' && l.tick <= n.tick && (l.joint.a === n.first || l.joint.b === n.first)).at(-1);
    const thrown = log.some((l) => l.type === 'burst' && l.tick < n.tick) && abs(b.pos[long * 2]) > half[long] * 0.7;
    const why = thrown ? ' It was thrown out when the storey landed all at once.' : tore ? ` It tore off its support at ${sec(tore.tick)} s and slid outwards.` : smashed[n.first] ? ' It broke off when the floor above landed on it.' : how === 'laid' ? ' The whole building came this way.' : ' It hung on the outside of the falling part and swung out.';
    n.text = `${name} hit the ${n.name.toLowerCase()}${n.hit < 0.1 ? ', only lightly' : ''}.${why}`;
    say(n.tick, n.text, b.member ? [b.member] : []);
  }
  if (far > 1 && fallenPct >= 80 && how !== 'laid' && inZonePct < 85) say(tick, `The rubble slid ${far.toFixed(0)} m ${SIDE[side]}.`);

  const worst = max(0, ...hits.map((n) => n.hit));
  let stars = 0;
  if (fallenPct >= 80 && worst < 0.3 && top <= 0.8 * high) {
    stars = 1;
    if (inZonePct >= G0.two && top <= G0.block * high && worst < 0.15) stars = 2;
    if (stars === 2 && inZonePct >= G0.three && top <= G0.pile * high && worst < 0.1 && shock < G0.shock) stars = 3;
  }
  // a tower that went over: where the hinge was and how far it reached
  const end = tower?.over ? tower.sign * (tower.sign > 0 ? zone[`${'x z'[tower.k]}1`] : zone[`${'x z'[tower.k]}0`]) - half[tower.k / 2] : 0, tooFar = how === 'laid' && tower?.over && tower.reach > end;
  if (how === 'laid' && tower?.over) {
    const first = (s) => log.find((l) => l.type === 'blast' && what(l).storey === s), a = first(tower.upper), b = first(tower.cut[0]);
    if (tower.sections > 1) say(a.tick, `It bent on the ${grid.names[tower.upper]} and went ${SIDE[side]}. The ${grid.names[tower.cut[0]]} ${b.tick - a.tick < 6 ? 'went at the same moment' : `followed ${((b.tick - a.tick) / 60).toFixed(1)} s later`}, so the tower folded in two sections and lies shorter than it stood.`, members.filter((m) => m.storey === tower.upper && m.kind !== 'stair').map((m) => m.id));
    else if (a && belts && (uncut.length < 2 || burst)) say(a.tick, `It leaned ${SIDE[side]} over the ${grid.names[tower.upper]} and broke up on the way.`, members.filter((m) => m.storey === tower.upper && m.kind !== 'stair').map((m) => m.id));
    else if (a) say(a.tick, `The hinge was on the ${grid.names[tower.upper]}. The ${(high - grid.levels[tower.upper]).toFixed(0)} m above it went over in one length, like a tree.`, members.filter((m) => m.storey === tower.upper && m.kind !== 'stair').map((m) => m.id));
    say(tick, `The rubble reaches ${tower.reach.toFixed(0)} m ${TURN[side]}.${tooFar && inZonePct < G0.three ? ` The landing zone ends at ${end.toFixed(0)} m.` : ''}`);
  }
  const noHinge = tower && members.every((m) => m.storey !== tower.cut[0] || !m.charges || log.some((l) => l.type === 'boom' && what(l) === m)); // every support of the lowest cut was charged
  // the zone lies to one side, but the building did not go there
  const mid = [(zone.x0 + zone.x1) / 2, (zone.z0 + zone.z1) / 2], k = abs(mid[0]) > abs(mid[1]) ? 0 : 1, want = abs(mid[k]) > 5 ? `${'xz'[k]}${mid[k] > 0 ? '+' : '-'}` : null;
  const crumbled = belts && first === want; // it leaned the right way, but broke into pieces too short to get there
  const missed = want && inZonePct < G0.two && !(how === 'laid' && side === want);
  if (missed && fallenPct >= 80) say(tick, `The zone lies ${TURN[want]}, but the building ${how === 'laid' ? `went ${TURN[side]}` : 'came down on its own ground'}${crumbled ? '. It broke into short pieces before it could lean far' : `: nothing made it lean ${TURN[want]}`}.`);
  for (const c of causes) c.tick = fired(c.tick);
  causes.sort((a, b) => a.tick - b.tick);
  const beltAdvice = !belts || stars === 3 ? '' : under.length && stars < 2 ? `Do not cut close under a belt. The belts are the ${belts.storeys.map((s) => grid.names[s]).join(' and the ')}. Cut far away from them.`
    : fallenPct < 80 || !uncut.length || want ? '' : `Each belt stops the collapse. Cut one floor in every part of the tower: nothing was cut ${uncut.map(sectionName).join(' and ')}.`;
  const advice = beltAdvice || (stump ? (tower.cut[0] < tower.upper ? `The top went over, but the lower part still stands. Take more supports on the ${grid.names[tower.cut[0]]}, or fire them earlier, while the top still presses on them.` : 'The hinge was too high: the floors below it still stand. Cut on a lower floor, or cut the ground floor as well.') : fallenPct < 10 && idle.length ? `${idleText}. Switch on the load view and charge the supports that carry weight.` : fallenPct < 10 ? 'Take out more supports that stand next to each other.' : how === 'turned' ? 'The core still holds a part up. Weaken it and charge it too.' : base ? `${floorsBelow(base)} still ${base > 1 ? 'stand' : 'stands'}. Charge the supports on the ${grid.names[0]} as well.` : how === 'partly' && props.length ? 'A part still has supports. Charge those as well.'
    : fallenPct < 80 || how === 'tall' ? `No support is left on the ${grid.names[release[0].storey]}, but a block ${top.toFixed(0)} m high stayed in one piece. Weaken the core on the upper floors, or charge an upper floor as well.`
    : tooFar && (worst >= 0.1 || inZonePct < G0.three) ? (tower.sections > 1 ? `It reaches too far. ${noHinge ? `Leave the last row on the ${grid.names[tower.cut[0]]} without charges: without that hinge the lower part throws the top forward.` : `Put the upper cut on another floor, or let the ${grid.names[tower.cut[0]]} go later, or to the other side.`}` : `The tower is longer than the free ground. Cut it into two sections: a floor ${belts ? 'above the upper belt' : 'in the middle'} first, the ground floor ${belts ? 'three' : 'two'} seconds later.`)
    : worst >= 0.15 ? 'Keep the rubble away from the neighbours: let the middle fall first, or lay the building the other way.'
      : belts && how === 'laid' && side === want && inZonePct < G0.three ? `It fell too short: too much of it lies at the foot of the tower. ${uncut.includes(belts.storeys.length) ? 'Put the first cut above the upper belt.' : 'Fewer cuts leave longer pieces, and those reach further.'}`
      : missed && crumbled ? 'Fewer cuts leave longer pieces, and those reach further.'
      : missed ? `Make it lean ${TURN[want]}: take the supports on that side first and leave the other side standing longest.` : inZonePct < G0.two ? 'Too much rubble is outside the zone.' : stars === 3 ? ''
        : shock >= G0.shock ? 'The knock on the ground was too hard. Fire fewer charges at the same moment.'
          : top > G0.pile * high ? `A block ${top.toFixed(0)} m high is left. Weaken the core on the upper floors, or charge an upper floor as well.`
            : worst >= 0.1 ? 'A neighbour got a scratch.' : 'Bring more of the rubble into the zone.');
  const title = stump ? 'The top went over, the lower floors still stand.' : tower && how === 'laid' && tower.sections > 1 ? `It folded over in two sections, ${TURN[side]}.` : tower && how === 'laid' && far <= 0.17 * high ? `It leaned ${TURN[side]} and broke up on the way.` : tower && how === 'folded' ? (stub ? 'It sank into its own ground, but part of the stair core still stands.' : 'It sank into its own ground.') : {
    stands: early ? 'Something broke, but it still stands.' : 'It still stands.', slid: `It came down on its own ground and slid ${TURN[side]}.`, partly: base ? `${floorsBelow(base)} still ${base > 1 ? 'stand' : 'stands'}.` : 'Only a part came down.', tall: 'It dropped, but a tall block is left.', turned: 'It hangs on the core.', folded: 'It folded inwards.',
    dropped: burst ? 'It dropped at once and burst apart.' : 'It dropped straight down.', laid: `It lay down ${SIDE[side] ?? ''}.`,
  }[how === 'folded' || how === 'dropped' ? (far > 0.17 * high ? 'slid' : how) : how];
  return { how, stub, title, side, inZonePct, fallenPct, heightLeftPct: top / (high) * 100, first, neighbours: hits.map(({ id, name, hit, text, ...n }) => ({ id, name, hit, first: text ? { body: n.first, member: bodies[n.first]?.member ?? null, tick: n.tick, text } : null })), shock, standing, early, blow: hits.some((n) => n.shaken !== undefined), price: check.price, stars, advice, causes, base, move: [dx, dz], middleLead: lead, blastShock };
}

// What happened to the wall that must stay and to the house behind it: plain numbers, then a chain of causes in game words. It only says what the poses and the logs show.
import { TICK_HZ } from '../contract.js';
import { FRONT } from './tune.js';
import { G } from './load.js';
const { abs, max, min, round } = Math;
const list = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const LEAN = 0.06; // 20 degrees

export function explainTheatre({ plan, check, BUILDING, front, house, poses, tick, stride, hits, LEAD }) {
  const { bodies, members, grid } = BUILDING.inner, { log, load, smashed } = house, at = (i, t = tick) => t * stride + i * 7;
  const sec = (t) => max(0, t - LEAD) / TICK_HZ, clock = (t) => `${sec(t).toFixed(1)} s`, fired = (t) => max(t, LEAD);
  const goal = plan.goal ?? Object.keys(BUILDING.goals)[0], zone = BUILDING.zones[goal], high = grid.levels.at(-1), K = BUILDING.front.storeys;
  const rowOf = (m) => m.nodes[0] % grid.z.length, struck = hits.find((n) => n.id === 'front'), near = hits.filter((n) => n !== struck);

  // --- the house ------------------------------------------------------------------------------
  let mass = 0, still = 0, inside = 0, moved = 0;
  const parts = {}, upright = [];
  bodies.forEach((b, i) => {
    if (b.kind !== 'slab') return;
    const p = at(i), y = poses[p + 1], up = y > b.pos[1] * 0.6 && b.pos[1] > 5 || y > b.pos[1] - 0.6; // still about where it was
    const q = (parts[b.part] ??= { say: b.say, start: Infinity, land: 0, up: 0, mass: 0, n: 0 });
    q.n++; q.up += up; if (up) q.mass += b.mass;
    mass += b.mass; moved += (poses[p + 2] - b.pos[2]) * b.mass;
    if (up) { still += b.mass; upright.push(i); }
    else if (poses[p] > zone.x0 && poses[p] < zone.x1 && poses[p + 2] > zone.z0 && poses[p + 2] < zone.z1) inside += b.mass;
    if (up) return;
    let s = 0; while (s < tick && poses[at(i, s) + 1] > b.pos[1] - 0.3) s += 3;
    let e = tick; while (e > s && abs(poses[at(i, e) + 1] - y) < 0.4) e -= 3;
    q.start = min(q.start, sec(s)); q.land = max(q.land, sec(e));
  });
  const top = max(...bodies.map((b, i) => (smashed[i] || house.absent[i] ? 0 : poses[at(i) + 1] + b.size[1] / 2 * max(0, 1 - 2 * (poses[at(i) + 3] ** 2 + poses[at(i) + 5] ** 2)))));
  const down = 1 - still / mass, whole = near.every((n) => n.hit < FRONT.near);
  const standing = members.filter((m, i) => !load.gone[i] && poses[at(m.body) + 1] > m.pos[1] - 0.6 && 2 * (poses[at(m.body) + 3] ** 2 + poses[at(m.body) + 5] ** 2) < LEAN);

  // --- the wall -------------------------------------------------------------------------------
  const strips = front.state(), fell = strips.filter((s) => !s.stands), kept = !fell.length, tips = front.log.filter((l) => l.type === 'tips'), L = grid.letters;
  const first = tips.find((l) => !strips[l.i].stands) ?? null; // a strip may move a little and still be held
  const blow = struck.list.reduce((a, b) => (!a || b.add > a.add ? b : a), null), cracked = kept && struck.hit >= 1;
  const tieName = (id) => { const k = Number(id.slice(3)); return `${k === K ? 'high' : k === 1 ? 'low' : 'middle'} tie on strip ${id[2]}`; };
  const left = front.ties.length, swung = blow && front.ties.some((t) => t.body === blow.body && (t.alive || t.torn > blow.tick - 30));
  const early = house.early || front.early;
  /** why the first strip went: the largest of the moments that pointed the way it fell */
  function tipped(l) {
    const out = l.net > 0, s = `strip ${l.strip}`;
    if (front.early && l.tick <= LEAD) return { why: 'early', text: `The ties of ${s} are cut and no prop holds it. The front wall tipped into the street before you fired.` };
    if (!out && -l.pull > -min(0, l.rubble)) return { why: 'tie', tie: l.tie, text: `The ${tieName(l.tie)} pulled the front wall down.` };
    if (!out) return { why: 'suck', text: `Rubble dragged ${s} of the front wall inwards.` };
    if (l.rubble > l.lean) return { why: 'rubble', text: `Rubble pushed ${s} of the front wall into the street.` };
    return { why: 'lean', text: `Nothing held ${s} any more: its heavy figures pulled it into the street.` };
  }
  const holds = (l) => front.props.some((p) => L[p.i] === l);
  const tip = first && tipped(first), nearest = [...near].sort((a, b) => b.hit - a.hit)[0], hurt = nearest?.hit >= FRONT.near ? nearest : null;
  const says = (i) => `The ${bodies[i].say ?? 'broken columns'}`;
  const upMost = Object.values(parts).filter((p) => p.mass).sort((a, b) => b.mass - a.mass)[0];
  // does what stands hang on the ties, or do its columns still carry it?
  const hangs = upright.length > 0 && !upright.some((i) => bodies[i].nodes.some((n) => standing.some((m) => m.storey === bodies[i].storey && m.nodes[0] === n))) && front.ties.some((t) => t.alive && upright.includes(t.body));
  const rowsLeft = [...new Set(standing.filter((m) => m.storey === 0).map(rowOf))].sort((a, b) => a - b), rowName = (r) => grid.rowNames[r];

  let why, text;
  if (house.early) { why = 'weak'; const o = log.find((l) => l.type === 'over'); text = `The preparation took too much away: ${o ? `column ${members[o.member].short}` : 'a column'} could not carry its load. The house moved before you fired.`; }
  else if (tip) ({ why, text } = tip);
  else if (cracked) { why = swung ? 'swing' : 'struck'; text = swung ? `${says(blow.body)} hung on the ties, swung back and struck the front wall.` : `${says(blow.body)} fell against the front wall and cracked it.`; }
  else if (down < 0.9 && (hangs || down < 0.5 || !hurt)) { why = hangs ? 'hangs' : 'stands'; text = hangs ? `A part of the ${upMost.say} still hangs on the ties.` : `The ${upMost.say} still stands${rowsLeft.length ? `: columns of the ${rowName(rowsLeft[0])} are left` : ''}.`; }
  else if (hurt) { why = 'neighbour'; text = `${says(hurt.first)} fell into the ${hurt.name.toLowerCase()}.`; }
  else { why = null; text = front.props.length > 2 ? 'The front wall was cut free and held, and the house fell away from it.' : 'The front wall was held, and the house fell away from it.'; }
  const win = why === null;

  // --- causes ---------------------------------------------------------------------------------
  const causes = [], add = (t, s, ids = []) => causes.push({ tick: fired(t), text: s, members: ids });
  // charges that went within a twentieth of a second went together; whole rows get their name
  const steps = [], all = (r, st) => members.filter((m) => m.storey === st && rowOf(m) === r).length;
  for (const l of [...log.filter((x) => x.type === 'boom')].sort((a, b) => a.tick - b.tick)) if (steps.length && l.tick - steps.at(-1).tick <= 3) steps.at(-1).of.push(members[l.member]); else steps.push({ tick: l.tick, of: [members[l.member]] });
  for (const p of steps) {
    const st = min(...p.of.map((m) => m.storey)), low = p.of.filter((m) => m.storey === st), rs = [...new Set(low.map(rowOf))].sort((a, b) => a - b), full = rs.filter((r) => low.filter((m) => rowOf(m) === r).length * 2 > all(r, st)), axes = [...new Set(low.map((m) => m.short[0]))];
    p.rows = full.length; p.what = full.length ? `the ${list(full.map(rowName))}` : axes.length === 1 && low.length > 1 ? `line ${axes[0]}` : low.length > 1 ? `${low.length} columns` : `column ${low[0].short}`;
    if (st) p.what += ` on the ${grid.names[st]}`;
  }
  if (steps.length) add(steps[0].tick, steps.length === 1 ? `${cap(steps[0].what)} went${steps[0].rows > 2 ? ' at the same moment, so nothing drew the rubble away from the front' : ''}.` : `${cap(steps[0].what)} went first, ${steps.slice(1, 5).map((p) => `then ${p.what} at ${clock(p.tick)}`).join(', ')}.`, steps.flatMap((p) => p.of.map((m) => m.id)));
  if (house.early || front.early) add(LEAD, text, tip ? front.held.cut.filter((id) => id[2] === first.strip) : []);
  if (!early && left) { const n = front.ties.filter((t) => t.k > 1).length; add(LEAD, `${left} tie${left > 1 ? 's' : ''} still joined the front wall to the house${n ? '. When the house goes, they pull' : ', only low ones: those pull little'}.`, front.ties.map((t) => t.id)); }
  if (tip && why !== 'early') add(first.tick, `At ${clock(first.tick)} strip ${first.strip} gave way. ${tip.text}`, [...front.ties.filter((t) => t.i === first.i).map((t) => t.id), ...(holds(first.strip) ? [`P-${first.strip}`] : [])]);
  for (const p of front.props) if (p.broken) add(p.broken, `The prop on strip ${L[p.i]} broke at ${clock(p.broken)}.`, [`P-${L[p.i]}`]);
  if (blow && struck.hit > 0.3) add(blow.tick, `At ${clock(blow.tick)} ${says(blow.body).toLowerCase()} hit the front wall. In all, the wall took ${round(struck.hit * 100)} % of what it can bear.`);
  for (const n of near) if (n.tick && n.hit > 0.01) { n.text = `${says(n.first)} ${n.hit < FRONT.near ? 'only touched' : 'fell into'} the ${n.name.toLowerCase()}.`; add(n.tick, `At ${clock(n.tick)} ${n.text[0].toLowerCase()}${n.text.slice(1)}`); }
  if (down < 0.9 && !house.early) add(tick - 1, hangs ? `A part of the ${upMost.say} still hangs on the ties.` : `The ${upMost.say} still stands.`, standing.map((m) => m.id));
  if (win) add(tick - 1, `${text} ${max(...front.most) > 1 ? 'For a moment rubble pushed it harder than it can bear for long, but it held.' : `At the worst moment it used ${round(max(...front.most) * 100)} % of its strength.`}`);
  causes.sort((a, b) => a.tick - b.tick);

  // --- the whole ------------------------------------------------------------------------------
  let peak = 0, sum = 0; // the hardest quarter second on the ground, in weights of the house
  house.knocks.forEach((v, t) => { sum += v - (t >= 15 ? house.knocks[t - 15] : 0); peak = max(peak, sum); });
  const title = win ? 'The front wall stands.' : early ? (front.early ? 'The front wall tipped before you fired.' : 'The house gave way before you fired.') : !kept ? `The front wall fell${fell.length < strips.length ? ` on ${fell.length > 1 ? 'strips' : 'strip'} ${list(fell.map((s) => s.id))}` : ''}.`
    : cracked ? 'The front wall stands, but it is cracked.' : why === 'neighbour' ? `The front wall stands, but the ${hurt.name.toLowerCase()} was hit.` : down < 0.1 ? 'Everything still stands.' : 'The front wall stands, but a part of the house stands too.';
  const tieHint = 'Cut the high ties before you fire.';
  const advice = {
    weak: 'Weaken less.', early: `Put a prop on strip ${first?.strip}.`, tie: tieHint, swing: tieHint, hangs: tieHint, suck: `Put a prop on strip ${first?.strip}.`,
    rubble: holds(first?.strip) ? 'Let the rows far from the front go first.' : `Put a prop on strip ${first?.strip}.`, lean: `Put a prop on strip ${first?.strip}.`,
    struck: 'Let the rows far from the front go first.', stands: 'Charge the rows that are left.', neighbour: 'Give the house room to fall: open the hall first.',
  }[why] ?? '';
  return {
    how: down < 0.1 ? 'stands' : down < 0.9 ? 'partly' : 'folded', title, summary: text, advice, side: null, first: null, causes,
    inZonePct: inside / mass * 100, fallenPct: down * 100, heightLeftPct: top / high * 100, shock: min(100, peak / 0.25 / (house.mass * G) / 5 * 100),
    neighbours: near.map(({ id, name, hit, text: s, ...n }) => ({ id, name, hit, first: s ? { body: n.first, member: bodies[n.first].member, tick: n.tick, text: s } : null })),
    standing: standing.map((m) => m.id), early, price: check.price, stars: win ? 3 : 0, move: moved / mass,
    /** the wall: does it stand, why not, what each strip took at most (1 = it tips), what rubble did to it (1 = it cracks) */
    front: { kept: kept && !cracked && !front.early, stands: kept, why, strip: first?.strip ?? null, tie: tip?.tie ?? null, strips, most: [...front.most], struck: struck.hit, by: blow && struck.hit > 0.3 ? { body: blow.body, part: bodies[blow.body].part ?? null, tick: blow.tick } : null,
      tips: tips.map((l) => ({ strip: l.strip, tick: l.tick, at: sec(l.tick), net: l.net, pull: l.pull, rubble: l.rubble, lean: l.lean, tie: l.tie })), torn: front.ties.filter((t) => t.torn).length, broken: front.props.filter((p) => p.broken).length, rubble: front.rubble, rowsLeft: rowsLeft.map((r) => r + 1), part: upMost?.say ?? null, neighbour: hurt?.id ?? null },
    parts,
  };
}

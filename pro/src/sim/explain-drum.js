// What happened to a round building with a spiral: plain numbers, then a chain of causes in game words. It only says what the poses and the logs show.
import { POSE_STRIDE, TICK_HZ } from '../contract.js';
import { G } from './load.js';
import { runs } from './spiral-view.js';
const { abs, max, min, round, sqrt } = Math;
const HIT = 0.15; // a neighbour hit harder than this was hit
const list = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : `${l[0]}`);
const pct = (v) => `${round(v * 100)} %`;
/** [4, 5] -> 'turns 4 and 5', [1, 2, 3, 4, 7] -> 'turns 1 to 4 and 7' */
export const turnList = (l) => {
  const whole = []; for (const s of l) whole[s] = true;
  const parts = runs(Array.from(whole, Boolean)).flatMap(([a, b]) => (b - a > 1 ? [`${a} to ${b}`] : a === b ? [a] : [a, b]));
  return `turn${l.length > 1 ? 's' : ''} ${list(parts)}`;
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function explainDrum({ plan, check, BUILDING, load, log, poses, tick, stride, absent, knocks, mass, hits, early, rest, LEAD }) {
  const { bodies, members, grid, ring, sides, vault } = BUILDING, S = grid.storeys, high = grid.levels[S];
  const goal = plan.goal ?? Object.keys(BUILDING.goals)[0], zone = BUILDING.zones[goal], limit = BUILDING.goals[goal], cellar = vault?.goals.includes(goal) ? vault : null;
  const at = (i, t = tick) => t * stride + i * POSE_STRIDE, fired = (t) => max(t, LEAD), sec = (t) => (fired(t) - LEAD) / TICK_HZ, clock = (t) => `${sec(t).toFixed(1)} s`;
  const within = (z, x, y) => x > z.x0 && x < z.x1 && y > z.z0 && y < z.z1 && (!z.round || x * x + y * y < z.round * z.round);

  // --- measure --------------------------------------------------------------------------------
  const slabs = bodies.map((b, i) => i).filter((i) => bodies[i].kind === 'slab'), all = slabs.reduce((s, i) => s + bodies[i].mass, 0);
  const share = (f) => slabs.reduce((s, i) => s + (f(i) ? bodies[i].mass : 0), 0) / all, mean = (k, t) => slabs.reduce((s, i) => s + poses[at(i, t) + k] * bodies[i].mass, 0) / all;
  const release = log.find((l) => l.type === 'release'), burst = log.find((l) => l.type === 'burst');
  const inZone = share((i) => release && within(zone, poses[at(i)], poses[at(i) + 2])), onVault = cellar && release ? share((i) => within(cellar, poses[at(i)], poses[at(i) + 2])) : 0;
  const top = max(...slabs.map((i) => poses[at(i) + 1])) / high, move = [0, 2].map((k) => mean(k, tick) - mean(k, 0)), far = sqrt(move[0] ** 2 + move[1] ** 2);
  const y0 = mean(1, 0), y1 = mean(1, tick); let rested = tick; while (rested > 0 && mean(1, rested) < y1 + 0.02 * y0) rested -= 3;
  const down = share((i) => bodies[i].pos[1] - poses[at(i) + 1] > 1);
  let peak = 0, sum = 0; knocks.forEach((v, t) => { sum += v - (t >= 15 ? knocks[t - 15] : 0); peak = max(peak, sum); }); // the hardest quarter second on the ground
  const what = (l) => members[l.member], still = (m, i) => !load.gone[i] && !absent[m.body] && abs(poses[at(m.body) + 1] - m.pos[1]) < 1;
  const columns = members.map((m, i) => i).filter((i) => members[i].kind === 'column'), standing = members.filter(still).map((m) => m.id);

  // --- the spiral -----------------------------------------------------------------------------
  const storeys = [...Array(S).keys()], whole = storeys.filter((s) => load.whole(s)), chains = runs(storeys.map((s) => load.whole(s))).filter(([a, b]) => b > a);
  const byHand = storeys.filter((s) => members.some((m) => m.kind === 'ramp' && m.storey === s && plan.prep?.some((p) => p.id === m.id && p.action === 'remove')));
  const cuts = storeys.map((s) => log.find((l) => l.type === 'blast' && what(l).kind === 'ramp' && what(l).storey === s)).filter(Boolean); // the charge that cut a turn
  const quarters = (l) => members.filter((m) => m.kind === 'ramp' && l.includes(m.storey)).map((m) => m.id);
  const span = ([a, b]) => storeys.slice(a, b + 1), longest = chains.reduce((a, b) => (!a || b[1] - b[0] > a[1] - a[0] ? b : a), null);

  // --- the columns ----------------------------------------------------------------------------
  const booms = log.filter((l) => l.type === 'boom' && what(l).kind === 'column'), low = release?.storey ?? min(...booms.map((l) => what(l).storey), S - 1);
  const out = log.filter((l) => ['blast', 'fail', 'crushed', 'toppled'].includes(l.type) && what(l).kind === 'column' && what(l).storey === low);
  const left = columns.filter((i) => members[i].storey === low && !load.gone[i]), floor = grid.names[low];
  const blown = out.filter((l) => l.type === 'blast'), broke = out.filter((l) => l.type !== 'blast'); // by a charge, or under the load
  const middle = (ls) => ls.reduce((s, l) => s + l.tick, 0) / ls.length, of = (r) => blown.filter((l) => what(l).ring === r);
  const ahead = of(0).length && of(1).length ? (middle(of(1)) - middle(of(0))) / TICK_HZ : 0; // seconds the charges on the inner ring were ahead of those on the outer one
  const way = (x, z) => sides[abs(x) > abs(z) ? (x < 0 ? 'x-' : 'x+') : z < 0 ? 'z-' : 'z+'];
  const start = blown.filter((l) => l.tick <= blown[0].tick + 3).map(what), cx = start.reduce((s, m) => s + m.pos[0], 0) / (start.length || 1), cz = start.reduce((s, m) => s + m.pos[2], 0) / (start.length || 1), began = sqrt(cx * cx + cz * cz) > 0.35 * ring.radii[1] ? way(cx, cz) : null;
  // did a turn hold a storey up while its columns went?
  const late = cuts.find((l) => what(l).storey === low && l.tick > LEAD && out.filter((o) => o.tick < l.tick).length >= 0.4 * ring.nodes && (!release || abs(release.tick - l.tick) <= 3));

  // --- what decided it ------------------------------------------------------------------------
  const near = [...hits].sort((a, b) => b.hit - a.hit)[0], hurt = near?.hit >= HIT ? near : null, shaken = hurt?.first < 0, toward = far > 1.5 ? way(...move) : null;
  const outerFirst = broke.filter((l) => what(l).ring === 0 && l.tick <= (burst?.tick ?? tick)).length > ring.axes / 2 && !of(0).some((l) => l.tick <= blown[0].tick);
  const held = (l) => l.length === S ? 'All turns of the ramp are still whole' : `${cap(turnList(l))} ${l.length > 1 ? 'are' : 'is'} still whole`;
  let why = null, text = '', advice = '', ids = [];
  // do the floors on the longest chain still lie one above the other at the end, or is only a heap left?
  const flat = (s) => { const y = slabs.filter((i) => bodies[i].storey === s).map((i) => poses[at(i) + 1]); return max(...y) - min(...y); };
  const block = longest !== null && span(longest).reduce((n, s) => n + flat(s), 0) / span(longest).length < 2.5;
  if (early) {
    const l = log.find((o) => o.type === 'over'), m = what(l), s = m.storey, hand = byHand.includes(s) && m.kind === 'column';
    const alone = [...byHand].filter((k) => columns.some((i) => members[i].storey === k && rest[i] > 1));
    why = 'early'; ids = [...quarters(hand ? alone : []), m.id];
    text = hand ? `${cap(turnList(alone))} ${alone.length > 1 ? 'were' : 'was'} cut by hand, but the columns of the ${floor2(alone)} cannot carry the house alone. It ${down > 0.1 ? 'fell' : 'broke'} before the first charge.` : `The preparation took too much away: column ${m.short} on the ${grid.names[s]} could not carry its load. It ${down > 0.1 ? 'fell' : 'broke'} before the first charge.`;
    advice = hand ? `Cut ${turnList(alone)} with charges, not by hand.` : 'Weaken fewer columns.';
  } else if (!release) {
    if (!booms.length) { why = 'nothing'; text = cuts.length || byHand.length ? 'No column was charged, so it still stands.' : 'Nothing was fired, so it stands.'; advice = 'Charge the columns of the ground floor.'; }
    else if (load.whole(low)) {
      const chain = chains.find(([a, b]) => low >= a && low <= b), l = chain ? span(chain) : [low];
      why = 'hangs'; ids = quarters(l); advice = 'Cut the ramp too: never leave two whole turns in a row.';
      text = `${held(l)}. ${left.length ? `${left.length > 1 ? `${left.length} columns` : 'One column'} of the ${floor} ${left.length > 1 ? 'are' : 'is'} left, and the ramp carries the rest.` : `The columns of the ${floor} are gone, but the house hangs in its spiral.`}`;
    } else { why = 'few'; ids = left.map((i) => members[i].id); text = `${left.length > 1 ? `${left.length} columns` : 'One column'} of the ${floor} ${left.length > 1 ? 'are left, and they carry' : 'is left, and it carries'} the house.`; advice = `Charge more columns of the ${floor}.`; }
  } else if (top > limit.pile && (longest || !hurt)) {
    if (longest) { const l = span(longest); why = 'chain'; ids = quarters(l); text = block ? `${held(l)}. Together they hold ${l.length > S / 2 ? 'the house' : 'their floors'}.` : `${cap(turnList(l))} stayed whole and held their floors together. The floors above came down as one block, and the pile is too high.`; advice = 'Never leave two whole turns in a row.'; }
    else { why = 'high'; ids = standing; text = `It came down, but the pile is still ${pct(top)} as high as the house was.`; advice = 'Cut more turns, or let the inner ring go first.'; }
  } else if (shaken) {
    const how = late ? 'late' : outerFirst ? 'outer' : 'once';
    why = how;
    text = { late: `${cap(turnList([low]))} held the house up while its columns went. When it was cut, all of it landed flat, and the ground shook.`, outer: 'The outer ring went first. The inner ring cannot carry the house alone and broke at once, so all of it landed flat and the ground shook.', once: `${burst.share < 0.99 ? pct(burst.share) + ' of the' : 'All'} columns went at the same moment. All of it landed flat, and the ground shook.` }[how];
    if (cellar && inZone * 100 < limit.two) text += ` ${pct(onVault)} of the floors lie on the vault.`;
    ids = late ? quarters([low]) : out.map((l) => what(l).id); advice = late ? `Cut ${turnList([low])} before the columns.` : cellar ? 'Let the columns go one after the other, from the park to the vault.' : 'Let the inner ring go first, the outer ring half a second later.';
  } else if (hurt) {
    why = 'neighbour'; ids = start.map((m) => m.id); text = `${toward ? `It leaned to the ${toward}` : 'It came down too wide'} and hit the ${hurt.name.toLowerCase()}.${began && began === toward ? ` The columns there went first.` : ''}`; advice = cellar ? 'Begin in the east.' : 'Let the inner ring go first, then it falls straight down.';
  } else if (inZone * 100 < limit.two) {
    if (cellar) {
      const wrong = move[0] < -1; why = wrong ? 'wrong' : 'vault'; ids = start.map((m) => m.id);
      text = wrong ? `It leaned to the west: ${pct(onVault)} of the floors lie on the vault.${began === 'west' ? ' The columns there went first.' : ''}` : `${move[0] < 4 ? 'It came straight down' : 'It did not lean far enough'}, and ${pct(onVault)} of the floors lie on the vault.`;
      advice = wrong || !began ? 'Begin with the columns in the east, then it leans into the park.' : late ? `Cut ${turnList([low])} before the columns.` : ahead > 0.25 ? 'Keep the inner ring until the east is gone: without it the house drops before it can lean.' : 'Let the west go later.';
      if (late) text = `${cap(turnList([low]))} held it upright while its columns went, so it never leaned. ${pct(onVault)} of the floors lie on the vault.`;
    } else { why = 'wide'; text = `Too much of it rolled outwards: only ${pct(inZone)} of the floors stayed on its own ground.`; advice = 'Let the inner ring go first, then the outer ring falls inwards.'; }
  } else text = cellar ? `The spiral was cut, and it leaned into the park. ${pct(onVault)} of the floors lie on the vault. It can bear 20 %.` : 'The spiral was cut, and it came down on its own ground, floor by floor.';
  const win = why === null;
  function floor2(l) { return list(l.map((s) => `${s === l[0] ? '' : 'the '}${grid.names[s]}`)); }

  // --- causes ---------------------------------------------------------------------------------
  const causes = [], add = (t, s, m = []) => causes.push({ tick: fired(t), text: s, members: [...new Set(m)] });
  if (early) add(LEAD, text, ids);
  else if (byHand.length) add(LEAD, `${cap(turnList(byHand))} ${byHand.length > 1 ? 'were' : 'was'} cut by hand before.`, quarters(byHand));
  for (const t of [...new Set(cuts.map((l) => l.tick))].sort((a, b) => a - b)) { const l = cuts.filter((c) => c.tick === t).map((c) => what(c).storey); add(t, `At ${clock(t)} the charges cut ${turnList(l)}${late && late.tick === t ? `. Until then the ramp carried what the columns no longer did` : ''}.`, quarters(l)); }
  if (blown.length > 1 && !early) {
    const gap = (blown.at(-1).tick - blown[0].tick) / TICK_HZ, rings = abs(ahead) > 0.25 ? `the ${ahead > 0 ? 'inner' : 'outer'} ring first` : '';
    add(blown[0].tick, `The charges took the columns of the ${floor} ${gap < 0.1 ? 'all at the same moment' : `within ${gap.toFixed(1)} s, ${began ? `beginning in the ${began}${rings && `, ${rings}`}` : rings || `beginning with ${start[0].short}`}`}.`, blown.map((l) => what(l).id));
  }
  if (broke.length > 1 && !early) add(broke[0].tick, `On the ${floor} ${broke.length} columns broke without a charge, the first at ${clock(broke[0].tick)}: ${broke.every((l) => l.type === 'fail') ? 'the load of the others went to them' : 'the load of the others went to them, or the floors fell on them'}.`, broke.map((l) => what(l).id));
  if (release && !early) add(release.tick, `At ${clock(release.tick)} nothing carried the ${floor === grid.names[0] ? 'house' : 'floors above'} any more, and it began to move.`, []);
  if (burst) add(burst.tick, `The ${grid.names[burst.storey]} landed flat: ${burst.share < 0.99 ? pct(burst.share) + ' of' : 'all'} its columns let go in one moment.`, members.filter((m) => m.kind === 'column' && m.storey === burst.storey).map((m) => m.id));
  const cracked = hits.filter((n) => n.first < 0);
  if (cracked.length) add(cracked[0].tick, `At ${clock(cracked[0].tick)} the ground shook, and the walls of the houses around cracked.`);
  for (const n of hits) if (n.hit > 0.01) {
    const b = bodies[n.first];
    n.text = n.first < 0 ? `The ground shook, and the walls of the ${n.name.toLowerCase()} cracked.` : `${b.kind === 'slab' ? `A piece of the ${b.storey + 1 < S ? `floor of level ${b.storey + 1}` : 'top floor'}` : b.kind === 'ramp' ? `A piece of turn ${b.storey}` : `Column ${members[BUILDING.index.get(b.member)].short}`} ${n.hit < HIT ? 'only touched' : 'hit'} the ${n.name.toLowerCase()}.`;
    if (b) add(n.tick, `At ${clock(n.tick)} ${n.text[0].toLowerCase()}${n.text.slice(1)}`, b.member ? [b.member] : []);
  }
  if (!early) add(tick - 1, text, ids);
  causes.sort((a, b) => a.tick - b.tick);

  const title = win ? (cellar ? 'It lay down in the park.' : 'It sank into its own ground.') : { early: down > 0.1 ? 'It fell before you fired.' : 'Columns broke before you fired.', nothing: 'It still stands.', hangs: 'It hangs in its spiral and stands.', few: 'It still stands.', chain: !block ? 'It came down in large blocks.' : top > 0.8 ? 'It dropped a little and stands again.' : 'Part of it is still in one block.', high: 'The pile is too high.', late: 'It landed flat, all at once.', outer: 'It landed flat, all at once.', once: 'It landed flat, all at once.', neighbour: `It hit the ${hurt?.name.toLowerCase()}.`, wrong: 'It fell onto the vault.', vault: 'Too much of it fell onto the vault.', wide: 'It spread too wide.' }[why];
  const side = far > 1.5 ? (abs(move[0]) > abs(move[1]) ? (move[0] < 0 ? 'x-' : 'x+') : move[1] < 0 ? 'z-' : 'z+') : null;
  return {
    how: !release || down < 0.1 ? 'stands' : top > limit.pile ? (chains.length ? 'tall' : 'partly') : burst ? 'dropped' : far > 4 ? 'laid' : 'folded', title, summary: text, advice, side, first: null, causes,
    inZonePct: inZone * 100, fallenPct: down * 100, heightLeftPct: top * 100, shock: min(100, peak / 0.25 / (mass * G) / 5 * 100),
    neighbours: hits.map(({ id, name, hit, text: s, ...n }) => ({ id, name, hit, first: s ? { body: n.first, member: bodies[n.first]?.member ?? null, tick: n.tick, text: s } : null })), blow: hits.some((n) => n.shaken !== undefined),
    standing, early, price: check.price, stars: win ? 3 : 0, move,
    /** the spiral: what decided it, the turns that are whole at the end, those that hold on to each other, the share of the floors on the vault */
    spiral: { why, whole, chains, byHand, byCharge: cuts.map((l) => what(l).storey), onVault, columns: columns.filter((i) => !load.gone[i]).length, rest: sec(rested), end: sec(tick), ahead, began },
  };
}

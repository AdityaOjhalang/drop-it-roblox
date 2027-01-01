// Two jobs that turn the game round: The Wobbly Tower must not fall, and at Hole in One only the ball counts. The result says so in r.task:
// { kind, stars, why, rows: [[done, name, text] x 3], pays: [text, how many] or null, tip }
import { explain } from './explain.js';
import { lieOf } from './golf.js';
const { abs, max, min, round, sqrt } = Math;
const TURN = { 'x+': 'to the right', 'x-': 'to the left', 'z+': 'to the front', 'z-': 'to the back' };
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], many = (n) => WORDS[n] ?? String(n);
const wayOf = (x, z) => (abs(x) > abs(z) ? (x > 0 ? 'x+' : 'x-') : z > 0 ? 'z+' : 'z-');

export function explainWobble({ plan, check, BUILDING, log, poses, tick, stride, absent, smashed, hits, early, LEAD, wobble, rest }) {
  const { bodies, members, grid } = BUILDING, S = grid.storeys, high = grid.levels[S], goal = plan.goal ?? Object.keys(BUILDING.goals)[0], zone = BUILDING.zones[goal], { holes, lean: asks } = BUILDING.goals[goal], marks = holes ?? asks;
  const sec = (t) => `${(max(0, t - LEAD) / 60).toFixed(1)} s`, at = (i) => tick * stride + i * 7;
  const blown = [...new Set(log.filter((l) => l.type === 'blast').map((l) => l.member))], gone = new Set(blown.map((m) => members[m].body));
  let all = 0, fallen = 0, inside = 0, top = 0, dx = 0, dz = 0;
  const still = new Set();
  bodies.forEach((b, i) => {
    if (absent[i] || gone.has(i)) return;
    const p = at(i), up = 1 - 2 * (poses[p + 3] * poses[p + 3] + poses[p + 5] * poses[p + 5]), x = poses[p], z = poses[p + 2];
    all += b.mass; dx += b.mass * (x - b.pos[0]); dz += b.mass * (z - b.pos[2]);
    if (!smashed[i]) top = max(top, poses[p + 1] + b.size[1] / 2 * max(0, up));
    if (!smashed[i] && b.pos[1] - poses[p + 1] < 1.5 && up > 0.9) { still.add(i); return; }
    fallen += b.mass;
    if (x > zone.x0 && x < zone.x1 && z > zone.z0 && z < zone.z1) inside += b.mass;
  });
  const fallenPct = fallen / all * 100, n = blown.length, stands = fallenPct < 3 && !early, release = log.find((l) => l.type === 'release'), lean = wobble.most, out = wobble.now, got = holes ? n : out, side = stands ? null : wayOf(dx, dz);
  const stars = stands && n ? marks.filter((h) => got >= h).length : 0, next = marks.find((h) => got < h), causes = [], say = (t, text, ms = []) => causes.push({ tick: max(t, LEAD), text, members: [...new Set(ms.map((m) => members[m].id))] });
  const lowest = blown.length ? min(...blown.map((m) => members[m].storey)) : 0, byFloor = Array.from({ length: S }, (_, s) => blown.filter((m) => members[m].storey === s).length), full = byFloor.indexOf(max(...byFloor));
  const where = [0, 2].map((k) => blown.reduce((s, m) => s + members[m].pos[k], 0) / max(1, n)), lop = sqrt(where[0] ** 2 + where[1] ** 2);
  if (blown.length) say(log.find((l) => l.type === 'blast').tick, `${many(n)} column${n > 1 ? 's' : ''} went, on ${new Set(blown.map((m) => members[m].storey)).size > 1 ? `${new Set(blown.map((m) => members[m].storey)).size} floors` : `the ${grid.names[lowest]}`}.`, blown);
  const first = log.find((l) => ['fail', 'crushed'].includes(l.type)), over = log.find((l) => l.type === 'over'), together = max(0, ...blown.map((m) => { const t = log.find((l) => l.type === 'blast' && l.member === m).tick; return log.filter((l) => l.type === 'blast' && abs(l.tick - t) < 4).length; }));
  if (lean > 0.15) say(log.find((l) => l.type === 'blast')?.tick ?? LEAD, `It leaned: the roof stood ${lean.toFixed(1)} m out${lop > 1 ? ', to the side with the holes' : ''}.`);
  let why = null, text, tip;
  if (early) { why = 'early'; text = 'The preparation was too much for it. It broke before you fired.'; tip = 'Weaken nothing. It wobbles enough.'; }
  else if (!stands) {
    // what was it? so many at once, one floor too empty, or all on one side
    why = together > 8 ? 'once' : byFloor[full] > 5 ? 'floor' : lop > 1.2 || lowest > 4 ? 'lean' : 'low';
    text = { once: `${together} charges at once shook it too hard.`, floor: `The ${grid.names[full]} lost ${many(byFloor[full]).toLowerCase()} of its nine columns. The others gave up.`, lean: 'The holes were on one side. It leaned that way and did not stop.', low: 'The columns far down carry the most. They had no room for more.' }[why];
    tip = { once: 'Give them different numbers: a few at a time.', floor: 'Take fewer on one floor and use more floors.', lean: holes ? 'For every column on the left, take one on the right. Same with front and back.' : 'It was built a little crooked, to the right and to the front. So let it lean to the left, and not too far down.', low: 'Go higher up. The load view shows who has little to do.' }[why];
    if (first) say(first.tick, `${members[first.member].name} gave way first${over ? `, with ${Math.min(200, round(log.filter((l) => l.type === 'over' && l.member === first.member).at(-1)?.use * 100 || 100))} % on it` : ''}.`, [first.member]);
    if (release) say(release.tick, `At ${sec(release.tick)} everything over the ${grid.names[release.storey]} came down.`);
  } else {
    text = n ? `${many(n)} column${n > 1 ? 's' : ''} gone, and it still stands.${lean > 0.4 ? ` It leaned ${lean.toFixed(1)} m and thought about it.` : ''}` : 'Nothing was fired, so nothing happened.';
    if (n && asks) text = out < 0.1 ? `${many(n)} column${n > 1 ? 's' : ''} gone, and it does not even lean.` : `${many(n)} column${n > 1 ? 's' : ''} gone. Its roof stands ${out.toFixed(1)} m out, and it stays there.`;
    if (next && asks) { why = 'more'; tip = `The next star needs ${next} m. ${out < asks[0] ? 'Take a whole line on the left side.' : 'The same holes lower down make it lean more.'}`; }
    else if (next) { why = 'more'; tip = `${next - n} more for the next star. ${lowest < 4 && stars < 2 ? 'The load view shows who has little to do.' : 'The upper floors carry little.'}`; }
    const load = members.map((m, i) => i).filter((i) => !gone.has(members[i].body)), most = load.reduce((a, b) => (wobble.peak[b] > wobble.peak[a] ? b : a));
    say(tick - 1, `${members[most].name} worked hardest: ${wobble.peak[most] > 2 ? 'more than twice what it can carry' : `${round(wobble.peak[most] * 100)} %`}.`, [most]);
  }
  for (const h of hits) if (h.hit > 0.01) { h.text = `A piece of the tower hit the ${h.name.toLowerCase()}.`; say(h.tick, h.text); }
  causes.sort((a, b) => a.tick - b.tick);
  const rows = marks.map((h, k) => [stands && n > 0 && got >= h, holes ? `${h} holes` : `Leans ${h} m`, k ? '' : stands ? 'and it stands' : 'it must still stand']);
  return { how: stands ? 'stands' : fallenPct < 80 ? 'partly' : 'dropped', stub: false, title: stands ? (n ? (asks && !stars ? 'Still too straight.' : 'It still stands.') : 'It stands. Of course it does.') : early ? 'It fell before you fired.' : 'It fell.', summary: text, side, inZonePct: inside / all * 100, fallenPct, heightLeftPct: top / high * 100, first: null,
    neighbours: hits.map(({ id, name, hit, text: t, ...o }) => ({ id, name, hit, first: t ? { body: o.first, member: bodies[o.first]?.member ?? null, tick: o.tick, text: t } : null })), shock: 0, standing: members.filter((m) => still.has(m.body)).map((m) => m.id), early, blow: false, price: check.price, stars, advice: stars === 3 ? '' : tip ?? '', causes, base: 0, move: [dx / all, dz / all], middleLead: 0, blastShock: 0,
    task: { kind: 'stands', stars, why, count: n, lean, rows, pays: stands && n && holes ? ['Holes', n] : null, tip: stars === 3 ? '' : tip ?? '' } };
}

export function explainGolf(facts) {
  const r = explain(facts), { ball, BUILDING, LEAD, tick } = facts, { green, at, radius } = ball, lie = lieOf(green, at, radius), d = sqrt((at[0] - green.x) ** 2 + (at[2] - green.z) ** 2);
  const want = wayOf(green.x, green.z), went = wayOf(at[0], at[2]), far = sqrt(at[0] ** 2 + at[2] ** 2), k = want[0] === 'x' ? 0 : 2, sign = want[1] === '+' ? 1 : -1, along = at[k] * sign - (k ? green.z : green.x) * sign;
  const worst = max(0, ...r.neighbours.map((n) => n.hit)), sec = (t) => `${(max(0, t - LEAD) / 60).toFixed(1)} s`;
  const booms = facts.log.filter((l) => l.type === 'boom'), once = booms.length > 4 && booms.at(-1).tick - booms[0].tick < 12;
  let stars = r.early || worst >= 0.3 ? 0 : { hole: 3, close: 2, green: 1 }[lie] ?? 0, why = null, tip = '';
  if (r.early) { why = 'early'; tip = 'Weaken less.'; }
  else if (!ball.off) { why = 'stays'; tip = r.fallenPct < 10 ? 'The ball has not noticed anything. Take more columns on one side.' : 'It came down with the ball on top. Make the tower lean: one side goes first.'; }
  else if (worst >= 0.3) { why = 'neighbour'; tip = 'Keep the tower away from the house next door.'; }
  else if (!lie && went !== want) { why = once ? 'once' : 'wrong'; tip = once ? 'All at once gives the ball no push. Start on the side of the flag.' : `It rolls to the side that loses its columns first. The flag is ${TURN[want]}.`; }
  else if (!lie && green.wall && along < -green.r) { why = 'wall'; tip = 'It needs more push to get over the wall. Leave a few columns on the far side: the tower turns on them.'; }
  else if (!lie) { why = once ? 'once' : along < 0 ? 'short' : 'long'; tip = once ? 'All at once gives the ball no push. Start on the side of the flag.' : along < 0 ? 'It needs more push. Leave a few columns on the far side: the tower turns on them.' : 'Too much push, or not straight. Keep left and right even.'; }
  else if (lie !== 'hole') { why = lie; tip = 'Nearly. Other columns on the far side, or another order, give another push.'; }
  const causes = r.causes.filter((c) => !/landing zone|zone lies|slid \d/.test(c.text)), say = (t, text) => causes.push({ tick: max(LEAD, t), text, members: [] });
  if (ball.off) say(ball.off, `At ${sec(ball.off)} the ball left the roof.`);
  if (ball.landed > ball.off) say(ball.landed, `It touched the grass ${sqrt(ball.track[ball.landed * 7] ** 2 + ball.track[ball.landed * 7 + 2] ** 2).toFixed(0)} m from the tower.`);
  if (ball.holed) say(ball.holed, `At ${sec(ball.holed)} it dropped into the hole.`); else say(tick - 1, `It stopped ${d.toFixed(0)} m from the hole.`);
  causes.sort((a, b) => a.tick - b.tick);
  const title = stars && lie === 'hole' ? 'Hole in one!' : stars && lie === 'close' ? 'So close.' : stars ? 'On the green.' : why === 'stays' ? (r.fallenPct < 10 ? 'The ball is still up there.' : 'The ball did not get far.') : why === 'neighbour' ? 'The house next door got hit.' : why === 'early' ? 'It fell before you fired.' : went !== want ? `The ball went ${TURN[went]}.` : along < 0 ? 'Too short.' : 'Too far.';
  const summary = lie === 'hole' ? `One stroke, ${round(far)} m.` : lie ? `The ball lies ${d.toFixed(0)} m from the hole.` : `The ball stopped ${d.toFixed(0)} m from the flag.`;
  const rows = [[stars > 0, 'On the green', stars ? '' : summary], [stars > 1, 'Close to the flag', `within ${green.close} m`], [stars > 2, 'In the hole', '']];
  return { ...r, title, summary, stars, advice: stars === 3 ? '' : tip, causes, task: { kind: 'golf', stars, why, lie, distance: d, rows, pays: null, tip: stars === 3 ? '' : tip } };
}

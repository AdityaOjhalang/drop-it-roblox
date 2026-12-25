// node roblox/tools/hidden-game.mjs [players] [plans: entry.plan of shared/Offers, e.g. 1.1,3.2, or all] [late] [slow]   the whole game on a test server with real clients.
// The same plan twice must play the recording again (always tested). fresh: every plan is computed anew, to measure.
// Tests of repairs: exposed (hidden house where everybody gets it: the sheet must see it), slowstart (building it takes 2.5 s),
// boom (the first computation fails: nothing stays behind), race (player 2 plays slowly while player 1 presses Again).
// Checks: same kind of fall as before, what every client shows = what the physics did, "Again" = the same, bad messages do nothing.
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';
const [players = '2', which = 'all', ...more] = process.argv.slice(2), late = more.includes('late'), slow = more.includes('slow'), at = (f) => ({ $path: path.join(ROBLOX, f) });
const WANT = { 1.1: 'folded', 1.2: 'stands', 2.1: 'laid', 3.1: 'stands', 3.2: 'folded', 3.3: 'laid', 4.1: 'laid', 4.2: 'folded' }, plans = which === 'all' ? ['1.1', '3.2', '3.3', '3.1', '4.1', '4.2', '2.1', '1.2'] : which.split(',');
const file = place('hidden-game', (t) => { t.ServerScriptService.Test = at('studio/hidden-game.server.luau'); t.StarterPlayer.StarterPlayerScripts.Test = at('studio/hidden-game.client.luau'); return t; });
const r = await studio(file, { players: Number(players), minutes: 25, args: JSON.stringify({ players: Number(players), plans: plans.map((p) => p.split('.').map(Number)), rude: true, late, slow, exposed: more.includes('exposed'), slowstart: more.includes('slowstart'), boom: more.includes('boom'), race: more.includes('race'), twice: !more.includes('fresh') && !more.includes('race'), fresh: more.includes('fresh') }) });
fs.writeFileSync(path.join(RAW, 'hidden-game.json'), JSON.stringify(r));
const own = r.trouble.filter((l) => /DropIt|Error/.test(l) && !/CoreGui|Stack Begin|Stack End/.test(l)); if (own.length) console.log(own.slice(0, 15).join('\n'));
const xyz = (s) => s.split(' ').map((p) => p.split(',').map(Number));
let bad = 0; const ok = (yes) => { if (!yes) bad++; return yes ? 'ok ' : 'BAD'; };
let truth = null;
for (const x of r.results.filter((x) => x.kind === 'true')) {
  truth = x.run; truth.pictures.forEach((p) => { p.x = xyz(p.p); });
  console.log(ok(truth.how === WANT[plans[x.number - 1]]), `plan ${plans[x.number - 1]}: ${truth.how}, fall ${truth.fall.toFixed(1)} s, computed in ${truth.compute.toFixed(1)} s, longest server frame ${(truth.freeze * 1000).toFixed(0)} ms, ${truth.freezes} freezes`);
  const seen = r.results.filter((s) => s.kind === 'seen'), k = x.number - 1;
  for (const s of [...new Set(seen.map((s) => s.player))].flatMap((p) => seen.filter((s) => s.player === p).slice(k * 2, k * 2 + 2))) {
    let sum = 0, n = 0, worst = 0, near = 0, over = 0, rest = 0;
    s.samples.forEach((f, q) => {
      const a = xyz(f.p), i = Math.max(0, truth.pictures.findLastIndex((p) => p.t <= f.t)), p = truth.pictures[i], o = truth.pictures[i + 1] ?? p, u = o === p ? 0 : (f.t - p.t) / (o.t - p.t);
      if (f.t > f.there + 1e-6) over++;
      a.forEach((v, b) => { if (truth.absent[b]) return; const d = Math.hypot(...v.map((c, w) => c - p.x[b][w] - (o.x[b][w] - p.x[b][w]) * u)); sum += d; n++; worst = Math.max(worst, d); if (u < 0.05 || u > 0.95) near = Math.max(near, d); if (q === s.samples.length - 1) rest = Math.max(rest, d); });
    });
    console.log(ok(rest <= 2 && over === 0 && sum / n < 3), `  ${s.player} ${s.round}: began ${s.wait.toFixed(1)} s after the button, played ${s.took.toFixed(1)} s, slowed down ${s.waited.toFixed(2)} s, ${s.samples.length} samples. Off from the physics: mean ${(sum / n).toFixed(1)} cm, worst ${worst.toFixed(0)} cm, at a picture ${near.toFixed(0)} cm, at the end ${rest.toFixed(1)} cm. Ahead of the data: ${over}`);
    if (s.cut.length) console.log('   text does not fit:', s.cut.slice(0, 5).join(' | '));
  }
}
if (!more.includes('fresh') && !more.includes('race')) for (const player of [...new Set(r.results.filter((s) => s.kind === 'seen').map((s) => s.player))]) {
  const mine = r.results.filter((s) => s.kind === 'seen' && s.player === player), stars = (s) => s.copy.join('\n').match(/stars: (\d) of 3/)?.[1];
  for (const s of mine.slice(plans.length * 2)) {
    const old = mine.find((o) => o.number === s.number && o.second === s.second), a = xyz(s.samples.at(-1).p), b = xyz(old.samples.at(-1).p), off = Math.max(...a.map((v, k) => Math.hypot(...v.map((c, w) => c - b[k][w]))));
    console.log(ok(s !== old && stars(s) !== undefined && stars(s) === stars(old) && off <= 1 && /Recording used again/.test(s.copy.join()) && /New computation/.test(old.copy.join())), `${player}, plan ${s.number}.${s.second} a second time: ${stars(old)} and ${stars(s)} stars, rubble off by ${off.toFixed(1)} cm, began ${s.wait.toFixed(1)} s after the button`);
  }
}
for (const l of r.lines.filter((l) => l.startsWith('check '))) console.log(ok(l.endsWith('yes')), l);
for (const x of r.results.filter((x) => x.kind === 'race')) console.log(ok(x.during === 0 && x.sheet && x.replays === 1), `${x.player}: frames with sheet or buttons over a fall ${x.during}, sheet at the end ${x.sheet}, Again during its fall ${x.replays} time(s)`);
// what stands on the screens at the end: the plan that was played again last, else the last computed one
if (!more.includes('fresh') && truth) { truth = r.results.find((x) => x.kind === 'true' && x.number === 1).run; truth.pictures.forEach((p) => { p.x = xyz(p.p); }); }
for (const l of r.results.filter((x) => x.kind === 'late' && x.player === 'Player3')) console.log(ok(l.fired === 0), `the late player saw ${l.fired} old flashes`);
for (const l of r.results.filter((x) => x.kind === 'late')) { const a = xyz(l.look), e = truth.pictures.at(-1).x; const d = Math.max(...a.map((v, b) => (truth.absent[b] ? 0 : Math.hypot(...v.map((c, w) => c - e[b][w]))))); console.log(ok(d <= 2), `after the late player came, ${l.player} shows the same rubble: off by ${d.toFixed(1)} cm`); }
if (!more.includes('race')) console.log(ok(r.lines.some((l) => /rude messages:\s*0$/.test(l))), 'bad messages start nothing');
for (const l of r.results.filter((x) => x.kind === 'layout')) { const cut = l.list.filter((e) => e[10] === false && e[6]).map((e) => e[6]); if (cut.length) console.log(`   ${l.name} ${l.w} x ${l.h}, text does not fit:`, [...new Set(cut)].slice(0, 8).join(' | ')); }
if (more.includes('exposed')) { const line = r.results.find((x) => x.kind === 'seen')?.copy.join('\n').match(/Hidden parts that got here: .*/)?.[0] ?? 'no sheet'; console.log(ok(/: [1-9]\d* BAD/.test(line)), 'the sheet sees exposed parts:', line); }
if (more.includes('slowstart')) for (const x of r.results.filter((x) => x.kind === 'seen' && x.round === 'fire')) console.log(ok(x.wait <= 10), `slow start: the fall began ${x.wait.toFixed(1)} s after the button`);
for (const s of r.results.filter((x) => x.kind === 'seen' && x.round === 'fire' && x.player === 'Player1')) console.log(s.copy.join('\n'));
console.log(ok(!r.error), r.error ?? 'Studio ended well', `| ${bad} bad`);
process.exit(bad ? 1 : 0);

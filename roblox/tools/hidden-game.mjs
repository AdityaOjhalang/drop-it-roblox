// node roblox/tools/hidden-game.mjs [players] [plans, e.g. 123] [late] [slow]   the whole game on a test server with real clients.
// Checks: same kind of fall as before, what every client shows = what the physics did, "Again" = the same, bad messages do nothing.
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';
const [players = '2', plans = '123', ...more] = process.argv.slice(2), late = more.includes('late'), slow = more.includes('slow'), at = (f) => ({ $path: path.join(ROBLOX, f) });
const file = place('hidden-game', (t) => { t.ServerScriptService.Test = at('studio/hidden-game.server.luau'); t.StarterPlayer.StarterPlayerScripts.Test = at('studio/hidden-game.client.luau'); return t; });
const r = await studio(file, { players: Number(players), minutes: 12, args: JSON.stringify({ players: Number(players), plans: [...plans].map(Number), rude: true, late, slow }) });
fs.writeFileSync(path.join(RAW, 'hidden-game.json'), JSON.stringify(r));
const own = r.trouble.filter((l) => /DropIt|Error/.test(l) && !/CoreGui|Stack Begin|Stack End/.test(l)); if (own.length) console.log(own.slice(0, 15).join('\n'));
const xyz = (s) => s.split(' ').map((p) => p.split(',').map(Number)), WANT = { 1: 'folded', 2: 'laid', 3: 'turned' };
let bad = 0; const ok = (yes) => { if (!yes) bad++; return yes ? 'ok ' : 'BAD'; };
let truth = null;
for (const x of r.results.filter((x) => x.kind === 'true')) {
  truth = x.run; truth.pictures.forEach((p) => { p.x = xyz(p.p); });
  console.log(ok(truth.how === WANT[x.number]), `plan ${x.number}: ${truth.how}, fall ${truth.fall.toFixed(1)} s, computed in ${truth.compute.toFixed(1)} s, longest server frame ${(truth.freeze * 1000).toFixed(0)} ms, ${truth.freezes} freezes`);
  const seen = r.results.filter((s) => s.kind === 'seen'), k = [...plans].indexOf(String(x.number));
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
for (const l of r.results.filter((x) => x.kind === 'late')) { const a = xyz(l.look), e = truth.pictures.at(-1).x; const d = Math.max(...a.map((v, b) => (truth.absent[b] ? 0 : Math.hypot(...v.map((c, w) => c - e[b][w]))))); console.log(ok(d <= 2), `after the late player came, ${l.player} shows the same rubble: off by ${d.toFixed(1)} cm`); }
console.log(ok(r.lines.some((l) => /rude messages:\s*0$/.test(l))), 'bad messages start nothing');
for (const s of r.results.filter((x) => x.kind === 'seen').slice(0, 1)) console.log(s.copy.join('\n'));
console.log(ok(!r.error), r.error ?? 'Studio ended well', `| ${bad} bad`);
process.exit(bad ? 1 : 0);

// node ../roblox/tools/party-game.mjs [players] [rounds] [boom] [change: in round 2 one leaves and one joins]   (in pro/, through tools/turn.mjs)
// The party game on a real test server with scripted players. Checks: no error lines, nobody inside at the bang, all
// clients show the same rubble and stars, no hidden parts on clients, a round takes 150 s at most.
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';
const [players = '2', rounds = '3', ...more] = process.argv.slice(2), at = (f) => ({ $path: path.join(ROBLOX, f) });
const file = place('party-game', (t) => { t.ServerScriptService.Test = at('studio/party-game.server.luau'); t.StarterPlayer.StarterPlayerScripts.Test = at('studio/party-game.client.luau'); return t; }, 'party.project.json');
const r = await studio(file, { players: Number(players), minutes: 3 + 3 * Number(rounds), args: JSON.stringify({ players: Number(players), rounds: Number(rounds), change: more.includes('change'), boom: more.includes('boom') ? 2 : 0 }) });
fs.writeFileSync(path.join(RAW, 'party-game.json'), JSON.stringify(r));
let bad = 0; const ok = (yes, text) => { if (!yes) bad++; console.log(yes ? 'ok ' : 'BAD', text); };
const own = r.trouble.filter((l) => !/CoreGui|StarterScript|Stack (Begin|End)|boom \(test\)/.test(l)); if (own.length) console.log(own.slice(0, 20).join('\n'));
ok(!own.length, `${own.length} lines of errors or warnings`);
for (const l of r.lines.filter((l) => l.startsWith('check '))) ok(l.endsWith('yes'), l);
for (let k = 0; k < Number(rounds) - (more.includes('boom') ? 1 : 0); k++) {
  const all = r.results.filter((x) => x.kind === 'rubble' && x.round === k + 1), a = all[0]; if (all.length < Number(players)) { ok(false, `round ${k + 1}: a client did not show it`); continue; }
  const off = Math.max(...all.map((x) => Math.max(...x.list.map((v, i) => Math.hypot(...v.map((c, w) => c - a.list[i][w]))))));
  ok(off <= 2 && all.every((x) => x.stars === a.stars && x.percent === a.percent), `round ${k + 1}: ${a.percent} % down, ${a.stars} stars on all ${all.length} clients, rubble differs by ${off.toFixed(1)} cm; ${r.results.filter((x) => x.kind === 'fall' && x.round === k + 1).map((f) => `${f.player} saw ${f.fired} bangs ${f.late.toFixed(2)} s after zero, waited ${f.waited.toFixed(2)} s for data`).join(', ')}`);
}
for (const l of r.lines.filter((l) => l.startsWith('walked '))) ok(!l.includes('NOT'), l);
const times = r.lines.map((l) => l.match(/^phase (\w+) took ([\d.]+) s/)).filter(Boolean); let sum = 0;
for (const m of times) { sum += Number(m[2]); if (m[1] === 'next') { if (sum > 5) ok(sum <= 150, `a round took ${sum.toFixed(0)} s`); sum = 0; } }
ok(!r.error, r.error ?? 'Studio ended well'); console.log(bad, 'bad');
process.exit(bad ? 1 : 0);

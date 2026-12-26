// node ../roblox/tools/party-game.mjs [players] [rounds] [boom]   (in pro/, through tools/turn.mjs)
// The party game on a real test server with scripted players. Checks: no error lines, nobody inside at the bang, all
// clients show the same rubble and stars, no hidden parts on clients, a round takes 150 s at most.
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';
const [players = '2', rounds = '3', ...more] = process.argv.slice(2), at = (f) => ({ $path: path.join(ROBLOX, f) });
const file = place('party-game', (t) => { t.ServerScriptService.Test = at('studio/party-game.server.luau'); t.StarterPlayer.StarterPlayerScripts.Test = at('studio/party-game.client.luau'); return t; }, 'party.project.json');
const r = await studio(file, { players: Number(players), minutes: 3 + 3 * Number(rounds), args: JSON.stringify({ players: Number(players), rounds: Number(rounds), boom: more.includes('boom') ? 1 : 0 }) });
fs.writeFileSync(path.join(RAW, 'party-game.json'), JSON.stringify(r));
let bad = 0; const ok = (yes, text) => { if (!yes) bad++; console.log(yes ? 'ok ' : 'BAD', text); };
const own = r.trouble.filter((l) => !/CoreGui|boom \(test\)/.test(l)); if (own.length) console.log(own.slice(0, 20).join('\n'));
ok(!own.length, `${own.length} lines of errors or warnings`);
for (const l of r.lines.filter((l) => l.startsWith('check '))) ok(l.endsWith('yes'), l);
const names = [...new Set(r.results.map((x) => x.player))], of = (p, kind) => r.results.filter((x) => x.player === p && x.kind === kind);
for (let k = 0; k < Number(rounds) - (more.includes('boom') ? 1 : 0); k++) {
  const all = names.map((p) => of(p, 'rubble')[k]), a = all[0]; if (!a || all.includes(undefined)) { ok(false, `round ${k + 1}: a client did not show it`); continue; }
  const off = Math.max(...all.map((x) => Math.max(...x.list.map((v, i) => Math.hypot(...v.map((c, w) => c - a.list[i][w]))))));
  ok(off <= 2 && all.every((x) => x.stars === a.stars && x.percent === a.percent), `round ${k + 1}: ${a.percent} % down, ${a.stars} stars on all ${all.length} clients, rubble differs by ${off.toFixed(1)} cm; ${names.map((p) => { const f = of(p, 'fall')[k]; return `${p} saw ${f?.fired} bangs, slowed down ${f?.waited.toFixed(1)} s`; }).join(', ')}`);
}
for (const l of r.lines.filter((l) => l.startsWith('walked '))) ok(!l.includes('NOT'), l);
const times = r.lines.map((l) => l.match(/^phase (\w+) took ([\d.]+) s/)).filter(Boolean); let sum = 0;
for (const m of times) { sum += Number(m[2]); if (m[1] === 'next') { if (sum > 5) ok(sum <= 150, `a round took ${sum.toFixed(0)} s`); sum = 0; } }
ok(!r.error, r.error ?? 'Studio ended well'); console.log(bad, 'bad');
process.exit(bad ? 1 : 0);

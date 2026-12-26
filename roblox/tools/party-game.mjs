// node ../roblox/tools/party-game.mjs [players] [rounds] [change] [boom] [idle]   (in pro/, through tools/turn.mjs)
// The finished file release/DropIt.rbxl (a copy, byte for byte) on a real test server with scripted players: the plugin adds
// the test scripts. change: in round 2 one leaves and one joins. boom: the first computations fail. idle: the last player
// does nothing. tries: before the first bomb of rounds 1 and 2 every client jumps on the plunger 16 times and taps 16 far supports. hard: one leaves and one joins in every round, each time in another phase, and one device also sends rubbish. lag: the first player is slow during the first fall, so the quality must go down and up again. Checks: no error lines, nobody inside at the bang, all clients show the same rubble and stars, no hidden
// parts on clients, a round takes 150 s at most. Log for people: studio/results/party-rounds-<date>-<clients>x<rounds>.txt
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, RAW, ROBLOX, studio } from './studio-lib.mjs';
const [players = '2', rounds = '3', ...more] = process.argv.slice(2), has = (w) => more.includes(w), read = (f) => fs.readFileSync(path.join(ROBLOX, f), 'utf8');
const release = path.join(ROBLOX, '../release/DropIt.rbxl'), copy = path.join(OUT, 'party-release.rbxl'), hash = createHash('sha256').update(fs.readFileSync(release)).digest('hex');
fs.copyFileSync(release, copy);
const inject = [{ into: 'game:GetService("ServerScriptService")', class: 'Script', name: 'Test', source: read('studio/party-game.server.luau') }, { into: 'game:GetService("StarterPlayer").StarterPlayerScripts', class: 'LocalScript', name: 'Test', source: read('studio/party-game.client.luau') }];
const began = new Date(), P = Number(players), N = Number(rounds);
const r = await studio(copy, { players: P, minutes: 4 + 2.5 * N + (has('tries') ? 14 : 0), inject, args: JSON.stringify({ players: P, rounds: N, change: has('change'), boom: has('boom') ? 2 : 0, hard: has('hard'), tries: has('tries'), idle: has('idle') ? P : 0, lag: has('lag') ? 1 : 0 }) });
fs.writeFileSync(path.join(RAW, 'party-game.json'), JSON.stringify(r));
const out = [], say = (t) => { out.push(t); console.log(t); };
let bad = 0; const ok = (yes, text) => { if (!yes) bad++; say(`${yes ? 'ok ' : 'BAD'} ${text}`); };
const head = execFileSync('git', ['log', '-1', '--format=%h %s'], { cwd: ROBLOX, encoding: 'utf8' }).trim();
say(`Party rounds, ${began.toISOString()}, ${P} clients, ${N} rounds ${more.join(' ')}`); say(`File: release/DropIt.rbxl, SHA-256 ${hash}`); say(`Last commit: ${head}`); say('Scripted players in Studio on one PC. Nothing was drawn on a screen.');
const res = (kind, k) => r.results.filter((x) => x.kind === kind && x.round === k);
let k = 0, block = [], times = [];
for (const l of [...r.lines, 'END']) {
  const t = l.match(/^phase (\w+) took ([\d.]+) s/);
  if (t) times.push([t[1], Number(t[2])]);
  else if (/^(fall \d|computed|leaves|one joins|walked|Party round|memory|taps|tapped|peak|joined|quality)/.test(l)) block.push(l);
  if (l === 'END' || (t && t[1] === 'next' && k + block.length > 0 && block.some((b) => b.startsWith('Party round')))) {
    k++; say(''); say(`== Round ${k}`);
    for (const b of block) say('   ' + b);
    say(`   phases: ${times.map((x) => `${x[0]} ${x[1]} s`).join(', ')}`);
    const all = res('rubble', k), a = all[0], falls = res('fall', k);
    if (k <= N) {
      if (!a || all.length < P) ok(false, `${all.length} of ${P} clients showed the result`);
      if (a) { const off = Math.max(...all.map((x) => Math.max(...x.list.map((v, i) => Math.hypot(...v.map((c, w) => c - a.list[i][w])))))), roll = all.some((x) => x.rolling); ok((off <= 2 || roll && off < 100) && all.every((x) => x.stars === a.stars && x.percent === a.percent), `${a.percent} % down, ${a.stars} stars on all ${all.length} clients, rubble differs by ${off.toFixed(1)} cm${roll ? ' (some of it still rolls)' : ''}`); }
      if (falls.length) ok(falls.every((f) => f.waited < 0.3 && f.late < 0.5), `first bang after zero: ${falls.map((f) => f.late.toFixed(2)).join(' ')} s; playback waited for data: ${falls.map((f) => f.waited.toFixed(2)).join(' ')} s; bangs seen: ${falls.map((f) => f.fired).join(' ')}`);
      const sum = times.reduce((n, x) => n + x[1], 0); if (l !== 'END') ok(sum <= 150 || has('tries'), `the round took ${sum.toFixed(0)} s`);
    }
    block = []; times = [];
  }
}
say(''); say('== Whole run');
for (const l of r.lines.filter((l) => l.startsWith('check '))) ok(l.endsWith('yes'), l);
const steps = r.lines.filter((l) => l.startsWith('quality ')), of = (who) => steps.filter((l) => l.startsWith(`quality ${who}:`) && l.includes('->'));
ok(steps.filter((l) => l.includes(': start ')).every((l) => l.includes('start high')), 'every client on this PC starts on high');
if (has('lag')) ok(of('Player1').some((l) => l.includes('high -> middle')) && of('Player1').some((l) => / (low -> middle|middle -> high):/.test(l)), `the slow client went down and up again: ${of('Player1').length} steps`);
ok(steps.every((l) => !l.includes('->') || (has('lag') && l.startsWith('quality Player1:'))), 'no smooth client changed its quality');
for (const l of r.lines.filter((l) => l.startsWith('walked '))) if (!l.startsWith('walked NOT')) ok(!l.includes('NOT'), l); else say('   ' + l);
const sum = {}; for (const l of r.lines.filter((l) => l.startsWith('taps '))) for (const [q, v] of Object.entries(JSON.parse(l.slice(l.indexOf('{'))))) sum[q] = (sum[q] ?? 0) + v;
if (sum.tapped) { ok(sum.exact + sum.near >= sum.tapped * 0.8, `taps on the house at 844 x 390: ${sum.tapped}; the support meant ${sum.exact}, one beside it or in front of it ${sum.near}, another one or none ${sum.far}`); ok(sum.threw >= sum.ran * 0.8, `taps on supports out of reach: ${sum.ran}; ran there and threw ${sum.threw}, in ${(sum.way / Math.max(1, sum.threw)).toFixed(1)} s on average`); ok(sum.back > 0 && sum.backOk === sum.back, `taps on an own bomb: ${sum.back}, taken back ${sum.backOk}`); }
const memory = {}; for (const m of r.lines.map((l) => l.match(/^memory (\w+) round (\d+): (\d+) MB/)).filter(Boolean)) (memory[m[1]] ??= []).push(Number(m[3]));
for (const [who, v] of Object.entries(memory)) say(`   memory ${who}: ${v.join(' ')} MB`);
const own = r.trouble.filter((l) => !/CoreGui|StarterScript|Stack (Begin|End)|boom \(test\)/.test(l));
ok(!own.length, `${own.length} lines of errors or warnings`); for (const l of own.slice(0, 20)) say('   ' + l);
ok(!r.error, r.error ?? 'Studio ended well'); say(`${bad} bad`);
const day = `${began.getFullYear()}-${String(began.getMonth() + 1).padStart(2, '0')}-${String(began.getDate()).padStart(2, '0')}`, base = path.join(ROBLOX, 'studio/results', `party-rounds-${day}-${P}x${N}`);
let file = `${base}.txt`; for (let q = 2; fs.existsSync(file); q++) file = `${base}-${q}.txt`;
fs.writeFileSync(file, out.join('\n') + '\n'); console.log(file);
process.exit(bad ? 1 : 0);

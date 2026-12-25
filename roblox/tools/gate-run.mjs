// node roblox/tools/gate-run.mjs <experiment>   runs jobs of gate-jobs.mjs in Roblox Studio with a local plugin.
// Safe: one Studio at a time, only a local place, the plugin file is always removed, only our own process is stopped.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROBLOX, RESULTS } from './gate-lib.mjs';
import { JOBS } from './gate-jobs.mjs';
const name = process.argv[2], exp = JOBS[name];
if (!exp) { console.log('experiments:', Object.keys(JOBS).join(' ')); process.exit(1); }
const RB = path.join(process.env.LOCALAPPDATA, 'Roblox'), EXE = path.join(RB, 'Versions/version-f5b76192db064e09/RobloxStudioBeta.exe');
const PLUGIN = path.join(RB, 'Plugins', 'dropit-gate.server.lua'), LOGS = path.join(RB, 'logs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const studios = () => (execFileSync('tasklist', ['/FI', 'IMAGENAME eq RobloxStudioBeta.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).match(/"RobloxStudioBeta\.exe","(\d+)"/g) ?? []).map((s) => Number(s.match(/(\d+)"$/)[1]));
for (let k = 0; studios().length; k++) { if (k === 0) console.log('another Studio runs, waiting:', studios()); if (k > 240) throw new Error('the other Studio did not end'); await wait(5000); }

const stepping = exp.stepping ?? 'Fixed', out = path.join(ROBLOX, 'out'), proj = path.join(out, `gate-${stepping}.project.json`), place = path.join(out, `gate-${stepping}.rbxl`);
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(RESULTS, { recursive: true });
fs.writeFileSync(proj, JSON.stringify({ name: 'Gate', tree: { $className: 'DataModel', Workspace: { $className: 'Workspace', $properties: { PhysicsSteppingMethod: stepping, StreamingEnabled: false } } } }));
execFileSync(path.join(ROBLOX, '../tools/bin/rojo/rojo.exe'), ['build', proj, '-o', place]);
const lua = (v) => Array.isArray(v) ? `{${v.map(lua).join(',')}}` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, w]) => `${k}=${lua(w)}`).join(',')}}` : JSON.stringify(v);
const code = `local DATA = (function() ${fs.readFileSync(path.join(ROBLOX, 'studio/gate-data.luau'), 'utf8')} end)()\nlocal JOBS = ${lua(exp.jobs)}\n${fs.readFileSync(path.join(ROBLOX, 'studio/gate.plugin.luau'), 'utf8')}`;

const started = Date.now(), seen = {}, results = [];
let child, error = null, ended = false;
try {
  fs.writeFileSync(PLUGIN, code);
  child = spawn(EXE, [place], { stdio: 'ignore' });
  console.log('Studio', child.pid, stepping, exp.jobs.length, 'jobs');
  let log = null, done = 0, last = Date.now(), exited = false;
  child.on('exit', () => { exited = true; });
  while (!ended) {
    await wait(1000);
    if (exited) { error = 'Studio ended by itself'; break; }
    if (Date.now() - started > (exp.minutes ?? 10) * 60000) { error = 'time limit'; break; }
    if (Date.now() - last > 150000) { error = 'nothing heard for 150 s'; break; }
    log ??= fs.readdirSync(LOGS).filter((f) => /Studio.*_last\.log$/.test(f)).map((f) => path.join(LOGS, f)).filter((f) => fs.statSync(f).birthtimeMs > started - 2000).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    if (!log) continue;
    const text = fs.readFileSync(log, 'utf8'), upto = text.lastIndexOf('\n') + 1;
    for (const line of text.slice(done, upto).split(/\r?\n/)) {
      if (/dropit-gate.*:\d+:/.test(line)) { console.log(line.slice(0, 400)); if (!line.includes('DROPIT')) error = line; }
      const m = line.match(/DROPIT (.*)$/);
      if (!m || !line.includes('FLog::CreatorOutput')) continue;
      last = Date.now();
      const j = m[1].match(/^J (\d+) (\d+) (\d+) (.*)$/);
      if (!j) { console.log('  ', m[1]); if (m[1].startsWith('ERROR')) error = m[1]; if (m[1].startsWith('END')) ended = true; continue; }
      (seen[j[1]] ??= [])[j[2] - 1] = j[4];
      if (seen[j[1]].filter((x) => x !== undefined).length === Number(j[3])) results.push(JSON.parse(seen[j[1]].join('')));
    }
    done = upto;
  }
} finally {
  fs.rmSync(PLUGIN, { force: true });
  if (child?.pid && child.exitCode === null) { try { process.kill(child.pid); } catch { /* gone */ } }
}
for (let k = 0; k < 20 && studios().includes(child.pid); k++) await wait(500);
fs.writeFileSync(path.join(RESULTS, `${name}.json`), JSON.stringify({ experiment: name, stepping, date: new Date().toISOString(), error, results }));
console.log(error ? `FAILED: ${error}` : 'ok', results.length, 'results', ((Date.now() - started) / 1000).toFixed(0), 's; plugin removed:', !fs.existsSync(PLUGIN), 'studio gone:', !studios().includes(child.pid));
process.exit(error ? 1 : 0);

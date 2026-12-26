// Runs one place in Roblox Studio with a local plugin that starts a test (Run mode or a test server with clients).
// Safe: one Studio at a time, only a local place, the plugin file is always removed, only our own process id is stopped.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROBLOX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROBLOX, 'out'), RAW = path.join(ROBLOX, 'studio', 'raw');
const RB = path.join(process.env.LOCALAPPDATA, 'Roblox'), EXE = path.join(RB, 'Versions/version-f5b76192db064e09/RobloxStudioBeta.exe');
const PLUGIN = path.join(RB, 'Plugins', 'dropit-hidden.server.lua'), LOGS = path.join(RB, 'logs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** The test server and its clients are processes of their own: only those that descend from our Studio. */
const family = (pid) => {
  const all = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', `ConvertTo-Json -Compress @(Get-CimInstance Win32_Process -Filter "Name='RobloxStudioBeta.exe'" | Select-Object ProcessId,ParentProcessId)`], { encoding: 'utf8' }).trim() || '[]'), mine = new Set([pid]);
  for (let k = 0; k < 4; k++) for (const p of all) if (mine.has(p.ParentProcessId)) mine.add(p.ProcessId);
  return [...mine];
};
const studios = () => (execFileSync('tasklist', ['/FI', 'IMAGENAME eq RobloxStudioBeta.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8' }).match(/"RobloxStudioBeta\.exe","(\d+)"/g) ?? []).map((s) => Number(s.match(/(\d+)"$/)[1]));

/** The game's own project plus extra files and properties for a test. Returns the place file. */
export function place(name, change = (tree) => tree, base = 'default.project.json') {
  const project = JSON.parse(fs.readFileSync(path.join(ROBLOX, base), 'utf8'));
  const full = (o) => { for (const [k, v] of Object.entries(o)) if (k === '$path') o[k] = path.resolve(ROBLOX, v); else if (v && typeof v === 'object') full(v); return o; };
  const proj = path.join(OUT, `${name}.project.json`), file = path.join(OUT, `${name}.rbxl`);
  fs.mkdirSync(OUT, { recursive: true });
  project.tree = change(full(project.tree));
  fs.writeFileSync(proj, JSON.stringify(project));
  execFileSync(path.join(ROBLOX, '../tools/bin/rojo/rojo.exe'), ['build', proj, '-o', file]);
  return file;
}

/** inject: [{ into: 'game:GetService("ServerScriptService")', class, name, source }], scripts that the plugin adds to an unchanged place file. */
/** players 0: Run mode. Lines "DROPIT ..." come back as text, "DROPIT J id k n part" as JSON objects. The test ends with "DROPIT END". */
export async function studio(file, { players = 0, minutes = 6, args = '', inject = [] } = {}) {
  for (let k = 0; studios().length; k++) { if (k === 0) console.log('another Studio runs, waiting:', studios()); if (k > 240) throw new Error('the other Studio did not end'); await wait(5000); }
  const code = `if game:GetService("RunService"):IsRunning() then return end
local test = game:GetService("StudioTestService")
task.wait(4)
${inject.map((o) => `do local s = Instance.new("${o.class}") s.Name = "${o.name}" s.Source = [====[
${o.source}]====] s.Parent = ${o.into} end`).join('\n')}
settings().Physics.PhysicsEnvironmentalThrottle = Enum.EnviromentalPhysicsThrottle.Disabled
print("DROPIT starting ${players} players")
local ok, err = pcall(function() return test:${players ? `ExecuteMultiplayerTestAsync(${players}, ` : 'ExecuteRunModeAsync('}${JSON.stringify(args)}) end)
print(if ok then "DROPIT END" else "DROPIT ERROR", err)`;
  const started = Date.now(), seen = {}, results = [], lines = [], trouble = [], done = {};
  let child, error = null, ended = false, ours = [];
  try {
    fs.writeFileSync(PLUGIN, code);
    child = spawn(EXE, [file], { stdio: 'ignore' });
    console.log('Studio', child.pid, path.basename(file), players, 'players');
    let last = Date.now(), exited = false;
    child.on('exit', () => { exited = true; });
    while (!ended && !error) {
      await wait(1000);
      if (exited) { error = 'Studio ended by itself'; break; }
      if (Date.now() - started > minutes * 60000) { error = 'time limit'; break; }
      if (Date.now() - last > 120000) { error = 'nothing heard for 120 s'; break; }
      for (const f of fs.readdirSync(LOGS).filter((f) => /Studio.*\.log$/.test(f)).map((f) => path.join(LOGS, f)).filter((f) => fs.statSync(f).birthtimeMs > started - 2000)) {
        const from = done[f] ?? 0, fresh = Buffer.alloc(fs.statSync(f).size - from), fd = fs.openSync(f); // only the new part: whole logs filled the memory
        const got = fs.readSync(fd, fresh, 0, fresh.length, from), upto = fresh.subarray(0, got).lastIndexOf(10) + 1;
        fs.closeSync(fd);
        for (const line of fresh.toString('utf8', 0, upto).split(/\r?\n/)) {
          if (!line.includes('FLog::')) continue;
          const m = line.match(/DROPIT (.*)$/);
          if (!m) { if (/FLog::(Error|Warning|CreatorOutput|ScriptContext)/.test(line) && /DropIt|dropit|Script|Stack|Requested|error/.test(line)) { trouble.push(line.slice(0, 500)); } continue; }
          last = Date.now();
          const j = m[1].match(/^J (\S+) (\d+) (\d+) (.*)$/);
          if (!j) { console.log('  ', m[1].slice(0, 300)); lines.push(m[1]); if (m[1].startsWith('ERROR')) error = m[1]; if (m[1].startsWith('END')) ended = true; continue; }
          (seen[j[1]] ??= [])[j[2] - 1] = j[4];
          if (seen[j[1]].filter((x) => x !== undefined).length === Number(j[3])) results.push(JSON.parse(seen[j[1]].join('')));
        }
        done[f] = from + upto;
      }
    }
  } finally {
    fs.rmSync(PLUGIN, { force: true });
    try { ours = child?.pid ? family(child.pid) : []; } catch (e) { console.log('no process list', e.message); }
    if (child?.pid && child.exitCode === null) { try { process.kill(child.pid); } catch { /* gone */ } }
  }
  for (let k = 0; k < 24 && studios().some((p) => ours.includes(p)); k++) { await wait(500); if (k === 16) for (const p of ours) if (studios().includes(p)) { try { process.kill(p); } catch { /* gone */ } } }
  console.log(error ? `FAILED: ${error}` : 'ok', results.length, 'results', ((Date.now() - started) / 1000).toFixed(0), 's; plugin removed:', !fs.existsSync(PLUGIN), 'our Studios gone:', !studios().some((p) => ours.includes(p)));
  return { error, results, lines, trouble };
}

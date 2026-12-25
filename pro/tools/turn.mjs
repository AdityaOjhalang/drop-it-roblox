// At most three heavy jobs at once for the whole project, at low priority.
//   node tools/turn.mjs node tools/search.mjs 60
//   node tools/turn.mjs --alone npm test      for time measurements: waits until no other job runs, and keeps others out
// Waits for a free place (and for 3 GB of free commit memory, if others run), then runs yours.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';

const LOCKS = ['out/.turn-1', 'out/.turn-2', 'out/.turn-3'];
const MIN_FREE = 3; // GB
const args = process.argv.slice(2);
const alone = args[0] === '--alone';
if (alone) args.shift();
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const drop = (lock) => rmSync(lock, { force: true });
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
mkdirSync('out', { recursive: true });

/** Null: it is ours now. Otherwise the process that holds it (0: just released). */
function take(lock) {
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
    return null;
  } catch {
    let pid = 0;
    try { pid = Number(readFileSync(lock, 'utf8')); } catch { /* just released */ }
    if (pid && !alive(pid)) drop(lock);
    return pid;
  }
}
const freeCommit = () => process.platform !== 'win32' ? Infinity : Number(execFileSync('powershell', ['-NoProfile', '-Command',
  '(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory'], { windowsHide: true })) / 1048576;

let told = false;
const tell = (text) => { if (!told) console.log(text); told = true; };
const mine = [];
process.on('exit', () => mine.forEach(drop));
if (alone) {
  // always in the same order, so two of these cannot block each other
  for (const lock of LOCKS) {
    for (let pid; (pid = take(lock)) !== null;) {
      tell(`waiting to be alone, process ${pid} runs`);
      await wait(1500);
    }
    mine.push(lock);
  }
}
while (!mine.length) {
  const holders = LOCKS.map((lock) => {
    if (mine.length) return null;
    const pid = take(lock);
    if (pid === null) mine.push(lock);
    return pid;
  });
  if (!mine.length) {
    tell(`waiting for a place, processes ${holders.join(', ')} run`);
    await wait(1500);
  } else if (LOCKS.some((lock) => { try { return lock !== mine[0] && alive(Number(readFileSync(lock, 'utf8'))); } catch { return false; } }) && freeCommit() < MIN_FREE) {
    drop(mine.pop());
    tell(`waiting for ${MIN_FREE} GB of free memory`);
    await wait(15000);
  }
}
const child = spawn(args[0], args.slice(1), { stdio: 'inherit' }); // children inherit the low priority on Windows
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill());
child.on('exit', (code) => process.exit(code ?? 1));

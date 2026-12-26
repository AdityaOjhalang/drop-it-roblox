// node ../roblox/tools/party-plans.mjs <house> <n> <bombs,bombs,..> <strength 0|1|2> [seed]   (in pro/, through tools/turn.mjs)
// Random bomb sets as children throw them, through the web simulation (only used, not changed). Prints how often the house falls.
// strength 0: a bomb is one cut charge (a core wall needs two bombs). 1: a bomb also weakens its own support (one is enough
// for a core wall). 2: it also weakens the nearest free support of the same floor.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROBLOX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { createRun, getBuilding, liveUse, loadSim } = await import(pathToFileURL(path.join(ROBLOX, '../pro/src/sim/index.js')));
export function random(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const KINDS = ['mixed', 'walk', 'middle', 'side', 'spot'];
/** Ids of supports in the order thrown. mixed: anywhere; walk: each next one near the last; middle, side: ground floor and first floor of that part; spot: everything close to one point */
export function throws(B, kind, n, rnd, twoOnCore) {
  const all = B.members.filter((m) => ['column', 'wall', 'core'].includes(m.kind)), full = (m, got) => got.filter((id) => id === m.id).length >= (m.kind === 'core' && twoOnCore ? 2 : 1);
  const pick = (list) => list[Math.floor(rnd() * list.length)], got = [], halfX = B.grid.x.at(-1), sideX = rnd() < 0.5 ? -1 : 1, alongZ = rnd() < 0.3, halfZ = B.grid.z.at(-1);
  const floor = () => { const r = rnd(); return r < 0.7 ? 0 : r < 0.9 ? 1 : 2 + Math.floor(rnd() * 3); }, d = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
  let last = pick(all.filter((m) => m.storey === 0));
  const start = last;
  while (got.length < n) {
    const s = floor(), free = all.filter((m) => m.storey === s && !full(m, got)), near = (list, to, k) => [...list].sort((a, b) => d(a, to) - d(b, to)).slice(0, k);
    let list = free;
    if (kind === 'walk') list = near(free, last, 4);
    if (kind === 'middle') list = near(all.filter((m) => m.storey <= 1 && !full(m, got)), { pos: [0, 0, 0] }, 99).sort((a, b) => a.storey - b.storey || Math.abs(a.pos[0]) - Math.abs(b.pos[0])).slice(0, 3);
    if (kind === 'side') { const v = (m) => (alongZ ? m.pos[2] / halfZ : m.pos[0] / halfX) * sideX; list = all.filter((m) => m.storey <= 1 && !full(m, got)).sort((a, b) => a.storey - b.storey || v(b) - v(a)).slice(0, 3); }
    if (kind === 'spot') list = near(all.filter((m) => m.storey <= 2 && !full(m, got)).map((m) => m), start, 4);
    if (!list.length) continue;
    last = pick(list); got.push(last.id);
  }
  return got;
}
export function planOf(B, ids, strength) {
  const member = (id) => B.members[B.index.get(id)], prep = [], charges = ids.map((id, k) => ({ id, type: 'cut', delay: Math.round(k * 2) / 10 })), plan = { building: B.id, goal: 'footprint', prep, charges };
  const weaken = (id) => { if (prep.some((p) => p.id === id)) return; prep.push({ id, action: 'weaken' }); if (Math.max(...Object.values(liveUse(plan).use)) > 0.95) prep.pop(); };
  if (strength > 0) for (const id of new Set(ids)) if (member(id).kind === 'core') weaken(id);
  if (strength > 1) for (const id of ids) {
    const m = member(id), o = B.members.filter((o) => o.storey === m.storey && ['column', 'wall', 'core'].includes(o.kind) && !ids.includes(o.id) && !prep.some((p) => p.id === o.id)).sort((a, b) => Math.hypot(a.pos[0] - m.pos[0], a.pos[2] - m.pos[2]) - Math.hypot(b.pos[0] - m.pos[0], b.pos[2] - m.pos[2]))[0];
    if (o) weaken(o.id);
  }
  return plan;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await loadSim();
  const [house, n, counts, strength, seed = '1'] = process.argv.slice(2), B = getBuilding(house), out = [];
  for (const bombs of counts.split(',').map(Number)) for (const kind of KINDS) {
    const list = [], t = Date.now();
    for (let k = 0; k < Number(n); k++) {
      const rnd = random(Number(seed) * 100003 + k * 7919 + bombs * 31 + KINDS.indexOf(kind)), ids = throws(B, kind, bombs, rnd, strength === '0'), plan = planOf(B, ids, Number(strength)), run = createRun(plan);
      while (!run.done) run.advance(500);
      const r = run.result; list.push({ ids, how: r.how, down: r.fallenPct, near: Math.max(0, ...r.neighbours.map((n) => n.hit)), early: r.early, seconds: run.ticks / 60 });
    }
    const share = (f) => String(Math.round(list.filter(f).length / list.length * 100)).padStart(4), hows = {};
    for (const r of list) hows[r.how] = (hows[r.how] ?? 0) + 1;
    console.log(`${house} strength ${strength} bombs ${String(bombs).padStart(2)} ${kind.padEnd(6)} down>50 ${share((r) => r.down > 50)} %  >80 ${share((r) => r.down > 80)} %  10-50 ${share((r) => r.down >= 10 && r.down <= 50)} %  ${JSON.stringify(hows)} ${((Date.now() - t) / list.length).toFixed(0)} ms each`);
    out.push({ house, strength: Number(strength), bombs, kind, list });
  }
  fs.appendFileSync(path.join(ROBLOX, 'studio/raw/party-plans.jsonl'), out.map((o) => JSON.stringify(o)).join('\n') + '\n');
}

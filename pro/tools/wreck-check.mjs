// Nothing of the Glass Tower may vanish or jump while it stands above the dust. Walks through a run tick by tick, as the picture is drawn, and says
// for every big part the largest move from one tick to the next while its middle is above the line (m), and every body that is switched off up there.
// A loose column that hits something may stop hard: it is shown, not counted.
//   node tools/turn.mjs --free 5 node tools/wreck-check.mjs --page x.html [--only glass-square] [--above 30]
import { getBuilding } from '../src/sim/index.js';
import { arg, withJobs } from './film-lib.mjs';

const list = getBuilding('glass-tower').bodies.map((b) => ({ id: b.id, kind: b.kind })), above = Number(arg('above', 30)); let bad = 0;
if (!process.argv.includes('--only')) process.argv.push('--only', 'glass');
await withJobs({ size: 'pc' }, async (page, [name, , , plans]) => {
  for (const kind of ['good', 'few', 'all', 'all2', 'all3', 'bad']) {
    if (!plans[kind]) continue;
    const out = await page.evaluate(async ([plan, list, above]) => {
      await window.film.start(plan, { cut: 'onetake', tape: true });
      const view = window.game.view, data = view.scene.userData.bodyTex.image.data, N = list.length, parts = {}, off = [], was = [], named = {}, keep = [];
      view.scene.traverse((o) => { if (['crown', 'mast', 'corner'].includes(o.name)) { const k = o.name === 'corner' ? `corner ${o.parent.id}` : o.name; named[k] ??= o; } });
      const note = (k, tick, p, q, last, who = "") => { const m = Math.hypot(p[0] - last.p[0], p[1] - last.p[1], p[2] - last.p[2]), a = 2 * Math.acos(Math.min(1, Math.abs(p.length && q[0] * last.q[0] + q[1] * last.q[1] + q[2] * last.q[2] + q[3] * last.q[3]))), jerk = last.v === undefined ? 0 : Math.abs(m - last.v), o = parts[k] ??= { move: 0, turn: 0, change: 0 }; if (m > o.move) { o.move = m; o.at = tick; o.id = who; } if (jerk > o.change) { o.change = jerk; o.when = tick; } o.turn = Math.max(o.turn, a); return m; };
      let tick = -1, end = 0;
      for (let t = 0; t < 40; t += 1 / 60) {
        const at = window.film.at(t); if (!at || at.tick === undefined) break; if (at.tick <= tick) { if (tick > 200 && ++end > 60) break; continue; } const step = at.tick - tick; tick = at.tick; end = 0;
        for (let i = 0; i < N; i++) {
          const a = i * 16, b = (i + N) * 16, A = data[a + 11] > 0.5, B = data[b + 11] > 0.5, o = A ? a : b, p = [...data.slice(o, o + 3)], q = [...data.slice(o + 4, o + 8)], last = was[i], now = { p, q, on: A || B, skin: data[a + 12] };
          if (last?.on && last.p[1] > above) {
            if (!now.on) { const near = () => { for (let r = 2 * N * 16; r < data.length; r += 16) if (data[r + 11] > 0.5 && Math.hypot(data[r + 8] - last.p[0], data[r + 9] - last.p[1], data[r + 10] - last.p[2]) < 12) return true; for (let r = 2 * N * 16; r < data.length; r += 16) if (data[r + 3] > 0.5 && Math.hypot(data[r] - last.p[0], data[r + 1] - last.p[1], data[r + 2] - last.p[2]) < 12) return true; return false; }; if (list[i].kind === 'core' && near()) off.pieces = (off.pieces ?? 0) + 1; else if (!(list[i].kind === 'column')) off.push(`${list[i].id}@${tick.toFixed(0)} y ${last.p[1].toFixed(0)}`); else off.columns = (off.columns ?? 0) + 1; }
            else { if (step < 1.6) now.v = note(list[i].kind, tick, p, q, last, `${list[i].id} ${last.p.map((v) => v.toFixed(0))} to ${p.map((v) => v.toFixed(0))}`); if (now.skin > last.skin + 0.02) off.push(`skin ${list[i].id}@${tick.toFixed(0)} y ${last.p[1].toFixed(0)}`); }
          }
          was[i] = now;
        }
        for (const [k, o] of Object.entries(named)) {
          o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements, c = k === 'crown' ? [0, 9.5, -2] : [0, 0, 0], p = [0, 1, 2].map((n) => e[n] * c[0] + e[4 + n] * c[1] + e[8 + n] * c[2] + e[12 + n]), Q = o.getWorldQuaternion(o.quaternion.clone()), q = [Q.x, Q.y, Q.z, Q.w], on = o.visible && o.parent.visible && o.parent.parent.visible, last = keep[k];
          const now = { p, q, on }; if (last?.on && last.p[1] > above) { if (!on) off.push(`${k}@${tick.toFixed(0)}`); else if (step < 1.6) now.v = note(k.split(' ')[0], tick, p, q, last); } keep[k] = now;
        }
      }
      return { ticks: tick, parts, off, columns: off.columns ?? 0, pieces: off.pieces ?? 0 };
    }, [plans[kind], list, above]);
    console.log(`${name} ${kind}: to tick ${out.ticks.toFixed(0)}, columns that end above the line: ${out.columns}, cores that go on as their pieces: ${out.pieces}`);
    for (const [k, o] of Object.entries(out.parts)) { const far = k !== 'column' && (o.move > 1.3 || o.change > 0.5 || o.turn > 0.6); bad += far; console.log(`  ${far ? 'JUMP ' : ''}${k.padEnd(7)} move ${o.move.toFixed(2)} m at ${o.at?.toFixed(0)} ${o.id || ""}, change of it ${o.change.toFixed(2)} at ${o.when?.toFixed(0)}, turn ${o.turn.toFixed(3)}`); }
    if (out.off.length) { bad += out.off.length; console.log('  OFF', out.off.length, out.off.slice(0, 14).join(' | ')); }
  }
});
console.log(bad ? `${bad} faults` : 'nothing vanishes, nothing jumps'); process.exitCode = bad ? 1 : 0;

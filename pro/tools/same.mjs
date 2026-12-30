// Is the picture made of exactly the same shapes and pictures as before? Everything that goes to the graphics card once is hashed on both pages and compared.
//   node tools/turn.mjs node tools/same.mjs before.html after.html [city,harbour,glass,robot,drum]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LEVELS } from '../src/game/levels.js';

const [a, b, list = 'city,harbour,glass,robot,drum'] = process.argv.slice(2);
const stars = Object.fromEntries(LEVELS.flatMap((l) => l.jobs.map((j) => [`${l.id}:${j.id}`, 3])));
mkdirSync('out/same', { recursive: true });
function spy() {
  const S = window.S = { shapes: {}, pictures: {}, raw: new Map() }, P = WebGL2RenderingContext.prototype, hash = (u) => { let h = 2166136261; for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return h >>> 0; };
  const turned = (v, d) => { if (!(v instanceof ImageBitmap)) return d; const o = new Uint8Array(d.length), w = v.width * 4; for (let y = 0; y < v.height; y++) o.set(d.subarray(y * w, y * w + w), (v.height - 1 - y) * w); return o; };
  const note = (o, k) => { o[k] = (o[k] ?? 0) + 1; }, bytes = (v) => new Uint8Array(v.buffer ?? v, v.byteOffset ?? 0, v.byteLength);
  const data = P.bufferData; P.bufferData = function (t, v, use, ...r) { if (v?.byteLength > 64 && use === 0x88E4) { const k = `${v.byteLength} ${hash(bytes(v))}`; note(S.shapes, k); if (!S.raw.has(k)) S.raw.set(k, v.slice(0)); } return data.call(this, t, v, use, ...r); };
  for (const n of ['texSubImage2D', 'texImage2D']) { const was = P[n]; P[n] = function (...o) {
    const v = o.at(-1);
    if (v instanceof HTMLImageElement || v instanceof ImageBitmap || v instanceof HTMLCanvasElement) { // row by row: whether it is upside down does not matter
      const c = new OffscreenCanvas(v.width, v.height), g = c.getContext('2d'); g.drawImage(v, 0, 0);
      const d = g.getImageData(0, 0, v.width, v.height).data; let sum = 0; for (let y = 0; y < v.height; y++) sum = (sum + hash(d.subarray(y * v.width * 4, (y + 1) * v.width * 4))) % 2 ** 48;
      const k = `${v.width}x${v.height} ${sum}`; note(S.pictures, k); if (!S.raw.has(k)) S.raw.set(k, turned(v, d));
    }
    return was.apply(this, o); }; }
}
const look = async (file, id, name) => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', (e) => console.log('  PAGE', e.stack.slice(0, 400)));
  await page.addInitScript(spy);
  if (id !== 'city') await page.addInitScript((s) => localStorage.setItem('dropit-pro-1', JSON.stringify(s)), { level: id, job: LEVELS.find((l) => l.id === id).jobs[0].id, plans: {}, protect: {}, stars, trained: true });
  const url = pathToFileURL(resolve(file)).href + (id === 'city' ? '' : '?open=1');
  await page.goto(url);
  await page.waitForFunction(id === 'city' ? () => document.querySelector('.city.seen') && !document.querySelector('#still') : () => window.game?.view.tick !== undefined && !document.querySelector('#loading') && document.querySelector('#tray')?.innerText, null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `out/same/${id}-${name}.jpg`, type: 'jpeg', quality: 92 });
  return { ...await page.evaluate(() => ({ shapes: window.S.shapes, pictures: window.S.pictures })), page, browser };
};
let bad = 0;
for (const id of list.split(',')) {
  const x = await look(a, id, 'before'), y = await look(b, id, 'after');
  for (const kind of ['shapes', 'pictures']) {
    const gone = Object.keys(x[kind]).filter((k) => !y[kind][k]), fresh = Object.keys(y[kind]).filter((k) => !x[kind][k]);
    // a shape that is only before: the nearest one of the same size that is only after, and the largest difference of a number
    let near = 0, worst = 0, other = 0; const points = (l) => { const o = []; for (let i = 0; i + 2 < l.length; i += 3) o.push([l[i], l[i + 1], l[i + 2]].map((n) => n.toFixed(3).replace(/^-0.000$/, '0.000')).join()); return o.sort().join(' '); }; const lost = []; // the same points in another order
    const limit = kind === 'shapes' ? 1e-3 : 14; // of half clear pixels the browser gives rounded colours
    for (const k of gone) {
      const get = async (p, q) => { const [t, b] = await p.page.evaluate(async (o) => { const v = window.S.raw.get(o), r = new FileReader(); return new Promise((ok) => { r.onload = () => ok([v.constructor.name, r.result.split(',')[1]]); r.readAsDataURL(new Blob([v])); }); }, q), a = new Uint8Array(Buffer.from(b, 'base64')); return [t, t === 'Float32Array' ? new Float32Array(a.buffer) : t === 'Uint32Array' ? new Uint32Array(a.buffer) : t === 'Uint16Array' ? new Uint16Array(a.buffer) : a]; }, [type, u] = await get(x, k);
      let what = '';
      if (type === 'Float32Array' && Math.abs(u[0] - 0.001) < 1e-6 && Math.abs(u[5] - 0.001) < 1e-6) { near++; continue; } // the place holder of the particles (fx.warm): it went up first there, and here the empty list
      let best = Infinity; for (const q of fresh.filter((o) => o.split(' ')[0] === k.split(' ')[0])) { const [, v] = await get(y, q); let m = 0, n = 0, at = -1; for (let i = 0; i < u.length; i++) { const d = Math.abs(v[i] - u[i]); if (d > limit) { n++; if (at < 0) at = i; } if (d > m) m = d; } if (m > limit && u.length < 3000 && points(u) === points(v)) { m = 0; other++; } if (m < best) { best = m; what = `${n} of ${u.length}, first ${at}: ${[...u.slice(at, at + 6)]} | ${[...v.slice(at, at + 6)]}`; } }
      if (best <= limit) { near++; worst = Math.max(worst, best); } else lost.push(`${type} ${k} ${best} ${what}`);
    }
    bad += gone.length - near;
    console.log(`${id}: ${Object.keys(x[kind]).length} ${kind}, ${gone.length} only before (${near} of them differ by ${worst.toExponential(1)} at most, ${other} have the same points in another order), ${fresh.length} only after`, lost.slice(0, 14));
  }
  await x.browser.close(); await y.browser.close();
}
console.log(bad ? 'DIFFERENT' : 'the same');
process.exitCode = bad ? 1 : 0;

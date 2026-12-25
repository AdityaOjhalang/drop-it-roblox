// The pictures of look-blast-sim.mjs as sheets for the page: assets/blast_<kind>_light|fire|move.webp, 8 x 8 pictures each.
//   light: red = sun from the right, green = from the left, blue = from above.  fire: red = heat, green = cover, blue = light from the eye.
//   move: red, green = where the smoke goes until the next picture (+-0.12 of a picture), quarter size.
// Chrome's own encoder is used; nothing is loaded.   node tools/look-blast-pack.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const PX = 256, CH = 8, W = PX * 8, [Q1, Q2] = (process.argv[2] ?? '74,82').split(',').map(Number);
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const save = async (name, data, w, q) => {
    const url = await page.evaluate(([text, side, quality]) => {
      const c = new OffscreenCanvas(side, side), bin = atob(text), d = new Uint8ClampedArray(bin.length);
      for (let i = 0; i < d.length; i++) d[i] = bin.charCodeAt(i);
      c.getContext('2d').putImageData(new ImageData(d, side, side), 0, 0);
      return c.convertToBlob({ type: 'image/webp', quality }).then((b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }));
    }, [Buffer.from(data.buffer).toString('base64'), w, q / 100]);
    const file = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(`assets/${name}.webp`, file);
    console.log(name, (file.length / 1024).toFixed(0), 'KB');
  };
  for (const kind of process.argv[3]?.split(',') ?? ['ball', 'torn', 'jet']) {
    if (!existsSync(`out/blast/sim/${kind}.bin`)) continue;
    const raw = readFileSync(`out/blast/sim/${kind}.bin`), d = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
    const light = new Uint8ClampedArray(W * W * 4), fire = new Uint8ClampedArray(W * W * 4), move = new Uint8ClampedArray((W / 4) ** 2 * 4);
    for (let f = 0; f < 64; f++) {
      const ox = (f % 8) * PX, oy = (f >> 3) * PX, base = f * PX * PX * CH;
      // outside the smoke the light values go on, so that no dark rim appears when the picture is made smaller
      const L = [0, 1, 2, 3].map((n) => Float32Array.from({ length: PX * PX }, (_, i) => d[base + i * CH + n] * d[base + i * CH + 4]));
      const A = Float32Array.from({ length: PX * PX }, (_, i) => d[base + i * CH + 4] + 1e-5);
      const near = (src) => { let a = src; for (const r of [1, 2, 4, 8]) { const b = new Float32Array(a.length); for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) { let s = 0; for (const [i, j] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) s += a[Math.max(0, Math.min(PX - 1, y + j)) * PX + Math.max(0, Math.min(PX - 1, x + i))]; b[y * PX + x] = s / 5; } a = b; } return a; };
      const nA = near(A), nL = L.map(near);
      for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
        const i = y * PX + x, o = ((oy + y) * W + ox + x) * 4, al = d[base + i * CH + 4], own = Math.min(1, al * 8);
        const v = (n) => byte((d[base + i * CH + n] * own + (nL[n][i] / nA[i]) * (1 - own)));
        light[o] = v(0); light[o + 1] = v(1); light[o + 2] = v(2); light[o + 3] = 255;
        fire[o] = byte(Math.sqrt(1 - Math.exp(-d[base + i * CH + 5] / 2.5))); fire[o + 1] = byte(al); fire[o + 2] = v(3); fire[o + 3] = 255;
      }
      const P = PX / 4;
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
        let mx = 0, my = 0, m = 1e-4;
        for (let j = -2; j < 6; j++) for (let i = -2; i < 6; i++) {
          const q = base + (Math.max(0, Math.min(PX - 1, y * 4 + j)) * PX + Math.max(0, Math.min(PX - 1, x * 4 + i))) * CH, c = d[q + 4] + Math.min(1, d[q + 5]);
          mx += d[q + 6] * c; my += d[q + 7] * c; m += c;
        }
        const o = (((oy / 4) + y) * (W / 4) + ox / 4 + x) * 4;
        move[o] = byte(0.5 + mx / m / 0.24); move[o + 1] = byte(0.5 + my / m / 0.24); move[o + 2] = 128; move[o + 3] = 255;
      }
    }
    await save(`blast_${kind}_light`, light, W, Q1); await save(`blast_${kind}_fire`, fire, W, Q2); await save(`blast_${kind}_move`, move, W / 4, 90);
  }
} finally { await browser.close(); }

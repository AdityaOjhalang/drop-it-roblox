// Stills of the new films of the Glass Tower, drawn by the game at that tick of a real run, dust and charges included.
//   node tools/turn.mjs --free 5 node tools/film-stills.mjs --cut onetake|blockbuster [--only glass-square] [--plans good] [--page x.html] [--to folder]
//     one png for each moment; --pick 2,5: only these; --size hd
//     then the sheet: two columns, a number and one line under each picture: <to>/<cut>-stills.jpg. --small: only a small sheet, no png
//   --looks file.json [--w 640]    other moments [{ name, tick, pos, at, fov }], one contact sheet to look for places
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { arg, has, withJobs } from './film-lib.mjs';

const to = arg('to', 'out/film15'), looks = arg('looks') && JSON.parse(readFileSync(arg('looks'), 'utf8')).sort((a, b) => a.tick - b.tick), cut = arg('cut', 'onetake'), plans = arg('plans', 'good').split(','), pick = arg('pick')?.split(',').map(Number);
mkdirSync(to, { recursive: true });
let lines = null;
await withJobs({ size: arg('size', 'hd') }, async (page, [name, , , list]) => {
  for (const kind of plans) {
    const film = await page.evaluate(async ([p, o]) => { const f = await window.film.start(p, o); return { shots: f.shots.map(({ name, line, t, tick }) => ({ name, line, t, tick })), end: f.facts.end, land: f.facts.land }; }, [list[kind], { cut, ...(looks ? { looks } : {}) }]);
    const pictures = [];
    if (name === 'glass-square' && kind === 'good' && !looks) lines = film.shots.map((s) => s.line);
    for (const [i, s] of film.shots.entries()) {
      if (pick && !pick.includes(i + 1)) continue;
      const url = await page.evaluate(([t, w, pose]) => {
        window.film.at(t);
        if (pose) { window.game.view.jump({ film: { at: () => pose } }, 0); window.game.view.render(0); }
        const c = window.game.view.renderer.domElement; let o = c;
        if (w) { o = document.createElement('canvas'); o.width = w; o.height = Math.round(w * c.height / c.width); const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); }
        return o.toDataURL(w ? 'image/jpeg' : 'image/png', 0.9);
      }, [looks ? 1 + s.tick / 60 : s.t, looks || has('small') ? Number(arg('w', 640)) : 0, looks ? looks[i] : null]);
      if (looks || has('small')) pictures.push([s, url]);
      else { const file = `${to}/${cut}-${i + 1}${kind === 'good' && name === 'glass-square' ? '' : `-${name}-${kind}`}.png`; writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); console.log(file, s.name, Math.round(s.tick)); }
    }
    if (pictures.length) {
      const jpg = await page.evaluate(async ([list, w, cols]) => {
        const h = Math.round(w * 9 / 16), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = cols * w; c.height = Math.ceil(list.length / cols) * h; g.font = 'bold 15px Arial'; g.textBaseline = 'top';
        for (const [i, [s, url]] of list.entries()) { const im = new Image(); im.src = url; await im.decode(); const x = i % cols * w, y = Math.floor(i / cols) * h; g.drawImage(im, x, y, w, h); const text = `${s.name} @${Math.round(s.tick)}`; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(text).width + 8, 19); g.fillStyle = '#fff'; g.fillText(text, x + 4, y + 2); }
        return c.toDataURL('image/jpeg', 0.88);
      }, [pictures, Number(arg('w', 640)), Number(arg('cols', 3))]);
      const file = `${to}/${arg('name', `${cut}-${name}-${kind}`)}.jpg`; writeFileSync(file, Buffer.from(jpg.split(',')[1], 'base64')); console.log(file, `end ${film.end} land ${film.land}`);
    }
  }
});
if (lines && !has('small')) {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage(), list = lines.map((line, i) => [line, `data:image/png;base64,${readFileSync(`${to}/${cut}-${i + 1}.png`).toString('base64')}`]);
    const jpg = await page.evaluate(async (list) => {
      const w = 1280, h = 720, gap = 24, text = 64, c = document.createElement('canvas'), g = c.getContext('2d'), rows = Math.ceil(list.length / 2);
      c.width = 2 * w + 3 * gap; c.height = rows * (h + text) + gap; g.fillStyle = '#141414'; g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'middle'; g.imageSmoothingQuality = 'high';
      for (const [i, [line, url]] of list.entries()) {
        const im = new Image(); im.src = url; await im.decode();
        const x = gap + (i % 2) * (w + gap), y = gap + Math.floor(i / 2) * (h + text);
        g.drawImage(im, x, y, w, h); g.fillStyle = '#8c8c8c'; g.font = '600 24px Arial'; g.fillText(String(i + 1), x, y + h + 26); g.fillStyle = '#e6e6e6'; g.font = '24px Arial'; g.fillText(line, x + 34, y + h + 26);
      }
      return c.toDataURL('image/jpeg', 0.92);
    }, list);
    writeFileSync(`${to}/${cut}-stills.jpg`, Buffer.from(jpg.split(',')[1], 'base64')); console.log(`${to}/${cut}-stills.jpg`);
  } finally { await browser.close(); }
}

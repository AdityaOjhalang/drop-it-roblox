// Stills and clips of one piece of the fall from a camera that stands still (Glass Tower or any job of film-lib), for old/new comparisons.
//   node tools/turn.mjs --free 5 node tools/blast18-look.mjs --page x.html --only glass-square --cam x,y,z,x,y,z,fov --ticks 150,155,160 --to folder [--w 960] [--shake 1]
//   --cam a;b;c   several cameras, all ticks from each. Needs a page with window.film (every build has it)
import { mkdirSync, writeFileSync } from 'node:fs';
import { arg, withJobs } from './film-lib.mjs';
const to = arg('to', 'out/real18/blast/look'), cams = arg('cam').split(';').map((c) => c.split(',').map(Number)), ticks = arg('ticks').split(',').map(Number), w = Number(arg('w', 0)), name = arg('name', 'p');
mkdirSync(to, { recursive: true });
await withJobs({ size: 'hd', extra: ['--force-device-scale-factor=1'] }, async (page, [job, , , plans]) => {
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('page:', m.text().slice(0, 900)); }); page.on('pageerror', (e) => console.log('page error:', e.stack.slice(0, 600)));
  for (const [ci, cam] of cams.entries()) {
    const at = await page.evaluate(async ([p, cam, shake, ticks]) => {
      const f = await window.film.start(p, { cut: 'onetake', tape: false });
      for (const s of f.shots) { s.shake = shake; s.keys = s.keys.map(() => [...cam.slice(0, 6), Math.log(Math.tan(cam[6] * Math.PI / 360))]); }
      return ticks.map((t) => { let i = 0; while (i < f.clock.length - 1 && f.clock[i] < t) i++; return i / 60; });
    }, [plans.good, cam, Number(arg('shake', 1)), ticks]);
    for (const [i, t] of at.entries()) {
      const url = await page.evaluate(([t, w]) => {
        window.film.at(t);
        const c = window.game.view.renderer.domElement; if (!w) return c.toDataURL('image/jpeg', 0.95).split(',')[1];
        const o = document.createElement('canvas'); o.width = w; o.height = Math.round(w * c.height / c.width); const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', 0.92).split(',')[1];
      }, [t, w]);
      writeFileSync(`${to}/${name}-${job}-${ci}-${String(i).padStart(2, '0')}.jpg`, Buffer.from(url, 'base64'));
    }
    console.log(job, ci, at.map((t) => t.toFixed(2)).join(' '));
  }
});

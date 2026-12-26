// Contact sheets of the films: 24 pictures from the plunger to the result, for a good and a bad plan of every job.
//   node tools/turn.mjs node tools/film-sheet.mjs [--only harbour,glass-park] [--plans good,bad,few] [--size pc|tall|wide|desk|phone] [--take 0] [--cut A|B] [--n 24] [--short] [--page file.html] [--to folder]
// Each picture says its second, the shot and the place of the camera. Output: out/film/<job>-<plan>[-size][-take].jpg
import { writeFileSync } from 'node:fs';
import { OUT, SIZES, arg, has, withJobs } from './film-lib.mjs';

const to = arg('to', OUT), size = arg('size', 'pc'), plans = arg('plans', 'good,bad').split(','), n = Number(arg('n', 24)), take = Number(arg('take', 0)), short = has('short'), cols = Number(arg('cols', size === 'tall' || size === 'phone' ? 8 : 4));
await withJobs({ size }, async (page, [name, , , list]) => {
  for (const kind of plans) {
    const film = await page.evaluate(async ([p, o]) => { const f = await window.film.start(p, o); return { seconds: f.seconds, ms: f.ms, t: f.t, focus: f.focus, why: f.place.why, shots: f.shots.map((s) => [s.name, +s.from.toFixed(2), +s.to.toFixed(2), !!s.safe]) }; }, [list[kind], { take, short, cut: arg('cut', 'A') }]);
    const jpg = await page.evaluate(async ([n, cols, seconds, W, H]) => {
      const w = W > H ? 480 : 240, h = Math.round(w * H / W), c = document.createElement('canvas'), g = c.getContext('2d'), rows = Math.ceil(n / cols);
      c.width = cols * w; c.height = rows * h;
      g.font = 'bold 15px Arial'; g.textBaseline = 'top';
      for (let i = 0; i < n; i++) {
        const t = seconds * i / (n - 1), pose = window.film.at(Math.min(t, seconds - 0.001)), x = (i % cols) * w, y = Math.floor(i / cols) * h;
        g.drawImage(window.game.view.renderer.domElement, x, y, w, h);
        const text = `${t.toFixed(1)} ${pose.shot} ${Math.round(pose.tick)} [${pose.pos.map((v) => Math.round(v))}] ${pose.fov.toFixed(0)}°`;
        g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(text).width + 8, 19); g.fillStyle = '#fff'; g.fillText(text, x + 4, y + 2);
        if (i % 4 === 3) await new Promise((ok) => setTimeout(ok));
      }
      return c.toDataURL('image/jpeg', 0.85);
    }, [n, cols, film.seconds, ...SIZES[size]]);
    const file = `${to}/${name}-${kind}${size === 'pc' ? '' : `-${size}`}${take ? `-take${take}` : ''}${short ? '-short' : ''}.jpg`;
    writeFileSync(file, Buffer.from(jpg.split(',')[1], 'base64'));
    console.log(file, `${film.seconds.toFixed(1)} s, planned in ${film.ms.toFixed(0)} ms`, JSON.stringify(film.shots), `big ${film.t.big.toFixed(2)} land ${film.t.land.toFixed(2)}`);
  }
});

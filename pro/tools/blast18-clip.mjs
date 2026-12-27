// One clip old/new: the same moments of the fall from the same still cameras, first from the old page, then from the new one, with the game's own sound.
//   node tools/turn.mjs --free 5 node tools/blast18-clip.mjs --old a.html --new b.html --only glass-square --pieces "x,y,z,x,y,z,fov@from-until[/2];..." --to clip.mp4
//   from, until: ticks of the fall; /2 shows the piece at half speed. Order: every piece old, then new
//   --sheet file.jpg --at "0:88,92,97,115;1:150,162,180,220" [--w 880]    only pictures: piece:ticks, old above, new below
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { arg, withJobs } from './film-lib.mjs';
const FFMPEG = arg('ffmpeg', (process.env.FFMPEG ?? 'ffmpeg')), to = arg('sheet') ?? arg('to'), tmp = `${dirname(to)}/clip-tmp`, HZ = 60;
const pieces = arg('pieces').split(';').map((p) => { const [cam, when] = p.split('@'), [span, slow = 1] = when.split('/'), [from, until] = span.split('-').map(Number); return { cam: cam.split(',').map(Number), from, until, slow: Number(slow) }; });
const at = arg('at')?.split(';').map((p) => { const [i, t] = p.split(':'); return [Number(i), t.split(',').map(Number)]; });
const ff = (...a) => { const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', ...a], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const grab = (page, t, w, word) => page.evaluate(([t, w, word]) => {
  window.film.at(t);
  const c = window.game.view.renderer.domElement, o = window.sheetCanvas ??= document.createElement('canvas'), W = w || c.width;
  o.width = W; o.height = Math.round(W * c.height / c.width / 2) * 2; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height);
  g.font = `600 ${Math.round(W / 60)}px Arial`; g.textBaseline = 'top'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6; g.fillStyle = '#fff'; g.fillText(word, W * 0.018, W * 0.016);
  return o.toDataURL('image/jpeg', 0.96).split(',')[1];
}, [t, w, word]);
const page = process.argv.push('--page', '') - 1;
for (const [word, file] of [['OLD', arg('old')], ['NEW', arg('new')]]) {
  process.argv[page] = file;
  await withJobs({ size: 'hd', extra: ['--force-device-scale-factor=1'] }, async (page, [, , , plans]) => {
    for (const [k, p] of pieces.entries()) {
      const want = at?.find(([i]) => i === k)?.[1]; if (at && !want) continue;
      const clock = await page.evaluate(async ([plan, cam]) => { const f = await window.film.start(plan, { cut: 'onetake', tape: true }); for (const s of f.shots) { s.shake = 1; s.keys = s.keys.map(() => [...cam.slice(0, 6), Math.log(Math.tan(cam[6] * Math.PI / 360))]); } return [...f.clock]; }, [plans.good, p.cam]);
      const frame = (tick) => { const i = clock.findIndex((c) => c >= tick); return i < 0 ? clock.length - 1 : i; };
      if (want) { for (const [i, t] of want.entries()) writeFileSync(`${tmp}/${word}-${k}-${i}.jpg`, Buffer.from(await grab(page, frame(t) / HZ, Number(arg('w', 880)), `${word}  +${((t - want[0]) / 60).toFixed(2)} s`), 'base64')); continue; }
      const a = frame(p.from), b = frame(p.until);
      for (let i = a; i < b; i++) writeFileSync(`${tmp}/${word}-${k}-${String(i - a).padStart(4, '0')}.jpg`, Buffer.from(await grab(page, i / HZ, 0, p.slow > 1 ? `${word}  1/${p.slow}` : word), 'base64'));
      writeFileSync(`${tmp}/${word}-${k}.wav`, Buffer.from(await page.evaluate((s) => window.film.sound(s), b / HZ + 0.2), 'base64'));
      const long = (b - a) / HZ * p.slow;
      ff('-framerate', `${HZ / p.slow}`, '-i', `${tmp}/${word}-${k}-%04d.jpg`, '-ss', `${a / HZ}`, '-i', `${tmp}/${word}-${k}.wav`, '-vf', `fps=${HZ},scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p`, '-af', `aresample=48000,asetrate=${48000 / p.slow},aresample=48000,afade=t=out:st=${long - 0.06}:d=0.06`, '-t', `${long}`, '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', '-c:a', 'pcm_s16le', `${tmp}/${word}-${k}.mkv`);
    }
  });
}
if (at) {
  const cols = at.reduce((m, [, t]) => m + t.length, 0), list = ['OLD', 'NEW'].flatMap((w) => at.flatMap(([k, t]) => t.map((_, i) => `${tmp}/${w}-${k}-${i}.jpg`))), half = Number(arg('cols', cols));
  // old above, new below; more columns than fit go into further double rows
  const order = []; for (let i = 0; i < cols; i += half) order.push(...list.slice(i, i + half), ...list.slice(cols + i, cols + i + half));
  ff(...order.flatMap((f) => ['-i', f]), '-filter_complex', `${order.map((_, i) => `[${i}]`).join('')}concat=n=${order.length}:v=1,tile=${half}x${order.length / half}:padding=6`, '-frames:v', '1', '-q:v', '2', to);
} else {
  const parts = pieces.flatMap((_, k) => ['OLD', 'NEW'].map((w) => `${tmp}/${w}-${k}.mkv`));
  for (let down = 0; ;) {
    ff(...parts.flatMap((f) => ['-i', f]), '-filter_complex', `${parts.map((_, i) => `[${i}:v][${i}:a]`).join('')}concat=n=${parts.length}:v=1:a=1[v][b];[b]volume=${down}dB[a]`, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', '19M', '-bufsize', '19M', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', to);
    const peak = Number(/.*Peak level dB: (\S+)/s.exec(spawnSync(FFMPEG, ['-hide_banner', '-i', to, '-vn', '-af', 'astats=measure_perchannel=none', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
    if (!(peak > -1)) { console.log('sound peak', peak, 'dB'); break; }
    down -= peak + 1.1;
  }
}
rmSync(tmp, { recursive: true, force: true });
console.log(to);

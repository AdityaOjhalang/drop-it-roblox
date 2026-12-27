// Records a film of the game, picture by picture and with its sound: every picture is drawn by the page, taken from its canvas and given to ffmpeg.
//   node tools/turn.mjs --free 5 node tools/film-record.mjs --only glass-square --cut onetake|blockbuster [--plans good,bad] [--size hd|up] --page x.html --to folder
//     <to>/<cut>-pc.mp4 (size hd) or <cut>-phone.mp4 (up: 1080 x 1920); other plans and jobs carry their names. --w 640: a small film
//   --sheet 24        only a sheet of so many pictures, evenly spread; with --from 3 --until 5 --fps 8 all pictures of a piece
//   --from 5 --until 9    without --fps: a film of only this piece, <cut>-pc-clip.mp4, with its sound
//   --cam x,y,z,x,y,z,fov a camera that stands still: its place, what it looks at, the lens in degrees (best with onetake; for all of the above)
//   --at 1.2,5.6      only these moments, each as a png of full size
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { arg, SIZES, withJobs } from './film-lib.mjs';

SIZES.up = [1080, 1920];
const FFMPEG = arg('ffmpeg', (process.env.FFMPEG ?? 'ffmpeg'));
const to = arg('to', 'out/film16'), cut = arg('cut', 'onetake'), size = arg('size', 'hd'), up = size === 'up', w = Number(arg('w', 0)), HZ = 60;
mkdirSync(to, { recursive: true });
await withJobs({ size, extra: ['--force-device-scale-factor=1'] }, async (page, [job, , , plans]) => {
  for (const kind of arg('plans', 'good').split(',')) {
    const film = await page.evaluate(async ([p, cut, cam]) => { const f = await window.film.start(p, { cut, tape: true }); if (cam) for (const s of f.shots) { s.shake = 0; s.keys = s.keys.map(() => [...cam.slice(0, 6), Math.log(Math.tan(cam[6] * Math.PI / 360))]); } return { seconds: f.seconds, shots: f.shots.map(({ name, from, to }) => ({ name, from, to })), t: f.t }; }, [plans[kind], cut, arg('cam')?.split(',').map(Number)]);
    const name = `${to}/${cut}-${up ? 'phone' : 'pc'}${job === 'glass-square' ? '' : `-${job}`}${kind === 'good' ? '' : `-${kind}`}${arg('from') || arg('until') || arg('cam') ? '-clip' : ''}`;
    const pictures = [], grab = (t, width, type, q) => page.evaluate(([t, w, type, q]) => {
      window.film.at(t);
      const c = window.game.view.renderer.domElement; let o = c;
      if (w && w !== c.width) { o = document.createElement('canvas'); o.width = w; o.height = Math.round(w * c.height / c.width / 2) * 2; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); }
      return o.toDataURL(`image/${type}`, q).split(',')[1];
    }, [t, width, type, q]);
    if (arg('at')) { for (const t of arg('at').split(',')) { writeFileSync(`${name}@${t}.png`, Buffer.from(await grab(Number(t), 0, 'png'), 'base64')); console.log(`${name}@${t}.png`); } continue; }
    if (arg('sheet') || arg('fps')) {
      const n = Number(arg('sheet', 24)), from = Number(arg('from', 0)), until = Number(arg('until', film.seconds)), fps = Number(arg('fps', 0)), wide = Number(arg('w', up ? 300 : 640)), times = fps ? Array.from({ length: Math.floor((until - from) * fps) + 1 }, (_, i) => from + i / fps) : Array.from({ length: n }, (_, i) => (i + 0.5) / n * film.seconds);
      for (const t of times) pictures.push([`${t.toFixed(2)} ${film.shots.find((s) => t < s.to)?.name ?? ''}`, await grab(t, wide, 'jpeg', 0.92)]);
      const jpg = await page.evaluate(async ([list, cols]) => {
        const c = document.createElement('canvas'), g = c.getContext('2d'); let W = 0, h = 0;
        for (const [i, [text, data]] of list.entries()) {
          const im = new Image(); im.src = `data:image/jpeg;base64,${data}`; await im.decode();
          if (!i) { W = im.width; h = im.height; c.width = cols * W; c.height = Math.ceil(list.length / cols) * h; g.font = 'bold 15px Arial'; g.textBaseline = 'top'; }
          const x = i % cols * W, y = Math.floor(i / cols) * h;
          g.drawImage(im, x, y); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, y, g.measureText(text).width + 8, 19); g.fillStyle = '#fff'; g.fillText(text, x + 4, y + 2);
        }
        return c.toDataURL('image/jpeg', 0.88).split(',')[1];
      }, [pictures, Number(arg('cols', up ? 8 : 4))]);
      const file = `${to}/${arg('name', `${cut}${up ? '-phone' : ''}${job === 'glass-square' ? '' : `-${job.split('-')[1]}`}${kind === 'good' ? '' : `-${kind}`}-sheet`)}.jpg`;
      writeFileSync(file, Buffer.from(jpg, 'base64')); console.log(file, film.seconds.toFixed(1), film.shots.map((s) => `${s.name} ${s.from.toFixed(1)}`).join(', '));
      continue;
    }
    const first = Math.round(Number(arg('from', 0)) * HZ), n = Math.round(Math.min(film.seconds, Number(arg('until', film.seconds))) * HZ), rate = w ? 3 : 10.4;
    const ff = spawn(resolve(FFMPEG), ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', `${HZ}`, '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'slow', '-crf', w ? '23' : '18', '-maxrate', `${rate}M`, '-bufsize', `${rate * 1.5}M`, `${name}-silent.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
    const over = new Promise((ok) => ff.on('close', ok));
    for (let i = first; i < n; i++) if (!ff.stdin.write(Buffer.from(await grab(i / HZ, w, 'jpeg', 0.96), 'base64'))) await new Promise((ok) => ff.stdin.once('drain', ok));
    ff.stdin.end(); await over;
    writeFileSync(`${name}.wav`, Buffer.from(await page.evaluate((s) => window.film.sound(s), n / HZ), 'base64'));
    // packing the sound can make its loudest moment louder: measured on the finished film, and turned down until it lies at -1 dB or lower
    for (let peak = 0, down = 0; ;) {
      await new Promise((ok) => spawn(resolve(FFMPEG), ['-y', '-loglevel', 'error', '-i', `${name}-silent.mp4`, '-ss', `${first / HZ}`, '-i', `${name}.wav`, '-c:v', 'copy', '-af', `volume=${down.toFixed(2)}dB`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', `${name}.mp4`], { stdio: 'inherit' }).on('close', ok));
      peak = Number(/.*Peak level dB: (\S+)/s.exec(spawnSync(resolve(FFMPEG), ['-hide_banner', '-i', `${name}.mp4`, '-vn', '-af', 'astats=measure_perchannel=none', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
      if (!(peak > -1)) { console.log('sound peak', peak.toFixed(1), 'dB'); break; }
      down -= peak + 1.1;
    }
    console.log(`${name}.mp4`, ((n - first) / HZ).toFixed(2), 's');
  }
});

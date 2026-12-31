// Is anything too loud, too quiet, missing, cut off or late? Plays the films of all jobs without a loudspeaker and measures what the sound engine makes.
//   node tools/turn.mjs --free 5 node tools/sound-check.mjs [--only harbour,drum] [--plans good,bad] [--again] [--from old.js] [--without hall] [--seed 7] [--films] [--wav] [--list]
// First it plays each plan through the film hook (see tools/film-perf.mjs) and writes down every call of the sound engine with its time in the film
// (out/sound/log). --again: takes these notes from last time, for work on src/look/sound.js alone; what decides when to call it (view.js) needs a new film.
// --without: leaves some calls out, to measure what they add. --seed: other dice, as in another session. --films: only the films. --hands: only the small sounds.
// Then it renders the notes with the engine (--from: another version of sound.js) at 48 kHz and measures. All dB; "heard": K-weighted as in ITU-R BS.1770.
// --new [--to folder]: only the sounds of chaos mode, the crowd, the new lock and the music, each as a .wav.
//   peak      the highest sample            LUFS     the whole film, with the gates of BS.1770
//   bang      loudest 0.1 s of the charges  over quiet: against the 0.4 s before the first one
//   landing   loudest 0.1 s of the first landing, and "falls": the loudest 0.1 s from there on without the 0.4 s after each charge; against the bang
//   beat      dB by which a landing stands out of the 60 ms before it, over 300 Hz, the middle one of all: can one hear floor after floor?
//   low, mid  the 0.4 s of the bang, 30 to 120 Hz and over 150 Hz (what a phone can give), against all of it. lowL, midL: the same for the landings
//   into      the highest sample on its way into the soft clipper: over 0 dB the wave gets a flat top. cut ms: how long, all of it and the longest piece
//   steps     jumps in the wave that do not belong to the beginning of a sound
//   late      ms from the picture to the sound of the first charge and landing, without the way through the air ("air")
//   gone      strong landings (from 0.5) without a sound of at least three quarters of their strength within 0.06 s
// Then the sounds of the work and of the page (src/feel/voices.js, src/menu/sounds.js, src/ui/sound.js), one by one.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { withJobs, arg, has, root, JOBS } from './film-lib.mjs';

const OUT = `${root}out/sound`, LOG = `${OUT}/log`, RATE = 48000, PRE = 1.5; // s of the waiting town before the film
mkdirSync(LOG, { recursive: true });
const kinds = (arg('plans') ?? 'good,bad').split(','), only = arg('only')?.split(',');
const engineFile = arg('from') ?? `${root}src/look/sound.js`;

// ---------------- 1. the notes
if (!has('again') && !has('hands') && !has('new')) {
  const listen = { name: 'listen', setup(b) { b.onLoad({ filter: /look[\\/]sound\.js$/ }, ({ path }) => ({ contents: `${readFileSync(path, 'utf8').replace('export function createSound(', 'function createSound0(')}\nexport function createSound(on) { return (stage.now = window.__wrap(createSound0(on))); }` })); } };
  const { outputFiles } = await build({ absWorkingDir: root, entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, plugins: [listen], loader: { '.jpg': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl' }, legalComments: 'none' });
  writeFileSync(`${OUT}/page.html`, readFileSync(`${root}index.html`, 'utf8').replace(/url\(assets\/fonts\//g, 'url(../../assets/fonts/').replace('<script type="module" src="src/main.js"></script>', () => `<script type="module">${outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`));
  process.argv.push('--page', `${OUT}/page.html`);
  const wrap = () => {
    window.__notes = []; window.__t = 0;
    window.__wrap = (o) => { for (const k of ['town', 'slow', 'hush', 'trickle', 'blast', 'glassRain', 'groan', 'crack', 'fallRoar', 'impact', 'hall', 'whistle', 'roll', 'pins', 'meteorHit', 'moon', 'toy', 'toyCue', 'toysOff']) if (o[k]) o[k] = (...a) => { window.__notes.push([window.__t, k, ...a]); }; return o; };
  };
  await withJobs({ extra: ['--mute-audio'], init: wrap }, async (page, [name, , , plans]) => {
    for (const kind of kinds) {
      const note = await page.evaluate(async (plan) => {
        const f = await window.film.start(plan, { take: 0, short: false }), { ui, view } = window.game, run = ui.run, ticks = [];
        window.__notes = []; let last = 0, slow = 0, hush = 0, settled = false;
        for (let i = 0; i / 60 <= f.seconds; i++) {
          window.__t = i / 60;
          const { tick } = window.film.at(i / 60, 1 / 60);
          ticks.push(+tick.toFixed(2));
          // what roll() in src/main.js does around the pictures
          const now = tick - last, s = tick > 1 && tick < run.ticks && now < 0.8 ? 1 - now : 0, h = f.breaths?.some((b) => tick > b - 38 && tick < b - 1) ? 1 : 0;
          if (s || slow) window.__notes.push([i / 60, 'slow', s]);
          if (h || hush) window.__notes.push([i / 60, 'hush', h]);
          if (!settled && i / 60 > f.seconds - 2.6) { settled = true; if (run.events.some((e) => e.type === 'release')) window.__notes.push([i / 60, 'trickle', { dist: view.camera.position.length() }]); window.__notes.push([i / 60, 'town', 1, 5]); }
          slow = s; hush = h; last = tick;
        }
        const B = run.building?.bodies ?? view.building.bodies;
        return { seconds: f.seconds, fireTick: run.fireTick, ticks, notes: window.__notes, events: run.events.map((e) => ({ type: e.type, tick: e.tick, y: +(e.y ?? 0).toFixed(1), strength: +(e.strength ?? 1).toFixed(3), kind: B[e.body]?.kind, of: B[e.body]?.material, mass: Math.round(B[e.body]?.mass ?? 0) })) };
      }, plans[kind]);
      writeFileSync(`${LOG}/${name}-${kind}.json`, JSON.stringify(note));
      console.log(`${name} ${kind}: ${note.seconds.toFixed(1)} s, ${note.notes.length} calls`);
      await page.evaluate(() => window.film.stop());
    }
  });
}

// ---------------- 2. measuring
const db = (p) => 10 * Math.log10(p + 1e-12);
function filter(x, [b0, b1, b2, a1, a2]) { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
const heard = (x) => filter(filter(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621]);
function pass(type, f, q = Math.SQRT1_2) { const w = (2 * Math.PI * f) / RATE, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 + a, k = type === 'low' ? 1 - c : 1 + c; return [k / 2 / n, (type === 'low' ? k : -k) / n, k / 2 / n, (-2 * c) / n, (1 - a) / n]; }
const twice = (x, type, f) => filter(filter(x, pass(type, f, 0.541)), pass(type, f, 1.307));
/** power of both channels, summed, as a running total: power(a, b) between two times */
function meter(chans) { const n = chans[0].length, sum = new Float64Array(n + 1); for (let i = 0; i < n; i++) { let s = 0; for (const c of chans) s += c[i] * c[i]; sum[i + 1] = sum[i] + s; } const at = (t) => Math.max(0, Math.min(n, Math.round(t * RATE))); return (a, b) => (at(b) > at(a) ? (sum[at(b)] - sum[at(a)]) / (at(b) - at(a)) : 0); }
function loudest(power, a, b, not = [], len = 0.1) { let best = 0, when = a; for (let t = a; t < Math.max(b, a + 0.005); t += 0.01) { if (not.some((n) => t > n - len && t < n + 0.4)) continue; const p = power(t, t + len); if (p > best) { best = p; when = t; } } return { db: -0.691 + db(best), at: when }; }
function lufs(power, a, b) { const p = []; for (let t = a; t + 0.4 <= b; t += 0.1) p.push(power(t, t + 0.4)); const mean = (l) => l.reduce((s, v) => s + v, 0) / Math.max(1, l.length), up = p.filter((v) => -0.691 + db(v) > -70), gate = mean(up) / 10; return -0.691 + db(mean(up.filter((v) => v > gate))); }
/** pieces of the wave before the soft clipper that are out of its range: ms in all, longest */
function over(chans, top) { let all = 0, most = 0; for (const c of chans) { let run = 0, sum = 0; for (let i = 0; i < c.length; i++) if (Math.abs(c[i]) > top) { run++; sum++; most = Math.max(most, run); } else run = 0; all = Math.max(all, sum); } return [all / RATE * 1000, most / RATE * 1000]; }
/** a jump much greater than everything 4 ms around it, not at the beginning of a sound */
function steps(chans, starts) {
  const near = new Set(); for (const s of starts) for (let k = -1; k <= 12; k++) near.add(Math.round(s * 1000) + k);
  const found = [];
  for (const c of chans) for (let i = 400; i < c.length - 400; i++) {
    const d = Math.abs(c[i] - c[i - 1]);
    if (d < 0.004 || near.has(Math.round(i / 48))) continue;
    let most = 0; for (let k = 2; k < 200; k++) most = Math.max(most, Math.abs(c[i - k] - c[i - k - 1]), Math.abs(c[i + k] - c[i + k - 1]));
    if (d > 3 * most) found.push([+(i / RATE).toFixed(3), +d.toFixed(3)]);
  }
  return found;
}
function wav(name, [a, b], dir = `${OUT}/wav`) { const n = a.length * 4, h = Buffer.alloc(44 + n); h.write('RIFF'); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40); for (let i = 0; i < a.length; i++) { h.writeInt16LE(Math.round(Math.max(-1, Math.min(1, a[i])) * 32767), 44 + i * 4); h.writeInt16LE(Math.round(Math.max(-1, Math.min(1, b[i])) * 32767), 46 + i * 4); } mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/${name}.wav`, h); }

const bundle = async (file, name) => (await build({ entryPoints: [file], bundle: true, format: 'iife', globalName: name, write: false })).outputFiles[0].text;
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { if (!/startRendering|suspend|resume/.test(e.message)) { console.log('ERROR', e.stack.slice(0, 400)); process.exitCode = 1; } });
  await page.goto('about:blank');
  for (const [file, name] of [[engineFile, 'Engine'], [`${root}src/menu/sounds.js`, 'Menu'], [`${root}src/ui/sound.js`, 'Ui'], [`${root}src/feel/voices.js`, 'Voices'], [`${root}src/menu/music.js`, 'Music']]) await page.addScriptTag({ content: await bundle(file, name) });
  await page.evaluate(() => {
    window.pack = (f) => { const all = []; for (let c = 0; c < f.numberOfChannels; c++) { const u = new Uint8Array(f.getChannelData(c).buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); all.push(btoa(s)); } return all; };
    // four channels: what one hears, and the wave on its way into the soft clipper
    window.sheet = async (notes, seconds, pre, seed) => {
      const R = 48000, x = new OfflineAudioContext(4, Math.ceil(R * seconds), R), merge = x.createChannelMerger(4), out = x.createGain(), starts = [], heardAt = [];
      merge.connect(x.destination);
      const two = (node, first) => { const s = x.createChannelSplitter(2); const wide = x.createGain(); wide.channelCount = 2; wide.channelCountMode = 'explicit'; node.connect(wide).connect(s); s.connect(merge, 0, first); s.connect(merge, 1, first + 1); };
      two(out, 0);
      const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...r) { if (to instanceof WaveShaperNode) two(this, 2); return link.call(this, to, ...r); };
      for (const make of ['createBufferSource', 'createOscillator']) { const real = x[make].bind(x); x[make] = () => { const s = real(), go = s.start.bind(s); s.start = (at = 0, ...r) => { starts.push(at || x.currentTime); return r.length ? go(at, ...r) : go(at); }; return s; }; }
      const e = window.Engine.createSoundEngine(x, out, seed); AudioNode.prototype.connect = link;
      const at = new Map([[0, [[0, 'town', 1, 0.05]]]]);
      const put = (t, n) => { const k = Math.round(t * 60); (at.get(k) ?? at.set(k, []).get(k)).push(n); };
      put(pre, [0, 'town', 0, 0.4]);
      for (const n of notes) put(pre + n[0], n);
      const run = (list) => { for (const [, k, ...a] of list) { const before = starts.length; e[k]?.(...a); heardAt.push([x.currentTime, k, starts.length > before ? Math.min(...starts.slice(before)) : null, a[0]?.strength ?? null]); } };
      run(at.get(0));
      for (const [k, list] of at) if (k > 0 && k / 60 < seconds) x.suspend(k / 60).then(() => { run(list); x.resume(); });
      return { data: window.pack(await x.startRendering()), starts, heardAt };
    };
    // one sound of the page: the real modules on a context that only calculates
    window.single = async (what, name, opts, seconds) => {
      const x = new OfflineAudioContext(2, 48000 * seconds, 48000), go = x.resume.bind(x); x.resume = async () => {};
      const wide = x.createGain(); wide.channelCount = 2; wide.channelCountMode = 'explicit'; wide.connect(x.destination); Object.defineProperty(x, 'destination', { value: wide });
      const real = window.AudioContext; window.AudioContext = function () { return x; };
      let s;
      if (what === 'Ui') { s = window.Ui.createSound(); s.unlock(); } else { s = window.Menu.createSounds(); dispatchEvent(new Event('pointerdown')); }
      // half a second later, as in the game: a compressor needs a moment after its start
      x.suspend(0.5).then(() => { if (what === 'Ui') { s[name](...opts); s.update(1 / 60); } else s[what](name, opts); go(); });
      window.AudioContext = real;
      return { data: window.pack(await x.startRendering()) };
    };
  });
  const open = (r) => r.data.map((s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); });
  const rows = [], more = [], out = (arg('without') ?? '').split(',');
  if (!has('hands') && !has('new')) for (const [name] of JOBS) for (const kind of kinds) {
    const file = `${LOG}/${name}-${kind}.json`;
    if ((only && !only.some((o) => name.startsWith(o))) || !existsSync(file)) continue;
    const { seconds, ticks, notes: every, events } = JSON.parse(readFileSync(file, 'utf8')), notes = every.filter((n) => !out.includes(n[1])), long = PRE + seconds + 1.5;
    const r = await page.evaluate(([n, s, p, seed]) => window.sheet(n, s, p, seed), [notes, long, PRE, Number(arg('seed', 4201))]), [L, R, preL, preR] = open(r);
    if (has('wav')) wav(`${name}-${kind}`, [L, R]);
    const seen = (tick) => { const i = ticks.findIndex((t) => t >= tick); return i < 0 ? null : PRE + i / 60; };
    const K = meter([heard(L), heard(R)]), low = meter([L, R].map((c) => twice(twice(c, 'low', 120), 'high', 30))), mid = meter([L, R].map((c) => twice(c, 'high', 150))), all = meter([L, R]);
    const calls = (k) => r.heardAt.filter((h) => h[1] === k && h[2] !== null), blasts = calls('blast').sort((a, b) => a[2] - b[2]), hits = r.heardAt.filter((h) => h[1] === 'impact' && h[2] !== null);
    const b0 = blasts[0], b1 = blasts.at(-1), bang = b0 && loudest(K, b0[2], b1[2] + 0.4), quiet = b0 && -0.691 + db(K(b0[2] - 0.4, b0[2] - 0.005));
    const landing = events.find((e) => e.type === 'impact' && e.strength > 0.3 && seen(e.tick) !== null), l0 = landing && hits.find((h) => h[0] >= seen(landing.tick) - 0.001);
    const first = l0 && loudest(K, l0[2], l0[2] + 0.3), falls = l0 && loudest(K, l0[2], long - 0.5, blasts.map((h) => h[2]));
    const heavy = events.filter((e) => e.type === 'impact' && e.strength >= 0.5 && seen(e.tick) !== null), gone = heavy.filter((e) => !hits.some((h) => h[3] >= 0.75 * e.strength && Math.abs(h[0] - seen(e.tick)) < 0.06)).length;
    const [cut, longest] = over([preL, preR], 1), jump = steps([L, R], r.starts);
    // how far a landing stands out of what sounds just before it, in what one can hear on any loudspeaker
    const sharp = meter([L, R].map((c) => twice(c, 'high', 300))), rise = hits.map((h) => db(sharp(h[2] + 0.004, h[2] + 0.034)) - db(sharp(h[2] - 0.06, h[2] - 0.004))).sort((a, b) => a - b);
    const top = (list) => { let m = 1e-9; for (const c of list) for (const v of c) m = Math.max(m, Math.abs(v)); return 20 * Math.log10(m); };
    const share = (part, t) => (t ? +(db(part(t.at - 0.05, t.at + 0.35)) - db(all(t.at - 0.05, t.at + 0.35))).toFixed(1) : '');
    const n1 = (v) => (v === undefined || v === null || Number.isNaN(v) ? '' : +v.toFixed(1));
    const blast = events.find((e) => e.type === 'blast'), row = { job: `${name.replace('-', ' ')} ${kind}`, peak: n1(top([L, R])), LUFS: n1(lufs(K, PRE, PRE + seconds)), bang: n1(bang?.db), 'over quiet': n1(bang?.db - quiet), landing: n1(first?.db), falls: n1(falls?.db), 'falls-bang': n1(falls?.db - bang?.db), beat: n1(rise[rise.length >> 1]), low: share(low, bang), mid: share(mid, bang), lowL: share(low, falls), midL: share(mid, falls), into: n1(top([preL, preR])), 'cut ms': n1(cut), longest: n1(longest), steps: jump.length,
      late: b0 ? Math.round((Math.min(...blasts.map((h) => h[0])) - seen(blast.tick)) * 1000) : '', air: b0 ? Math.round((b0[2] - b0[0]) * 1000) : '', lateL: l0 ? Math.round((l0[0] - seen(landing.tick)) * 1000) : '', airL: l0 ? Math.round((l0[2] - l0[0]) * 1000) : '', gone: `${gone}/${heavy.length}` };
    rows.push(row);
    if (has('list')) more.push(`${row.job}: steps ${JSON.stringify(jump.slice(0, 6))}; calls that sound ${JSON.stringify(Object.entries(r.heardAt.reduce((o, h) => { const v = (o[h[1]] ??= [0, 0]); v[0]++; if (h[2] !== null) v[1]++; return o; }, {})).map(([k, v]) => `${k} ${v[1]}/${v[0]}`))}`);
  }
  if (rows.length) { console.table(rows); if (more.length) console.log(more.join('\n')); writeFileSync(`${OUT}/${arg('name', 'last')}.json`, JSON.stringify(rows, null, 1)); }

  // ---------------- 3. the sounds of the hand and of the page
  if (((!only && !has('films')) || has('hands')) && !has('new')) {
    const small = [], { WORK } = await import(pathToFileURL(`${root}src/feel/voices.js`).href);
    const list = [...Object.keys(WORK).map((k) => ['work', k, k === 'tooth' ? { pitch: 1.5, gain: 1.1 } : {}]), ...['hover', 'paper', 'steel', 'brass', 'switch', 'dull', 'sheet', 'slab', 'stamp', 'flight'].map((k) => ['play', k, {}]), ['Ui', 'siren', [2.6]], ['Ui', 'siren', [4.4]], ['Ui', 'beep', [false]], ['Ui', 'beep', [true]], ['Ui', 'horn', [0]], ['Ui', 'crowd', [3]], ['Ui', 'crowd', [2]], ['Ui', 'crowd', [1]], ['Ui', 'crowd', [0]], ['Ui', 'thump', []], ['Ui', 'thunder', []], ['Ui', 'crack', [0.5]], ['Ui', 'groan', [1]], ['Ui', 'click', []]];
    for (const [what, name, opts] of list) {
      const [L, R] = open(await page.evaluate((a) => window.single(...a), [what, name, opts, 5]));
      let peak = 0; for (const v of L) peak = Math.max(peak, Math.abs(v));
      const K = meter([heard(L), heard(R)]), top = loudest(K, 0, 4.8), all = meter([L, R]), sharp = meter([L, R].map((c) => twice(twice(c, 'high', 2000), 'low', 4000)));
      let end = 5; while (end > 0 && -0.691 + db(K(end - 0.05, end)) < -60) end -= 0.05;
      small.push({ sound: `${what === 'Ui' ? 'ui ' : what === 'play' ? 'menu ' : ''}${name} ${Array.isArray(opts) ? opts.join() : ''}`, peak: +(20 * Math.log10(peak + 1e-9)).toFixed(1), heard: +top.db.toFixed(1), 'at 2-4 kHz': +(db(sharp(0, 5)) - db(all(0, 5))).toFixed(1), seconds: +(end - 0.5).toFixed(2) });
    }
    console.table(small);
    writeFileSync(`${OUT}/${arg('name', 'last')}-hands.json`, JSON.stringify(small, null, 1));
  }

  // ---------------- 4. the new sounds, one by one, also as files
  if (has('new')) {
    await page.evaluate(() => {
      // drive: what view.js says in every picture, t in seconds
      window.chaos = async (kind, seconds) => {
        const x = new OfflineAudioContext(2, 48000 * seconds, 48000), e = window.Engine.createSoundEngine(x, x.destination);
        const near = 40, run = (t) => {
          const k = (t - 0.2) / 1.7;
          if (kind === 'meteor' && k > 0 && k < 1) e.whistle({ k });
          if (kind === 'meteor' && k >= 1 && k < 1 + 1 / 102) { e.blast({ dist: near }); e.meteorHit({ dist: near }); }
          if (kind.startsWith('ball')) { const a = (t - 0.2) / 2; if (a > 0 && t < 4.2) e.roll({ amount: a < 1 ? 0.2 + 0.8 * a * a : Math.max(0, 1 - (a - 1)) }); if (a >= 1 && a < 1 + 1 / 120) e.pins({ dist: near }); }
        };
        if (kind === 'moon-charge') e.moon(true);
        if (kind.endsWith('charge')) e.blast({ dist: near, at: 0.2, mega: kind === 'mega-charge' });
        else for (let i = 1; i < seconds * 60; i++) x.suspend(i / 60).then(() => { run(i / 60); x.resume(); });
        return { data: window.pack(await x.startRendering()) };
      };
      // the big toys as view.js drives them: cues at their seconds, the loops said in every picture
      window.toy = async (kind, seconds, slow = 0) => {
        const x = new OfflineAudioContext(2, 48000 * seconds, 48000), e = window.Engine.createSoundEngine(x, x.destination), dist = 70, hang = 1.15, land = 3, off = land + 1.25;
        const [end, cues] = { wrecker: [10.3, [0.08, 0.62, 2.58, 3.12, 5.08, 5.62].map((t, i) => [t, i % 2 ? "hit" : "swing"])], ufo: [6.7, [[4.7, "drop"], [5.6, "leave"]]], tornado: [7.2, [[2.35, "moo"]]], foot: [off + 1.5, [[land, "land"], [land + 0.2, "twist"]]] }[kind];
        for (let i = 1; i < seconds * 60; i++) x.suspend(i / 60).then(() => {
          const t = i / 60 - 0.2, was = t - 1 / 60;
          if (slow) e.slow(slow);
          if (t > 0 && t <= end) e.toy({ kind, t, dist, hang, land });
          for (const [at, what] of cues) if (was < at && t >= at) e.toyCue({ toy: kind, what, dist, seconds: off - land - 0.2 });
          x.resume();
        });
        return { data: window.pack(await x.startRendering()) };
      };
      window.music = async () => { const b = await window.Music.renderMusic(); return { data: window.pack(b) }; };
    });
    const to = arg('to') ?? `${OUT}/new`, rows = [], add = (name, chans, lead = 0) => {
      const [L, R] = chans, K = meter([heard(L), heard(R)]), long = L.length / RATE;
      let peak = 1e-9, end = long; for (const c of chans) for (const v of c) peak = Math.max(peak, Math.abs(v));
      while (end > 0 && -0.691 + db(K(end - 0.05, end)) < -60) end -= 0.05;
      rows.push({ sound: name, 'peak dB': +(20 * Math.log10(peak)).toFixed(1), LUFS: +lufs(K, 0, long).toFixed(1), 'loudest 0.1 s': +loudest(K, 0, long - 0.1).db.toFixed(1), seconds: +(end - lead).toFixed(2), 'under 90 Hz': +db(meter(chans.map((x) => twice(x, 'low', 90)))(0, long)).toFixed(1), 'over 3 kHz': +(db(meter(chans.map((x) => twice(x, 'high', 3000)))(0, long)) - db(meter(chans)(0, long))).toFixed(1) });
      wav(name, chans, to);
    };
    for (const [name, seconds] of [["wrecker", 9], ["ufo", 9], ["tornado", 9], ["foot", 8]]) add('toy-' + name, open(await page.evaluate((a) => window.toy(...a), [name, seconds])), 0.2);
    for (const [toy, what, name] of [["tornado", "moo", "cow"], ["wrecker", "swing", "swing"], ["wrecker", "hit", "clang"], ["ufo", "drop", "pop"], ["ufo", "leave", "zip"], ["foot", "land", "stomp"], ["foot", "twist", "squeak"], ["cat", "come", "purr"], ["cat", "pat", "pat"], ["cat", "swipe", "mrow"], ["cat", "leave", "purr-short"], ["duck", "come", "whistle"], ["duck", "squeak", "squeak"]]) add("cue-" + name, open(await page.evaluate(async ([toy, what]) => { const x = new OfflineAudioContext(2, 48000 * 3, 48000), e = window.Engine.createSoundEngine(x, x.destination); e.toyCue({ toy, what, dist: 70, at: 0.2 }); return { data: window.pack(await x.startRendering()) }; }, [toy, what])), 0.2);
    add("toy-ufo-slow-motion", open(await page.evaluate(() => window.toy("ufo", 9, 0.75))), 0.2);
    for (const [name, seconds] of [['normal-charge', 6], ['mega-charge', 6], ['moon-charge', 6], ['meteor', 7], ['ball', 6]]) add(name, open(await page.evaluate((a) => window.chaos(...a), [name, seconds])), 0.2);
    for (const [name, what, sound, opts] of [['cheer-3-stars', 'Ui', 'crowd', [3]], ['clap-2-stars', 'Ui', 'crowd', [2]], ['clap-1-star', 'Ui', 'crowd', [1]], ['ooh-miss', 'Ui', 'crowd', [0]], ['unlock', 'work', 'unlock', {}], ['place-charge', 'work', 'clack', {}], ['remove-charge', 'work', 'rip', {}], ['star', 'work', 'star', {}]]) add(name, open(await page.evaluate((a) => window.single(...a), [what, sound, opts, 4])), 0.5);
    add('trombone-third-miss', open(await page.evaluate(async () => {
      const x = new OfflineAudioContext(2, 48000 * 5, 48000), go = x.resume.bind(x), real = window.AudioContext; x.resume = async () => {};
      window.AudioContext = function () { return x; }; const s = window.Ui.createSound(); s.unlock(); window.AudioContext = real;
      x.suspend(0.5).then(() => { s.crowd(0, 20); s.crowd(0, 20); s.crowd(0); go(); }); // two far-off oohs first, the third is the trombone
      return { data: window.pack(await x.startRendering()) };
    })), 0.5);
    add('music-loop', open(await page.evaluate(() => window.music())));
    console.table(rows); writeFileSync(`${to}/numbers.json`, JSON.stringify(rows, null, 1));
    console.log('1000 pictures of whistle+roll, ms:', await page.evaluate(() => { const x = new OfflineAudioContext(2, 48000, 48000), e = window.Engine.createSoundEngine(x); const t = performance.now(); for (let i = 0; i < 1000; i++) { e.whistle({ k: i / 1000, at: i / 60 }); e.roll({ amount: i / 1000, at: i / 60 }); } return +(performance.now() - t).toFixed(1); }));
  }
} finally { await browser.close(); }

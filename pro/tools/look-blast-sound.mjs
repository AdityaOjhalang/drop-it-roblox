// Renders the sounds of a blast without a loudspeaker and prints peak and loudness of each case; fails when one clips.
// node tools/turn.mjs node tools/look-blast-sound.mjs [folder for .wav files]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const out = process.argv[2];
const code = readFileSync(new URL('../src/look/sound.js', import.meta.url), 'utf8');
const row = (n, gap, more = {}) => Array.from({ length: n }, (_, i) => ['blast', { at: 0.05 + i * gap, dist: 34 + (i % 5) * 4, power: 1, ...more }]);
const CASES = {
  'one light charge, 35 m': row(1, 0, { power: 0.55 }),
  'one strong charge, 35 m': row(1, 0, { power: 1.4 }),
  'one strong charge, 12 m': row(1, 0, { power: 1.6, dist: 12 }),
  'one strong charge, 200 m': row(1, 0, { power: 1.4, dist: 200, isSky: true }),
  'row of 6 in 1.5 s': row(6, 0.3),
  '10 at one moment': row(10, 0, { power: 1.4 }),
  '30 in one second': row(30, 1 / 30, { power: 1.4 }),
  'heavy landing': [['impact', { at: 0.05, dist: 45, strength: 1.2, isTower: true }]],
  'whole fall': [...row(12, 0.1, { power: 1.3 }), ['groan', { at: 1.3, dist: 40 }], ['crack', { at: 1.5, dist: 40, strength: 1 }], ['fallRoar', { at: 1.7, dist: 45, isTower: true }], ...Array.from({ length: 20 }, (_, i) => ['impact', { at: 2.6 + i * 0.07, dist: 45, strength: 0.4 + (i % 4) * 0.25, isTower: true }])],
};
CASES['quiet, fall, trickle, birds'] = [['town', { level: 1 }], ['birds', { at: 0.1 }], ['slow', { k: 1, at: 1.4 }], ...CASES['whole fall'], ['slow', { k: 0, at: 2.4 }], ['trickle', { at: 4.2, dist: 45 }], ['birds', { at: 4.5, seconds: 2 }]];
CASES['town and birds alone'] = [['town', { level: 1 }], ['birds', { at: 0.1 }], ['birds', { at: 3 }]];
CASES['rumble of slow motion alone'] = [['slow', { k: 1, at: 0.1 }]];
CASES['trickle alone'] = [['trickle', { at: 0.1, dist: 45 }]];
const browser = await chromium.launch({ channel: 'chrome' });
let bad = 0;
try {
  const page = await browser.newPage();
  await page.addScriptTag({ type: 'module', content: `${code}\nwindow.make = createSoundEngine;` });
  await page.waitForFunction(() => window.make);
  for (const [name, list] of Object.entries(CASES)) {
    const r = await page.evaluate(async ({ list, wav }) => {
      const RATE = 48000, ctx = new OfflineAudioContext(2, RATE * 7, RATE), engine = window.make(ctx);
      for (const [what, o] of list) if (what === 'town') engine.town(o.level, 0.3, 0); else if (what === 'slow') engine.slow(o.k, o.at); else engine[what](o);
      const buf = await ctx.startRendering(), a = buf.getChannelData(0), b = buf.getChannelData(1), step = RATE * 0.05;
      let peak = 0, full = 0; const power = [];
      for (let i = 0; i < a.length; i += step) {
        let s = 0;
        for (let k = i; k < i + step; k++) { peak = Math.max(peak, Math.abs(a[k]), Math.abs(b[k])); if (Math.abs(a[k]) >= 0.999 || Math.abs(b[k]) >= 0.999) full++; s += a[k] * a[k] + b[k] * b[k]; }
        power.push(s / step / 2);
      }
      const db = (p) => 10 * Math.log10(p + 1e-12), loud = power.filter((p) => db(p) > -50);
      return { peak, full, most: db(Math.max(...power)), mean: db(loud.reduce((s, p) => s + p, 0) / loud.length), long: loud.length * 0.05, first: power.findIndex((p) => db(p) > -50) * 0.05, wav: wav ? [...a].map((v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767)) : null };
    }, { list, wav: !!out });
    const ok = r.peak < 0.891 && r.full === 0;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'CLIP'} ${name.padEnd(26)} peak ${(20 * Math.log10(r.peak)).toFixed(1)} dBFS  loudest 50 ms ${r.most.toFixed(1)} dB  mean ${r.mean.toFixed(1)} dB  heard ${r.long.toFixed(2)} s, from ${r.first.toFixed(2)} s`);
    if (out) {
      mkdirSync(out, { recursive: true });
      const h = Buffer.alloc(44), n = r.wav.length * 2; h.write('RIFF'); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(96000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
      writeFileSync(`${out}/${name.replace(/[^a-z0-9]+/gi, '-')}.wav`, Buffer.concat([h, Buffer.from(Int16Array.from(r.wav).buffer)]));
    }
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);

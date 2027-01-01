// Records the whole page (house and buttons) picture by picture, with its sounds: the page lives on a clock of ours.
// Before `rec.on()` the clock is the real one. Then every `rec.run(seconds)` takes 60 pictures per second, however long each one needs.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FFMPEG = (process.env.FFMPEG ?? 'ffmpeg');
const clock = (LONG) => {
  const real = { now: performance.now.bind(performance), date: Date.now, raf: requestAnimationFrame.bind(window), st: setTimeout.bind(window), si: setInterval.bind(window) };
  let held = null, id = 1, frames = new Map(); const timers = new Map(), now = () => held ?? real.now(), zero = real.date() - real.now();
  performance.now = now; Date.now = () => Math.floor(zero + now());
  const drawn = () => { const f = frames; frames = new Map(); const t = now(); for (const fn of f.values()) try { fn(t); } catch (e) { console.error(e.stack); } };
  const due = () => { const t = now(); for (const [k, o] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (o.at <= t && timers.has(k)) { if (o.every) o.at = Math.max(t, o.at + o.every); else timers.delete(k); try { o.fn(...o.args); } catch (e) { console.error(e.stack); } } };
  window.requestAnimationFrame = (fn) => { frames.set(++id, fn); return id; }; window.cancelAnimationFrame = (k) => frames.delete(k);
  window.setTimeout = (fn, ms = 0, ...args) => { if (typeof fn !== 'function') return 0; timers.set(++id, { fn, args, at: now() + Math.max(0, ms) }); return id; };
  window.setInterval = (fn, ms = 0, ...args) => { timers.set(++id, { fn, args, at: now() + ms, every: Math.max(1, ms) }); return id; };
  window.clearTimeout = window.clearInterval = (k) => { timers.delete(k); };
  const loop = () => { if (held === null) drawn(); real.raf(loop); }; real.raf(loop); real.si(() => { if (held === null) due(); }, 4);
  // the animations of the style sheet
  const own = new Map(), anim = (dt) => { for (const a of document.getAnimations()) { if (!own.has(a)) { own.set(a, a.currentTime ?? 0); a.pause(); }
    const t = own.get(a) + dt, end = a.effect.getComputedTiming().endTime; own.set(a, t); if (t >= end) { a.finish(); own.delete(a); } else a.currentTime = t; } };
  window.tape = { on() { held = real.now(); anim(0); }, off() { for (const a of own.keys()) a.play(); own.clear(); }, step(dt) { held += dt; due(); anim(dt); drawn(); }, now: () => now() / 1000, real: (ms) => new Promise((ok) => real.st(ok, ms)) };
  // the sounds: every context writes into a long silent one, which is played at the end
  const made = [], t = () => now() / 1000;
  window.AudioContext = class extends OfflineAudioContext {
    constructor() { super(2, 48000 * LONG, 48000); made.push(this); }
    get currentTime() { return t(); } get state() { return 'running'; } async resume() {} async suspend() {} async close() {}
  };
  const val = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
  Object.defineProperty(AudioParam.prototype, 'value', { get: val.get, set(v) { try { this.setValueAtTime(v, t()); } catch { val.set.call(this, v); } } });
  for (const k of ['start', 'stop']) { const f = AudioScheduledSourceNode.prototype[k]; AudioScheduledSourceNode.prototype[k] = function (w, ...a) { return f.call(this, Math.max(w || 0, t()), ...a); }; }
  { const f = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (w, ...a) { return f.call(this, Math.max(w || 0, t()), ...a); }; }
  window.tape.sound = async (from, until) => {
    const a = Math.round(from * 48000), n = Math.round((until - from) * 48000), sum = new Float32Array(n * 2);
    for (const c of made) { const b = await c.startRendering(); for (const k of [0, 1]) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) sum[i * 2 + k] += d[a + i] ?? 0; } }
    const u = new Uint8Array(sum.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  };
};

/** SHAPE wide: 1920 x 1080, tall: 1080 x 1920 */
export const SHAPES = { wide: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 }, tall: { viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, hasTouch: true, isMobile: true } };
export async function open({ page: file, shape, store = {}, query = '', long = 400 }) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = await (await browser.newContext(SHAPES[shape])).newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.log('page', e.stack.slice(0, 400)));
  await page.addInitScript(clock, long);
  await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (!localStorage.getItem(k)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, store);
  await page.goto(pathToFileURL(resolve(file)).href + query);
  const wait = (fn, arg, ms = 90000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 50 });
  const cdp = await page.context().newCDPSession(page);
  const rec = {
    page, browser, wait,
    /** starts a clip */
    async on(name) {
      if (!this.held) await page.evaluate(() => window.tape.on());
      this.held = true; this.name = name; this.n = 0; this.from = await page.evaluate(() => window.tape.now());
      this.ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '60', '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', `${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
      this.over = new Promise((ok) => this.ff.on('close', ok));
    },
    /** lives on for so many seconds; each(k 0..1, i) before every picture; film false: without pictures */
    async run(seconds, { each = null, film = true } = {}) {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) {
        if (each) await each((i + 1) / n, i);
        await page.evaluate(() => window.tape.step(1000 / 60));
        if (!film) { if (i % 4 === 0) await page.evaluate(() => window.tape.real(1)); continue; }
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true, clip: { x: 0, y: 0, ...SHAPES[shape].viewport, scale: SHAPES[shape].deviceScaleFactor } });
        this.n++;
        if (!this.ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((ok) => this.ff.stdin.once('drain', ok));
      }
    },
    /** until fn() is true, at most so many seconds */
    async until(fn, arg, most = 30, o) { for (let s = 0; s < most; s += 0.1) { if (await page.evaluate(fn, arg)) return s; await this.run(0.1, o); } throw new Error(`never: ${fn}`); },
    get at() { return this.n / 60; },
    async cut() { this.ff.stdin.end(); await this.over; (this.cuts ??= []).push([this.name, this.from, await page.evaluate(() => window.tape.now())]); console.log(this.name, this.at.toFixed(2), 's'); },
    /** the sounds of all clips (the last thing one can do) */
    async close() { for (const [name, a, b] of this.cuts ?? []) writeFileSync(`${name}.f32`, Buffer.from(await page.evaluate(([x, y]) => window.tape.sound(x, y), [a, b]), 'base64')); await browser.close(); },
  };
  return rec;
}

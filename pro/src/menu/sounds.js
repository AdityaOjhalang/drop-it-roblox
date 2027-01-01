// The sounds of paper, steel and switches, made here from noise and a few tones. One voice: a new sound ends the old one.
// The sounds of the work (src/feel/voices.js) may ring together: a row of charges is a row of notes.
// It also holds the volume of the whole page: every AudioContext made after `tapAudio` plays through one gain of ours.

import { WORK } from '../feel/voices.js';

const buses = new Set();
let level = 1;
/** the game makes its own contexts (src/ui/sound.js, src/look/sound.js); this puts the volume knob behind all of them */
export function tapAudio() {
  const Real = window.AudioContext ?? window.webkitAudioContext;
  if (!Real || Real.tapped) return;
  // An iPhone wakes a context only inside a lifted finger or a key, never at the touch itself, and after a call or another app its
  // state is "interrupted". So every lifted finger wakes all that should sound. And without the line below the ring switch mutes the game.
  const awake = new Set();
  const wake = () => {
    if (document.hidden) return;
    try { if (level && navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* not on this browser */ }
    for (const ctx of awake) if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  for (const what of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(what, wake, true); // the contexts are made when the finger comes down
  window.AudioContext = class extends Real {
    static tapped = true;
    #bus = null;
    constructor(...a) { super(...a); awake.add(this); }
    suspend() { awake.delete(this); return super.suspend(); } // silent on purpose
    resume() { awake.add(this); return super.resume(); }
    get destination() {
      if (!this.#bus) {
        const bus = this.#bus = this.createGain();
        bus.gain.value = level;
        bus.connect(super.destination);
        buses.add(bus);
      }
      return this.#bus;
    }
    close() { awake.delete(this); buses.delete(this.#bus); return super.close(); }
  };
}
/** volume 0..1 as the slider shows it; the ear wants the square */
export function setLevel(volume, muted) {
  level = muted ? 0 : volume ** 2;
  for (const bus of buses) bus.gain.setTargetAtTime(level, bus.context.currentTime, 0.02);
}

// each sound: a list of parts. n = noise through a band [from, to] Hz, t = tone [from, to] Hz; at, len in seconds
const VOICES = {
  hover: [{ n: [5200, 6400], q: 1.2, gain: 0.05, len: 0.03 }],
  paper: [{ n: [2600, 5200], q: 0.8, gain: 0.2, len: 0.09, soft: 0.02 }, { n: [4800, 2200], q: 1.1, gain: 0.13, at: 0.07, len: 0.12, soft: 0.03 }],
  sheet: [{ n: [900, 3800], q: 0.7, gain: 0.2, len: 0.2, soft: 0.07 }, { n: [5200, 2600], q: 1, gain: 0.1, at: 0.16, len: 0.1, soft: 0.02 }],
  steel: [{ t: [2140, 2090], gain: 0.07, len: 0.09 }, { t: [3480, 3420], gain: 0.045, len: 0.06 }, { n: [3000, 1600], q: 1, gain: 0.22, len: 0.025 }],
  switch: [{ n: [1500, 700], q: 1.4, gain: 0.4, len: 0.03 }, { t: [240, 150], gain: 0.18, len: 0.05 }, { n: [3200, 2400], q: 2, gain: 0.16, at: 0.045, len: 0.02 }],
  brass: [{ n: [2100, 900], q: 1.2, gain: 0.3, len: 0.03 }, { t: [330, 210], gain: 0.2, len: 0.07 }, { t: [1240, 1210], gain: 0.05, at: 0.01, len: 0.12 }],
  stamp: [{ t: [150, 58], gain: 0.55, len: 0.13 }, { n: [900, 240], q: 0.7, gain: 0.5, len: 0.06 }, { n: [3600, 2000], q: 0.8, gain: 0.08, at: 0.1, len: 0.08, soft: 0.02 }],
  dull: [{ t: [130, 92], gain: 0.34, len: 0.08 }, { n: [420, 260], q: 1, gain: 0.3, len: 0.05 }, { t: [118, 86], gain: 0.22, at: 0.09, len: 0.07 }],
  slab: [{ t: [92, 40], gain: 0.7, len: 0.22 }, { n: [700, 160], q: 0.6, gain: 0.5, len: 0.14 }],
  flight: [{ n: [260, 900], q: 0.6, gain: 0.13, len: 0.55, soft: 0.4 }, { n: [900, 200], q: 0.6, gain: 0.1, at: 0.5, len: 0.6, soft: 0.1 }],
};

export function createSounds() {
  let ctx = null, noise = null, voice = null, since = -1;
  const ends = []; // of the sounds of the work that still ring
  function start() {
    if (!ctx && window.AudioContext) {
      ctx = new window.AudioContext();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx?.state === 'suspended') ctx.resume();
  }
  // a page may only sound after the first press
  addEventListener('pointerdown', start, true);
  addEventListener('keydown', start, true);
  return {
    play(name) {
      if (!ctx || level === 0 || ctx.state === 'closed') return;
      const t = ctx.currentTime;
      if (t - since < 0.05 || (name === 'hover' && voice && t < voice.end)) return; // the first sound of a press is the one that counts
      since = t;
      if (voice) { voice.out.gain.cancelScheduledValues(t); voice.out.gain.setTargetAtTime(0, t, 0.006); }
      const out = ctx.createGain();
      out.gain.value = 0.55;
      out.connect(ctx.destination);
      voice = { out, end: sing(VOICES[name], out, t) };
    },
    /** a sound of the work. pitch: a factor; at: seconds from now; at most 14 ring at once */
    work(name, { pitch = 1, gain = 1, at = 0 } = {}) {
      if (!ctx || level === 0 || ctx.state === 'closed') return;
      const t = ctx.currentTime;
      while (ends.length && ends[0] <= t) ends.shift();
      if (ends.length >= 14) return;
      const out = ctx.createGain();
      out.gain.value = 0.6 * gain;
      out.connect(ctx.destination);
      ends.push(sing(WORK[name], out, t + at, pitch));
      ends.sort((a, b) => a - b);
    },
  };
  function sing(parts, out, t, pitched) {
    let last = t;
    for (const p of parts) {
      const at = t + (p.at ?? 0), end = at + p.len + (p.soft ?? 0.002), g = ctx.createGain(), src = p.n ? ctx.createBufferSource() : ctx.createOscillator();
      if (p.w) src.type = p.w;
      const [a, b] = p.n ?? p.t;
      let pitch = src.frequency, to = g;
      if (p.n) {
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass'; f.Q.value = p.q;
        src.buffer = noise; src.loop = true;
        f.connect(g);
        pitch = f.frequency; to = f;
      }
      const turn = p.n || !pitched ? 0.96 + Math.random() * 0.08 : pitched; // no two sheets sound the same; a note stays in tune
      pitch.setValueAtTime(a * turn, at);
      pitch.exponentialRampToValueAtTime(b * turn, end);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(p.gain, at + (p.soft ?? 0.002));
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      src.connect(to);
      g.connect(out);
      src.start(at, p.n ? Math.random() : undefined);
      src.stop(end + 0.02);
      last = Math.max(last, end);
    }
    return last;
  }
}

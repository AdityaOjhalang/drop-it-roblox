// The music of the start screen and the contract board: eight bars of a slow building-site groove, made here once and looped.
// Bass, brushes, a few warm chords, now and then a hammer two yards off. It begins after the first press (browser rule).

const RATE = 48000, BEAT = 60 / 88, BARS = 8, LONG = BARS * 4 * BEAT, TAIL = 2, PEAK = 0.16; // PEAK: quiet on purpose, about -16 dB
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// per bar: the root of the bass and the notes of the chord (MIDI)
const CHORDS = [[41, [57, 60, 64, 67]], [38, [57, 60, 65, 69]], [43, [58, 62, 65, 69]], [36, [58, 62, 64, 69]], [41, [57, 60, 64, 69]], [45, [55, 60, 64, 67]], [46, [57, 62, 65, 69]], [36, [58, 62, 65, 67]]];

/** the loop as a buffer: what rings over the end is laid under the beginning, so that nobody hears the seam */
export async function renderMusic() {
  const x = new OfflineAudioContext(2, Math.ceil((LONG + TAIL) * RATE), RATE);
  let seed = 7; const rand = (a = 1, b = 0) => b + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (a - b);
  const noise = x.createBuffer(1, RATE, RATE); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rand(1, -1); }
  const out = (node, pan) => { const p = x.createStereoPanner(); p.pan.value = pan; node.connect(p).connect(x.destination); };
  function note(n, at, len, gain, { type = 'sine', attack = 0.012, lp = 1200, pan = 0 } = {}) {
    const o = x.createOscillator(), f = x.createBiquadFilter(), g = x.createGain();
    o.type = type; o.frequency.value = hz(n); o.detune.value = rand(4, -4); f.type = 'lowpass'; f.frequency.value = lp;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.setTargetAtTime(0, at + attack, len / 3);
    o.connect(f).connect(g); out(g, pan); o.start(at); o.stop(at + len * 2);
  }
  function brush(at, len, gain, freq, attack, pan) {
    const s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain();
    s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.setTargetAtTime(0, at + attack, len / 4);
    s.connect(f).connect(g); out(g, pan); s.start(at, rand(0.9)); s.stop(at + attack + len);
  }
  CHORDS.forEach(([root, chord], bar) => {
    const at = (beat) => bar * 4 * BEAT + beat * BEAT; // beats from 0; the halves swing: .66
    // bass: on one, a step on the "and" of two, the fifth on three, and a note that leads into the next bar
    const next = CHORDS[(bar + 1) % BARS][0];
    for (const [b, n, len, g] of [[0, root, 0.9, 0.5], [1.66, root + 12, 0.3, 0.24], [2, root + 7, 0.7, 0.4], [3.66, next + (next > root ? -1 : 1), 0.25, 0.3]]) { note(n, at(b), len, g, { lp: 500 }); note(n, at(b), len * 0.6, g * 0.3, { type: 'triangle', lp: 700 }); }
    // chords: soft, on one and late on two
    for (const [b, len, g] of [[0.02, 1.5, 0.075], [2.66, 0.8, 0.05]]) chord.forEach((n, i) => { note(n, at(b) + i * 0.014, len, g, { type: 'triangle', attack: 0.04, lp: 1500, pan: (i - 1.5) * 0.25 }); note(n + 12, at(b) + i * 0.014, len * 0.5, g * 0.12, { attack: 0.02, lp: 2600 }); });
    // brushes: a sweep round on every beat, a tap on two and four
    for (let b = 0; b < 4; b++) {
      brush(at(b), BEAT * 0.9, 0.035, rand(3400, 2700), BEAT * 0.4, -0.3);
      brush(at(b + 0.66), 0.07, 0.04, 6200, 0.004, 0.35);
      if (b % 2) brush(at(b), 0.16, 0.11, 2100, 0.003, 0.15);
    }
    // the site: two hammer taps, and a pipe that rings once
    if (bar % 4 === 1) for (const b of [3, 3.33]) { note(79, at(b), 0.06, 0.05, { attack: 0.002, lp: 3000, pan: 0.6 }); brush(at(b), 0.03, 0.05, 1800, 0.001, 0.6); }
    if (bar === 6) note(91, at(1.66), 0.5, 0.018, { attack: 0.003, lp: 4000, pan: -0.55 });
  });
  const made = await x.startRendering(), n = Math.round(LONG * RATE), loop = x.createBuffer(2, n, RATE);
  const chans = [0, 1].map((c) => { const all = made.getChannelData(c), d = all.slice(0, n); for (let i = n; i < all.length; i++) d[i - n] += all[i]; return d; });
  const top = chans.reduce((m, d) => d.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);
  chans.forEach((d, c) => { for (let i = 0; i < n; i++) d[i] *= PEAK / top; loop.copyToChannel(d, c); });
  return loop;
}

/** wanted(): is the switch "Music" on. The volume and the mute are behind every context (sounds.js tapAudio) */
export function createMusic(wanted) {
  let ctx = null, playing = null, here = false, pressed = false, loop = null;
  async function update() {
    if (!pressed) return;
    const on = here && wanted() && !document.hidden;
    if (!on) {
      if (!playing) return;
      const { src, gain } = playing, t = ctx.currentTime;
      playing = null;
      gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.3); src.stop(t + 1.8);
      return;
    }
    ctx ??= new window.AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    loop ??= renderMusic();
    const buffer = await loop;
    if (playing || !here || !wanted() || document.hidden) return;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer; src.loop = true; gain.gain.value = 0; gain.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
    src.connect(gain).connect(ctx.destination); src.start();
    playing = { src, gain };
  }
  const press = () => { pressed = true; update(); };
  addEventListener('pointerdown', press, true);
  addEventListener('keydown', press, true);
  document.addEventListener('visibilitychange', update);
  return { play(on) { here = on; update(); } };
}

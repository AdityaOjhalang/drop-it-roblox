// Procedural demolition sound engine (Web Audio, zero external assets).
// Works identically on live window.AudioContext (following menu/sounds.js volume & mute bus)
// and on OfflineAudioContext for deterministic offline peak/loudness verification.
// Layers: distance delay (340 m/s), deep crack & chest boom, drum-roll clarity for rapid salvos,
// surrounding house echoes, glass rain, structural groaning, fall roar, belly-thump landing. Never clips.

const SPEED_OF_SOUND = 343; // m/s, as in real.js (this file stays without imports, so that a tool can load it alone)

function makeRng(seed = 1337) {
  let s = seed >>> 0;
  return (a = 1, b = 0) => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return b + (s / 4294967296) * (a - b);
  };
}

function makeSoftClipCurve(samples = 1024) {
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i / (samples - 1)) * 2 - 1;
    // Smooth saturator bounded strictly inside [-0.86, +0.86] (~ -1.3 dBFS) so master never clips
    curve[i] = Math.tanh(x * 1.35) * 0.86;
  }
  return curve;
}

/**
 * Core synthesis graph bound to any BaseAudioContext (AudioContext or OfflineAudioContext).
 * Connects directly to `destination` (for live AudioContext, `ctx.destination` is the menu volume/mute bus).
 */
export function createSoundEngine(ctx, destination = ctx.destination, seed = 4201) {
  const rand = makeRng(seed);
  const rate = ctx.sampleRate;

  // Pre-build white, pink, and deep brown noise buffers once
  const white = ctx.createBuffer(1, rate * 2, rate);
  const pink = ctx.createBuffer(1, rate * 2, rate);
  const brown = ctx.createBuffer(1, rate * 3, rate);
  {
    const w = white.getChannelData(0), p = pink.getChannelData(0), br = brown.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < w.length; i++) {
      const wn = rand(1, -1);
      w[i] = wn;
      b0 = 0.99886 * b0 + wn * 0.0555179;
      b1 = 0.99332 * b1 + wn * 0.0750759;
      b2 = 0.96900 * b2 + wn * 0.1538520;
      b3 = 0.86650 * b3 + wn * 0.3104856;
      b4 = 0.55000 * b4 + wn * 0.5329522;
      b5 = -0.7616 * b5 - wn * 0.0168980;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.11;
      b6 = wn * 0.115926;
    }
    let last = 0;
    for (let i = 0; i < br.length; i++) {
      last = (last + 0.035 * rand(1, -1)) / 1.022;
      br[i] = Math.max(-1, Math.min(1, last * 3.4));
    }
  }

  // Master chain: bus gain -> glue compressor -> tanh soft-clipper -> brickwall limiter -> destination
  const master = ctx.createGain();
  master.gain.value = 0.82;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 4.2;
  comp.attack.value = 0.003;
  comp.release.value = 0.14;

  const shaper = ctx.createWaveShaper();
  shaper.curve = makeSoftClipCurve();
  shaper.oversample = '2x';

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2.0;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.055;

  const last = ctx.createGain(); last.gain.value = 0.94; // the limiter lets the first moment of a bang through: no peak above -1 dB
  const breath = ctx.createGain(); // everything holds its breath before a hit
  const weight = ctx.createGain(); // behind the compressor, which makes everything equally loud: the heaviest landings stay below the blasts
  const ends = ctx.createGain(); ends.gain.value = 1; ends.connect(limiter); // these stay beside the compressor: no bang pumps them
  // only a film moves these: how loud the fall is where the camera is now, and a clearer sound for small loudspeakers
  const world = ctx.createGain(), clear = ctx.createBiquadFilter(), boom = ctx.createBiquadFilter(); clear.type = 'highshelf'; clear.frequency.value = 700; clear.gain.value = 0; boom.type = 'lowshelf'; boom.frequency.value = 130; boom.gain.value = 0;
  const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = rate / 2; // open all the way, except under moon gravity
  master.connect(air).connect(breath).connect(comp).connect(weight).connect(boom).connect(clear).connect(shaper).connect(world).connect(limiter).connect(last).connect(destination);

  // What happens in the fall goes through `scene`: at a cut of the film the sounds of the last place are let go, and the next ones get a new one
  let scene = ctx.createGain(), dry = false;
  scene.connect(master);

  // Subtle stereo pan helper (falls back cleanly if StereoPannerNode unavailable)
  const route = (node, pan = 0) => {
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const sp = ctx.createStereoPanner();
      sp.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(sp).connect(scene);
    } else {
      node.connect(scene);
    }
  };

  function noiseBurst({ buf = white, type = 'lowpass', freq = 1800, to = null, q = 0.8, gain = 0.5, at = 0, attack = 0.003, decay = 0.25, pan = 0, from = rand(1.4) }) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(Math.max(25, freq), at);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(25, to), at + attack + decay);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    src.connect(f).connect(g);
    route(g, pan);
    src.start(at, from);
    src.stop(at + attack + decay + 0.04);
  }

  function pitchTone({ type = 'sine', freq = 110, to = 30, gain = 0.6, at = 0, attack = 0.003, decay = 0.35, pan = 0, lp = null }) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(18, freq), at);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(18, to), at + attack + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(lp, at);
      o.connect(f).connect(g);
    } else {
      o.connect(g);
    }
    route(g, pan);
    o.start(at);
    o.stop(at + attack + decay + 0.04);
  }

  // Drum-roll state: keeps consecutive blasts crisp and articulate instead of smearing into mush
  const recentBlasts = [];
  let lastGroan = -9, lastCrack = -9, lastRoar = -9, lastBlast = -9, lastMega = -9;
  const lastHall = [-9, -9]; // boards, plaster
  const recentHits = []; // [arrival, strength] of the landings of the last half second

  // The town around: a far hum and birds. It holds its breath before the first charge and comes back when the dust sinks
  const town = ctx.createGain(), deep = ctx.createGain();
  town.gain.value = deep.gain.value = 0;
  town.connect(master); deep.connect(master);
  let humming = false;
  function hum() {
    if (humming) return;
    humming = true;
    for (const [buf, type, freq, gain, to] of [[brown, 'lowpass', 260, 0.035, town], [pink, 'bandpass', 820, 0.009, town], [brown, 'lowpass', 64, 0.3, deep]]) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; src.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = gain;
      src.connect(f).connect(g).connect(to);
      src.start(0, rand(1.4));
    }
  }

  // What only the film needs, told in every picture (api.film): the wind of a flight or of a roof, the dust that rolls nearer, people who talk quietly far off
  let beds = null;
  function bed() {
    if (beds) return beds;
    beds = {};
    const loop = (buf, type, freq, q, to, gain = 1) => { const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = buf; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; src.connect(f).connect(g).connect(to); src.start(0, dice(1.4)); return f; };
    const slow = (hz, depth, param) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(param); o.start(0); };
    for (const name of ['wind', 'rush', 'roll', 'talk']) { const g = ctx.createGain(); g.gain.value = 0; g.connect(ends); beds[name] = g; }
    const swell = ctx.createGain(); swell.connect(beds.wind); // it swells and drops
    const low = loop(pink, 'lowpass', 420, 0.4, swell), air = loop(pink, 'bandpass', 900, 0.6, swell, 0.35);
    slow(0.23, 130, low.frequency); slow(0.31, 260, air.frequency); slow(0.17, 0.3, swell.gain);
    beds.air = loop(white, 'bandpass', 700, 0.5, beds.rush, 0.5); loop(brown, 'lowpass', 240, 0.5, beds.rush, 1.2);
    beds.near = loop(brown, 'lowpass', 90, 0.5, beds.roll, 1.6); loop(pink, 'lowpass', 300, 0.4, beds.roll, 0.3);
    return beds;
  }
  /** ten seconds of quiet talk, begun when it is wanted */
  let talkEnds = -1;
  function talk(t0) {
    if (t0 < talkEnds) return;
    talkEnds = t0 + 9;
    // six voices: a throat that goes up and down, two hollows of the mouth that move with the syllables, no words
    for (let v = 0; v < 6; v++) {
      const o = ctx.createOscillator(), breath = ctx.createGain(), pan = ctx.createStereoPanner?.() ?? ctx.createGain(), base = v % 2 ? dice(215, 170) : dice(128, 92), n = 50;
      o.type = 'sawtooth'; breath.gain.value = 0;
      if (pan.pan) pan.pan.value = dice(0.8, -0.8);
      const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g2 = ctx.createGain(); f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 7; g2.gain.value = 0.35;
      let t = dice(1.5);
      o.frequency.setValueAtTime(base, t0);
      for (let i = 0, left = 0, tone = 1; i < n; i++) { // a sentence, a rest
        if (left <= 0) { t += dice(1.6, 0.35); left = 3 + Math.floor(dice(9)); tone = dice(1.14, 0.96); }
        const len = dice(0.23, 0.11), at = t0 + t, loud = dice(1, 0.45); left--;
        o.frequency.linearRampToValueAtTime(base * tone * dice(1.08, 0.94), at); tone *= 0.985;
        f1.frequency.setTargetAtTime(dice(730, 300), at, 0.03); f2.frequency.setTargetAtTime(dice(2100, 900), at, 0.03);
        breath.gain.setTargetAtTime(loud, at, 0.022); breath.gain.setTargetAtTime(left ? 0.1 : 0, at + len * 0.62, 0.03);
        t += len;
      }
      o.connect(f1).connect(breath); o.connect(f2).connect(g2).connect(breath); breath.connect(pan).connect(beds.talk); o.start(t0); o.stop(t0 + t + 1);
    }
  }

  // what is broken in this fall: panes so far, crashes played, how hard the building has landed
  const dice = makeRng(seed + 7); // its own, so that glass changes nothing in the other sounds
  const glass = { last: -99, crash: -9, dist: 35, panes: 0, crashes: 0, landed: 0, when: -9 };
  /** Glass that breaks: a short crash of noise, then few dry clinks that thin out. Noise and very short, out of tune: nothing rings. size: 0.3 one pane, 1 a front of windows */
  function shards({ t, dist, size, pan = 0, seconds = 0.35 + 0.5 * size }) {
    const lvl = (0.15 + 0.27 * size) * Math.min(1, 36 / Math.max(14, dist)), n = Math.round(5 + 13 * size);
    noiseBurst({ buf: white, type: 'highpass', freq: 2600, gain: 0.55 * lvl, at: t, attack: 0.001, decay: 0.05 + 0.1 * size, pan, from: dice(1.4) });
    noiseBurst({ buf: white, type: 'bandpass', freq: 3400, to: 1500, q: 0.7, gain: 0.8 * lvl, at: t + 0.004, attack: 0.002, decay: 0.07 + 0.16 * size, pan, from: dice(1.4) });
    noiseBurst({ buf: pink, type: 'bandpass', freq: 420, q: 0.9, gain: 0.6 * lvl, at: t, attack: 0.002, decay: 0.06, pan, from: dice(1.4) });
    for (let i = 0; i < n; i++) {
      const k = dice() ** 1.8, s = t + 0.03 + seconds * k, f = dice(8200, 2300), g = lvl * dice(0.5, 0.15) * (1 - 0.75 * k), p = pan + dice(0.45, -0.45);
      noiseBurst({ buf: white, type: 'bandpass', freq: f, to: f * 0.8, q: dice(3, 1.2), gain: g, at: s, attack: 0.001, decay: dice(0.03, 0.007), pan: p, from: dice(1.4) });
      if (i % 4 === 0) for (const r of [1, dice(1.71, 1.37)]) pitchTone({ freq: f * 0.8 * r, to: null, gain: g * 0.16, at: s, attack: 0.001, decay: dice(0.022, 0.01), pan: p });
    }
  }

  // ---------------- chaos mode: what comes from outside, and the moon
  /** a loop that is silent until it is said again in every picture; when nobody says it any more, it dies away */
  function said(node, value, at, soft) { const g = node.gain; g.cancelScheduledValues(at); g.setTargetAtTime(value, at, soft); if (value) g.setTargetAtTime(0, at + 0.25, 0.09); }
  let falling = null, rolling = null, moonlight = null;
  function fallingThing() {
    if (falling) return falling;
    const out = ctx.createGain(), tones = [1, 1.52].map((r, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = i ? 0.3 : 1; o.frequency.value = 1800 * r; o.connect(g).connect(out); o.start(0); return [o.frequency, r]; });
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = white; src.loop = true; f.type = 'bandpass'; f.Q.value = 9; g.gain.value = 1.4; src.connect(f).connect(g).connect(out); src.start(0);
    out.gain.value = 0; out.connect(master);
    return (falling = { out, tones: [...tones, [f.frequency, 1]] });
  }
  function rollingThing() {
    if (rolling) return rolling;
    const out = ctx.createGain(), bumps = ctx.createGain(), low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 90;
    for (const [buf, gain, to] of [[brown, 1.5, low], [pink, 0.22, bumps]]) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = gain; s.connect(g).connect(to); s.start(0, 0.3); }
    const sine = ctx.createOscillator(), sg = ctx.createGain(); sine.frequency.value = 47; sg.gain.value = 0.35; sine.connect(sg).connect(bumps); sine.start(0);
    low.connect(bumps); bumps.gain.value = 0.7;
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 7; depth.gain.value = 0.3; lfo.connect(depth).connect(bumps.gain); lfo.start(0); // the holes come round
    out.gain.value = 0; bumps.connect(out).connect(master);
    return (rolling = { out, low: low.frequency, turn: lfo.frequency });
  }


  // ---------------- chaos mode: the big toys (sim/toys.js). All of them go through a bus of their own: toysOff() silences and ends everything at once
  let toyBus = null, toyLoops = {}, drag = 1, dragUntil = 0;
  const pitch = (at) => (at < dragUntil ? drag : 1); // slow motion: lower and longer
  function inToys(fn) {
    if (!toyBus) { toyBus = ctx.createGain(); toyBus.connect(scene); }
    const was = scene; scene = toyBus;
    try { fn(); } finally { scene = was; }
  }
  /** a loop of one toy. build(out, osc, noise) makes its sources and gives back what moves with each picture */
  function loopOf(name, build) {
    if (toyLoops[name]) return toyLoops[name];
    const out = ctx.createGain(), sources = [], tuned = [];
    out.gain.value = 0;
    inToys(() => out.connect(scene));
    const go = (src) => { sources.push(src); src.start(0); return src; };
    // f: its frequency now and then follows the pitch of the slow motion
    const osc = (type, f, gain, to) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = gain; o.connect(g).connect(to); go(o); tuned.push([o.frequency, f]); return o; };
    const noise = (buf, type, f, q, gain, to) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = gain; s.connect(fl).connect(g).connect(to); go(s); tuned.push([fl.frequency, f]); return fl; };
    const lfo = (hz, depth, param) => osc('sine', hz, depth, param);
    const more = build(out, osc, noise, lfo) ?? {};
    return (toyLoops[name] = { out, sources, tuned, ...more });
  }
  const tune = (l, at, k = 1) => { for (const [p, f] of l.tuned) p.setTargetAtTime(f * k * pitch(at), at, 0.06); };
  const ramp = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const LOOPS = {
    // UFO: two close tones that beat and wobble
    ufo(t, near, at) {
      const l = loopOf('ufo', (out, osc, noise, lfo) => {
        const a = osc('sine', 118, 0.75, out), b = osc('triangle', 177, 0.3, out), c = osc('sine', 354, 0.12, out);
        lfo(5.3, 11, a.frequency); lfo(4.1, 14, b.frequency); lfo(6.7, 18, c.frequency);
      });
      tune(l, at);
      said(l.out, 0.16 * near * ramp(0, 1.1, t) * (1 - ramp(5.6, 5.9, t)), at, 0.05);
      // the beam: a tone that climbs, with a flutter
      if (t < 1.5 || t > 4.7) return;
      const k = (t - 1.5) / 3.2, m = loopOf('beam', (out, osc, noise, lfo) => {
        const trem = ctx.createGain(); trem.gain.value = 0.65; trem.connect(out);
        osc('sine', 260, 0.8, trem); osc('sine', 391, 0.35, trem); lfo(12, 0.35, trem.gain);
      });
      tune(m, at, 1 + 1.9 * k);
      said(m.out, 0.11 * near * ramp(0, 0.12, k), at, 0.04);
    },
    // tornado: wind that howls up and down, over a low rumble
    tornado(t, near, at) {
      const l = loopOf('tornado', (out, osc, noise, lfo) => {
        const low = noise(pink, 'bandpass', 340, 2.2, 1.5, out), high = noise(white, 'bandpass', 640, 11, 0.55, out);
        noise(brown, 'lowpass', 150, 0.7, 1.1, out);
        lfo(0.55, 130, low.frequency); lfo(0.83, 190, high.frequency); lfo(2.3, 40, high.frequency);
      });
      tune(l, at, 0.9 + 0.25 * ramp(0.5, 3, t) - 0.2 * ramp(5.3, 7, t));
      said(l.out, 0.42 * near * ramp(0, 1.4, t) * (0.6 + 0.4 * ramp(1.3, 1.8, t) * (1 - ramp(5.1, 5.6, t))) * (1 - ramp(5.6, 7.1, t)), at, 0.08);
    },
    // foot: a slide whistle that goes down as long as it falls
    foot(t, near, at, { hang = 1.15, land = 2.4 }) {
      if (t < hang || t >= land) return;
      const k = (t - hang) / Math.max(0.1, land - hang), l = loopOf('foot', (out, osc, noise, lfo) => {
        const a = osc('sine', 1150, 0.8, out), b = osc('triangle', 2300, 0.07, out);
        lfo(7, 22, a.frequency); lfo(7, 44, b.frequency);
        noise(white, 'bandpass', 1150, 14, 0.5, out);
      });
      tune(l, at, 1 - 0.72 * k ** 1.3);
      said(l.out, 0.2 * near * ramp(0, 0.05, k), at, 0.025);
    },
  };
  /** one voice through a few filters: moo, clang and the like need their own envelopes */
  function voice({ type = 'sine', points, gains, at, to }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(points[0][1], at);
    for (const [t, f] of points.slice(1)) o.frequency.linearRampToValueAtTime(f, at + t);
    g.gain.setValueAtTime(0, at);
    for (const [t, v] of gains) g.gain.linearRampToValueAtTime(v, at + t);
    o.connect(g).connect(to);
    o.start(at); o.stop(at + gains.at(-1)[0] + 0.05);
    return o;
  }
  /** a deep purr: a low sawtooth, on and off at 25 Hz, through a lowpass */
  function purr(t, r, near, seconds = 1) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), depth = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 52 * r; f.type = 'lowpass'; f.frequency.value = 220;
    lfo.frequency.value = 25 * r; depth.gain.value = 0.5 * near; g.gain.value = 0.5 * near;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5 * near, t + 0.08 / r); g.gain.setValueAtTime(0.5 * near, t + seconds / r - 0.08 / r); g.gain.linearRampToValueAtTime(0, t + seconds / r);
    lfo.connect(depth).connect(g.gain); o.connect(f).connect(g).connect(scene);
    o.start(t); lfo.start(t); o.stop(t + seconds / r + 0.05); lfo.stop(t + seconds / r + 0.05);
  }
  const CUES = {
    cat: {
      come(t, r, near) { purr(t, r, near, 1); },
      leave(t, r, near) { purr(t, r, near, 0.4); },
      pat(t, r, near) {
        pitchTone({ freq: 72 * r, to: 32, gain: 0.55 * near, at: t, attack: 0.008, decay: 0.18 / r, lp: 300 });
        noiseBurst({ buf: brown, type: 'lowpass', freq: 220 * r, to: 60, gain: 0.4 * near, at: t, attack: 0.008, decay: 0.15 / r });
      },
      swipe(t, r, near) {
        // the whoosh of the wrecking ball, then a proud "mrow"
        noiseBurst({ buf: pink, type: 'bandpass', freq: 170 * r, to: 950 * r, q: 1.6, gain: 1.0 * near, at: t, attack: 0.35 / r, decay: 0.12 / r });
        noiseBurst({ buf: pink, type: 'bandpass', freq: 950 * r, to: 190 * r, q: 1.6, gain: 1.0 * near, at: t + 0.35 / r, attack: 0.03, decay: 0.45 / r });
        const mix = ctx.createGain(), mouth = ctx.createBiquadFilter(), shut = ctx.createBiquadFilter(), d = (s) => s / r;
        mouth.type = 'bandpass'; mouth.Q.value = 5; shut.type = 'lowpass';
        mouth.frequency.setValueAtTime(500 * r, t + d(0.45)); mouth.frequency.linearRampToValueAtTime(900 * r, t + d(0.65)); mouth.frequency.linearRampToValueAtTime(600 * r, t + d(1.1));
        shut.frequency.setValueAtTime(240, t + d(0.45)); shut.frequency.setValueAtTime(240, t + d(0.55)); shut.frequency.linearRampToValueAtTime(2400, t + d(0.65)); shut.frequency.linearRampToValueAtTime(500, t + d(1.1));
        mix.gain.value = 0.7 * near; shut.connect(mouth).connect(mix); mix.connect(scene);
        const points = [[0, 420 * r], [d(0.2), 620 * r], [d(0.55), 420 * r], [d(0.85), 380 * r]], gains = [[d(0.1), 0.5], [d(0.55), 1], [d(0.85), 0.7], [d(1.1), 0]];
        for (const k of [1, 1.007]) voice({ type: 'sawtooth', points: points.map(([s, f]) => [s, f * k]), gains, at: t + d(0.45), to: shut });
      },
    },
    duck: {
      come(t, r, near) { // a falling whistle, soft
        pitchTone({ freq: 1400 * r, to: 500 * r, gain: 0.25 * near, at: t, attack: 0.1 / r, decay: 0.9 / r });
      },
      squeak(t, r, near) { // 'eee' up, 'ooo' down, through a bandpass, plus a soft thud
        const mix = ctx.createGain(), bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.value = 1100 * r; mix.gain.value = 0.9 * near;
        bp.connect(mix).connect(scene);
        voice({ type: 'triangle', points: [[0, 700 * r], [0.09 / r, 1500 * r]], gains: [[0.01 / r, 0.9 * near], [0.09 / r, 0.9 * near], [0.1 / r, 0]], at: t, to: bp });
        voice({ type: 'square', points: [[0, 1300 * r], [0.16 / r, 600 * r]], gains: [[0.01 / r, 0.6 * near], [0.16 / r, 0.6 * near], [0.17 / r, 0]], at: t + 0.09 / r, to: bp });
        pitchTone({ freq: 72 * r, to: 30, gain: 0.4 * near, at: t, attack: 0.008, decay: 0.15 / r, lp: 300 });
      },
    },
    wrecker: {
      // the crane creaks as the ball turns, then the ball goes by: forth, and fainter back
      swing(t, r, near) {
        for (let i = 0, s = t; i < 14; i++, s += rand(0.06, 0.025) / r) noiseBurst({ buf: white, type: 'bandpass', freq: rand(760, 520) * r, q: 14, gain: 0.55 * near * (0.5 + 0.5 * Math.sin((i / 14) * Math.PI)), at: s, attack: 0.002, decay: 0.035 / r });
        pitchTone({ type: 'sawtooth', freq: 92 * r, to: 128 * r, gain: 0.1 * near, at: t, attack: 0.3 / r, decay: 0.35 / r, lp: 700 });
        for (const [s, g] of [[0.12, 1], [1.45, 0.55]]) {
          noiseBurst({ buf: pink, type: 'bandpass', freq: 170 * r, to: 950 * r, q: 1.6, gain: 1.1 * g * near, at: t + s / r, attack: 0.5 / r, decay: 0.12 / r });
          noiseBurst({ buf: pink, type: 'bandpass', freq: 950 * r, to: 190 * r, q: 1.6, gain: 1.1 * g * near, at: t + (s + 0.5) / r, attack: 0.03, decay: 0.45 / r });
        }
      },
      // iron on stone: a deep bell that is out of tune
      hit(t, r, near) {
        [[1, 0.6, 2.2], [1.47, 0.4, 1.6], [2.09, 0.32, 1.2], [2.56, 0.22, 0.8], [3.93, 0.12, 0.45]].forEach(([m, g, d]) => pitchTone({ freq: 98 * m * r, to: 96 * m * r, gain: g * 0.7 * near, at: t, attack: 0.003, decay: d / r }));
        noiseBurst({ buf: pink, type: 'bandpass', freq: 1100 * r, to: 300, q: 1.2, gain: 0.6 * near, at: t, attack: 0.001, decay: 0.09 / r });
      },
    },
    ufo: {
      // pop: there goes the load
      drop(t, r, near) {
        pitchTone({ freq: 190 * r, to: 900 * r, gain: 0.6 * near, at: t, attack: 0.004, decay: 0.09 / r });
        noiseBurst({ buf: white, type: 'bandpass', freq: 1400 * r, q: 1.5, gain: 0.5 * near, at: t, attack: 0.001, decay: 0.02 });
        pitchTone({ freq: 620 * r, to: 410 * r, gain: 0.16 * near, at: t + 0.16 / r, attack: 0.008, decay: 0.12 / r });
      },
      // zip: away
      leave(t, r, near) {
        pitchTone({ type: 'sawtooth', freq: 160 * r, to: 1900 * r, gain: 0.2 * near, at: t, attack: 0.3 / r, decay: 0.12 / r, lp: 2600 });
        noiseBurst({ buf: white, type: 'bandpass', freq: 500 * r, to: 3200 * r, q: 2.5, gain: 0.35 * near, at: t, attack: 0.25 / r, decay: 0.2 / r });
      },
    },
    tornado: {
      // the cow: "mm-OOOOO-uh". A low buzz through a mouth that is shut, opens and shuts again
      moo(t, r, near) {
        const mix = ctx.createGain(), mouth = ctx.createBiquadFilter(), nose = ctx.createBiquadFilter(), shut = ctx.createBiquadFilter(), low = ctx.createGain();
        const d = (s) => s / r;
        mouth.type = nose.type = 'bandpass'; mouth.Q.value = 5; nose.Q.value = 7; shut.type = 'lowpass';
        mouth.frequency.setValueAtTime(260 * r, t); mouth.frequency.linearRampToValueAtTime(520 * r, t + d(0.45)); mouth.frequency.linearRampToValueAtTime(330 * r, t + d(1.35));
        nose.frequency.setValueAtTime(700 * r, t); nose.frequency.linearRampToValueAtTime(950 * r, t + d(0.45)); nose.frequency.linearRampToValueAtTime(680 * r, t + d(1.35));
        shut.frequency.setValueAtTime(240, t); shut.frequency.setValueAtTime(240, t + d(0.22)); shut.frequency.linearRampToValueAtTime(2400, t + d(0.45)); shut.frequency.linearRampToValueAtTime(500, t + d(1.35));
        mix.gain.value = 0.75 * near; low.gain.value = 0.3;
        shut.connect(mouth).connect(mix); shut.connect(nose).connect(mix); shut.connect(low).connect(mix); mix.connect(scene);
        const points = [[0, 108 * r], [d(0.45), 152 * r], [d(1.0), 140 * r], [d(1.45), 98 * r]], gains = [[d(0.12), 0.5], [d(0.45), 1], [d(1.05), 0.9], [d(1.45), 0]];
        for (const k of [1, 1.007]) { const o = voice({ type: 'sawtooth', points: points.map(([s, f]) => [s, f * k]), gains, at: t, to: shut }), v = ctx.createOscillator(), dv = ctx.createGain(); v.frequency.value = 5.5 * r; dv.gain.value = 3.5; v.connect(dv).connect(o.frequency); v.start(t); v.stop(t + d(1.55)); }
      },
    },
    foot: {
      // one huge dull stomp: only low things
      land(t, r, near) {
        pitchTone({ freq: 58 * r, to: 19, gain: 0.98 * near, at: t, attack: 0.008, decay: 1.5 / r });
        pitchTone({ type: 'triangle', freq: 105 * r, to: 34, gain: 0.42 * near, at: t, attack: 0.004, decay: 0.4 / r, lp: 200 });
        noiseBurst({ buf: brown, type: 'lowpass', freq: 240 * r, to: 40, gain: 0.85 * near, at: t, attack: 0.01, decay: 1.8 / r });
        noiseBurst({ buf: pink, type: 'lowpass', freq: 650 * r, to: 120, gain: 0.6 * near, at: t, attack: 0.002, decay: 0.16 / r });
      },
      // it twists: a small squeak each way
      twist(t, r, near, seconds = 1.05) {
        for (let i = 0; i < 3; i++) {
          const s = t + (seconds / 3) * i / r, len = (seconds / 3) * 0.7 / r, f = (i % 2 ? 640 : 820) * r;
          voice({ type: 'triangle', points: [[0, f], [len * 0.6, f * 1.5], [len, f * 1.25]], gains: [[0.02, 0.2 * near], [len * 0.7, 0.14 * near], [len, 0]], at: s, to: scene });
        }
      },
    },
  };

  const api = {
    output: limiter,

    /** the meteor on its way, k 0 (just seen) to 1 (there): a falling whistle that grows */
    whistle({ k = 0, at = ctx.currentTime } = {}) {
      const w = fallingThing();
      for (const [f, r] of w.tones) f.setTargetAtTime((1900 - 1420 * k) * r, at, 0.05);
      said(w.out, 0.035 + 0.2 * k * k, at, 0.05);
    },
    /** the bowling ball, amount 0 to 1: a rumble that grows as it comes */
    roll({ amount = 0, at = ctx.currentTime } = {}) {
      const r = rollingThing();
      r.low.setTargetAtTime(70 + 260 * amount, at, 0.08); r.turn.setTargetAtTime(5 + 5 * amount, at, 0.1);
      said(r.out, 0.85 * amount, at, 0.08);
    },
    /** a big toy, said again in every picture; t: seconds since it started. over: it is gone, its loops end */
    toy({ kind, t, dist = 40, over = false, hang, land, at = ctx.currentTime } = {}) {
      if (over) { for (const name of kind === 'ufo' ? ['ufo', 'beam'] : [kind]) { for (const s of toyLoops[name]?.sources ?? []) s.stop(at + 0.5); delete toyLoops[name]; } return; }
      LOOPS[kind]?.(t, Math.max(0.6, Math.min(1, 70 / Math.max(14, dist))), at, { hang, land });
    },
    /** one thing a big toy does: swing, hit, drop, leave, moo, land, twist */
    toyCue({ toy, what, dist = 40, seconds, at = ctx.currentTime } = {}) {
      const cue = CUES[toy]?.[what];
      if (!cue) return;
      const heavy = what === 'hit' || what === 'land';
      inToys(() => cue(at + (heavy ? Math.max(0, dist) / SPEED_OF_SOUND : 0), pitch(at), Math.max(0.6, Math.min(1, 70 / Math.max(14, dist))), seconds));
    },
    /** the player skips, goes back or leaves: the toys are silent at once, and nothing of theirs runs on */
    toysOff({ at = ctx.currentTime } = {}) {
      if (!toyBus) return;
      toyBus.gain.setValueAtTime(1, at); toyBus.gain.setTargetAtTime(0, at, 0.015);
      for (const l of Object.values(toyLoops)) for (const s of l.sources) s.stop(at + 0.12);
      toyBus = null; toyLoops = {};
    },
    /** the ball strikes: a heavy knock, then wooden pins that fly and fall */
    pins({ dist = 40, at = ctx.currentTime } = {}) {
      const t = at + Math.max(0, dist) / SPEED_OF_SOUND, near = Math.min(1, 48 / Math.max(14, dist));
      pitchTone({ freq: 90, to: 30, gain: 0.8 * near, at: t, attack: 0.003, decay: 0.45 });
      for (let i = 0; i < 16; i++) {
        const s = t + (i < 7 ? i * 0.022 : 0.16 + dice(0.75)), f = dice(1150, 520), g = (i < 7 ? 0.5 : 0.28) * near, pan = dice(0.7, -0.7);
        pitchTone({ type: 'triangle', freq: f, to: f * 0.9, gain: g, at: s, attack: 0.001, decay: dice(0.11, 0.05), pan });
        pitchTone({ freq: f * 2.71, to: null, gain: g * 0.35, at: s, attack: 0.001, decay: 0.045, pan });
        noiseBurst({ buf: white, type: 'bandpass', freq: f * 3.4, q: 2, gain: g * 0.8, at: s, attack: 0.001, decay: 0.018, pan, from: dice(1.4) });
      }
    },
    /** the golf ball drops into the hole: a hollow plop, as from a very large cup */
    plop({ dist = 40, pan = 0, at = ctx.currentTime } = {}) {
      const t = at + Math.max(0, dist) / SPEED_OF_SOUND, near = Math.min(1, 60 / Math.max(14, dist));
      pitchTone({ freq: 130, to: 42, gain: 0.9 * near, at: t, attack: 0.004, decay: 0.5, pan });
      pitchTone({ freq: 210, to: 520, gain: 0.5 * near, at: t + 0.06, attack: 0.008, decay: 0.16, pan });
      for (let i = 0; i < 3; i++) pitchTone({ type: 'triangle', freq: 150 - i * 22, to: 60, gain: 0.34 * near * 0.6 ** i, at: t + 0.42 + i * 0.26, attack: 0.003, decay: 0.2, pan });
    },
    /** the meteor lands: under its fire a very deep hit, and the ground that goes on */
    meteorHit({ dist = 40, at = ctx.currentTime } = {}) {
      const t = at + Math.max(0, dist) / SPEED_OF_SOUND, near = Math.min(1.1, 60 / Math.max(14, dist));
      pitchTone({ freq: 52, to: 18, gain: 1.3 * near, at: t, attack: 0.006, decay: 2.3 });
      pitchTone({ type: 'triangle', freq: 130, to: 30, gain: 0.45 * near, at: t, attack: 0.003, decay: 0.6, lp: 240 });
      noiseBurst({ buf: brown, type: 'lowpass', freq: 420, to: 34, gain: 1.0 * near, at: t + 0.02, attack: 0.03, decay: 3, from: dice(1.4) });
      for (let i = 0; i < 12; i++) noiseBurst({ buf: pink, type: 'bandpass', freq: dice(900, 240), q: 2, gain: 0.3 * near * (1 - i / 14), at: t + 0.25 + i * 0.13 + dice(0.08), attack: 0.002, decay: 0.09, pan: dice(0.8, -0.8), from: dice(1.4) });
    },
    /** moon gravity: a little muffled, and everything hangs in the air a moment longer */
    moon(on, at = ctx.currentTime) {
      if (!on && !moonlight) return;
      if (!moonlight) {
        const send = ctx.createGain(), wait = ctx.createDelay(1), dull = ctx.createBiquadFilter(), again = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
        send.gain.value = 0; wait.delayTime.value = 0.27; dull.type = 'lowpass'; dull.frequency.value = 900; again.gain.value = 0.38; lfo.frequency.value = 0.35; depth.gain.value = 0;
        master.connect(send).connect(wait).connect(dull).connect(air); dull.connect(again).connect(wait); lfo.connect(depth).connect(air.frequency); lfo.start(0);
        moonlight = { send, depth };
      }
      air.frequency.setValueAtTime(on ? 1900 : rate / 2, at);
      moonlight.depth.gain.setValueAtTime(on ? 450 : 0, at); moonlight.send.gain.setValueAtTime(on ? 0.34 : 0, at);
    },

    /** Said again in every picture of a film; when nobody says it any more, it dies away. wind: of a roof, 0 to 1; rush: of the flight; roll: how near the dust is; talk: people far off; loud: the fall itself; silent: 1 nothing at all is heard */
    film({ wind = 0, rush = 0, roll = 0, talk: people = 0, silent = 0, loud = 1 }, at = ctx.currentTime) {
      const b = bed(), to = (p, v, s) => { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, s); if (v) p.setTargetAtTime(0, at + 0.3, 0.15); };
      to(b.wind.gain, wind * 0.26, silent ? 0.02 : 0.25); to(b.rush.gain, rush * 0.2, silent ? 0.02 : 0.1); to(b.roll.gain, roll * 0.62, silent ? 0.03 : 0.12); if (people) talk(at); to(b.talk.gain, people * 0.09, silent ? 0.02 : 0.3);
      b.air.frequency.setTargetAtTime(420 + 900 * rush, at, 0.1); b.near.frequency.setTargetAtTime(60 + 210 * roll, at, 0.12);
      world.gain.cancelScheduledValues(at); world.gain.setTargetAtTime(silent ? 0 : loud, at, silent ? 0.02 : 0.12); world.gain.setTargetAtTime(1, at + 0.3, 0.1);
      for (const [f, v] of [[clear, 7], [boom, -4]]) { f.gain.cancelScheduledValues(at); f.gain.setTargetAtTime(v, at, 0.02); f.gain.setTargetAtTime(0, at + 0.3, 0.1); }
    },
    /** a cut: what was on its way to the last place fades within `seconds`. room: 1 inside, near and dry, without the echo of the streets */
    cut({ seconds = 0.3, room = 0 } = {}, at = ctx.currentTime) {
      api.toysOff({ at });
      const old = scene; old.gain.setValueAtTime(1, at); old.gain.setTargetAtTime(0, at, seconds / 3);
      scene = ctx.createGain(); scene.connect(master); dry = !!room;
      recentBlasts.length = recentHits.length = 0; lastGroan = lastCrack = lastRoar = lastBlast = lastMega = -9; Object.assign(glass, { last: -99, crash: -9, panes: 0, crashes: 0, landed: 0, when: -9 });
    },

    /** how loud the town is, 0 to 1, and how long it takes to get there */
    town(level, seconds = 1, at = ctx.currentTime) { hum(); if (!level) glass.last = -99; town.gain.cancelScheduledValues(at); town.gain.setTargetAtTime(level, at, seconds / 3); },
    /** some birds within the next seconds */
    birds({ at = ctx.currentTime, seconds = 4 } = {}) {
      for (let n = 1 + Math.floor(rand(3)); n > 0; n--) {
        const t = at + rand(seconds), f = rand(5200, 3000), calls = 2 + Math.floor(rand(4)), len = rand(0.09, 0.05), far = rand(0.03, 0.01), up = rand() > 0.5 ? 1.22 : 0.8, pan = rand(0.8, -0.8);
        for (let i = 0; i < calls; i++) {
          const o = ctx.createOscillator(), g = ctx.createGain(), s = t + i * (len + rand(0.07, 0.04));
          o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * up, s + len);
          g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(far, s + len * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
          o.connect(g);
          if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(town); } else g.connect(town);
          o.start(s); o.stop(s + len + 0.02);
        }
      }
    },
    /** slow motion: only a low rumble, 0 to 1. Said again in every picture; when nobody says it any more (film over, job left), it goes by itself */
    slow(k, at = ctx.currentTime) { if (k) { drag = 1 - 0.4 * Math.min(1, k); dragUntil = at + 0.25; } else dragUntil = 0; hum(); deep.gain.cancelScheduledValues(at); deep.gain.setTargetAtTime(k * 0.8, at, 0.09); if (k) deep.gain.setTargetAtTime(0, at + 0.25, 0.09); },
    /** 1: nearly silent, for the moment before one house hits the next; the hit itself is loud at once. Goes by itself like slow */
    hush(k, at = ctx.currentTime) { breath.gain.cancelScheduledValues(at); breath.gain.setTargetAtTime(1 - 0.88 * k, at, k ? 0.07 : 0.006); if (k) breath.gain.setTargetAtTime(1, at + 0.25, 0.07); },
    /** the last small pieces run down the pile */
    trickle({ dist = 40, amount = 1, seconds = 3.5, at = ctx.currentTime } = {}) {
      const t0 = at + Math.max(0, dist) / SPEED_OF_SOUND, near = Math.min(1, 40 / Math.max(14, dist));
      for (let i = 0, n = Math.round(26 * amount); i < n; i++) {
        const t = t0 + seconds * rand() ** 1.7, big = rand() ** 3, f = 2600 - big * 1900 + rand(500), gain = (0.12 + big * 0.3) * near, pan = rand(0.6, -0.6);
        noiseBurst({ buf: white, type: 'bandpass', freq: f, to: f * 0.7, q: 3.5, gain, at: t, attack: 0.001, decay: 0.02 + big * 0.05, pan });
        if (big > 0.3) pitchTone({ type: 'triangle', freq: 190 + rand(120), to: 80, gain: gain * 0.6, at: t, attack: 0.001, decay: 0.05, pan });
      }
    },

    /**
     * One demolition charge blast:
     * - Speed-of-sound delay (dist / 340 s) + distance air absorption
     * - Sharp supersonic crack + chest-punch boom
     * - Automatic drum-roll tightening when multiple charges fire in rapid sequence
     * - Discrete early slapback echoes off the surrounding houses
     */
    blast({ dist = 35, power = 1, pan = 0, streetWidth = 34, isSky = false, mega = false, at = ctx.currentTime } = {}) {
      const delay = Math.max(0, dist / SPEED_OF_SOUND);
      const t = at + delay;

      // Track recent arrivals within 0.55 s for drum-roll clarity
      while (recentBlasts.length && recentBlasts[0] < t - 0.55) recentBlasts.shift();
      const crowd = recentBlasts.length;
      recentBlasts.push(t);

      weight.gain.cancelScheduledValues(t);
      weight.gain.setTargetAtTime(1.08, t, 0.001);
      lastBlast = Math.max(lastBlast, t);

      // Distance attenuation + air absorption (far skyscraper blasts sound deeper & more cavernous)
      const refDist = isSky ? 62 : 34;
      const distGain = Math.min(1.18, Math.pow(refDist / Math.max(12, dist), 0.58));
      const airCut = Math.max(1500, 9600 * Math.exp(-dist / 170));

      // Drum-roll articulation: rapid blasts shorten their low tail and duck slightly while keeping the crack crisp
      const rollGain = 1 / Math.pow(1 + crowd * 0.24, 0.52);
      const tailTight = Math.max(0.34, 1 / (1 + crowd * 0.22));
      const level = Math.min(1.25, (0.14 + 0.76 * power) * distGain * rollGain);
      const pitchVar = rand(1.13, 0.89);

      // 1. The front itself: one hard dry step of pressure, over within some ten milliseconds
      noiseBurst({ buf: white, type: 'highpass', freq: Math.min(airCut * 0.8, 2300 * pitchVar), gain: 1.05 * level, at: t, attack: 0.0004, decay: 0.009, pan });
      noiseBurst({ buf: white, type: 'bandpass', freq: Math.min(airCut, 1900 * pitchVar), to: 520 * pitchVar, q: 0.6, gain: 1.0 * level, at: t, attack: 0.0006, decay: 0.026 + 0.012 * power, pan });

      // 2. The low push follows the crack and is felt more than heard; short in a quick row, so that every charge stays apart
      pitchTone({ type: 'sine', freq: (74 + 10 * power) * pitchVar, to: 25, gain: 1.35 * level, at: t + 0.012, attack: 0.006, decay: (0.34 + 0.32 * power) * tailTight, pan: pan * 0.35 });
      pitchTone({ type: 'triangle', freq: 170 * pitchVar, to: 48, gain: 0.26 * level, at: t + 0.004, attack: 0.002, decay: 0.08 * tailTight, pan: pan * 0.5, lp: 380 });

      // a mega bomb goes further down and lasts longer; a row of them shares one such tail
      if (mega && t - lastMega > 0.3) {
        lastMega = t;
        pitchTone({ freq: 47, to: 17, gain: 1.1 * level, at: t + 0.02, attack: 0.008, decay: 3 });
        pitchTone({ freq: 63, to: 24, gain: 0.7 * level, at: t + 0.11, attack: 0.01, decay: 0.8 });
        noiseBurst({ buf: brown, type: 'lowpass', freq: 260, to: 32, gain: 0.85 * level, at: t + 0.04, attack: 0.04, decay: 3.6, from: dice(1.4) });
      }

      // 3. The body of the bang, dull, and what rolls on behind it
      noiseBurst({ buf: pink, type: 'lowpass', freq: Math.min(airCut * 0.5, 1500 * pitchVar), to: 120, gain: 0.5 * level, at: t + 0.006, attack: 0.003, decay: (0.17 + 0.14 * power) * tailTight, pan });
      if (crowd < 8) noiseBurst({ buf: brown, type: 'lowpass', freq: 300, to: 55, gain: 0.66 * level / (1 + crowd * 0.3), at: t + 0.03, attack: 0.02, decay: (0.8 + 0.6 * power) * tailTight, pan: pan * 0.3 });

      // the panes of the houses near the ear rattle in their frames when the wave is there
      if (dist < 100 && crowd < 4) for (let i = 0; i < 9; i++) noiseBurst({ buf: white, type: 'bandpass', freq: rand(5200, 2600), to: 2400, q: 5, gain: 0.10 * level * (1 - i / 10), at: t + 0.03 + i * 0.027 + rand(0.012), attack: 0.001, decay: 0.014, pan: rand(0.8, -0.8) });

      // 4. Echo from the surrounding houses (canyon slapback reflections off opposite facades)
      // Throttle echo density during 30-charge salvos so street echoes stay spacious rather than muddy
      if (dry) for (const [d, g] of [[0.011, 0.5], [0.019, 0.34], [0.031, 0.2]]) noiseBurst({ buf: white, type: 'bandpass', freq: 1500 * pitchVar, to: 600, q: 0.8, gain: g * level, at: t + d, attack: 0.001, decay: 0.03, pan: d === 0.019 ? -0.5 : 0.5 });
      else if (crowd < 6 || crowd % 2 === 0) {
        const echoScale = Math.max(0.7, Math.min(2.2, streetWidth / 28));
        const taps = crowd > 4 ? [0.125, 0.26] : [0.105, 0.19, 0.255, 0.39, 0.66, 1.04];
        const cuts = [2200, 1350, 820, 520, 400, 300];
        const gains = [0.38, 0.3, 0.24, 0.19, 0.15, 0.10];
        for (let i = 0; i < taps.length; i++) {
          const et = t + taps[i] * echoScale + rand(0.012, -0.006);
          const epan = (i % 2 === 0 ? -1 : 1) * (0.45 + 0.25 * (1 - i / taps.length)) + pan * 0.25;
          noiseBurst({
            buf: pink, type: 'bandpass',
            freq: Math.min(airCut, cuts[i] * pitchVar), to: cuts[i] * 0.45, q: 0.9,
            gain: gains[i] * level * (0.85 + 0.25 * power),
            at: et, attack: 0.008, decay: 0.14 + i * 0.08, pan: epan,
          });
        }
      }

      // 5. Accompanying glass rain burst from blown windows (160..900 ms after arrival)
      if (power >= 0.55) {
        api.glassRain({ dist, amount: 0.45 + 0.55 * power, pan, at: at + 0.12 });
      }
      return { arriveAt: t, level };
    },

    /**
     * Glass breaks: one call is one pane, or the windows of one blast. Glass falls for as long as a building does, but one hears it only
     * twice: a crash when the windows go (at most three, each softer), and once more when the building lands (see impact). In between nothing.
     */
    glassRain({ dist = 35, amount = 0.8, pan = 0, at = ctx.currentTime } = {}) {
      const g = glass, t = at + Math.max(0, dist) / SPEED_OF_SOUND;
      if (at - g.last > 4) Object.assign(g, { panes: 0, crashes: 0, landed: 0 });
      g.last = at; g.dist = dist; g.panes++;
      if (g.landed || g.crashes > 2 || at - g.crash < 0.4) return;
      // the first pane is one pane; when more follow at once, it is a whole front of windows
      if (g.panes === 1) { shards({ t, dist, size: 0.3 * Math.min(2, amount), pan }); return; }
      if (g.panes < 4) return;
      g.crash = at;
      shards({ t, dist, size: 1 / (1 + 0.5 * g.crashes++), pan });
    },

    /** Deep structural steel/concrete groaning as supports lean and yield */
    groan({ dist = 35, strength = 0.8, pan = 0, at = ctx.currentTime } = {}) {
      const t = at + Math.max(0, dist / SPEED_OF_SOUND);
      if (Math.abs(at - lastGroan) < 0.28) return;
      lastGroan = at;
      const distGain = Math.min(1.0, 44 / Math.max(16, dist));
      const f = rand(105, 58);
      const lvl = (0.14 + 0.16 * strength) * distGain;
      pitchTone({ type: 'sawtooth', freq: f, to: f * rand(0.76, 0.58), gain: lvl, at: t, attack: 0.09, decay: 0.55 + rand(0.3), pan, lp: 340 });
      pitchTone({ type: 'sawtooth', freq: f * 1.49, to: f * 1.12, gain: lvl * 0.55, at: t + 0.04, attack: 0.12, decay: 0.45, pan, lp: 520 });
      noiseBurst({ buf: pink, type: 'bandpass', freq: rand(680, 320), to: 180, q: 5.5, gain: lvl * 0.9, at: t + 0.03, attack: 0.06, decay: 0.42, pan });
    },

    /** Concrete & masonry tearing / cracking snaps */
    crack({ dist = 35, strength = 0.7, pan = 0, at = ctx.currentTime } = {}) {
      const t = at + Math.max(0, dist / SPEED_OF_SOUND);
      if (Math.abs(at - lastCrack) < 0.075) return;
      lastCrack = at;
      const distGain = Math.min(1.0, 42 / Math.max(14, dist));
      const lvl = (0.22 + 0.32 * strength) * distGain;
      for (let i = 0; i < 3; i++) {
        const dt = i * rand(0.045, 0.016);
        noiseBurst({ buf: white, type: 'bandpass', freq: rand(2400, 820), q: rand(6, 2.2), gain: lvl, at: t + dt, attack: 0.001, decay: rand(0.055, 0.022), pan });
        pitchTone({ type: 'triangle', freq: rand(310, 160), to: 65, gain: lvl * 0.36, at: t + dt, attack: 0.002, decay: 0.065, pan });
      }
    },

    /** Rising cascading roar as the structure lets go and falls */
    fallRoar({ dist = 40, strength = 1, isTower = false, at = ctx.currentTime } = {}) {
      const t = at + Math.max(0, dist / SPEED_OF_SOUND);
      if (Math.abs(at - lastRoar) < 0.85) return;
      lastRoar = at;
      const distGain = Math.min(1.0, (isTower ? 68 : 42) / Math.max(18, dist));
      const dur = isTower ? 2.6 : 1.7;
      const lvl = (0.42 + 0.28 * strength) * distGain;
      noiseBurst({ buf: brown, type: 'lowpass', freq: 520, to: 110, gain: lvl * 0.95, at: t, attack: 0.28, decay: dur, pan: 0 });
      noiseBurst({ buf: pink, type: 'bandpass', freq: 680, to: 210, q: 0.7, gain: lvl * 0.58, at: t + 0.08, attack: 0.35, decay: dur * 0.9, pan: rand(0.25, -0.25) });
      pitchTone({ type: 'sine', freq: 62, to: 26, gain: lvl * 0.65, at: t, attack: 0.14, decay: dur * 0.75 });
    },

    /** Heavy mass landing in the belly: visceral sub-bass thump + seismic ground roll */
    impact({ dist = 40, strength = 1, isTower = false, floor = false, pan = 0, at = ctx.currentTime } = {}) {
      const t = at + Math.max(0, dist / SPEED_OF_SOUND);
      const refDist = isTower ? 70 : 40;
      const distGain = Math.min(1.15, Math.pow(refDist / Math.max(14, dist), 0.52));
      const s = Math.max(0.25, Math.min(1.4, strength));
      // two landings within 60 ms are one sound, but a light one never swallows a heavy one
      if (recentHits.some(([at, was]) => Math.abs(t - at) < 0.06 && s < 1.3 * was)) return;
      while (recentHits.length && recentHits[0][0] < t - 0.5) recentHits.shift();
      const crowd = recentHits.length;
      recentHits.push([t, s]);
      // the building lands: what is left of the glass breaks with it, thins out and is over. Once more only for a much heavier landing (first the foot, then the tower)
      const mass = recentHits.reduce((sum, h) => sum + h[1], 0);
      if (crowd > 3 && s > 0.5 && glass.panes > 3 && at - glass.last < 9 && mass > 1.7 * glass.landed && t - glass.when > 1.5) { glass.landed = mass; glass.when = t; shards({ t: t + 0.03, dist: glass.dist, size: 1.3, pan, seconds: 1.5 }); }
      // many landings in a row stay many: each a little softer and shorter, so that they do not grow over the blasts
      const lvl = ((0.45 + 0.55 * s) * distGain) / Math.pow(1 + crowd * 0.08, 0.5), tight = Math.max(0.6, 1 / (1 + crowd * 0.1));

      const free = Math.max(t, lastBlast + 0.35); // the blast keeps its room
      weight.gain.cancelScheduledValues(free);
      weight.gain.setTargetAtTime(1 - 0.28 * Math.min(1, s), free, 0.006);
      weight.gain.setTargetAtTime(1, free + 0.25, 0.3);

      // Deep belly sub-bass punch (58 Hz -> 21 Hz)
      pitchTone({ type: 'sine', freq: 58 + s * 14, to: 21, gain: 0.92 * lvl, at: t, attack: 0.004, decay: (isTower ? 0.95 : 0.62) * tight, pan: pan * 0.25 });
      pitchTone({ type: 'triangle', freq: 112, to: 32, gain: 0.38 * lvl, at: t, attack: 0.003, decay: 0.26, pan: pan * 0.35, lp: 260 });
      // Heavy crushing rubble thud + low seismic tail
      noiseBurst({ buf: brown, type: 'lowpass', freq: 340 + s * 220, to: 52, gain: 0.82 * lvl, at: t, attack: 0.008, decay: (isTower ? 1.85 : 1.15) * tight, pan: pan * 0.3 });
      noiseBurst({ buf: pink, type: 'lowpass', freq: 1200, to: 180, gain: 0.42 * lvl, at: t + 0.01, attack: 0.006, decay: 0.48, pan });
      // a floor lands flat: a hard slap, so that one can count floors that land one after another
      if (floor) {
        noiseBurst({ buf: white, type: 'bandpass', freq: 1250, to: 480, q: 1.1, gain: 1.6 * lvl, at: t, attack: 0.001, decay: 0.07, pan });
        pitchTone({ type: 'triangle', freq: 320, to: 150, gain: 0.8 * lvl, at: t, attack: 0.001, decay: 0.08, pan });
      }
    },

    /** the inside of the theatre comes down: boards and seats knock and crack, plaster crumbles, the lamp breaks */
    hall({ of, n = 1, dist = 40, at = ctx.currentTime } = {}) {
      if (of === 'cloth') return;
      if (of === 'lamp') { api.glassRain({ dist, amount: 3, at }); return; }
      const t = at + Math.max(0, dist) / SPEED_OF_SOUND, soft = of === 'plaster';
      if (Math.abs(t - lastHall[+soft]) < 0.05) return;
      lastHall[+soft] = t;
      const near = Math.min(1, 42 / Math.max(14, dist));
      for (let i = 0; i < Math.min(4, n + 1); i++) {
        const s = t + i * rand(0.04, 0.012), pan = rand(0.6, -0.6);
        if (soft) { noiseBurst({ buf: pink, type: 'bandpass', freq: rand(2100, 1300), to: 700, q: 1.2, gain: 0.45 * near, at: s, attack: 0.004, decay: rand(0.16, 0.07), pan }); continue; }
        const f = rand(760, 380);
        pitchTone({ type: 'triangle', freq: f, to: f * 0.86, gain: 0.5 * near, at: s, attack: 0.001, decay: rand(0.09, 0.05), pan });
        noiseBurst({ buf: white, type: 'bandpass', freq: f * 3.1, q: 3, gain: 0.5 * near, at: s, attack: 0.001, decay: rand(0.03, 0.012), pan });
      }
    },
  };
  return api;
}

/** the sound of the view that is on the screen now: what the film needs (town, slow, trickle) goes this way */
export const stage = { now: null };

/** Live Web Audio wrapper used by createView(); creates AudioContext lazily so it automatically inherits menu/sounds.js tapAudio() volume & mute. */
export function createSound(enabled = true) {
  let ctx = null, engine = null, tap = null, silent = !enabled, mooned = false;

  function start() {
    if (silent) return false;
    if (ctx) {
      if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
      return true;
    }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = createSoundEngine(ctx, ctx.destination);
    if (mooned) engine.moon(true);
    return true;
  }

  let hushed = 0, loud = 0, birds = 0; // the town, and when its birds sing next
  const unlock = () => { start(); }; // made at the first touch, woken when the finger lifts (menu/sounds.js): a context made at the blast would stay silent on an iPhone
  addEventListener('pointerdown', unlock, true);
  addEventListener('keydown', unlock, true);
  const hidden = () => { if (document.hidden) { engine?.toysOff(); ctx?.suspend?.().catch(() => {}); } else unlock(); };
  document.addEventListener('visibilitychange', hidden);

  let held = false;
  const live = stage.now = {
    /** while the time leaps over a piece of the fall nothing is heard */
    hold(on) { held = !!on; },
    film(o) { if (start()) engine.film(o); },
    cut(o) { if (ctx && !silent) engine.cut(o); },
    town(level, seconds) { if ((!level && !ctx) || !start()) return; loud = level; engine.town(level, seconds); clearInterval(birds); if (level) birds = setInterval(() => { if (loud && ctx.state === 'running' && !document.hidden) engine.birds({ seconds: 3 }); }, 3200); },
    slow(k) { if (ctx && !silent) engine.slow(k); },
    hush(k) { if (ctx && !silent && (k || hushed)) engine.hush(hushed = k); },
    trickle(opts) { if (start()) engine.trickle(opts); },
    blast(opts) { if (start()) return engine.blast(opts); },
    glassRain(opts) { if (start()) engine.glassRain(opts); },
    groan(opts) { if (start()) engine.groan(opts); },
    crack(opts) { if (start()) engine.crack(opts); },
    fallRoar(opts) { if (start()) engine.fallRoar(opts); },
    impact(opts) { if (start()) engine.impact(opts); },
    hall(opts) { if (start()) engine.hall(opts); },
    whistle(opts) { if (start()) engine.whistle(opts); },
    roll(opts) { if (start()) engine.roll(opts); },
    pins(opts) { if (start()) engine.pins(opts); },
    plop(opts) { if (start()) engine.plop(opts); },
    meteorHit(opts) { if (start()) engine.meteorHit(opts); },
    toy(opts) { if (!document.hidden && (opts.over ? ctx : start())) engine.toy(opts); }, // a hidden tab gets no new loop
    toyCue(opts) { if (!document.hidden && start()) engine.toyCue(opts); },
    toysOff() { if (ctx && !silent) engine.toysOff(); },
    moon(on) { mooned = !!on; if (ctx && !silent) engine.moon(mooned); },
    // Backwards-compatible shims
    boom(delay, strength = 1) { if (start()) engine.blast({ dist: Math.max(0, delay * SPEED_OF_SOUND), power: strength }); },
    rumble(delay, strength = 1) { if (start()) engine.impact({ dist: Math.max(0, delay * SPEED_OF_SOUND), strength }); },
    track() {
      if (!start()) return null;
      if (!tap) engine.output.connect((tap = ctx.createMediaStreamDestination()));
      ctx.resume().catch(() => {});
      return tap.stream.getAudioTracks()[0];
    },
    warm() { try { start(); } catch { /* autoplay blocked until gesture */ } },
    mute(on) { silent = !!on || !enabled; if (on) { engine?.toysOff(); ctx?.suspend?.().catch(() => {}); } else ctx?.resume?.().catch(() => {}); },
    dispose() { clearInterval(birds); if (stage.now === live) stage.now = null; removeEventListener('pointerdown', unlock, true); removeEventListener('keydown', unlock, true); document.removeEventListener('visibilitychange', hidden); ctx?.close?.(); },
    /** for a recording: every call is written down with the second of the film, nothing is played; see tools/film-record.mjs. null: over */
    tape(list, clock) { taped = list && { list, clock }; },
  };
  let taped = null;
  // the calls of a fall go through here
  for (const name of ['town', 'slow', 'hush', 'film', 'cut', 'trickle', 'blast', 'glassRain', 'groan', 'crack', 'fallRoar', 'impact', 'hall', 'whistle', 'roll', 'pins', 'plop', 'meteorHit', 'moon', 'toy', 'toyCue', 'toysOff']) {
    const play = live[name];
    live[name] = (...a) => { if (held && name !== 'cut' && name !== 'toysOff') return; if (taped) taped.list.push([taped.clock(), name, a]); else return play(...a); };
  }
  return live;
}

/** what was written down (tape), played into a wav file of `seconds`, in base64 */
export async function playTape(list, seconds, rate = 48000) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), engine = createSoundEngine(ctx);
  for (const [t, name, a] of list) {
    const at = Math.max(0, t);
    if (name === 'film' || name === 'cut') engine[name](a[0], at);
    else if (name === 'slow' || name === 'hush' || name === 'moon') engine[name](a[0], at);
    else if (name === 'town') { engine.town(a[0], a[1], at); if (a[0]) for (let k = 1; k < 5; k++) engine.birds({ at: at + k * 3.2, seconds: 3 }); }
    else engine[name]({ ...a[0], at });
  }
  const b = await ctx.startRendering(), n = b.length, top = [0, 1].reduce((m, c) => b.getChannelData(c).reduce((a, v) => Math.max(a, Math.abs(v)), m), 0), down = Math.min(1, 0.84 / top), /* the loudest moment lies below -1 dB, also after the film is packed */ out = new DataView(new ArrayBuffer(44 + n * 4)), bytes = new Uint8Array(out.buffer);
  const text = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, n * 4, true);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) out.setInt16(44 + i * 4 + c * 2, d[i] * down * 32767, true); }
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

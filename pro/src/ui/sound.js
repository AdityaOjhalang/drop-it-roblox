// All sound is made here with Web Audio. Nothing is loaded. Taken from web/src/look/sound.js and extended.
const rand = (a = 1, b = 0) => b + Math.random() * (a - b);

export function createSound() {
  let ctx = null, out = null, noise = null, brown = null, rumbleGain = null, rumbleLevel = 0;
  let muted = false, clacks = 0, lastClack = 0, lastCrack = 0, beat = 0, creakAt = 0, misses = 0;
  try { muted = localStorage.getItem('dropit-pro-muted') === '1'; } catch { /* the chat frame has no storage */ }

  // the noise is made before the first tap, not during it
  const RATE = 48000;
  let samples = null;
  function makeNoise() {
    if (samples) return samples;
    const white = new Float32Array(RATE * 2), deep = new Float32Array(RATE * 3);
    for (let i = 0; i < white.length; i++) white[i] = rand(1, -1);
    let last = 0;
    for (let i = 0; i < deep.length; i++) deep[i] = (last = (last + rand(0.02, -0.02)) / 1.02) * 3.5;
    return (samples = { white, deep });
  }
  setTimeout(makeNoise, 400);

  function buffer(data) {
    const b = ctx.createBuffer(1, data.length, RATE);
    b.getChannelData(0).set(data);
    return b;
  }

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    // a limiter at the very end, so the loud moments never clip
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.1;
    comp.connect(limit).connect(ctx.destination);
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.85;
    out.connect(comp);
    const made = makeNoise();
    noise = buffer(made.white);
    brown = buffer(made.deep);
    rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 130;
    source(brown, true).connect(low).connect(rumbleGain).connect(out);
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
  }

  function source(buf, loop = false, at = 0, offset = 0) {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = loop;
    s.start(at, offset);
    return s;
  }

  // an envelope: up in `attack`, down to silence over `decay`
  function env(peak, at, attack, decay) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    g.connect(out);
    return g;
  }

  function burst({ type = 'bandpass', freq, to, q = 1, peak, attack = 0.002, decay, at = 0, buf = noise }) {
    const t = ctx.currentTime + at;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    f.Q.value = q;
    const s = source(buf, true, t, rand(1));
    s.connect(f).connect(env(peak, t, attack, decay));
    s.stop(t + attack + decay + 0.05);
  }

  function tone({ type = 'sine', freq, to, peak, attack = 0.002, decay, at = 0 }) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    o.connect(env(peak, t, attack, decay));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
    return o;
  }

  const api = {
    unlock,
    get muted() { return muted; },
    setMuted(value) {
      muted = value;
      try { localStorage.setItem('dropit-pro-muted', value ? '1' : '0'); } catch { /* ignore */ }
      if (out) out.gain.setTargetAtTime(value ? 0 : 0.85, ctx.currentTime, 0.02);
    },
    /** delay: the flash is seen first, the bang follows */
    bang(delay, rate = 1) {
      if (!ctx) return;
      tone({ freq: 120 * rate, to: 30, peak: 1.1, decay: 0.55, at: delay });
      burst({ type: 'lowpass', freq: 5200 * rate, to: 180, peak: 1.2, decay: 0.45, at: delay });
      burst({ freq: 1800 * rate, q: 0.6, peak: 0.7, decay: 0.07, at: delay });
    },
    crack(strength, delay = 0.08, rate = 1) {
      if (!ctx || ctx.currentTime - lastCrack < 0.09) return;
      lastCrack = ctx.currentTime;
      for (let i = 0; i < 4; i++) {
        const at = delay + i * rand(0.07, 0.025);
        burst({ freq: rand(2600, 900) * rate, q: rand(9, 4), peak: 0.35 + strength * 0.5, decay: rand(0.05, 0.02), at });
        tone({ type: 'triangle', freq: rand(420, 240) * rate, to: 120, peak: 0.12, decay: 0.05, at });
      }
    },
    /** a single wooden block landing */
    clack(strength, rate = 1) {
      if (!ctx || clacks >= 8 || ctx.currentTime - lastClack < 0.035) return;
      lastClack = ctx.currentTime;
      clacks++;
      const f = rand(820, 380) * rate * (1.25 - strength * 0.5);
      const peak = 0.12 + strength * 0.5;
      const o = tone({ freq: f, peak, decay: 0.09 });
      tone({ freq: f * 2.76, peak: peak * 0.45, decay: 0.045 });
      burst({ freq: f * 4, q: 2, peak: peak * 0.4, decay: 0.012 });
      o.onended = () => clacks--;
    },
    /** a charge: dry crack, deep boom with a falling pitch, rumble, glass, clatter. Never the same twice */
    boom(kind, power) {
      if (!ctx) return;
      const v = rand(1.12, 0.9);
      burst({ type: 'highpass', freq: 2200 * v, peak: 0.9, attack: 0.001, decay: 0.035 });
      tone({ freq: 135 * v, to: 28, peak: 1.3, decay: 0.5 * power });
      tone({ type: 'triangle', freq: 240 * v, to: 55, peak: 0.55, decay: 0.16 });
      burst({ type: 'lowpass', freq: 3600 * v, to: 140, peak: 1.1, decay: 0.34 * power });
      burst({ type: 'lowpass', freq: 420, to: 70, peak: 0.8, attack: 0.05, decay: 0.9 * power, at: 0.03, buf: brown });
      for (let i = 0; i < 9; i++) tone({ freq: rand(6800, 2600), peak: rand(0.1, 0.04), decay: rand(0.12, 0.04), at: 0.04 + rand(0.34) });
      for (let i = 0; i < 7; i++) burst({ freq: rand(1500, 600), q: 7, peak: rand(0.35, 0.15), decay: 0.035, at: 0.25 + rand(0.7) });
      if (kind === 'confetti') { burst({ type: 'highpass', freq: 3500, peak: 0.5, attack: 0.03, decay: 0.45 }); tone({ type: 'square', freq: 520, to: 1250, peak: 0.14, decay: 0.16 }); }
      else if (kind === 'paint') for (let i = 0; i < 6; i++) { const at = 0.03 + i * rand(0.07, 0.03); burst({ type: 'lowpass', freq: rand(1100, 500), to: 160, q: 6, peak: 0.6, decay: 0.09, at }); tone({ freq: rand(420, 220), to: 80, peak: 0.25, decay: 0.08, at }); }
      else if (kind === 'foam') burst({ type: 'highpass', freq: 1800, peak: 0.45, attack: 0.04, decay: 0.7 });
      else if (kind === 'popcorn') for (let i = 0; i < 22; i++) burst({ freq: rand(2400, 900), q: 6, peak: rand(0.45, 0.2), decay: 0.018, at: 0.02 + rand(0.7) });
      else if (kind === 'firework') for (let i = 0; i < 3; i++) tone({ freq: 700 + rand(120), to: 2400 + rand(400), peak: 0.13, attack: 0.05, decay: 0.34, at: i * 0.13 });
      api.rumble(0.4 * power);
    },
    /** a rocket bursts */
    pop() {
      if (!ctx) return;
      burst({ type: 'lowpass', freq: 4000, to: 500, peak: 0.6, decay: 0.12 });
      for (let i = 0; i < 6; i++) burst({ freq: rand(6000, 3000), q: 9, peak: 0.2, decay: 0.02, at: 0.06 + rand(0.3) });
    },
    /** the charges getting ready: a soft tick, then a small ping */
    tick() { if (ctx) burst({ freq: 2600, q: 12, peak: 0.12, decay: 0.014 }); },
    ping() { if (ctx) { tone({ freq: 1568, peak: 0.13, decay: 0.18 }); tone({ freq: 2349, peak: 0.07, decay: 0.12 }); } },
    /** the deep hit of a thump */
    thump() {
      if (!ctx) return;
      tone({ freq: 150, to: 36, peak: 1.2, decay: 0.34 });
      tone({ type: 'triangle', freq: 260, to: 70, peak: 0.5, decay: 0.12 });
      burst({ type: 'lowpass', freq: 2600, to: 200, peak: 0.9, decay: 0.2 });
      api.crack(0.7, 0.04);
      api.rumble(0.35);
    },
    /** call every frame: lean is 0..1 of the tipping angle. Creaks louder and higher, then a heartbeat */
    strain(dt, lean) {
      if (!ctx) return;
      creakAt -= dt;
      if (lean > 0.12 && creakAt <= 0) {
        creakAt = rand(0.34, 0.16) * (1.3 - lean);
        const f = 90 + lean * 330 + rand(30);
        tone({ type: 'sawtooth', freq: f, to: f * rand(1.5, 0.75), peak: 0.03 + lean * 0.16, attack: 0.03, decay: 0.09 + rand(0.08) });
        burst({ freq: f * 5, q: 12, peak: 0.1 + lean * 0.5, decay: 0.03 });
      }
      beat -= dt;
      if (lean > 0.6 && beat <= 0) {
        beat = 0.62 - (lean - 0.6) * 0.6;
        tone({ freq: 70, to: 45, peak: 0.9, decay: 0.12 });
        tone({ freq: 62, to: 40, peak: 0.6, decay: 0.12, at: 0.14 });
      }
    },
    thunder() {
      if (!ctx) return;
      tone({ freq: 90, to: 24, peak: 1.2, decay: 1.4 });
      burst({ type: 'lowpass', freq: 900, to: 80, peak: 1.3, attack: 0.06, decay: 1.8, buf: brown });
      for (let i = 0; i < 6; i++) api.crack(0.9, 0.05 + i * 0.12);
      api.rumble(1.2);
    },
    horn(kind) {
      if (!ctx) return;
      const note = (freq, at, dur, type = 'square', peak = 0.16) => tone({ type, freq, to: freq * 0.98, peak, attack: 0.02, decay: dur, at });
      if (kind === 0) { note(392, 0, 0.14); note(392, 0.18, 0.22); }
      else if (kind === 1) { for (const f of [311, 370, 466]) note(f, 0, 0.5, 'sawtooth', 0.13); }
      else if (kind === 2) { for (let i = 0; i < 4; i++) { note(2100, i * 0.07, 0.09, 'sine', 0.3); note(2760, i * 0.07, 0.09, 'sine', 0.2); } }
      else { note(98, 0, 0.22, 'sawtooth', 0.5); note(73, 0.24, 0.4, 'sawtooth', 0.55); }
    },
    /** the people behind the fence, after the result. Three stars: a cheer; one or two: hands; none: 'ooh', now and then the trombone */
    crowd(stars, delay = 0) {
      if (!ctx) return;
      const clap = (n, seconds, peak) => { for (let i = 0; i < n; i++) burst({ freq: rand(2300, 900), q: 1.4, peak: peak * rand(1, 0.45), decay: rand(0.05, 0.025), at: delay + (seconds * (i + rand(0.8))) / n }); };
      /** one throat: from f to `to`, through the hollow of a mouth */
      const voice = (at, f, to, dur, mouth, peak, q = 3) => {
        const t = ctx.currentTime + at, o = ctx.createOscillator(), bp = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
        bp.type = 'bandpass'; bp.frequency.value = mouth; bp.Q.value = q;
        o.connect(bp).connect(env(peak, t, dur * 0.25, dur * 0.75)); o.start(t); o.stop(t + dur + 0.1);
      };
      if (stars >= 3) { clap(46, 1.5, 0.42); for (const f of [233, 294, 349, 440, 523]) voice(delay + rand(0.16), f * rand(1, 0.95), f * rand(1.32, 1.2), rand(1.2, 0.85), rand(1250, 950), 0.17); }
      else if (stars === 2) clap(26, 1.2, 0.42);
      else if (stars === 1) clap(10, 1.1, 0.42);
      else if (++misses % 3) for (const f of [147, 175, 220, 262]) voice(delay + rand(0.1), f * rand(1.1, 1.04), f * 0.82, rand(1.1, 0.85), rand(520, 390), 0.22); // ooh
      else [[294, 0, 0.3], [277, 0.34, 0.3], [262, 0.68, 0.9]].forEach(([f, at, dur], i) => { voice(delay + at, f * 0.97, f * (i < 2 ? 1 : 0.9), dur, 620, 0.2, 1.2); voice(delay + at, f * 0.485, f * (i < 2 ? 0.5 : 0.45), dur, 320, 0.12, 1); }); // wah, wah, waaah
    },
    /** one more star */
    ding(n) { if (ctx) { tone({ freq: 660 * 1.26 ** n, peak: 0.35, decay: 0.3 }); api.stamp(); } },
    /** feed the deep rumble; call update() every frame */
    rumble(amount) { rumbleLevel = Math.min(1.3, rumbleLevel + amount); },
    update(dt) {
      rumbleLevel *= Math.exp(-1.3 * dt);
      if (ctx) rumbleGain.gain.setTargetAtTime(Math.min(0.9, rumbleLevel), ctx.currentTime, 0.08);
    },
    stamp() {
      if (!ctx) return;
      tone({ freq: 110, to: 42, peak: 0.9, decay: 0.16 });
      burst({ type: 'lowpass', freq: 1500, peak: 0.6, decay: 0.07 });
    },
    /** building n of a chain falls: up a pentatonic scale, so it is never out of tune */
    note(n) {
      if (!ctx) return;
      const f = 262 * 2 ** ((12 * Math.floor(n / 5) + [0, 2, 4, 7, 9][n % 5]) / 12);
      tone({ type: 'triangle', freq: f, peak: 0.45, decay: 0.45 });
      tone({ freq: f * 2, peak: 0.16, decay: 0.3 });
    },
    /** all clear: the siren rises and falls twice */
    siren(dur = 2.6) {
      if (!ctx) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), g = env(0.16, t, 0.2, dur);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(380, t);
      for (let i = 0; i < 2; i++) { o.frequency.linearRampToValueAtTime(760, t + dur * (i * 0.5 + 0.25)); o.frequency.linearRampToValueAtTime(380, t + dur * (i * 0.5 + 0.5)); }
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1600;
      o.connect(f).connect(g); o.start(t); o.stop(t + dur + 0.1);
    },
    beep(high) { if (ctx) tone({ type: 'square', freq: high ? 1180 : 700, peak: 0.14, decay: high ? 0.45 : 0.14 }); },
    /** a marker on paper, a switch */
    click() { if (ctx) burst({ freq: 1900, q: 3, peak: 0.14, decay: 0.03 }); },
    /** the drum beat of 'play order' */
    drum(k = 1) { if (ctx) { tone({ freq: 140 * k, to: 55, peak: 0.6, decay: 0.14 }); burst({ type: 'lowpass', freq: 900, peak: 0.3, decay: 0.06 }); } },
    /** the building complaining: load 0..1.2, the higher the louder */
    groan(load) {
      if (!ctx || load < 0.7) return;
      const f = 70 + load * 90, k = Math.min(1, (load - 0.7) * 2);
      tone({ type: 'sawtooth', freq: f, to: f * rand(1.4, 0.7), peak: 0.04 + k * 0.12, attack: 0.08, decay: 0.35 });
      for (let i = 0; i < 3; i++) burst({ freq: rand(1400, 500), q: 14, peak: 0.1 + k * 0.25, decay: 0.03, at: rand(0.3) });
    },
    stop() { rumbleLevel = 0; beat = 0; creakAt = 0; },
  };
  return api;
}

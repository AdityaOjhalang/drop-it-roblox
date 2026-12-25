// Game sound, made here from noise and a low tone: the boom of a charge and the rumble of what comes down.
export function createSound(enabled) {
  let ctx = null, out = null, tap = null, noise = null, silent = !enabled;
  function start() {
    if (ctx || silent) return !silent;
    ctx = new AudioContext();
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0, last = 0; i < d.length; i++) d[i] = (last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.02) * 3.5;
    return true;
  }
  const unlock = () => ctx?.resume();
  addEventListener('pointerdown', unlock);
  addEventListener('keydown', unlock);
  function burst(when, length, gain, from, to) {
    const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(from, when);
    low.frequency.exponentialRampToValueAtTime(to, when + length);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + length);
    src.connect(low).connect(g).connect(out);
    src.start(when, Math.random(), length);
  }
  return {
    boom(delay, strength) {
      if (!start()) return;
      const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(85, t);
      o.frequency.exponentialRampToValueAtTime(30, t + 0.7);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.7 * strength, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + 0.85);
      burst(t, 0.25, 0.9 * strength, 6000, 800);
      burst(t + 0.03, 1.4, 1.1 * strength, 700, 90);
    },
    rumble(delay, strength) { if (start()) burst(ctx.currentTime + delay, 2.6, 0.8 * strength, 320, 60); },
    track() {
      if (!start()) return null;
      if (!tap) out.connect((tap = ctx.createMediaStreamDestination()));
      ctx.resume();
      return tap.stream.getAudioTracks()[0];
    },
    warm() { try { start(); } catch {} },
    mute(on) { silent = !!on || !enabled; if (on) ctx?.suspend(); else ctx?.resume(); },
    dispose() { removeEventListener('pointerdown', unlock); removeEventListener('keydown', unlock); ctx?.close(); },
  };
}

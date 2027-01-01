// Orbit, zoom, pan, and walking or flying with WASD. One finger turns, two fingers zoom and move.
import * as THREE from 'three';
import { calm } from '../film/motion.js';
import { soundDelay } from './real.js';
import { spring } from './spring.js';

export const HOME = { target: [0, 8.2, 3], yaw: 0.66, pitch: 0.2, dist: 60 };

/** degrees of the lens: looking steeply upward from near the foot it gets wider, so tall towers feel monumental; a narrow screen sees more, too */
export const lensOf = (pitch, aspect, high) => Math.min(78, 36 + (aspect < 0.85 ? Math.min(15, (0.85 - aspect) * 40) : 0) + (high > 100 ? 40 : 12) * Math.max(0, Math.min(1, (-pitch - 0.05) / (high > 100 ? 0.64 : 0.55))));

export function createCameras(camera, canvas, controls) {
  // grows with the building (see fit)
  const home = { ...HOME }, box = { x: 15.2, y: 19.2, z: 7.7 };
  const s = { mode: 'orbit', target: new THREE.Vector3(...HOME.target), pos: new THREE.Vector3(), yaw: HOME.yaw, pitch: HOME.pitch, dist: HOME.dist };
  let aspect = 16 / 9, tween = null, time = 0, follow = null;
  let film = null, filmed = null, glass = 0, kept = 0; // the director's camera (src/film); degrees that its lens differs from ours, they fade when somebody takes over; what the result keeps of them
  // a way that is broken off runs out softly, and the next one begins with its speed
  const COAST = 18, values = () => [...s.target.toArray(), ...s.pos.toArray(), s.yaw, s.pitch, s.dist], speed = new Array(9).fill(0), thrown = new Array(9).fill(0), stride = new THREE.Vector3();
  let zoomLeft = 0, moved = 0, fade = 0; // of the wheel, still to come; when the finger moved last; how fast the degrees of another lens (glass) go now
  const halt = () => { speed.fill(0); stride.set(0, 0, 0); zoomLeft = 0; };
  const base = () => (s.mode === 'orbit' ? lens(s.pitch) : aspect < 1 ? 78 : 62);
  /** walking has a wider lens: it opens softly */
  function enter(mode) { const was = camera.fov; halt(); s.mode = mode; glass = was - base(); fade = 0; }
  function put(a) { s.target.fromArray(a); s.pos.fromArray(a, 3); [s.yaw, s.pitch, s.dist] = a.slice(6); s.dist = Math.max(0.5, s.dist); }
  // Two-band physical camera shake: short high-frequency blast hit + long low-frequency seismic landing tremble
  let hit = 0, tremble = 0, shakeScale = 1, pushed = 0;
  const air = new THREE.Vector3(); // the push of a pressure wave, shake.js
  const late = []; // jolts on their way: the ground and the air bring them with the sound, not with the light
  const keys = new Set(), pointers = new Map(), offs = [];
  const v = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  /** the direction from the target to the camera */
  const back = (out = v) => out.set(Math.sin(s.yaw) * Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch));
  const lens = (pitch) => lensOf(pitch, aspect, box.y);
  const spread = () => Math.max(1, (1.55 / aspect) ** 0.86);

  function apply() {
    if (s.mode === 'orbit') {
      camera.position.copy(s.target).addScaledVector(back(), s.dist * spread());
      if (camera.position.y < 0.6) camera.position.y = 0.6;
      camera.lookAt(s.target);
      camera.fov = base() + glass;
    } else {
      camera.position.copy(s.pos);
      camera.lookAt(v.copy(s.pos).addScaledVector(back(fwd).negate(), 1));
      camera.fov = base() + glass;
    }
    const allowShake = shakeScale > 0 && !calm;
    if (allowShake && (hit > 0.002 || tremble > 0.002)) {
      const h = hit * shakeScale, tr = tremble * shakeScale;
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      // Short sharp multi-harmonic blast hit (19..38 Hz) + roll jolt
      const hx = (Math.sin(time * 138) * 0.55 + Math.sin(time * 211 + 1.3) * 0.45) * h * 0.48;
      const hy = (Math.sin(time * 163 + 2.1) * 0.6 + Math.cos(time * 247) * 0.4) * h * 0.42;
      // Long deep seismic rumble when mass hits ground (6..12 Hz heavy vertical heave)
      const tx = (Math.sin(time * 43 + 0.7) * 0.6 + Math.sin(time * 67) * 0.4) * tr * 0.42;
      const ty = (Math.sin(time * 38 + 1.9) * 0.65 + Math.cos(time * 59 + 0.4) * 0.35) * tr * 0.68;
      camera.position.addScaledVector(right, hx + tx).addScaledVector(up, hy + ty);
      camera.rotateZ(Math.sin(time * 149 + 0.5) * h * 0.011 + Math.sin(time * 34 + 1.2) * tr * 0.0085);
    }
    if (allowShake && pushed > 0.002) { // one soft push away from the charge, and the nose goes up a little; a long lens shows it no stronger than a short one
      const lensed = Math.min(1, Math.tan(camera.fov * Math.PI / 360) / 0.45);
      camera.position.addScaledVector(air, 0.46 * shakeScale * lensed);
      camera.rotateX(pushed * 0.006 * shakeScale * lensed);
    }
    camera.updateProjectionMatrix();
  }

  /** a tower on its way down stays whole in the free part of the picture; at the end the pile fills its middle */
  function chase(dt) {
    const f = follow, points = f.mass(), n = points.length / 3, was = f.from;
    let top = 0;
    for (let i = 0; i < n; i++) top = Math.max(top, points[i * 3 + 1]);
    // how far it is down: 0 while it stands, then the view is the one it was started with
    const down = Math.max(0, Math.min(1, 1 - top / f.high)), soft = down * down * (3 - 2 * down);
    let want = [...was.target.toArray(), was.yaw, was.pitch, was.dist];
    if (down > 0.004) {
      const yaw = was.yaw + (f.end.yaw - was.yaw) * soft;
      let pitch = was.pitch + (f.end.pitch - was.pitch) * soft, fit = null;
      for (let round = 0; round < 3; round++) {
        fit = frame(points, n, yaw, pitch, f, top, soft);
        // the eye stays above the houses it started behind
        const low = (f.eye - fit.y) / Math.max(1, fit.dist * spread());
        if (Math.sin(pitch) >= low - 0.002) break;
        pitch = Math.asin(Math.min(0.9, low));
      }
      // unless it may (f.back), it never backs into the houses behind and beside its first place
      const away = spread() * Math.cos(pitch), room = Math.min((f.at.z - fit.z) / (Math.cos(yaw) * away), Math.sin(yaw) > 0.02 ? (f.at.x - fit.x) / (Math.sin(yaw) * away) : Infinity);
      if (!f.back) fit.dist = Math.min(fit.dist, Math.max(room, f.near / spread()));
      const k = Math.min(1, down / 0.14), w = k * k * (3 - 2 * k);
      want = [fit.x, fit.y, fit.z, yaw, pitch, fit.dist].map((v, i) => want[i] + (v - want[i]) * w);
    }
    // eased twice, so neither the place nor the speed of the camera ever jumps
    const now = [s.target.x, s.target.y, s.target.z, s.yaw, s.pitch, s.dist], k = 1 - Math.exp(-dt * 7);
    f.mid ??= now;
    f.mid = f.mid.map((v, i) => v + (want[i] - v) * k);
    const [x, y, z, yaw, pitch, dist] = now.map((v, i) => v + (f.mid[i] - v) * k);
    s.target.set(x, y, z); s.yaw = yaw; s.pitch = pitch; s.dist = dist;
  }
  /** target and distance at which all points are inside the free part (fx, fy) of the picture, seen from this direction */
  function frame(points, n, yaw, pitch, { fx, fy, near, roofHead = 3 }, top = 0, soft = 0) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const v0 = Math.tan((lens(pitch) * Math.PI) / 360), hx = v0 * aspect * fx, hy = v0 * fy;
    const lo = [], hi = [];
    let up0 = Infinity, up1 = -Infinity, depth = 0;
    const crownPad = Math.max(3, roofHead * (1 - soft * 0.85));
    for (let i = 0; i < n; i++) {
      const x = points[i * 3], y = points[i * 3 + 1], z = points[i * 3 + 2];
      const a = x * cy - z * sy, b = -x * sy * sp + y * cp - z * cy * sp, c = x * sy * cp + y * sp + z * cy * cp;
      lo.push(a - c * hx); hi.push(a + c * hx); depth += c / n;
      const head = y > top - 12 ? crownPad : 3;
      up0 = Math.min(up0, b - c * hy); up1 = Math.max(up1, b + head * cp + c * hy); // what stands on the roof
    }
    // a few pieces that flew far to the side do not count
    lo.sort((a, b) => a - b); hi.sort((a, b) => b - a);
    const skip = Math.floor(n * 0.02), left = lo[skip], right = hi[skip];
    const eye = Math.max((right - left) / (2 * hx), (up1 - up0) / (2 * hy), depth + near);
    const a = (left + right) / 2, b = (up0 + up1) / 2;
    return { x: a * cy - b * sy * sp + depth * sy * cp, y: b * cp + depth * sp, z: -a * sy - b * cy * sp + depth * cy * cp, dist: (eye - depth) / spread() };
  }

  /** a hand on the camera: from here on the player holds it, from the same place */
  function grab() { if (tween?.firm) return; if (follow) halt(); tween = follow = null; kept = 0; if (film) { const f = film; film = null; f.taken?.(); } }
  function toWalk() {
    if (s.mode === 'walk') return;
    enter('walk');
    s.pos.copy(camera.position);
  }

  function look(dx, dy) {
    if (tween?.firm) { const { to } = tween; to[6] -= dx * 0.005; to[7] = Math.max(-0.75, Math.min(1.45, to[7] + dy * 0.004)); return; }
    s.yaw -= dx * 0.005;
    s.pitch = Math.max(s.mode === 'orbit' ? -0.75 : -1.3, Math.min(1.45, s.pitch + dy * 0.004));
  }
  function pan(dx, dy) {
    const k = (s.mode === 'orbit' ? s.dist : 6) * 0.0012;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    fwd.setFromMatrixColumn(camera.matrixWorld, 1);
    const at = s.mode === 'orbit' ? s.target : s.pos;
    at.addScaledVector(right, -dx * k).addScaledVector(fwd, dy * k);
    at.y = Math.max(0.5, at.y);
  }
  function zoom(factor) {
    if (tween?.firm) { tween.to[8] = Math.max(4, Math.min(Math.max(140, box.y * 4), tween.to[8] * factor)); return; }
    if (s.mode === 'orbit') s.dist = Math.max(4, Math.min(Math.max(140, box.y * 4), s.dist * factor));
    else s.pos.addScaledVector(back(), Math.log(factor) * 6);
  }

  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); offs.push(() => target.removeEventListener(type, fn, opts)); };
  if (controls) {
    canvas.style.touchAction = 'none';
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    on(canvas, 'pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey }); thrown.fill(0); if (film || tween?.firm) return; if (!tween) halt(); tween = follow = null; });
    const up = (e) => {
      pointers.delete(e.pointerId);
      if (!pointers.size && !film && !calm && e.timeStamp - moved < 60) thrown.forEach((v, i) => { speed[i] = v; }); // not when the hand had stopped before it let go
    };
    on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
    on(canvas, 'pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, was = values(), since = Math.max(0.004, (e.timeStamp - moved) / 1000);
      if (film && Math.hypot(dx, dy) < 4) return; // a tap is no drag
      grab();
      if (pointers.size === 1) (p.pan ? pan : look)(dx, dy);
      else {
        const other = [...pointers.values()].find((o) => o !== p);
        const before = Math.hypot(p.x - other.x, p.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 10 && after > 10) zoom(before / after);
        pan(dx / 2, dy / 2);
      }
      const k = 1 - Math.exp(-since / 0.03);
      values().forEach((v, i) => { thrown[i] += ((v - was[i]) / since - thrown[i]) * k; });
      moved = e.timeStamp;
      p.x = e.clientX; p.y = e.clientY;
    });
    on(canvas, 'wheel', (e) => { e.preventDefault(); grab(); if (calm || tween?.firm) zoom(Math.exp(e.deltaY * 0.001)); else zoomLeft += e.deltaY * 0.001; }, { passive: false });
    on(window, 'keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      const k = e.code;
      if (/^Key[WASDQE]$/.test(k) || k.startsWith('Shift')) keys.add(k);
    });
    on(window, 'keyup', (e) => keys.delete(e.code));
    on(window, 'blur', () => keys.clear());
  }

  return {
    setAspect(a) { aspect = a; },
    setShake(scale) { shakeScale = Math.max(0, Math.min(1, Number(scale) || 0)); },
    /** the pressure wave of a charge reaches the camera: how strong it is now and where it pushes */
    push(k, v) { pushed = k; air.copy(v); },
    /** long deep seismic tremble when heavy mass lands */
    kickTremble(strength = 1, dist = 45, reach = 50) {
      if (calm || shakeScale <= 0) return;
      late.push({ at: time + soundDelay(dist), strength, dist, reach });
    },
    trembleHere({ strength, dist, reach }) {
      const near = Math.min(1.5, Math.pow(reach / Math.max(14, dist), 0.62));
      const amt = Math.min(0.95, 0.42 * strength * near);
      tremble = Math.min(1.2, Math.max(tremble, amt) + amt * 0.35 * (1 - tremble * 0.55));
    },
    /** backwards-compatible generic shake kick */
    kick(amount) {
      if (calm || shakeScale <= 0) return;
      hit = Math.min(1.1, hit + amount * 0.7);
      tremble = Math.min(1.0, tremble + amount * 0.4);
    },
    inside() { const p = camera.position; return Math.abs(p.x) < box.x && Math.abs(p.z) < box.z && p.y < box.y; },
    /** a taller building is seen from further away, with a lower eye so height reads */
    fit(size) {
      Object.assign(box, { x: size.w / 2 + 0.2, y: size.h, z: size.d / 2 + 1.4 });
      home.dist = Math.max(HOME.dist, size.h * 2.15);
      home.pitch = size.h > 30 ? 0.04 : HOME.pitch;
      home.target = [0, Math.max(HOME.target[1], size.h * 0.48), HOME.target[2]];
      s.target.set(...home.target); s.dist = home.dist; s.pitch = home.pitch;
    },
    /** the way in: a click, a drag or a turn of the wheel does not stop it half way, it changes where it ends */
    firm() { if (tween && tween.goal.mode === 'orbit') tween.firm = true; },
    get moving() { return !!tween; },
    distance() { return s.mode === 'orbit' ? s.dist * spread() : 8; },
    set(position, target) {
      tween = follow = film = null; glass = kept = 0; halt();
      const p = new THREE.Vector3(...position), t = new THREE.Vector3(...target), d = p.clone().sub(t), len = d.length();
      const inside = Math.abs(p.x) < box.x && Math.abs(p.z) < box.z && p.y < box.y;
      s.mode = inside ? 'walk' : 'orbit';
      s.pos.copy(p); s.target.copy(t);
      s.dist = len / spread();
      s.yaw = Math.atan2(d.x, d.z); s.pitch = Math.asin(d.y / len);
      apply();
    },
    jump(to, H, seconds) {
      let goal;
      if (follow || film) halt();
      zoomLeft = 0; stride.set(0, 0, 0);
      follow = film = null; kept = 0;
      // the director's camera: at() tells every frame where it is, { pos, at, fov }; taken(): the player has taken it over
      if (to.film) { film = to.film; filmed = null; tween = null; halt(); s.mode = 'orbit'; return; }
      // close and low by the ground floor: where the charges are seen one by one
      if (to === 'street') { this.set([H.size.w * 0.62, 1.9, H.size.d / 2 + 17], [0, 3.6, 0]); return; }
      // low at the foot of the building looking dramatically up into the sky (keeps ground/street in frame for scale)
      if (to === 'foot') {
        const backZ = H.size.d / 2 + Math.max(20, Math.min(44, H.size.h * 0.36));
        const sideX = H.size.w * 0.9 + Math.min(22, H.size.h * 0.16);
        this.set([sideX, 1.9, backZ], [0, H.size.h * 0.44, 0]);
        return;
      }
      if (to === 'home') goal = { mode: 'orbit', ...home, target: new THREE.Vector3(...home.target) };
      else if (to.floor !== undefined) goal = { mode: 'orbit', target: new THREE.Vector3(0, H.levels[to.floor] + 0.8, 0), yaw: s.mode === 'orbit' ? s.yaw : 0.55, pitch: 0.78, dist: 34 };
      else if (to.column) {
        const m = H.bodies[H.members.get(to.column).body];
        goal = { mode: 'orbit', target: new THREE.Vector3(m.pos[0], m.pos[1], m.pos[2]), yaw: s.yaw, pitch: 0.34, dist: 8 };
      } else if (to.inside !== undefined) goal = { mode: 'walk', pos: new THREE.Vector3(H.xs[0] + 1.4, H.levels[to.inside] + 1.65, 0.6), yaw: -1.83, pitch: -0.02, dist: 6 };
      else {
        const p = new THREE.Vector3(...to.position), t = new THREE.Vector3(...to.target), d = p.clone().sub(t), len = d.length();
        const inside = Math.abs(p.x) < box.x && Math.abs(p.z) < box.z && p.y < box.y;
        // to.follow: from here on the picture goes with the falling mass (see chase)
        const roofHead = Math.max(3, (H.size.roofTop ?? H.size.h + 3) - H.size.h);
        const chasing = to.follow && { ...to.follow, high: box.y, roofHead, eye: p.y, at: p, near: Math.min(len * 0.55, 78), from: { target: t, yaw: Math.atan2(d.x, d.z), pitch: Math.asin(d.y / len), dist: len / spread() } };
        if (seconds <= 0.05 || inside || len < 0.001) {
          this.set(to.position, to.target); follow = chasing || null;
          if (to.fov) { glass = kept = to.fov - lens(s.pitch); apply(); } // the last lens of the film
          return;
        }
        follow = chasing || null;
        goal = { mode: 'orbit', target: t, yaw: Math.atan2(d.x, d.z), pitch: Math.asin(Math.max(-0.99, Math.min(0.99, d.y / len))), dist: len / spread() };
      }
      if (goal.mode === 'walk') {
        toWalk();
      } else if (s.mode === 'walk') {
        enter('orbit');
        back(fwd);
        s.target.copy(s.pos).addScaledVector(fwd, -6);
        s.dist = 6 / spread();
      }
      let dy = goal.yaw - s.yaw;
      dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
      tween = { t: 0, seconds: Math.max(0.001, seconds), from: values(), speed: [...speed], goal: { ...goal, yaw: s.yaw + dy } };
      tween.to = [...(goal.target ?? s.target).toArray(), ...(goal.pos ?? s.pos).toArray(), tween.goal.yaw, goal.pitch, goal.dist];
      if (follow) follow.from.yaw = tween.goal.yaw;
    },
    /** what the director says about this picture; null when he is not there */
    filmed: () => (film ? filmed ?? film.at() : null),
    /** a cut: the shake of the last place stays there */
    still() { hit = tremble = pushed = 0; late.length = 0; },
    update(dt) {
      time += dt;
      hit *= Math.exp(-dt * 11.5);
      tremble *= Math.exp(-dt * 2.15);
      for (let i = late.length - 1; i >= 0; i--) if (late[i].at <= time) this.trembleHere(late.splice(i, 1)[0]);
      if (hit < 0.001) hit = 0;
      if (tremble < 0.001) tremble = 0;
      const walks = keys.size && [...keys].some((k) => k.startsWith('Key'));
      if (walks || stride.lengthSq() > 1e-4) {
        if (walks) { grab(); toWalk(); speed.fill(0); }
        const pace = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 16 : 6), run = (1 - Math.exp(-dt * 14)) / 14;
        back(fwd).negate();
        right.crossVectors(fwd, camera.up).normalize();
        const axis = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
        v.set(0, axis('KeyE', 'KeyQ') * pace, 0).addScaledVector(fwd, axis('KeyW', 'KeyS') * pace).addScaledVector(right, axis('KeyD', 'KeyA') * pace);
        s.pos.addScaledVector(v, dt).addScaledVector(stride.sub(v), run); // from the speed it has to the one it wants
        stride.multiplyScalar(Math.exp(-dt * 14)).add(v);
        s.pos.y = Math.max(0.5, s.pos.y);
      }
      if (zoomLeft) {
        const part = Math.abs(zoomLeft) < 0.0005 ? zoomLeft : zoomLeft * (1 - Math.exp(-dt * 18)), was = s.dist;
        zoomLeft -= part; zoom(Math.exp(part));
        if (s.mode === 'orbit' && s.dist === was) zoomLeft = 0; // at the end of the way
      }
      if (film) {
        const c = filmed = film.at(), len = s.target.set(...c.at).distanceTo(s.pos.set(...c.pos));
        v.copy(s.pos).sub(s.target).divideScalar(len);
        s.yaw = Math.atan2(v.x, v.z); s.pitch = Math.asin(v.y); s.dist = len / spread();
        glass = c.fov - lens(s.pitch); fade = 0;
      } else if (glass !== kept) { const o = { x: glass, v: fade }; spring(o, kept, 7, dt); glass = Math.abs(o.x - kept) < 1e-3 ? kept : o.x; fade = o.v; }
      if (tween) {
        tween.t += dt;
        const { seconds: T, from, to, speed: v0 } = tween, k = Math.min(1, tween.t / T), e = k * k * (3 - 2 * k), run = T * k * (1 - k) * (1 - k);
        put(from.map((a, i) => a + (to[i] - a) * e + v0[i] * run));
        from.forEach((a, i) => { speed[i] = (to[i] - a) * 6 * k * (1 - k) / T + v0[i] * (1 - k) * (1 - 3 * k); });
        if (k >= 1) tween = null;
      } else if (follow && s.mode === 'orbit') chase(dt);
      else if (!film && speed.some(Boolean)) {
        const way = (1 - Math.exp(-dt * COAST)) / COAST, was = values(), a = was.map((v, i) => v + speed[i] * way);
        for (const [i, least] of [[1, 0.5], [4, 0.5], [8, 4]]) a[i] = Math.max(Math.min(least, was[i]), a[i]);
        a[7] = Math.max(s.mode === 'orbit' ? -0.75 : -1.3, Math.min(1.45, a[7]));
        put(a);
        speed.forEach((v, i) => { const next = v * Math.exp(-dt * COAST); speed[i] = Math.abs(next) < 1e-4 ? 0 : next; });
      }
      apply();
    },
    dispose() { offs.forEach((f) => f()); },
  };
}

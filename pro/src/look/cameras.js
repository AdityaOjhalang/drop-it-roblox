// Orbit, zoom, pan, and walking or flying with WASD. One finger turns, two fingers zoom and move.
import * as THREE from 'three';
import { calm } from '../film/motion.js';
import { soundDelay } from './real.js';

export const HOME = { target: [0, 8.2, 3], yaw: 0.66, pitch: 0.2, dist: 60 };

/** degrees of the lens: looking steeply upward from near the foot it gets wider, so tall towers feel monumental; a narrow screen sees more, too */
export const lensOf = (pitch, aspect, high) => Math.min(78, 36 + (aspect < 0.85 ? Math.min(15, (0.85 - aspect) * 40) : 0) + (high > 100 ? 40 : 12) * Math.max(0, Math.min(1, (-pitch - 0.05) / (high > 100 ? 0.64 : 0.55))));

export function createCameras(camera, canvas, controls) {
  // grows with the building (see fit)
  const home = { ...HOME }, box = { x: 15.2, y: 19.2, z: 7.7 };
  const s = { mode: 'orbit', target: new THREE.Vector3(...HOME.target), pos: new THREE.Vector3(), yaw: HOME.yaw, pitch: HOME.pitch, dist: HOME.dist };
  let aspect = 16 / 9, tween = null, time = 0, follow = null;
  let film = null, filmed = null, glass = 0, kept = 0; // the director's camera (src/film); degrees that its lens differs from ours, they fade when somebody takes over; what the result keeps of them
  // Two-band physical camera shake: short high-frequency blast hit + long low-frequency seismic landing tremble
  let hit = 0, tremble = 0, hitDirX = 0, hitDirY = 0, shakeScale = 1;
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
      camera.fov = lens(s.pitch) + glass;
    } else {
      camera.position.copy(s.pos);
      camera.lookAt(v.copy(s.pos).addScaledVector(back(fwd).negate(), 1));
      camera.fov = aspect < 1 ? 78 : 62;
    }
    const allowShake = shakeScale > 0 && !calm;
    if (allowShake && (hit > 0.002 || tremble > 0.002)) {
      const h = hit * shakeScale, tr = tremble * shakeScale;
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      // Short sharp multi-harmonic blast hit (19..38 Hz) + directional recoil + roll jolt
      const hx = (Math.sin(time * 138) * 0.55 + Math.sin(time * 211 + 1.3) * 0.45) * h * 0.48 + hitDirX * h * 0.32;
      const hy = (Math.sin(time * 163 + 2.1) * 0.6 + Math.cos(time * 247) * 0.4) * h * 0.42 + hitDirY * h * 0.25;
      // Long deep seismic rumble when mass hits ground (6..12 Hz heavy vertical heave)
      const tx = (Math.sin(time * 43 + 0.7) * 0.6 + Math.sin(time * 67) * 0.4) * tr * 0.42;
      const ty = (Math.sin(time * 38 + 1.9) * 0.65 + Math.cos(time * 59 + 0.4) * 0.35) * tr * 0.68;
      camera.position.addScaledVector(right, hx + tx).addScaledVector(up, hy + ty);
      camera.rotateZ(Math.sin(time * 149 + 0.5) * h * 0.011 + Math.sin(time * 34 + 1.2) * tr * 0.0085);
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
  function grab() { tween = follow = null; kept = 0; if (film) { const f = film; film = null; f.taken?.(); } }
  function toWalk() {
    if (s.mode === 'walk') return;
    s.mode = 'walk';
    s.pos.copy(camera.position);
  }

  function look(dx, dy) {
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
    if (s.mode === 'orbit') s.dist = Math.max(4, Math.min(Math.max(140, box.y * 4), s.dist * factor));
    else s.pos.addScaledVector(back(), Math.log(factor) * 6);
  }

  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); offs.push(() => target.removeEventListener(type, fn, opts)); };
  if (controls) {
    canvas.style.touchAction = 'none';
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    on(canvas, 'pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey }); if (!film) tween = follow = null; });
    const up = (e) => pointers.delete(e.pointerId);
    on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
    on(canvas, 'pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (film && Math.hypot(dx, dy) < 4) return; // a tap is no drag
      grab();
      if (pointers.size === 1) (p.pan ? pan : look)(dx, dy);
      else {
        const other = [...pointers.values()].find((o) => o !== p);
        const before = Math.hypot(p.x - other.x, p.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 10 && after > 10) zoom(before / after);
        pan(dx / 2, dy / 2);
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    on(canvas, 'wheel', (e) => { e.preventDefault(); grab(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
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
    /** short sharp blast hit scaled by charge power & closeness, soft-saturated for rapid salvos */
    kickBlast(power = 1, dist = 40, reach = 42, worldPos = null) {
      if (calm || shakeScale <= 0) return;
      late.push({ at: time + soundDelay(dist), power, dist, reach, worldPos: worldPos && { x: worldPos.x, y: worldPos.y, z: worldPos.z } });
    },
    blastHere({ power, dist, reach, worldPos }) {
      const near = Math.min(1.65, Math.pow(reach / Math.max(12, dist), 0.72));
      const amt = Math.min(0.95, (0.18 + 0.34 * power) * near);
      hit = Math.min(1.25, hit + amt * (1 - hit * 0.42));
      if (worldPos) {
        camera.updateMatrixWorld();
        v.set(worldPos.x, worldPos.y, worldPos.z).sub(camera.position).normalize();
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        up.setFromMatrixColumn(camera.matrixWorld, 1);
        hitDirX = -v.dot(right);
        hitDirY = -v.dot(up) * 0.65 + 0.35;
      } else {
        hitDirX = 0; hitDirY = 0.25;
      }
    },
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
    distance() { return s.mode === 'orbit' ? s.dist * spread() : 8; },
    set(position, target) {
      tween = follow = film = null; glass = kept = 0;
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
      follow = film = null; kept = 0;
      // the director's camera: at() tells every frame where it is, { pos, at, fov }; taken(): the player has taken it over
      if (to.film) { film = to.film; filmed = null; tween = null; s.mode = 'orbit'; return; }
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
        if (s.mode !== 'walk') { s.mode = 'walk'; s.pos.copy(camera.position); }
      } else if (s.mode === 'walk') {
        s.mode = 'orbit';
        back(fwd);
        s.target.copy(s.pos).addScaledVector(fwd, -6);
        s.dist = 6 / spread();
      }
      let dy = goal.yaw - s.yaw;
      dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
      tween = { t: 0, seconds: Math.max(0.001, seconds), from: { target: s.target.clone(), pos: s.pos.clone(), yaw: s.yaw, pitch: s.pitch, dist: s.dist }, goal: { ...goal, yaw: s.yaw + dy } };
      if (follow) follow.from.yaw = tween.goal.yaw;
    },
    /** what the director says about this picture; null when he is not there */
    filmed: () => (film ? filmed ?? film.at() : null),
    /** a cut: the shake of the last place stays there */
    still() { hit = tremble = 0; late.length = 0; },
    update(dt) {
      time += dt;
      hit *= Math.exp(-dt * 11.5);
      tremble *= Math.exp(-dt * 2.15);
      for (let i = late.length - 1; i >= 0; i--) if (late[i].at <= time) { const [k] = late.splice(i, 1); k.strength === undefined ? this.blastHere(k) : this.trembleHere(k); }
      if (hit < 0.001) hit = 0;
      if (tremble < 0.001) tremble = 0;
      if (keys.size && [...keys].some((k) => k.startsWith('Key'))) {
        grab();
        toWalk();
        const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 16 : 6) * dt;
        back(fwd).negate();
        right.crossVectors(fwd, camera.up).normalize();
        const axis = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
        s.pos.addScaledVector(fwd, axis('KeyW', 'KeyS') * speed).addScaledVector(right, axis('KeyD', 'KeyA') * speed);
        s.pos.y = Math.max(0.5, s.pos.y + axis('KeyE', 'KeyQ') * speed);
      }
      if (film) {
        const c = filmed = film.at(), len = s.target.set(...c.at).distanceTo(s.pos.set(...c.pos));
        v.copy(s.pos).sub(s.target).divideScalar(len);
        s.yaw = Math.atan2(v.x, v.z); s.pitch = Math.asin(v.y); s.dist = len / spread();
        glass = c.fov - lens(s.pitch);
      } else glass = kept + (glass - kept) * Math.exp(-dt * 3);
      if (tween) {
        tween.t += dt;
        const k = Math.min(1, tween.t / tween.seconds), e = k * k * (3 - 2 * k), { from, goal } = tween;
        if (goal.target) s.target.lerpVectors(from.target, goal.target, e);
        if (goal.pos) s.pos.lerpVectors(from.pos, goal.pos, e);
        s.yaw = from.yaw + (goal.yaw - from.yaw) * e;
        s.pitch = from.pitch + (goal.pitch - from.pitch) * e;
        s.dist = from.dist + (goal.dist - from.dist) * e;
        if (k >= 1) tween = null;
      } else if (follow && s.mode === 'orbit') chase(dt);
      apply();
    },
    dispose() { offs.forEach((f) => f()); },
  };
}

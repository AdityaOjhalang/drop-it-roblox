// The hand: it carries the charge, the brush or the saw, follows the mouse or floats above the finger, finds the part
// under the pointer, and puts charges on or takes them off along a drag. On the plan and on the building alike.
import { COLORS } from './rigs.js';
import { TOOLS } from './tools.js';
import { step } from './voices.js';
import { calm as reduced } from '../film/motion.js';
import { spring } from '../look/spring.js';

/** game: { tool() → 'cut'|'push'|'brush'|'saw'|'look'|null, floor(), free(id), has(id), begin(), put(id), take(id), done(), refuse(id), name(id), crew() → somebody else brings it } */
export function createHand({ view, building, canvas, planView, planCanvas, rigs, sounds, signal, game }) {
  const el = document.createElement('div');
  el.id = 'hand';
  el.innerHTML = '<canvas width="232" height="232"></canvas><i></i><b></b>';
  document.body.append(el);
  signal.addEventListener('abort', () => el.remove());
  const [lens, toy, tag] = el.children, glass = lens.getContext('2d');
  const at = { x: -200, y: 0, lean: { x: 0, v: 0 } };
  let p = null, aim = null, row = null, press = null, tool = '', shown = '', kick = 0, second = new Set();

  // ---------------- which part is meant
  const parts = building.members.filter((m) => m.kind !== 'stair');
  /** in the open floor: the ray against the boxes of its parts, a little bigger than they are, so that nobody has to aim */
  function onHouse(x, y) {
    const f = game.floor();
    if (f === null && !game.wild()) return view.pick(x, y);
    const ring = f === null ? null : game.ring(x, y); // a ring takes every click inside it, also where a wall stands before its support
    if (ring) return ring;
    const r = canvas.getBoundingClientRect(), cam = view.camera, o = cam.position;
    const d = o.clone().set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(cam).sub(o).normalize();
    let best = null, near = Infinity;
    if (f === null) { // chaos, on the closed house: the support nearest to where the ray meets the outside
      const meets = (c, s, g) => { let a = 0, b = Infinity; ['x', 'y', 'z'].forEach((k, i) => { const u = (c[i] - s[i] / 2 - g - o[k]) / d[k], v = (c[i] + s[i] / 2 + g - o[k]) / d[k]; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); }); return a < b ? a : Infinity; };
      for (const b of building.bodies) near = Math.min(near, meets(b.pos, b.size, 0.4));
      if (near === Infinity) return null;
      const hit = [o.x + d.x * near, o.y + d.y * near, o.z + d.z * near];
      let least = Infinity;
      for (const m of parts) if (m.charges && m.kind !== 'partition' && m.kind !== 'ramp') { const q = Math.hypot(m.pos[0] - hit[0], (m.pos[1] - hit[1]) * 2, m.pos[2] - hit[2]); if (q < least) { least = q; best = m.id; } }
      return best;
    }
    for (const m of parts) {
      if (m.storey !== f) continue;
      for (const { c, s } of rigs.boxes(m.id)) {
        const y0 = c[1] - s[1] / 2, grow = m.kind === 'column' ? 0.4 : 0.16, lo = [c[0] - s[0] / 2 - grow, y0, c[2] - s[2] / 2 - grow], hi = [c[0] + s[0] / 2 + grow, y0 + 1.7, c[2] + s[2] / 2 + grow];
        let a = 0, b = Infinity;
        ['x', 'y', 'z'].forEach((k, i) => { const u = (lo[i] - o[k]) / d[k], v = (hi[i] - o[k]) / d[k]; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); });
        const t = a + (m.kind === 'partition' ? 1.5 : 0); // a thin wall in front does not take the click of the column behind it
        if (a < b && t < near) { near = t; best = m.id; }
      }
    }
    return best;
  }
  /** on the plan: the nearest part. tight: only what the pointer really touches, so a drag from the free paper draws a box */
  function onPlan(x, y, tight) {
    const id = planView.memberAt(x, y, game.floor() ?? 0);
    if (!id || !tight) return id;
    const m = building.members.find((o) => o.id === id), s = building.bodies[m.body].size, [px, pz] = planView.toPlan(x, y), metre = 1 / (planView.toPlan(x + 1, y)[0] - px);
    const far = m.kind === 'column' ? Math.hypot(px - m.pos[0], pz - m.pos[2]) : Math.hypot(Math.max(0, Math.abs(px - m.pos[0]) - s[0] / 2), Math.max(0, Math.abs(pz - m.pos[2]) - (m.kind === 'core' ? 0.2 : s[2] / 2)));
    return far < Math.max(m.kind === 'column' ? 1 : 0.5, 12 / metre) ? id : null;
  }
  const find = (q) => (q.on === 'plan' ? onPlan(q.x, q.y) : onHouse(q.x, q.y));
  /** the search through the closed house costs more: only when something moved, and not at every picture */
  let found = null, where = '', when = 0;
  function look(q, now) {
    const e = view.camera.matrixWorld.elements, k = `${q.x} ${q.y} ${q.on} ${game.floor()} ${e[12].toFixed(2)} ${e[14].toFixed(2)} ${e[8].toFixed(3)} ${e[9].toFixed(3)}`;
    if (k === where || (q.on === 'house' && game.floor() === null && now - when < 0.08)) return found;
    where = k; when = now;
    return (found = find(q));
  }
  let last = {}; // what was placed last, and when
  const holds = () => ['cut', 'push', 'mega'].includes(tool);

  // ---------------- a row: the first part says whether charges go on or come off
  function start(id, on) {
    if (!id) return null;
    if (tool === 'aim') { game.target(id); kick = 1; return null; } // chaos: the meteor's floor
    if (!game.free(id)) { game.refuse(id); shake(); return null; }
    if (game.has(id) && last.id === id && performance.now() - last.at < 450) return null; // quick clicks close together: that was no wish to take it off
    row = { add: !game.has(id), on, n: 0, seen: new Set() };
    game.begin();
    visit(id);
    return row;
  }
  const thin = (id) => building.members.find((o) => o.id === id).kind === 'partition';
  function visit(id) {
    if (!id || row.seen.has(id) || !game.free(id)) return;
    row.light ??= thin(id);
    if (thin(id) && !row.light) return; // a row along the strong walls leaves out the dividing ones it crosses
    row.seen.add(id);
    if (game.has(id) === row.add) return;
    if (row.add) { game.put(id); last = { id, at: performance.now() }; } else game.take(id);
    clack(row.n++, row.add);
    game.done();
  }
  /** also what lies between two moves of a fast hand */
  function along(x, y) {
    const n = Math.min(40, Math.ceil(Math.hypot(x - row.x, y - row.y) / 7));
    for (let i = 1; i <= n; i++) visit(row.on === 'plan' ? onPlan(row.x + ((x - row.x) * i) / n, row.y + ((y - row.y) * i) / n, true) : onHouse(row.x + ((x - row.x) * i) / n, row.y + ((y - row.y) * i) / n));
    row.x = x; row.y = y;
  }
  const clack = (n, on = true, at = 0) => {
    sounds.work(on ? 'clack' : 'rip', { pitch: on ? step(n) : 1 / step(Math.min(4, n)), at });
    if (on && !game.crew()) { sounds.work('tape', { at: at + 0.1, gain: 0.8 }); sounds.work('lamp', { at: at + 0.36 }); }
    kick = 1;
  };
  const shake = () => { if (!reduced) toy.animate([{ translate: '0' }, { translate: '-6px' }, { translate: '6px' }, { translate: '-3px' }, { translate: '0' }], { duration: 200 }); };

  // ---------------- the pointer over the building. Pressed on a part it works, pressed beside it the camera turns
  const listen = (type, fn) => window.addEventListener(type, fn, { capture: true, signal });
  listen('pointerdown', (e) => {
    if (e.target !== canvas || !(holds() || tool === 'aim') || e.passed) return;
    if (e.pointerType === 'touch') {
      second.add(e.pointerId);
      if (press && second.size > 1) { give(); return; } // two fingers: that is the camera
    }
    if (e.button !== 0 || e.shiftKey) return;
    const id = onHouse(e.clientX, e.clientY);
    if (!id) return;
    e.stopPropagation(); e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    press = { id: e.pointerId, part: id, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', event: e };
    if (!press.touch && start(id, 'house')) { row.x = e.clientX; row.y = e.clientY; }
    move(e);
  });
  /** the first finger goes to the camera after all */
  function give() {
    const { event: e } = press, ev = new PointerEvent('pointerdown', { pointerId: e.pointerId, pointerType: 'touch', clientX: p?.x ?? e.clientX, clientY: p?.y ?? e.clientY, button: 0, buttons: 1, bubbles: true });
    ev.passed = true;
    press = row = null; p = null;
    canvas.dispatchEvent(ev);
  }
  listen('pointermove', (e) => {
    move(e);
    if (!press || e.pointerId !== press.id) return;
    e.stopPropagation();
    if (!row && press.touch && !press.done && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { press.done = true; if (start(press.part, 'house')) { row.x = press.x; row.y = press.y; } }
    if (row) along(e.clientX, e.clientY);
  });
  for (const type of ['pointerup', 'pointercancel']) listen(type, (e) => {
    second.delete(e.pointerId);
    if (press && e.pointerId === press.id) {
      e.stopPropagation();
      if (press.touch && !press.done && type === 'pointerup') start(press.part, 'house');
      press = row = null;
    }
    if (e.pointerType === 'touch') p = null;
  });
  document.documentElement.addEventListener('pointerleave', () => { p = null; }, { signal });
  function move(e) {
    const on = e.target === canvas ? 'house' : e.target === planCanvas ? 'plan' : null;
    p = on && { x: e.clientX, y: e.clientY, on, touch: e.pointerType === 'touch', down: e.buttons > 0 };
  }
  listen('pointerdown', move);

  return {
    start, clack, shake, onPlan, onHouse,
    get row() { return row; },
    along,
    end() { row = null; },
    get aim() { return aim; },
    frame(now, dt, busy) {
      const next = busy ? '' : game.tool() ?? '';
      if (next !== tool) { tool = next; toy.innerHTML = TOOLS[tool === 'mega' ? 'push' : tool] ?? ''; }
      // a camera that is being turned has no part under it
      const turning = p?.on === 'house' && p.down && !press;
      const id = tool && p && !turning && tool !== 'brush' ? look(p, now) : null;
      aim = id && (!holds() || game.free(id)) ? id : null;
      const off = aim && holds() && game.has(aim) && !(row?.add);
      rigs.aim(aim, holds() ? { type: aim && game.has(aim) ? null : tool, color: off ? '#ff6a4d' : tool === 'push' ? '#7fb0ff' : '#ffb03a' } : { color: tool === 'saw' ? '#ffb03a' : '#7fe6ff' });
      if (p?.on === 'house' || !p) canvas.style.cursor = aim ? 'pointer' : '';
      // the thing itself: it hangs behind the pointer and swings
      const see = !!(tool && tool !== 'look' && p && !turning && (p.touch ? p.down : true)), k = 1 - Math.exp(-dt * (reduced ? 60 : 26));
      el.classList.toggle('on', see);
      el.classList.toggle('loupe', !!(see && p.touch && p.on === 'plan'));
      el.classList.toggle('finger', !!(see && p.touch));
      if (!see) { shown = ''; return; }
      const tx = p.touch ? Math.max(66, Math.min(innerWidth - 66, p.x)) : p.x + 20, ty = p.touch ? Math.max(130, p.y - (p.on === 'plan' ? 96 : 78)) : p.y + 12;
      if (!shown) { at.x = tx; at.y = ty; }
      const vx = (tx - at.x) * k;
      at.x += vx; at.y += (ty - at.y) * k;
      if (!reduced && dt) spring(at.lean, Math.max(-32, Math.min(32, -vx / dt * 0.011)), 15, dt, 0.35); // heavy: it lags behind the hand and swings out
      kick *= Math.exp(-dt * 16);
      el.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`;
      toy.style.transform = `rotate(${at.lean.x.toFixed(1)}deg) scale(${(p.down ? 0.9 : 1) - kick * 0.28})`;
      const text = aim ? tool === 'aim' ? 'Meteor: here' : `${game.name(aim)}${off ? ' · take off' : ''}` : '';
      if (shown !== `${tool} ${text}`) { shown = `${tool} ${text}`; tag.textContent = text; tag.hidden = !text; }
      if (p.touch && p.on === 'plan') loupe();
    },
  };
  /** the paper under the finger, twice as big */
  function loupe() {
    const r = planCanvas.getBoundingClientRect(), k = planCanvas.width / r.width, w = 62;
    glass.setTransform(1, 0, 0, 1, 0, 0);
    glass.fillStyle = '#173a5e'; glass.fillRect(0, 0, 232, 232);
    for (const c of planCanvas.parentElement.querySelectorAll('canvas')) glass.drawImage(c, (p.x - r.left - w / 2) * k, (p.y - r.top - w / 2) * k, w * k, w * k, 0, 0, 232, 232);
    glass.strokeStyle = 'rgba(255,210,63,.9)'; glass.lineWidth = 3;
    glass.beginPath(); glass.moveTo(116, 100); glass.lineTo(116, 132); glass.moveTo(100, 116); glass.lineTo(132, 116); glass.stroke();
  }
}

/** what happens on the paper of the plan: the cable, the snap, the see-through charge, the light that runs */
export function createPlanInk() {
  let planView = null, planCanvas = null;
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), pops = [], laid = new Map();
  canvas.id = 'planink';
  return {
    canvas,
    on(view, over) { planView = view; planCanvas = over; },
    clear() { pops.length = 0; },
    pop(id, on, wait = 0) { pops.push({ id, on, t: performance.now() / 1000 + wait }); },
    /** links: of the cable, on this floor; pulse: null or { at, time(id) } */
    draw(now, { floor, links, aim, type, has, pulse, charges }) {
      const r = planCanvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      if (canvas.width !== planCanvas.width || canvas.height !== planCanvas.height) { canvas.width = planCanvas.width; canvas.height = planCanvas.height; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, r.width, r.height);
      const metre = 1 / (planView.toPlan(1, 0)[0] - planView.toPlan(0, 0)[0]), size = Math.max(17, Math.min(30, metre * 2));
      const page = new Map(), spot = (id) => { if (!page.has(id)) { const [x, y] = planView.toPage(id); page.set(id, [x - r.left, y - r.top]); } return page.get(id); };
      g.lineCap = 'round';
      const keys = new Set();
      for (const l of links) {
        if (l.a.floor !== floor) continue;
        keys.add(l.key);
        if (!laid.has(l.key)) laid.set(l.key, now);
        const [ax, ay] = spot(l.a.id), [bx, by] = spot(l.b.id), long = Math.hypot(bx - ax, by - ay) || 1, cut = Math.min(size * 0.56, long / 2 - 2), ux = (bx - ax) / long, uy = (by - ay) / long;
        const k = Math.min(1, (now - laid.get(l.key)) / 0.22), full = long - 2 * cut;
        if (full <= 0) continue;
        const x0 = ax + ux * cut, y0 = ay + uy * cut, to = (f) => [x0 + ux * full * f, y0 + uy * full * f];
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(...to(k)); g.lineWidth = 4.4; g.strokeStyle = 'rgba(10,20,34,.65)'; g.stroke(); g.lineWidth = 2.4; g.strokeStyle = '#ff9a2e'; g.stroke();
        if (!pulse) continue;
        const t0 = pulse.time(l.a.id), t1 = pulse.time(l.b.id), f = t1 > t0 ? (pulse.at - t0) / (t1 - t0) : pulse.at >= t0 ? 1 : 0, old = pulse.at - Math.max(t1, t0);
        if (f <= 0 || old > 0.5) continue;
        g.globalAlpha = old > 0 ? 1 - old / 0.5 : 1;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(...to(Math.min(1, f))); g.lineWidth = 4; g.strokeStyle = '#fff1a8'; g.stroke();
        if (f < 1) { g.beginPath(); g.arc(...to(f), 5, 0, 7); g.fillStyle = '#fff'; g.fill(); }
        g.globalAlpha = 1;
      }
      for (const k of laid.keys()) if (!keys.has(k)) laid.delete(k);
      if (pulse) for (const id of charges) {
        const a = pulse.at - pulse.time(id);
        if (a < 0 || a > 0.5) continue;
        const [x, y] = spot(id);
        g.beginPath(); g.arc(x, y, size * 0.6 + a * metre * 5, 0, 7); g.lineWidth = 3.4 * (1 - a * 2) + 0.4; g.strokeStyle = `rgba(255,226,120,${1 - a * 2})`; g.stroke();
      }
      if (aim) {
        const [x, y] = spot(aim), on = has(aim), w = size, h = size / 1.3;
        g.save(); g.translate(x, y);
        g.lineWidth = 2.6; g.strokeStyle = on ? '#ff9d86' : type ? '#ffd23f' : '#8deaff'; g.setLineDash([6, 5]); g.lineDashOffset = -now * 22;
        g.beginPath(); g.arc(0, 0, size * 0.92, 0, 7); g.stroke(); g.setLineDash([]);
        if (type && !on) { g.globalAlpha = 0.78; g.fillStyle = COLORS[type]; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 3); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-w * 0.22, -1.5, w * 0.44, 3); g.fillRect(-1.5, -w * 0.22, 3, w * 0.44); }
        g.restore();
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const q = pops[i], a = (now - q.t) / 0.26;
        if (a >= 1) { pops.splice(i, 1); continue; }
        if (a < 0) continue;
        const [x, y] = spot(q.id), e = 1 - (1 - a) ** 3;
        g.globalAlpha = 1 - a;
        if (q.on) { const s = size * (1.9 - 0.9 * e); g.fillStyle = '#fff3c4'; g.beginPath(); g.roundRect(x - s / 2, y - s / 2.6, s, s / 1.3, 4); g.fill(); }
        g.strokeStyle = q.on ? '#ffd23f' : '#ffb7a6'; g.lineWidth = 3;
        for (let j = 0; j < 8; j++) { const o = (j / 8) * 6.283, u = size * (0.7 + e * 0.6), v = size * (0.9 + e * 0.9); g.beginPath(); g.moveTo(x + Math.cos(o) * u, y + Math.sin(o) * u); g.lineTo(x + Math.cos(o) * v, y + Math.sin(o) * v); g.stroke(); }
        g.globalAlpha = 1;
      }
    },
  };
}

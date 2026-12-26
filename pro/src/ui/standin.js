// A plain stand-in for src/look/view.js with the same functions: grey boxes, orbit, cut, load colours, marks, run.
import * as THREE from 'three';
import { lettering } from './type.js';

const LOOK = { column: '#cfc8bb', core: '#b9b2a6', wall: '#a86f58', partition: '#d8d2c4', slab: '#a39d92' };
import { BAND } from './bands.js';

export function createView(canvas, building, options = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fb4c4');
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.25, 900);
  const sun = new THREE.DirectionalLight('#ffe0b8', 2.2);
  sun.position.set(30, 50, 40);
  scene.add(sun, new THREE.HemisphereLight('#dfe9f5', '#5d5044', 1.1));
  const H = building.grid.height, members = new Map(building.members.map((m) => [m.id, m]));
  const flat = (color, more) => new THREE.MeshLambertMaterial({ color, ...more });
  const unit = new THREE.BoxGeometry(1, 1, 1), edgeGeo = new THREE.EdgesGeometry(unit);
  const box = (size, pos, mat, into) => {
    const m = new THREE.Mesh(unit, mat);
    m.scale.set(...size); m.position.set(...pos); into.add(m);
    return m;
  };
  box([200, 1, 200], [0, -0.55, 0], flat('#8b8272'), scene);
  box([40, 0.04, 22], [0, -0.03, 22], flat('#55524e'), scene);
  for (const n of building.neighbours) box([n.x1 - n.x0, n.height, n.z1 - n.z0], [(n.x0 + n.x1) / 2, n.height / 2, (n.z0 + n.z1) / 2], flat('#9a6450'), scene);

  const bodies = building.bodies.map((b) => {
    const g = new THREE.Group(), mat = flat(LOOK[b.kind]);
    for (const p of b.parts) {
      const mesh = box(p.size, p.pos, mat, g);
      const line = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: '#4c463d', transparent: true, opacity: 0.45 }));
      mesh.add(line);
    }
    g.position.set(...b.pos);
    g.userData = { b, mat };
    scene.add(g);
    return g;
  });
  const marks = new THREE.Group(), marked = new Map();
  scene.add(marks);

  let cut = null, xray = false, use = null, run = null, tick = 0;
  const removed = new Set();
  function paint() {
    bodies.forEach((g) => {
      const { b, mat } = g.userData;
      const above = cut !== null && (b.storey > cut || (b.storey === cut && b.kind === 'slab'));
      g.visible = !above && !(b.member && removed.has(b.member));
      const u = use && b.member ? use[b.member] : undefined;
      mat.color.set(u === undefined || u < 0 || b.kind === 'partition' ? LOOK[b.kind] : BAND.find((x) => u <= x[0])[1]);
      const see = xray && (b.kind === 'slab' || b.kind === 'partition' || b.kind === 'wall');
      mat.transparent = see; mat.opacity = see ? 0.12 : 1; mat.depthWrite = !see;
    });
    for (const m of marked.values()) m.group.visible = cut === null || m.storey <= cut;
  }
  function label(text, bg) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(4, 8, 120, 48);
    g.fillStyle = '#fff'; g.font = lettering('main', 34); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 34);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    s.scale.set(1.3, 0.65, 1); s.renderOrder = 9;
    return s;
  }

  // ---------------- camera: orbit, or standing inside
  const target = new THREE.Vector3(0, 8, 4), pos = new THREE.Vector3(30, 22, 42);
  let tween = null;
  const jumpTo = (p, t, seconds = 0.9) => { tween = { t: 0, seconds, p0: pos.clone(), t0: target.clone(), p1: new THREE.Vector3(...p), t1: new THREE.Vector3(...t) }; };
  const around = (dx, dy) => {
    const o = pos.clone().sub(target), s = new THREE.Spherical().setFromVector3(o);
    s.theta -= dx * 0.006; s.phi = Math.min(1.55, Math.max(0.1, s.phi - dy * 0.006));
    pos.copy(target).add(o.setFromSpherical(s));
  };
  const zoom = (f) => { const o = pos.clone().sub(target); o.setLength(Math.min(140, Math.max(3, o.length() * f))); pos.copy(target).add(o); };
  const pointers = new Map();
  canvas.style.touchAction = 'none';
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button > 0 }); downAt = [e.clientX, e.clientY]; tween = null; });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (e.type === 'pointerup' && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 6) options.onPick?.(api.pick(e.clientX, e.clientY), e);
    downAt = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pointers.size === 2) {
      const o = [...pointers.values()].find((v) => v !== p);
      const a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (a > 10 && b > 10) zoom(a / b);
    } else if (p.pan) {
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), top = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      const k = pos.distanceTo(target) * 0.0014, move = right.multiplyScalar(-dx * k).addScaledVector(top, dy * k);
      pos.add(move); target.add(move);
    } else around(dx, dy);
    p.x = e.clientX; p.y = e.clientY;
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); tween = null; zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });

  let width = 0, height = 0, last = 0;
  function loop(now) {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
      width = canvas.clientWidth; height = canvas.clientHeight;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    if (tween) {
      tween.t += dt;
      const k = Math.min(1, tween.t / tween.seconds), e = k * k * (3 - 2 * k);
      pos.lerpVectors(tween.p0, tween.p1, e); target.lerpVectors(tween.t0, tween.t1, e);
      if (k >= 1) tween = null;
    }
    camera.position.copy(pos); camera.lookAt(target);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(loop);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const api = {
    camera, scene, renderer,
    setCut(floor) { cut = floor ?? null; paint(); },
    setXray(on) { xray = !!on; paint(); },
    setUse(next) { use = next; paint(); },
    mark(id, state, extra) {
      const old = marked.get(id);
      if (old) { marks.remove(old.group); marked.delete(id); }
      const was = removed.has(id);
      if (state === 'removed') removed.add(id); else if (state !== 'hover' && state !== 'chosen') removed.delete(id);
      const m = members.get(id);
      if (m && state) {
        const b = building.bodies[m.body], group = new THREE.Group();
        const size = m.kind === 'stair' ? [2.8, H, 3.4] : b.size, at = m.kind === 'stair' ? [b.pos[0], m.pos[1], 0] : b.pos;
        const shell = (grow, color, opacity, h = size[1], y = at[1]) => box([size[0] + grow, h, size[2] + grow], [at[0], y, at[2]], flat(color, { transparent: opacity < 1, opacity }), group);
        const foot = at[1] - size[1] / 2;
        if (state === 'charged') {
          const color = extra?.type === 'push' ? '#2f6fd6' : '#d8392b';
          shell(0.45, color, 1, 0.5, foot + 1.1);
          const tag = label(`${(extra?.delay ?? 0).toFixed(1)}`, color); tag.position.set(at[0], foot + 2.2, at[2]); group.add(tag);
        } else if (state === 'weakened') shell(0.12, '#ff8c1a', 1, 0.45, foot + 1);
        else if (state === 'wrapped') shell(0.6, '#b9ab8a', 0.95, 1.6, foot + 1.2);
        else if (state === 'removed') shell(0, '#ff8c1a', 0.18);
        else shell(0.3, state === 'chosen' ? '#29d3ff' : '#ffffff', 0.45);
        marks.add(group);
        marked.set(id, { group, storey: m.storey });
      }
      if (was !== removed.has(id) || cut !== null) paint();
    },
    pick(x, y) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      for (const hit of ray.intersectObjects(bodies.filter((g) => g.visible), true)) {
        const b = hit.object.parent?.userData.b ?? hit.object.parent?.parent?.userData.b;
        if (!b || (xray && b.kind === 'slab')) continue;
        return b.member;
      }
      return null;
    },
    jump(to) {
      if (to === 'home') jumpTo([30, 22, 42], [0, 8, 4]);
      else if (to.floor !== undefined) { const y = to.floor * H + 0.8; jumpTo([17, y + 26, 30], [0, y, 0]); }
      else if (to.column) { const b = building.bodies[members.get(to.column).body]; jumpTo([b.pos[0] + 6, b.pos[1] + 4, b.pos[2] + 9], b.pos); }
      else jumpTo(to.position, to.target);
    },
    setCamera(position, look) { jumpTo(position, look, 0.01); },
    setRun(next) {
      run = next; tick = 0;
      for (const g of bodies) { g.position.set(...g.userData.b.pos); g.quaternion.identity(); g.scale.set(1, 1, 1); }
      paint();
    },
    setPose(t) {
      if (!run) return;
      tick = Math.max(0, Math.min(t, run.ticks));
      const p = run.pose(tick);
      bodies.forEach((g, i) => { g.position.set(p[i * 7], p[i * 7 + 1], p[i * 7 + 2]); g.quaternion.set(p[i * 7 + 3], p[i * 7 + 4], p[i * 7 + 5], p[i * 7 + 6]); });
    },
    get tick() { return tick; },
    play() {}, setTime() {}, photo() {}, setQuality() {}, pause() {},
  };
  api.ready = Promise.resolve(api);
  return api;
}

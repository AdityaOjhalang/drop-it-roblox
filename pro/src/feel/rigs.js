// The charges as toys on the building: fat canisters under tape, a cable from one to the next, a small lamp that blinks.
// Invented toys: tape, cable and lamp are decoration. It knows nothing of the rules; the game says what is where.
import * as THREE from 'three';
import { boxesOf, textSprite } from '../look/marks.js';
import { canvasTexture } from '../look/materials.js';

export const COLORS = { cut: '#d63420', push: '#2566d8', mega: '#8a22c9' };
const SNAP = 0.1, TAPE = 0.055, LAMP = 0.36, OFF = 0.3, MAX = 1200, LATER = 1e9; // seconds, and canisters at once

/** a canister, standing, its middle at 0, its face towards +z: the painted body, its brass, rubber and steel, and the enamel plate */
function toy() {
  const v = (r, y) => new THREE.Vector2(r, y);
  const body = new THREE.LatheGeometry([v(0, -0.4), v(0.17, -0.4), v(0.205, -0.375), v(0.21, -0.34), v(0.21, 0.24), v(0.2, 0.3), v(0.165, 0.35), v(0.11, 0.38), v(0, 0.385)], 22);
  const list = [], add = (geo, y, hex) => { geo.translate(0, y, 0); const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(geo.index ? geo.toNonIndexed() : geo); };
  // a foot of brass, slanting yellow and black round the belly, a collar, and a cage round the lamp
  add(new THREE.CylinderGeometry(0.225, 0.235, 0.07, 18), -0.39, '#d99f33');
  add(new THREE.TorusGeometry(0.212, 0.022, 6, 18).rotateX(Math.PI / 2), 0.235, '#d99f33');
  const n = 14, belt = (hex, odd) => { const p = []; for (let i = odd; i < n; i += 2) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, t = 0.3, q = (w, y) => [Math.sin(w) * 0.216, y, Math.cos(w) * 0.216]; p.push(...q(a, -0.09), ...q(b, -0.09), ...q(b + t, 0.09), ...q(a, -0.09), ...q(b + t, 0.09), ...q(a + t, 0.09)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((k, i) => (i % 3 === 1 ? 0 : k / 0.216)), 3)); add(g, -0.225, hex); };
  belt('#ffc21a', 0); belt('#17140f', 1);
  add(new THREE.CylinderGeometry(0.105, 0.135, 0.09, 14), 0.415, '#d99f33');
  for (const turn of [0, Math.PI / 2]) add(new THREE.TorusGeometry(0.105, 0.014, 5, 10, Math.PI).rotateY(turn), 0.46, '#23262a');
  for (const y of [-0.06, 0.16]) add(new THREE.BoxGeometry(0.16, 0.06, 0.12).translate(0, 0, -0.22), y, '#8d969c'); // the bracket at its back
  const trim = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) trim.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list.flatMap((g) => [...g.attributes[k].array])), 3));
  return { body, trim, plate: new THREE.CylinderGeometry(0.217, 0.217, 0.3, 10, 1, true, -0.95, 1.9).translate(0, 0.05, 0) };
}
/** the enamel plate: cream, a rim, and the sign of what it does: cut apart, or push away */
function sign(type) {
  return canvasTexture(160, 128, (g) => {
    g.fillStyle = '#fbf3dc'; g.fillRect(0, 0, 160, 128);
    g.strokeStyle = '#2a2018'; g.lineWidth = 7; g.strokeRect(8, 8, 144, 112);
    g.fillStyle = g.strokeStyle = type === 'push' ? '#1c56bd' : type === 'mega' ? '#7a1cb5' : '#c42a18'; g.lineWidth = 13; g.lineCap = g.lineJoin = 'round';
    const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    if (type === 'push') { line([36, 64], [118, 64]); line([90, 34], [120, 64], [90, 94]); }
    else if (type === 'mega') for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4, x = Math.cos(a) * 42, y = Math.sin(a) * 42; line([80 - x, 64 - y], [80 + x, 64 + y]); }
    else { line([30, 64], [130, 64]); line([62, 42], [80, 26], [98, 42]); line([62, 86], [80, 102], [98, 86]); }
  }, { repeat: false });
}
/** where the canisters stand on a member: on the four sides of a column, twice on both faces of a wall */
function spots({ c, s }) {
  const y = c[1] - s[1] / 2 + 0.94, r = 0.26, long = Math.max(s[0], s[2]) > 2.5;
  const at = (dx, dz) => ({ x: c[0] + dx * (s[0] / 2 + r), z: c[2] + dz * (s[2] / 2 + r), y, dx, dz });
  if (!long) return [at(0, 1), at(1, 0), at(0, -1), at(-1, 0)];
  const alongX = s[0] > s[2], q = (alongX ? s[0] : s[2]) * 0.22;
  return [-q, q].flatMap((o) => [1, -1].map((d) => { const p = alongX ? at(0, d) : at(d, 0); if (alongX) p.x += o; else p.z += o; return p; }));
}
const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

export function createRigs(view) {
  const H = view.building, root = new THREE.Group(), { body, trim, plate } = toy();
  view.scene.add(root);
  const tint = { cut: new THREE.Color(COLORS.cut), push: new THREE.Color(COLORS.push), mega: new THREE.Color(COLORS.mega) };
  const inst = (geo, mat, n = MAX) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.setColorAt(0, tint.cut); root.add(m); return m; };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cans = inst(body, new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12 }));
  const trims = inst(trim, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.35 }));
  const plates = { cut: inst(plate, new THREE.MeshStandardMaterial({ map: sign('cut'), roughness: 0.4 })), push: inst(plate, new THREE.MeshStandardMaterial({ map: sign('push'), roughness: 0.4 })), mega: inst(plate, new THREE.MeshStandardMaterial({ map: sign('mega'), roughness: 0.4 })) };
  const soft = inst(body, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.42, roughness: 0.4, depthWrite: false })); // promised, the worker is on the way
  soft.renderOrder = 6;
  const lamps = inst(new THREE.SphereGeometry(0.08, 12, 9), new THREE.MeshBasicMaterial({ toneMapped: false }));
  const tapes = inst(box, new THREE.MeshStandardMaterial({ color: '#2a2621', roughness: 0.55 }));
  const glows = inst(box, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 300);
  const rings = inst(new THREE.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 300);
  glows.renderOrder = rings.renderOrder = 8;
  const all = [cans, trims, plates.cut, plates.push, plates.mega, soft, lamps, tapes, glows, rings];

  // ---------------- the preview in the hand: a see-through canister set, and the light on the part under the pointer
  const ghost = new THREE.Group(), glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.55, roughness: 0.3, depthWrite: false }), glassTrim = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.55, vertexColors: true, depthWrite: false });
  const ghosts = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(body, glass), new THREE.Mesh(trim, glassTrim)); g.children.forEach((o) => { o.renderOrder = 9; }); ghost.add(g); return g; });
  const light = new THREE.Group(), sheen = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), wire = new THREE.LineBasicMaterial({ transparent: true, depthTest: false, toneMapped: false });
  const edges = new THREE.EdgesGeometry(box), lit = [0, 1, 2].map(() => { const m = new THREE.Mesh(box, sheen), l = new THREE.LineSegments(edges, wire); m.renderOrder = 7; l.renderOrder = 15; light.add(m, l); return [m, l]; });
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  disc.renderOrder = 8;
  light.add(disc);
  root.add(ghost, light);
  ghost.visible = light.visible = false;
  let aimed = '', beat = 0;

  // ---------------- the cable: one mesh for all links; the shader lets it grow and sends the light through it
  const wireMat = new THREE.ShaderMaterial({
    uniforms: { now: { value: 0 }, pulse: { value: -1 } },
    vertexShader: 'attribute float aS, aBorn, aT0, aT1; varying float vS, vBorn, vT; varying vec3 vN; void main(){ vS = aS; vBorn = aBorn; vT = mix(aT0, aT1, aS); vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`uniform float now, pulse; varying float vS, vBorn, vT; varying vec3 vN;
      void main(){
        if (vS > (now - vBorn) / 0.22) discard;
        float sun = 0.35 + 0.75 * max(dot(normalize(vN), vec3(0.3, 0.68, 0.67)), 0.0), late = pulse - vT;
        vec3 c = vec3(1.0, 0.42, 0.03) * sun;
        if (pulse >= 0.0) c += vec3(5.0, 3.2, 1.0) * (exp(-late * late * 160.0) + (late > 0.0 ? 0.28 * exp(-late * 3.5) : 0.0));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const cable = new THREE.Mesh(new THREE.BufferGeometry(), wireMat);
  cable.frustumCulled = false;
  root.add(cable);

  const rigs = new Map(), gone = [], born = new Map(); // born: when a link was laid
  let links = [], loads = [], slack = false, key = '', cut = null, now = 0, pulse = null, laid = false, tags = new Map();
  let run = null, tick = 0; // a fall on the screen
  const tagOf = (text, type) => {
    const k = `${text}|${type}`;
    if (!tags.has(k)) { const s = textSprite(text, { bg: COLORS[type], size: 0.55 }); tags.set(k, s.material); }
    return tags.get(k);
  };
  const seen = (f) => cut === null || f <= cut, tagged = (f) => cut === null || f === cut;

  const words = (c) => (c.no === undefined ? `${c.delay.toFixed(1)} s` : `${c.no}`); // on its tag
  function make(id, { type, delay, no }, from) {
    const m = H.members.get(id), b = boxesOf(H, id)[0], tag = new THREE.Sprite(tagOf(words({ delay, no }), type));
    tag.renderOrder = 20;
    root.add(tag);
    const rig = { id, floor: m.floor, type, delay, no, b, at: spots(b), from, since: from === LATER ? now : from, tag, pos: b.c, y0: H.levels[m.floor] };
    tag.position.set(b.c[0], rig.at[0].y + 1.02, b.c[2]);
    return rig;
  }

  /** every charge hangs on the nearest one that goes off before it or together with it: a tidy net, and the light runs outwards. With numbers: a chain from 1 to 2 to 3 */
  function lay() {
    const list = [...rigs.values()], before = links;
    links = [];
    const floors = new Map();
    for (const r of list) (floors.get(r.floor) ?? floors.set(r.floor, []).get(r.floor)).push(r);
    for (const group of floors.values()) {
      if (group[0].no !== undefined) {
        // each number hangs on the one before it, and what shares a number on its neighbour
        let last = [];
        for (const no of [...new Set(group.map((r) => r.no))].filter((n) => n > 0).sort((a, b) => a - b)) {
          const rest = group.filter((r) => r.no === no), done = last.length ? [] : [rest.shift()];
          while (rest.length) {
            let a = null, b = null, d = Infinity;
            for (const r of rest) for (const o of done.length ? done : last) { const k = Math.hypot(o.pos[0] - r.pos[0], o.pos[2] - r.pos[2]); if (k < d - 0.01) { d = k; a = o; b = r; } }
            links.push({ a, b, key: `${a.id}>${b.id}` });
            done.push(b); rest.splice(rest.indexOf(b), 1);
          }
          last = done;
        }
        continue;
      }
      const rest = [...group].sort((a, b) => a.delay - b.delay), done = [rest.shift()];
      while (rest.length) {
        const t = rest[0].delay;
        let a = null, b = null, d = Infinity;
        for (const r of rest) {
          if (r.delay > t) break;
          for (const o of done) { const k = Math.hypot(o.pos[0] - r.pos[0], o.pos[2] - r.pos[2]); if (k < d - 0.01) { d = k; a = o; b = r; } }
        }
        links.push({ a, b, key: `${a.id}>${b.id}` });
        done.push(b); rest.splice(rest.indexOf(b), 1);
      }
    }
    const had = new Set(before.map((l) => l.key));
    for (const k of born.keys()) if (!links.some((l) => l.key === k)) born.delete(k);
    for (const l of links) if (!had.has(l.key) || !born.has(l.key)) born.set(l.key, laid ? Math.max(now, l.a.from + 0.16, l.b.from + 0.16) : -9);
    draw();
  }
  const P = new THREE.Vector3();
  function draw() {
    const pos = [], nor = [], s = [], bo = [], t0 = [], t1 = [], idx = [];
    for (const l of links) {
      if (!seen(l.a.floor)) continue;
      const near = (r, o) => r.at.reduce((p, q) => (Math.hypot(q.x - o.pos[0], q.z - o.pos[2]) < Math.hypot(p.x - o.pos[0], p.z - o.pos[2]) ? q : p));
      const p = near(l.a, l.b), q = near(l.b, l.a), y = l.a.y0 + 0.07, up = (o, k) => new THREE.Vector3(o.x + o.dx * k, 0, o.z + o.dz * k);
      const u = up(p, 0.2), w = up(q, 0.2), bend = (((l.key.length * 7 + l.key.charCodeAt(0) * 3) % 5) - 2) * 0.09;
      const line = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p.x, p.y - 0.3, p.z), u.clone().setY(p.y - 0.5), up(p, 0.3).setY(y + 0.02),
        u.clone().lerp(w, 0.33).setY(y).add(P.set((w.z - u.z) * bend, 0, (u.x - w.x) * bend)), u.clone().lerp(w, 0.68).setY(y).add(P.set((w.z - u.z) * -bend * 0.6, 0, (u.x - w.x) * -bend * 0.6)),
        up(q, 0.3).setY(y + 0.02), w.clone().setY(q.y - 0.5), new THREE.Vector3(q.x, q.y - 0.3, q.z)], false, 'catmullrom', 0.35);
      const g = new THREE.TubeGeometry(line, 30, 0.05, 5), first = pos.length / 3, a = g.attributes, n = a.position.count, start = born.get(l.key), ta = l.a.delay, tb = l.b.delay;
      for (let i = 0; i < n; i++) { s.push(a.uv.getX(i)); bo.push(start); t0.push(ta); t1.push(tb); }
      for (const v of a.position.array) pos.push(v);
      for (const v of a.normal.array) nor.push(v);
      for (const v of g.index.array) idx.push(v + first);
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    for (const [name, list] of [['aS', s], ['aBorn', bo], ['aT0', t0], ['aT1', t1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 1));
    g.setIndex(idx);
    cable.geometry.dispose();
    cable.geometry = g;
    cable.visible = idx.length > 0;
  }

  const Move = new THREE.Matrix4(), rest = new THREE.Matrix4(); // where its column has gone since
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color();
  const put = (mesh, x, y, z, sx, sy, sz, color) => { const i = mesh.count; if (i >= mesh.instanceMatrix.count) return; mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)).premultiply(Move)); if (color) mesh.setColorAt(i, color); mesh.count = i + 1; };

  const Y = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  /** one canister with everything on it; Q is its lean, yaw the way its plate looks */
  const can = (type, x, y, z, yaw, w, h, color) => { Q.multiply(Y.setFromAxisAngle(UP, yaw)); put(cans, x, y, z, w, h, w, color); put(trims, x, y, z, w, h, w); put(plates[type], x, y, z, w, h, w); };
  function drawRig(r, clock) {
    const age = clock - r.from;
    if (r.from === LATER) { Q.identity(); const k = 0.94 + 0.06 * Math.sin((clock - r.since) * 7); for (const o of r.at) put(soft, o.x, o.y, o.z, k, k, k, tint[r.type]); return; }
    if (age < 0) return;
    const p = pulse ? pulse.at - r.delay : -1, glow = p >= 0 ? Math.exp(-p * 4.5) : 0;
    r.at.forEach((o, i) => {
      const a = age - i * 0.022, k = Math.max(0, Math.min(1, a / SNAP)), far = (1 - k * k) * 0.8; // it flies in, faster and faster
      const hit = a > SNAP && a < 0.6 ? Math.exp(-(a - SNAP) * 13) * Math.cos((a - SNAP) * 38) * 0.3 : 0; // and gives a little
      Q.setFromEuler(E.set(o.dz * far * 0.7, 0, -o.dx * far * 0.7));
      const x = o.x + o.dx * far, y = o.y + far * 0.35, z = o.z + o.dz * far, w = 1 + hit * 0.7, h = 1 - hit * 0.6;
      C.copy(tint[r.type]).multiplyScalar(1 + glow * 3);
      can(r.type, x, y, z, Math.atan2(o.dx, o.dz), w, h, C);
      Q.identity();
      if (age > LAMP) {
        const fresh = Math.exp(-(age - LAMP) * 5), on = (clock * 1.4 - r.delay) % 1 < 0.45 ? 1 : 0, l = pulse ? glow * 9 : on * 2.4 + fresh * 6;
        put(lamps, x, y + 0.49, z, 1 + fresh * 0.6, 1 + fresh * 0.6, 1 + fresh * 0.6, C.setRGB(0.32 + l * 1.5, 0.12 + l * 0.95, 0.03 + l * 0.25));
      }
    });
    // the tape goes round: one side after the other
    Q.identity();
    const { c, s } = r.b, y = r.at[0].y, tx = s[0] + 0.06, tz = s[2] + 0.06;
    [[1, 0, 1], [0, -1, 1], [-1, 0, -1], [0, 1, -1]].forEach(([ax, az, dir], i) => { // front, right, back, left
      const k = smooth((age - SNAP - i * TAPE) / TAPE), len = ax ? tx : tz;
      if (k <= 0) return;
      const shift = (dir * (ax || -az) > 0 ? -1 : 1) * (1 - k) * len * 0.5;
      if (ax) put(tapes, c[0] + shift, y, c[2] + (i ? -1 : 1) * tz / 2, len * k, 0.17, 0.03);
      else put(tapes, c[0] + (i === 1 ? 1 : -1) * tx / 2, y, c[2] - shift, 0.03, 0.17, len * k);
    });
    if (glow > 0.02) {
      const tall = cut === r.floor ? 1.6 : s[1];
      put(glows, c[0], c[1] - s[1] / 2 + tall / 2, c[2], s[0] + 0.14, tall, s[2] + 0.14, C.setRGB(2.6, 1.5, 0.45).multiplyScalar(glow));
      const g = p * 5.5;
      if (p < 0.6) put(rings, c[0], r.y0 + 0.09, c[2], s[0] / 2 + 0.3 + g, 1, s[2] / 2 + 0.3 + g, C.setRGB(2.8, 1.7, 0.5).multiplyScalar(1 - p / 0.6));
    }
  }

  return {
    get links() { return links; },
    /** the parts whose charge is still on its way in somebody's hands */
    waiting: () => [...rigs.values()].filter((r) => r.from === LATER).map((r) => r.id),
    typeOf: (id) => rigs.get(id)?.type ?? 'cut',
    land(id) { const r = rigs.get(id); if (r?.from === LATER) { r.from = now; slack = true; } },
    settle() { for (const r of rigs.values()) if (r.from === LATER) { r.from = now - 1; slack = true; } },
    carry(list) { loads = list; },
    boxes: (id) => boxesOf(H, id),
    /** what hangs where: Map id -> {type, delay, no: its number, '?' or undefined}; null: nothing. crew: somebody brings the new ones, `land` puts them on. New ones snap on and old ones come off when the last picture had charges too */
    sync(want, floor, alive, crew) {
      if (cut !== floor) { cut = floor; for (const r of rigs.values()) r.tag.visible = tagged(r.floor); key = ''; }
      const next = want ? [...want].map(([id, c]) => `${id}${c.type[0]}${c.delay}${c.no ?? ''}`).join() : '-';
      if (next === key) return;
      const fresh = laid && alive;
      key = next;
      for (const [id, r] of rigs) {
        const c = want?.get(id);
        if (c && c.type === r.type) { if (c.delay !== r.delay || c.no !== r.no) { r.delay = c.delay; r.no = c.no; r.tag.material = tagOf(words(c), r.type); } continue; }
        rigs.delete(id);
        root.remove(r.tag);
        if (fresh && want && !c && seen(r.floor) && r.from !== LATER) gone.push({ ...r, off: now });
      }
      let n = 0;
      if (want) for (const [id, c] of want) if (!rigs.has(id)) { const r = make(id, c, fresh ? (crew && H.members.get(id).floor === floor ? LATER : now + Math.min(0.5, n++ * 0.035)) : -9); r.tag.visible = tagged(r.floor); rigs.set(id, r); }
      laid = !!want;
      if (!want) { gone.length = 0; born.clear(); }
      lay();
    },
    /** a fall (a run of src/sim) at this tick: what has fired is gone, what has not rides on its column. null: all in their places */
    fall(next, at = 0) { run = next; tick = at; },
    /** the light runs: at = seconds since the first one. null: off */
    pulse(at) { pulse = at === null ? null : { at }; },
    /** the part under the pointer. type: a see-through charge sits there too; color of the light */
    aim(id, { type = null, color = '#ffd23f' } = {}) {
      const k = id ? `${id}|${type}|${color}|${cut}` : '';
      if (k === aimed) return;
      aimed = k; beat = now;
      light.visible = !!id;
      ghost.visible = !!(id && type);
      if (!id) return;
      const list = boxesOf(H, id), m = H.members.get(id), b = list[0];
      sheen.color.set(color); wire.color.set(color); disc.material.color.set(color);
      lit.forEach(([mesh, line], i) => {
        const o = list[i];
        mesh.visible = line.visible = !!o;
        if (!o) return;
        const tall = cut === m.floor ? 1.58 : o.s[1];
        for (const x of [mesh, line]) { x.position.set(o.c[0], o.c[1] - o.s[1] / 2 + tall / 2, o.c[2]); x.scale.set(o.s[0] + 0.12, tall, o.s[2] + 0.12); }
      });
      const long = Math.max(b.s[0], b.s[2]) > 2.5;
      disc.visible = !long;
      disc.position.set(b.c[0], H.levels[m.floor] + 0.08, b.c[2]);
      if (type) { glass.color.set(COLORS[type]); spots(b).forEach((o, i) => { ghosts[i].position.set(o.x, o.y, o.z); ghosts[i].rotation.y = Math.atan2(o.dx, o.dz); }); }
    },
    update(clock) {
      now = clock;
      for (const m of all) m.count = 0;
      wireMat.uniforms.now.value = clock;
      wireMat.uniforms.pulse.value = pulse ? pulse.at : -1;
      if (slack) { slack = false; for (const l of links) if (born.get(l.key) > now + 1000) born.set(l.key, Math.max(l.a.from, l.b.from) === LATER ? LATER : now + 0.1); draw(); }
      for (const o of loads) { Q.setFromAxisAngle(UP, 0); can(o.type, o.x, o.y, o.z, o.yaw, 1, 1, tint[o.type]); }
      const since = run ? (tick - run.fireTick) / 60 : -Infinity, pose = run?.pose(tick);
      let first = Infinity;
      for (const r of rigs.values()) {
        first = Math.min(first, r.delay);
        if (!seen(r.floor) || r.delay <= since) continue;
        if (pose) {
          const body = H.members.get(r.id).body, i = body * 7, p = H.bodies[body].pos;
          Move.makeRotationFromQuaternion(Y.set(pose[i + 3], pose[i + 4], pose[i + 5], pose[i + 6])).setPosition(pose[i], pose[i + 1], pose[i + 2]).multiply(rest.makeTranslation(-p[0], -p[1], -p[2]));
        }
        drawRig(r, clock);
        Move.identity();
        const big = H.style === 'old-theatre' || r.no !== undefined ? Math.max(1, Math.min(2.6, view.camera.position.distanceTo(r.tag.position) * 0.044)) : 1; // seen from far away: the sign grows with the distance
        const k = (smooth((clock - r.since - 0.02) / 0.12) || 0.001) * big;
        r.tag.scale.set(1.1 * k, 0.55 * k, 1);
        if (r.no !== undefined) r.tag.center.y = 0.5 / big; // it grows upwards, not over the charge
      }
      // the cable lies loose on the floors: it is there until the first one has gone
      cable.visible = !!cable.geometry.index?.count && since < first + 0.5;
      // what comes off: it jumps from the column, turns over and is gone
      for (let i = gone.length - 1; i >= 0; i--) {
        const r = gone[i], a = (clock - r.off) / OFF;
        if (a >= 1) { gone.splice(i, 1); continue; }
        for (const o of r.at) {
          Q.setFromEuler(E.set(o.dz * a * 2.6, a * 2, -o.dx * a * 2.6));
          const k = 1 - a * a, x = o.x + o.dx * a * 1.5, y = o.y + a * 2.2 - a * a * 1.5, z = o.z + o.dz * a * 1.5;
          can(r.type, x, y, z, Math.atan2(o.dx, o.dz), k, k, tint[r.type]);
        }
        Q.identity();
      }
      for (const m of all) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
      if (light.visible) {
        const t = clock - beat, k = 1 - Math.exp(-t * 26), breathe = 0.5 + 0.5 * Math.sin(t * 5);
        sheen.opacity = k * (0.26 + breathe * 0.12); wire.opacity = k;
        disc.scale.setScalar((0.75 + 0.25 * k) * 1.05 + breathe * 0.05); disc.material.opacity = k * 0.85;
        glass.opacity = glassTrim.opacity = k * (0.62 + breathe * 0.18);
        for (const g of ghosts) g.scale.setScalar(0.7 + 0.3 * k);
      }
    },
    dispose() { view.scene.remove(root); for (const m of tags.values()) { m.map.dispose(); m.dispose(); } },
  };
}

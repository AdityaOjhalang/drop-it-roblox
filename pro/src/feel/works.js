// The work on the site as one sees it: the saw with its sparks, the screen that unfolds, the test jet of the water cannon.
// All of it only shows what the game has already done; nobody waits for it.
import * as THREE from 'three';
import { calm as reduced } from '../film/motion.js';

const SPARKS = 260, PUFFS = 150;
// from the mouth of the cannon towards the foot of the house: x, z, direction (the places of src/look/fx.js)
const CANNON = { 'old-street': [16.2, 18.3, -0.74, -0.67], 'glass-tower': [19, 21.8, -0.64, -0.77], 'pencil-office': [11.3, 21.8, -0.55, -0.84], 'brick-house': [15.9, 18.3, -0.74, -0.67] };

export function createWorks(view, building) {
  const root = new THREE.Group(), jobs = [];
  view.scene.add(root);

  // ---------------- sparks: short bright lines that fall
  const line = new THREE.BufferGeometry(), at = new Float32Array(SPARKS * 6), glow = new Float32Array(SPARKS * 6), sparks = [];
  line.setAttribute('position', new THREE.BufferAttribute(at, 3)); line.setAttribute('color', new THREE.BufferAttribute(glow, 3));
  const rain = new THREE.LineSegments(line, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  // ---------------- soft balls: dust, and water
  const ball = new THREE.BufferGeometry(), bAt = new Float32Array(PUFFS * 3), bLook = new Float32Array(PUFFS * 4), bSize = new Float32Array(PUFFS), puffs = [];
  ball.setAttribute('position', new THREE.BufferAttribute(bAt, 3)); ball.setAttribute('look', new THREE.BufferAttribute(bLook, 4)); ball.setAttribute('size', new THREE.BufferAttribute(bSize, 1));
  const cloud = new THREE.Points(ball, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { scale: { value: 600 } },
    vertexShader: 'attribute vec4 look; attribute float size; uniform float scale; varying vec4 vC; void main(){ vC = look; vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = size * scale / max(0.1, -v.z); }',
    fragmentShader: 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC.rgb * (1.12 - 0.35 * gl_PointCoord.y), vC.a * smoothstep(1.0, 0.25, d)); }',
  }));
  rain.frustumCulled = cloud.frustumCulled = false; rain.visible = cloud.visible = false; rain.renderOrder = 10; cloud.renderOrder = 9;
  // ---------------- the saw: a steel disc with teeth in an orange hood
  const saw = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#c9d0d4', roughness: 0.25, metalness: 0.7 }), paint = new THREE.MeshStandardMaterial({ color: '#e2751b', roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: '#23262a', roughness: 0.6 });
  const teeth = new THREE.Shape(); for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, r = i % 2 ? 0.42 : 0.47; teeth[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(teeth, { depth: 0.03, bevelEnabled: false }).rotateX(Math.PI / 2), steel);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.13, 24, 1, false, 0, Math.PI), paint), motor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.62), paint), grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10), dark);
  hood.rotation.y = -Math.PI / 2; motor.position.set(0, 0.16, 0.42); grip.position.set(0, 0.4, 0.55); grip.rotation.z = Math.PI / 2;
  saw.add(blade, hood, motor, grip);
  saw.visible = false;
  root.add(rain, cloud, saw);

  const rand = (a, b) => a + Math.random() * (b - a);
  const spark = (x, y, z, vx, vy, vz) => { if (sparks.length < SPARKS) sparks.push({ x, y, z, vx, vy, vz, t: 0, life: rand(0.25, 0.7) }); };
  const puff = (o) => { if (puffs.length < PUFFS) puffs.push({ t: 0, fall: 0, slow: 1, ...o }); };
  /** seconds: how long; fn(k, dt): k 0..1. A new job of the same kind ends the old one */
  function run(kind, seconds, fn, end) {
    const old = jobs.findIndex((j) => j.kind === kind);
    if (old >= 0) jobs.splice(old, 1)[0].end?.();
    jobs.push({ kind, t: 0, seconds, fn, end });
  }

  /** the saw along one part: → (k 0..1, dt) */
  function cutter(box, y) {
    const cam = view.camera.position, { c, s } = box, sx = cam.x >= c[0] ? 1 : -1, sz = cam.z >= c[2] ? 1 : -1, w = s[0] / 2 + 0.1, d = s[2] / 2 + 0.1;
    // two sides, the longer one gets the longer time
    const path = [[-sx * w, sz * d, 0, sz], [sx * w, sz * d, 0, sz], [sx * w, -sz * d, sx, 0]].map(([x, z, nx, nz]) => [c[0] + x, c[2] + z, nx, nz]);
    const a = Math.min(8, 2 * w), b = Math.min(8, 2 * d), turn = a / (a + b);
    return (k, dt) => {
      const first = k < turn, t = first ? k / turn : (k - turn) / (1 - turn), [p, q] = first ? [path[0], path[1]] : [path[1], path[2]];
      const nx = q[2], nz = q[3], x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, dx = Math.sign(q[0] - p[0]) || 0, dz = Math.sign(q[1] - p[1]) || 0;
      saw.visible = true;
      saw.position.set(x + nx * 0.22, y, z + nz * 0.22);
      saw.rotation.y = Math.atan2(nx, nz);
      saw.position.y += Math.sin(k * 90) * 0.012;
      blade.rotation.y += dt * 60;
      for (let i = 0; i < 7; i++) spark(x + nx * 0.1, y + rand(-0.03, 0.03), z + nz * 0.1, nx * rand(1, 5) - dx * rand(1, 7), rand(0.2, 5), nz * rand(1, 5) - dz * rand(1, 7));
      if (Math.random() < 0.7) puff({ x, y, z, vx: nx * rand(0.4, 1.6), vy: rand(-0.4, 0.8), vz: nz * rand(0.4, 1.6), size: rand(0.3, 0.6), grow: 1.8, life: rand(0.5, 1), color: [0.72, 0.68, 0.61], alpha: 0.34 });
    };
  }

  /** the blast screens stand in the scene; they are the only group whose parts carry `goals` */
  const screens = () => view.scene.children.find((o) => o.children.length && o.children.every((c) => 'goals' in c.userData));

  return {
    /** along the two sides one sees, one part after the other: boxes, and the height of the cut over their foot */
    saw(boxes, up) {
      if (reduced || !boxes.length) return;
      const cuts = boxes.map((b) => cutter(b, b.c[1] - b.s[1] / 2 + up));
      run('saw', 0.6 * cuts.length, (k, dt) => { const i = Math.min(cuts.length - 1, Math.floor(k * cuts.length)); cuts[i](k * cuts.length - i, dt); }, () => { saw.visible = false; });
    },
    /** a part is taken out: it leaves as dust and crumbs */
    crumble(boxes) {
      if (reduced) return;
      for (const { c, s } of boxes) for (let i = 0; i < 34 / boxes.length; i++) {
        const x = c[0] + rand(-0.5, 0.5) * s[0], y = c[1] - s[1] / 2 + rand(0.1, Math.min(1.6, s[1])), z = c[2] + rand(-0.5, 0.5) * s[2];
        puff({ x, y, z, vx: rand(-1, 1), vy: rand(-0.5, 0.9), vz: rand(-1, 1), size: rand(0.6, 1.2), grow: 1.4, life: rand(0.5, 1.1), color: [0.74, 0.69, 0.61], alpha: 0.5 });
      }
    },
    /** the screen goes up lift by lift, like a rule that is unfolded */
    screen() {
      const g = screens();
      if (!g || reduced) return;
      run('screen', 0.62, (k) => {
        const n = 3, e = Math.min(n, k * n), step = Math.floor(e), f = e - step, up = Math.min(1, (step + 1 - (1 - f) ** 3) / n);
        g.scale.y = Math.max(0.03, up * (1 + Math.sin(k * Math.PI * 6) * 0.02 * (1 - k)));
        view.renderer.shadowMap.needsUpdate = true;
      }, () => { g.scale.y = 1; view.renderer.shadowMap.needsUpdate = true; });
    },
    /** a test of the jet, up and down again */
    water() {
      if (reduced) return;
      const [x, z, dx, dz] = CANNON[building.id] ?? [-18, 13.6, 0.87, -0.5];
      run('water', 1, (k, dt) => {
        const power = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.62);
        for (let i = 0; i < Math.round(dt * 210); i++) {
          const v = (11 + 5 * power) * rand(0.93, 1.05);
          puff({ x, y: 2.15, z, vx: dx * v + rand(-0.4, 0.4), vy: 5.5 * power + rand(1.6, 2.4), vz: dz * v + rand(-0.4, 0.4), fall: 9.8, slow: 0.25, size: rand(0.22, 0.42), grow: 1.5, life: rand(0.8, 1.25), color: [0.86, 0.94, 1.0], alpha: 0.62 });
        }
      });
    },
    update(dt) {
      for (let i = jobs.length - 1; i >= 0; i--) { const j = jobs[i]; j.t += dt; if (j.t >= j.seconds) { jobs.splice(i, 1); j.end?.(); } else j.fn(j.t / j.seconds, dt); }
      if (sparks.length || rain.visible) {
        for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.t += dt; if (p.t > p.life) { sparks[i] = sparks.at(-1); sparks.pop(); continue; } p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.4; } }
        sparks.forEach((p, i) => { const k = 1 - p.t / p.life, o = i * 6; at.set([p.x, p.y, p.z, p.x - p.vx * 0.035, p.y - p.vy * 0.035, p.z - p.vz * 0.035], o); glow.set([9 * k, 5 * k * k, 1.6 * k * k, 3 * k, 0.9 * k, 0.1 * k], o); });
        line.setDrawRange(0, sparks.length * 2); line.attributes.position.needsUpdate = line.attributes.color.needsUpdate = true;
        rain.visible = sparks.length > 0;
      }
      if (puffs.length || cloud.visible) {
        for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; if (p.t > p.life || p.y < 0) { puffs[i] = puffs.at(-1); puffs.pop(); continue; } const drag = Math.exp(-dt * 2.2 * p.slow); p.vx *= drag; p.vz *= drag; p.vy = p.vy * (p.fall ? 1 : drag) - p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
        puffs.forEach((p, i) => { const k = p.t / p.life; bAt.set([p.x, p.y, p.z], i * 3); bLook.set([...p.color, p.alpha * Math.min(1, k * 8) * (1 - k)], i * 4); bSize[i] = p.size * (1 + p.grow * k); });
        ball.setDrawRange(0, puffs.length); for (const a of Object.values(ball.attributes)) a.needsUpdate = true;
        cloud.material.uniforms.scale.value = view.renderer.domElement.height / (2 * Math.tan((view.camera.fov * Math.PI) / 360));
        cloud.visible = puffs.length > 0;
      }
    },
    /** another picture comes: nothing of the work stays behind */
    clear() { for (const j of jobs.splice(0)) j.end?.(); sparks.length = puffs.length = 0; },
  };
}

// Draws the party scene and screens from what Look and Hud really build: they run in luau.exe on a stand-in for Roblox
// (party-shim.luau), the fall comes from the web simulation. FOR PROPORTIONS ONLY: no Roblox light, materials or particles.
//   node roblox/tools/party-look.mjs [harbour-house|brick-house]     pictures in roblox/out/party-look/
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROBLOX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PRO = path.join(ROBLOX, '../pro'), OUT0 = path.join(ROBLOX, 'out/party-look');
const house = process.argv[2] ?? 'harbour-house', OLD = process.argv[3]; // OLD: a folder whose files stand in for the modules, to compare before and after
const { createRun, getBuilding, loadSim } = await import(pathToFileURL(path.join(PRO, 'src/sim/index.js')));
const { chromium } = await import(pathToFileURL(path.join(PRO, 'node_modules/playwright-core/index.mjs')));


// 1. a fall, computed by the web simulation -----------------------------------------------------------------
const OUT = OLD ? path.join(OUT0, 'before') : OUT0;
fs.mkdirSync(OUT, { recursive: true });
await loadSim();
const B = getBuilding(house), supports = B.members.filter((m) => ['column', 'wall', 'core'].includes(m.kind));
const ground = supports.filter((m) => m.storey === 0).sort((a, b) => b.pos[2] - a.pos[2] || a.pos[0] - b.pos[0]);
const bombs = ground.slice(0, 12);
const run = createRun({ building: house, goal: 'footprint', prep: [], charges: bombs.map((m, k) => ({ id: m.id, type: 'cut', delay: k / 5 })) });
while (!run.done) run.advance(500);
const pictures = [], events = [], round = (v) => Math.round(v * 1000) / 1000;
for (let t = 0; t <= run.ticks; t += 6) pictures.push(`{t=${round((t - run.fireTick) / 60 + 0.5)},poses={${Array.from(run.pose(t), round).join(',')}}}`);
for (const e of run.events) {
  if (e.body < 0) continue;
  const at = round((e.tick - run.fireTick) / 60 + 0.5);
  for (const kind of e.type === 'blast' ? ['blast', 'smash'] : e.type === 'fail' ? ['smash'] : e.type === 'impact' ? ['hit'] : []) events.push([at, kind, e.body + 1]);
}

// 2. the bundle: stand-in, the game's modules, the driver ---------------------------------------------------
const NAMES = 'Vector3,Vector2,CFrame,Color3,UDim,UDim2,NumberRange,NumberSequence,NumberSequenceKeypoint,ColorSequence,ColorSequenceKeypoint,TweenInfo,Instance,Random,Enum,game,workspace,task';
const files = { ...Object.fromEntries(fs.readdirSync(path.join(ROBLOX, 'shared')).map((f) => [f.replace('.luau', ''), 'shared'])), House: 'client', Playback: 'client', Style: 'party/shared', Street: 'party/client', Look: 'party/client', Hud: 'party/client', HudLayout: 'party/client', Blast: 'party/client', Sound: 'party/client', Helper: 'party/client' };
const modules = Object.entries(files).map(([n, d]) =>
  `MODULES.${n} = function(require, script, R)\nlocal ${NAMES} = ${NAMES.split(',').map((k) => 'R.' + k).join(',')}\n${fs.readFileSync(OLD && fs.existsSync(path.join(OLD, `${n}.luau`)) ? path.join(OLD, `${n}.luau`) : path.join(ROBLOX, d, `${n}.luau`), 'utf8').replace(/^--!strict/, '').replace(/^export type /gm, 'type ')}\nend`);
const driver = fs.readFileSync(path.join(ROBLOX, 'tools/party-look.luau'), 'utf8');
const data = `local NOW = 0\nlocal HOUSE = "${house}"\nlocal BOMBS = {${bombs.map((m) => `"${m.id}"`).join(',')}}\nlocal PICTURES = {${pictures.join(',\n')}}\nlocal EVENTS = {${events.map((e) => `{${e[0]},"${e[1]}",${e[2]}}`).join(',')}}`;
const bundle = path.join(OUT, 'bundle.luau');
fs.writeFileSync(bundle, [fs.readFileSync(path.join(ROBLOX, 'tools/party-shim.luau'), 'utf8'), ...modules, data, driver].join('\n'));
const said = execFileSync(path.join(ROBLOX, '../tools/bin/luau/luau.exe'), [bundle], { encoding: 'utf8', maxBuffer: 1 << 29 });
const got = { scenes: {}, screens: [], falls: {}, emits: [] };
for (const line of said.split(/\r?\n/)) {
  const m = line.match(/^(SCENE|SCREEN|COUNT|FALL|EMITS) (\S+) (.*)$/);
  if (!m) { if (line) console.log(line); continue; }
  if (m[1] === 'SCENE') got.scenes[m[2]] = JSON.parse(m[3]);
  else if (m[1] === 'SCREEN') got.screens.push({ name: m[2], ...JSON.parse(m[3]) });
  else if (m[1] === 'FALL') got.falls[m[2]] = JSON.parse(m[3]).t;
  else if (m[1] === 'EMITS') got.emits = JSON.parse(m[3]);
  else got[m[2]] = JSON.parse(m[3]);
}

// the puffs: every Emit is flown here, roughly as Roblox does it (drag halves the speed every 1/drag s)
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, mix = (r) => r[0] + (r[1] - r[0]) * rnd();
const along = (keys, u) => { let i = 1; while (i < keys.length - 1 && keys[i][0] < u) i++; const a = keys[i - 1], b = keys[i], v = Math.min(1, Math.max(0, (u - a[0]) / Math.max(1e-6, b[0] - a[0]))); return a.slice(1).map((x, k) => x + (b[k + 1] - x) * v); };
const DIR = { Front: [0, 0, -1], Back: [0, 0, 1], Top: [0, 1, 0], Bottom: [0, -1, 0], Right: [1, 0, 0], Left: [-1, 0, 0] };
const particles = [];
for (const e of got.emits) {
  for (let k = 0; k < e.n; k++) {
    const d = DIR[e.dir], r = e.r, world = [r[0] * d[0] + r[1] * d[1] + r[2] * d[2], r[3] * d[0] + r[4] * d[1] + r[5] * d[2], r[6] * d[0] + r[7] * d[1] + r[8] * d[2]];
    const yaw = (rnd() * 2 - 1) * e.spread[0] * Math.PI / 180, pitch = (rnd() * 2 - 1) * e.spread[1] * Math.PI / 180;
    let [x, y, z] = world;
    [y, z] = [y * Math.cos(yaw) - z * Math.sin(yaw), y * Math.sin(yaw) + z * Math.cos(yaw)];
    [x, z] = [x * Math.cos(pitch) + z * Math.sin(pitch), -x * Math.sin(pitch) + z * Math.cos(pitch)];
    particles.push({ e, t: e.t, life: mix(e.life), v: mix(e.speed), d: [x, y, z], turn: rnd() * 6.28 });
  }
}
const puffsAt = (T) => particles.filter((p) => T >= p.t && T < p.t + p.life).map((p) => {
  const age = T - p.t, u = age / p.life, e = p.e, k = e.drag * Math.LN2, far = k > 0 ? p.v * (1 - Math.exp(-k * age)) / k : p.v * age;
  return { p: [e.o[0] + p.d[0] * far, Math.max(0.5, e.o[1] + p.d[1] * far + 0.5 * e.rise * age * age), e.o[2] + p.d[2] * far], s: along(e.size, u)[0], a: 1 - along(e.alpha, u)[0], c: along(e.color, u), tex: e.tex, add: e.glow > 0.5, flat: e.flat, turn: p.turn };
});
const peakOf = (from) => { let most = 0; for (let T = from; T < from + 18; T += 0.05) most = Math.max(most, particles.reduce((n, p) => n + (T >= p.t && T < p.t + p.life ? 1 : 0), 0)); return most; };

// the textures of the puffs, as they come with Studio (DXT5), for the drawing only
function texture(name) {
  if (name === 'disc') { // a round frame
    const out = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < 128 * 128; i++) out.set([255, 255, 255, Math.hypot((i % 128) - 63.5, Math.floor(i / 128) - 63.5) < 64 ? 255 : 0], i * 4);
    return { w: 128, h: 128, data: Buffer.from(out).toString('base64') };
  }
  const file = path.join(process.env.LOCALAPPDATA, 'Roblox/Versions/version-f5b76192db064e09/content/textures/particles', name + '.dds');
  const b = fs.readFileSync(file), h = b.readUInt32LE(12), w = b.readUInt32LE(16), out = new Uint8Array(w * h * 4);
  const c565 = (v) => [((v >> 11) & 31) * 255 / 31, ((v >> 5) & 63) * 255 / 63, (v & 31) * 255 / 31];
  let p = 128;
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
    const a0 = b[p], a1 = b[p + 1]; let bits = 0n; for (let i = 0; i < 6; i++) bits |= BigInt(b[p + 2 + i]) << BigInt(8 * i);
    const t = [a0, a1]; if (a0 > a1) for (let i = 1; i < 7; i++) t.push(((7 - i) * a0 + i * a1) / 7); else { for (let i = 1; i < 5; i++) t.push(((5 - i) * a0 + i * a1) / 5); t.push(0, 255); }
    p += 8;
    const a = c565(b.readUInt16LE(p)), c = c565(b.readUInt16LE(p + 2)), idx = b.readUInt32LE(p + 4), col = [a, c, a.map((q, i) => (2 * q + c[i]) / 3), a.map((q, i) => (q + 2 * c[i]) / 3)];
    p += 8;
    for (let i = 0; i < 16; i++) { const px = x + (i & 3), py = y + (i >> 2); if (px < w && py < h) out.set([...col[(idx >>> (2 * i)) & 3], t[Number((bits >> BigInt(3 * i)) & 7n)]], (py * w + px) * 4); }
  }
  return { w, h, data: Buffer.from(out).toString('base64') };
}
const TEX = Object.fromEntries([...new Set([...particles.map((p) => p.e.tex), ...Object.values(got.scenes).flatMap((s) => s.cards.map((c) => c.tex))])].map((n) => [n, texture(n)]));

// 3. draw ---------------------------------------------------------------------------------------------------
const page0 = `<!doctype html><meta charset="utf-8"><body style="margin:0;overflow:hidden;font-family:'Arial Black',Arial,sans-serif"><canvas id="c"></canvas><div id="hud" style="position:absolute;inset:0"></div>
<script type="module">
import * as T from '/three/three.module.js';
const renderer = new T.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
const box = new T.BoxGeometry(1, 1, 1), ball = new T.SphereGeometry(0.5, 24, 16), rod = new T.CylinderGeometry(0.5, 0.5, 1, 24); rod.rotateZ(Math.PI / 2);
const wedge = new T.BufferGeometry(); // Roblox's wedge: the slope goes from the bottom front (-z) to the top back (+z)
{ const a = [-.5,-.5,-.5], b = [.5,-.5,-.5], c = [-.5,-.5,.5], d = [.5,-.5,.5], e = [-.5,.5,.5], f = [.5,.5,.5];
  wedge.setAttribute('position', new T.Float32BufferAttribute([a,b,d, a,d,c, c,d,f, c,f,e, a,e,f, a,f,b, a,c,e, b,f,d].flat(), 3)); wedge.computeVertexNormals(); }
const maps = {};
window.textures = (all) => { for (const [n, t] of Object.entries(all)) { const c = document.createElement('canvas'); c.width = t.w; c.height = t.h; c.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(atob(t.data), (q) => q.charCodeAt(0)), t.w, t.h), 0, 0); maps[n] = new T.CanvasTexture(c); maps[n].colorSpace = T.SRGBColorSpace; } };
window.draw = (parts, labels, view, w, h, signs, puffs) => {
  renderer.setSize(w, h);
  const scene = new T.Scene(); scene.background = new T.Color(0x8fc6f4);
  scene.add(new T.HemisphereLight(0xcfe4ff, 0x7a705c, 1.5));
  const sun = new T.DirectionalLight(0xfff0d0, 2.4); sun.position.set(220, 260, 150); sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -220, right: 220, top: 220, bottom: -220, far: 800 }); sun.shadow.bias = -0.0004; scene.add(sun);
  for (const p of parts) {
    const color = new T.Color().setRGB(p.c[0], p.c[1], p.c[2], T.SRGBColorSpace);
    const mat = p.m === 'Neon' ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color });
    if (p.t > 0) { mat.transparent = true; mat.opacity = 1 - p.t; mat.depthWrite = false; }
    const mesh = new T.Mesh(p.k === 'Ball' ? ball : p.k === 'Cylinder' ? rod : p.k === 'WedgePart' ? wedge : box, mat);
    if (p.k === 'WedgePart') mat.side = T.DoubleSide;
    const r = p.r, m = new T.Matrix4().set(r[0], r[1], r[2], p.p[0], r[3], r[4], r[5], p.p[1], r[6], r[7], r[8], p.p[2], 0, 0, 0, 1);
    m.scale(new T.Vector3(...p.s)); mesh.matrixAutoUpdate = false; mesh.matrix.copy(m);
    mesh.castShadow = p.sh && p.t < 0.3; mesh.receiveShadow = p.m !== 'Neon'; scene.add(mesh);
  }
  for (const s of signs) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * s.s[1] / s.s[0]); const g = c.getContext('2d'); g.fillStyle = 'rgb(' + s.c.map((v) => v * 255) + ')'; g.font = '900 ' + c.height * 0.8 + 'px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.text, 256, c.height / 2, 500);
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
    const face = new T.Mesh(new T.PlaneGeometry(s.s[0], s.s[1]), new T.MeshBasicMaterial({ map, transparent: true })); face.position.set(s.p[0], s.p[1], s.p[2] + s.s[2] / 2 + 0.03); scene.add(face);
  }
  for (const q of puffs) {
    const color = new T.Color().setRGB(q.c[0], q.c[1], q.c[2], T.SRGBColorSpace);
    const set = { map: maps[q.tex], color, transparent: true, opacity: q.a, depthWrite: false, blending: q.add ? T.AdditiveBlending : T.NormalBlending };
    let o;
    if (q.flat) { o = new T.Mesh(new T.PlaneGeometry(q.s, q.s), new T.MeshBasicMaterial({ ...set, side: T.DoubleSide })); o.rotation.x = -Math.PI / 2; }
    else { o = new T.Sprite(new T.SpriteMaterial({ ...set, rotation: q.turn })); o.scale.set(q.s, q.s, 1); }
    o.position.set(...q.p); scene.add(o);
  }
  const camera = new T.PerspectiveCamera(view.fov ?? 70, w / h, 0.5, 4000);
  camera.position.set(...view.from); camera.up.set(...(view.up ?? [0, 1, 0])); camera.lookAt(...view.to); camera.updateMatrixWorld();
  renderer.render(scene, camera);
  const hud = document.getElementById('hud'); hud.innerHTML = '';
  for (const l of labels) { const v = new T.Vector3(...l.p).project(camera); if (v.z > 1) continue;
    const px = (l.studs * h / 2 / Math.tan(camera.fov * Math.PI / 360) / camera.position.distanceTo(new T.Vector3(...l.p)) + l.px) * l.big;
    if (l.arrow) { const a = document.createElement('div'); a.textContent = l.text; a.style.cssText = 'position:absolute;transform:translate(-50%,-50%);color:#ffd61e;-webkit-text-stroke:4px #14161c;paint-order:stroke fill;font-size:' + l.px + 'px;left:' + (v.x + 1) / 2 * w + 'px;top:' + (1 - v.y) / 2 * h + 'px'; hud.appendChild(a); continue; }
    const d = document.createElement('div'); d.textContent = l.text; d.style.cssText = 'position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;box-sizing:border-box;border-radius:50%;color:#fff;-webkit-text-stroke:3px #14161c;paint-order:stroke fill;border:2px solid #fff;opacity:' + (1 - l.faint);
    Object.assign(d.style, { width: px + 'px', height: px + 'px', fontSize: px * 0.7 + 'px', background: 'rgb(' + l.c.map((q) => q * 255) + ')', left: (v.x + 1) / 2 * w + 'px', top: (1 - v.y) / 2 * h + 'px' }); hud.appendChild(d); }
};
window.screen2 = (items, d) => {
  const hud = document.getElementById('hud');
  const css = (c, a = 1) => 'rgba(' + c.map((v) => Math.round(v * 255)).join(',') + ',' + a + ')';
  const put = (x, y, w, h, style, text) => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;box-sizing:border-box;left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px;' + style; if (text) e.textContent = text; hud.appendChild(e); return e; };
  for (const i of items) {
    const x = i.x + d.left, y = i.y + d.top;
    let style = 'border-radius:' + i.corner + 'px;';
    if (i.bg) style += 'background:' + css(i.bg, 1 - i.bgt) + ';';
    if (i.border) style += 'border:' + i.border.w + 'px solid ' + css(i.border.c) + ';';
    put(x, y, i.w, i.h, style);
    if (i.text) {
      const t = put(x, y, i.w, i.h, 'display:flex;align-items:center;justify-content:' + (i.align === 'Left' ? 'flex-start' : i.align === 'Right' ? 'flex-end' : 'center') + ';white-space:' + (i.wrap ? 'normal' : 'nowrap') + ';text-align:center;line-height:1.1;overflow:visible;font-size:' + i.size * 0.86 + 'px;color:' + css(i.color));
      t.style.opacity = 1 - (i.tt ?? 0);
      const s = document.createElement('span'); s.textContent = i.text; if (i.cut) { s.style.cssText = 'overflow:hidden;text-overflow:ellipsis;max-width:100%'; t.style.overflow = 'hidden'; } if (i.stroke) s.style.cssText += ';' + '-webkit-text-stroke:' + i.stroke.w * 2 + 'px ' + css(i.stroke.c) + ';paint-order:stroke fill'; t.appendChild(s);
    }
  }
  // what Roblox itself has on a phone: the top bar, the thumb stick, the jump button
  if (d.touch) {
    put(d.left + 8, 10, 44, 44, 'border-radius:12px;background:rgba(20,20,26,.6)');
    put(d.left + 60, 10, 44, 44, 'border-radius:12px;background:rgba(20,20,26,.6)');
    put(d.left + 24, d.h - d.bottom - 108, 90, 90, 'border-radius:50%;border:4px solid rgba(255,255,255,.55)');
    put(d.w - d.right - 95, d.h - d.bottom - 90, 70, 70, 'border-radius:50%;border:4px solid rgba(255,255,255,.55);color:#fff;font-size:12px;display:flex;align-items:center;justify-content:center', 'jump');
  }
  put(0, d.h - 16, d.w, 14, 'font:10px Arial;color:#fff;text-align:center;text-shadow:0 0 3px #000', 'our own drawing, for proportions only - not a Roblox picture');
};
window.ready = true;
</script>`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.route('http://draw.local/**', (route) => {
  const name = new URL(route.request().url()).pathname;
  if (name.startsWith('/three/')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(PRO, 'node_modules/three/build', path.basename(name))) });
  return route.fulfill({ contentType: 'text/html', body: page0 });
});
page.on('pageerror', (e) => console.log('page:', e.message));
await page.goto('http://draw.local/');
await page.waitForFunction('window.ready');

await page.evaluate((t) => window.textures(t), TEX);
const top = B.grid.levels.at(-1) * 3.5;
const VIEWS = {
  start: { from: [46, 30, 176], to: [-2, 24, 20] },
  inside: { from: [-40, 6, 19], to: [6, 6, -8] },
  behind: { from: [-170, 110, -170], to: [0, 10, 20] },
  top: { from: [0, 430, 40], to: [0, 0, 39], up: [0, 0, -1], fov: 55 },
  phone: { from: [0, 26, 168], to: [0, 20, 40] },
  spawn: { from: [5, 17, 100], to: [-7, 4, 30] },
  way: { from: [-10, 60, 150], to: [12, 0, 90] },
  eye: { from: [34, 11, 158], to: [-4, 26, 0] },
  gust: { from: [14, 27, 115], to: [-6, 27, 91] },
  landed: { from: [22, 9, 138], to: [5, 4, 117] },
};
const shot = async (file, scene, w, h, screen, cut) => { // cut: as if Roblox drew no puff over that many studs
  await page.setViewportSize({ width: w, height: h });
  const s = got.scenes[scene];
  await page.evaluate(([parts, labels, v, w, h, signs, puffs]) => window.draw(parts, labels, v, w, h, signs, puffs), [s.parts, screen && scene.startsWith('spot') ? [] : s.labels, VIEWS[screen ? 'phone' : s.view], w, h, s.signs, [...puffsAt(s.t).map((q) => (cut ? { ...q, s: Math.min(cut, q.s) } : q)), ...s.cards.map((c) => ({ p: c.p, s: c.s, a: c.a, c: c.c, tex: c.tex, turn: -c.rot }))]]);
  if (screen) await page.evaluate(([items, d]) => window.screen2(items, d), [screen.items, screen.device]);
  await page.screenshot({ path: path.join(OUT, `${file}.png`) });
};
const made = [];
for (const name of Object.keys(got.scenes)) {
  await shot(`${house}-${name}`, name, 1280, 720);
  made.push(`${house}-${name}`);
}
await shot(`${house}-puffs-wall-cut-at-10`, 'puffs-wall', 1280, 720, null, 10);
made.push(`${house}-puffs-wall-cut-at-10`);
for (const s of got.screens) {
  await shot(`screen-${s.name}`, s.scene, s.device.w, s.device.h, s);
  made.push(`screen-${s.name}`);
}
// all screens on one sheet, to look at them together
const sheet = `<body style="margin:0;background:#222;width:1720px;display:flex;flex-wrap:wrap;gap:8px;padding:8px;font:14px Arial;color:#fff">${got.screens.map((s) => `<div>${s.name}<br><img width="844" src="data:image/png;base64,${fs.readFileSync(path.join(OUT, `screen-${s.name}.png`)).toString('base64')}"></div>`).join('')}</body>`;
await page.setViewportSize({ width: 1720, height: 600 });
await page.setContent(sheet);
await page.screenshot({ path: path.join(OUT, 'screens.png'), fullPage: true });
await browser.close();
console.log(made.length + 1, 'pictures in', OUT);
const peaks = Object.fromEntries(Object.entries(got.falls).map(([q, t]) => [q, peakOf(t)]));
console.log('puffs alive at the peak (flown here):', JSON.stringify(peaks));
console.log(JSON.stringify(got.counts));

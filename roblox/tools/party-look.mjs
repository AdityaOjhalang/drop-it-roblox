// Draws the party scene and screens from what Look and Hud really build: they run in luau.exe on a stand-in for Roblox
// (party-shim.luau), the fall comes from the web simulation. FOR PROPORTIONS ONLY: no Roblox light, materials or particles.
//   node roblox/tools/party-look.mjs [harbour-house|brick-house]     pictures in roblox/out/party-look/
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROBLOX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PRO = path.join(ROBLOX, '../pro'), OUT = path.join(ROBLOX, 'out/party-look');
const house = process.argv[2] ?? 'harbour-house';
const { createRun, getBuilding, loadSim } = await import(pathToFileURL(path.join(PRO, 'src/sim/index.js')));
const { chromium } = await import(pathToFileURL(path.join(PRO, 'node_modules/playwright-core/index.mjs')));
fs.mkdirSync(OUT, { recursive: true });

// 1. a fall, computed by the web simulation -----------------------------------------------------------------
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
const NAMES = 'Vector3,Vector2,CFrame,Color3,UDim,UDim2,NumberRange,NumberSequence,NumberSequenceKeypoint,ColorSequence,TweenInfo,Instance,Random,Enum,game,workspace';
const files = { ...Object.fromEntries(fs.readdirSync(path.join(ROBLOX, 'shared')).map((f) => [f.replace('.luau', ''), 'shared'])), House: 'client', Playback: 'client', Style: 'party/shared', Street: 'party/client', Look: 'party/client', Hud: 'party/client', HudLayout: 'party/client' };
const modules = Object.entries(files).map(([n, d]) =>
  `MODULES.${n} = function(require, script, R)\nlocal ${NAMES} = ${NAMES.split(',').map((k) => 'R.' + k).join(',')}\n${fs.readFileSync(path.join(ROBLOX, d, `${n}.luau`), 'utf8').replace(/^--!strict/, '').replace(/^export type /gm, 'type ')}\nend`);
const driver = fs.readFileSync(path.join(ROBLOX, 'tools/party-look.luau'), 'utf8');
const data = `local NOW = 0\nlocal HOUSE = "${house}"\nlocal BOMBS = {${bombs.map((m) => `"${m.id}"`).join(',')}}\nlocal PICTURES = {${pictures.join(',\n')}}\nlocal EVENTS = {${events.map((e) => `{${e[0]},"${e[1]}",${e[2]}}`).join(',')}}`;
const bundle = path.join(OUT, 'bundle.luau');
fs.writeFileSync(bundle, [fs.readFileSync(path.join(ROBLOX, 'tools/party-shim.luau'), 'utf8'), ...modules, data, driver].join('\n'));
const said = execFileSync(path.join(ROBLOX, '../tools/bin/luau/luau.exe'), [bundle], { encoding: 'utf8', maxBuffer: 1 << 29 });
const got = { scenes: {}, screens: [] };
for (const line of said.split(/\r?\n/)) {
  const m = line.match(/^(SCENE|SCREEN|COUNT) (\S+) (.*)$/);
  if (!m) { if (line) console.log(line); continue; }
  if (m[1] === 'SCENE') got.scenes[m[2]] = JSON.parse(m[3]);
  else if (m[1] === 'SCREEN') got.screens.push({ name: m[2], ...JSON.parse(m[3]) });
  else got[m[2]] = JSON.parse(m[3]);
}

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
window.draw = (parts, labels, view, w, h) => {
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
  const camera = new T.PerspectiveCamera(view.fov ?? 70, w / h, 0.5, 4000);
  camera.position.set(...view.from); camera.up.set(...(view.up ?? [0, 1, 0])); camera.lookAt(...view.to); camera.updateMatrixWorld();
  renderer.render(scene, camera);
  const hud = document.getElementById('hud'); hud.innerHTML = '';
  for (const l of labels) { const v = new T.Vector3(...l.p).project(camera); if (v.z > 1) continue;
    const d = document.createElement('div'); d.textContent = l.text; d.style.cssText = 'position:absolute;transform:translate(-50%,-50%);color:#fff;-webkit-text-stroke:5px #14161c;paint-order:stroke fill;font-size:' + Math.round(l.studs * h / 2 / Math.tan(camera.fov * Math.PI / 360) / camera.position.distanceTo(new T.Vector3(...l.p)) + l.px) * 0.86 + 'px';
    d.style.left = (v.x + 1) / 2 * w + 'px'; d.style.top = (1 - v.y) / 2 * h + 'px'; hud.appendChild(d); }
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

const top = B.grid.levels.at(-1) * 3.5;
const VIEWS = {
  start: { from: [46, 30, 176], to: [-2, top * 0.36, 20] },
  inside: { from: [-40, 6, 19], to: [6, 6, -8] },
  behind: { from: [-170, 110, -170], to: [0, 10, 20] },
  top: { from: [0, 430, 40], to: [0, 0, 39], up: [0, 0, -1], fov: 55 },
  phone: { from: [0, 26, 168], to: [0, 20, 40] },
};
const shot = async (file, scene, view, w, h, screen) => {
  await page.setViewportSize({ width: w, height: h });
  const s = got.scenes[scene];
  await page.evaluate(([parts, labels, v, w, h]) => window.draw(parts, labels, v, w, h), [s.parts, s.labels, view, w, h]);
  if (screen) await page.evaluate(([items, d]) => window.screen2(items, d), [screen.items, screen.device]);
  await page.screenshot({ path: path.join(OUT, `${file}.png`) });
};
const made = [];
for (const [name, scene, view] of [['start', 'throw', 'start'], ['inside', 'throw', 'inside'], ['phone', 'throw', 'phone'], ['ready', 'ready', 'start'], ['behind', 'throw', 'behind'], ['top', 'ready', 'top'], ['fall-1', 'fall1', 'start'], ['fall-2', 'fall2', 'start'], ['fall-3', 'fall3', 'start'], ['spot', 'spot', 'start']]) {
  await shot(`${house}-${name}`, scene, VIEWS[view], 1280, 720);
  made.push(`${house}-${name}`);
}
for (const s of got.screens) {
  await shot(`screen-${s.name}`, s.scene, VIEWS.phone, s.device.w, s.device.h, s);
  made.push(`screen-${s.name}`);
}
// all screens on one sheet, to look at them together
const sheet = `<body style="margin:0;background:#222;width:1720px;display:flex;flex-wrap:wrap;gap:8px;padding:8px;font:14px Arial;color:#fff">${got.screens.map((s) => `<div>${s.name}<br><img width="844" src="data:image/png;base64,${fs.readFileSync(path.join(OUT, `screen-${s.name}.png`)).toString('base64')}"></div>`).join('')}</body>`;
await page.setViewportSize({ width: 1720, height: 600 });
await page.setContent(sheet);
await page.screenshot({ path: path.join(OUT, 'screens.png'), fullPage: true });
await browser.close();
console.log(made.length + 1, 'pictures in', OUT);
console.log(JSON.stringify(got.counts));

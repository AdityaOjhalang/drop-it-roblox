// node roblox/tools/hidden-pictures.mjs   draws what a client had on its screen in the last hidden-game run (parts and panels).
// Not Roblox pictures: only shapes, places and colours, to find mistakes while the PC is locked. -> out/look/*.png
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { OUT, RAW, ROBLOX } from './studio-lib.mjs';
const { chromium } = createRequire(path.join(ROBLOX, '../pro/package.json'))('playwright-core');
const dir = path.join(OUT, 'look'); fs.mkdirSync(dir, { recursive: true });
const { results } = JSON.parse(fs.readFileSync(path.join(RAW, 'hidden-game.json'), 'utf8')), file = (s) => path.join(dir, `${s.replace(/[^a-z0-9.]+/gi, '-')}.png`);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11'] });
try {
  for (const l of results.filter((x) => x.kind === 'layout')) {
    const p = await b.newPage({ viewport: { width: l.w, height: l.h } });
    await p.setContent(`<body style="margin:0;background:#9bb;font-family:sans-serif">${l.list.map(([x, y, w, h, bg, bt, t, c, s, al, fits]) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;overflow:hidden;white-space:pre-wrap;background:#${bg}${Math.round((1 - bt) * 255).toString(16).padStart(2, '0')};${t !== undefined ? `color:#${c};font-size:${s * 0.8}px;text-align:${al.toLowerCase()};${fits ? '' : 'outline:2px solid red;'}` : ''}">${t ? esc(t) : ''}</div>`).join('')}`);
    await p.screenshot({ path: file(`gui ${l.name}`) }); await p.close();
  }
  const three = fs.readFileSync(path.join(ROBLOX, '../pro/node_modules/three/build/three.module.js'), 'utf8'), core = fs.readFileSync(path.join(ROBLOX, '../pro/node_modules/three/build/three.core.js'), 'utf8');
  for (const x of results.filter((x) => x.kind === 'parts')) {
    const p = await b.newPage({ viewport: { width: 1100, height: 620 } }); p.on('pageerror', (e) => console.log(e.message));
    await p.route('http://look/**', (r) => { const u = r.request().url(); r.fulfill(u.endsWith('three.module.js') ? { contentType: 'text/javascript', body: three } : u.endsWith('three.core.js') ? { contentType: 'text/javascript', body: core } : { contentType: 'text/html', body: '<body style="margin:0">' }); });
    await p.goto('http://look/');
    await p.evaluate(async ({ list, camera }) => {
      const T = await import('http://look/three.module.js'), S = new T.Scene(), r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1100, 620); r.shadowMap.enabled = true; document.body.append(r.domElement);
      S.background = new T.Color('#a9cbe6'); S.add(new T.HemisphereLight('#dfefff', '#998', 1.6)); const sun = new T.DirectionalLight('#fff4dd', 3); sun.position.set(120, 200, 160); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, far: 600 }); S.add(sun);
      for (const [c, s, col, tr] of list) { const m = new T.Mesh(new T.BoxGeometry(...s), new T.MeshStandardMaterial({ color: '#' + col, transparent: tr > 0, opacity: 1 - tr, roughness: 0.8 })); m.matrixAutoUpdate = false; m.matrix.set(c[3], c[4], c[5], c[0], c[6], c[7], c[8], c[1], c[9], c[10], c[11], c[2], 0, 0, 0, 1); m.castShadow = m.receiveShadow = true; S.add(m); }
      const cam = new T.PerspectiveCamera(60, 1100 / 620, 0.5, 3000); cam.matrixAutoUpdate = false; const v = camera; cam.matrix.set(v[3], v[4], v[5], v[0], v[6], v[7], v[8], v[1], v[9], v[10], v[11], v[2], 0, 0, 0, 1); cam.updateMatrixWorld(true); r.render(S, cam);
    }, x);
    await p.screenshot({ path: file(`3d ${x.name}`) }); await p.close();
  }
} finally { await b.close(); }
console.log(fs.readdirSync(dir).join(' '));

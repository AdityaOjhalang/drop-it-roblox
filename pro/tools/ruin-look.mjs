// Pictures of src/look/ruin.js alone, on a plain house shell that is cut open: out/ruin/<case>-<moment>.jpg and out/ruin/sheet.jpg
//   node tools/turn.mjs node tools/ruin-look.mjs
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

mkdirSync('out/ruin', { recursive: true });
const entry = `
import * as THREE from 'three';
import { makeCut, CUT_GLSL } from './src/look/cut.js';
import { makeRuin } from './src/look/ruin.js';
const CASES = { bakery: { L: 14, H: 6, D: 10, at: 6, power: 0.9, seed: 5, style: 'brick' }, school: { L: 14, H: 9, D: 12, at: 9, power: 0.6, seed: 11, style: 'brick' }, offices: { L: 40, H: 20, D: 18, at: 18, power: 1, seed: 23, style: 'concrete' } };
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(960, 600); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement);
window.look = (name, t, view) => {
  const o = CASES[name], cut = makeCut(o), scene = new THREE.Scene(); scene.background = new THREE.Color('#9fc0dd');
  scene.add(new THREE.HemisphereLight('#dfeeff', '#8a7a66', 1.6));
  const sun = new THREE.DirectionalLight('#fff1d8', 3); sun.position.set(o.L * 0.2 + 14, 30, 26); sun.target.position.set(o.L / 2, 0, -o.D / 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35 }); sun.shadow.bias = -0.0005; scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#8d8a84', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const shell = new THREE.MeshStandardMaterial({ color: o.style === 'brick' ? '#a8563f' : '#b9b7b0', roughness: 0.9, side: THREE.FrontSide });
  shell.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\\nvarying vec3 vCutP;').replace('#include <begin_vertex>', '#include <begin_vertex>\\nvCutP = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\\nvarying vec3 vCutP;\\n' + CUT_GLSL).replace('#include <clipping_planes_fragment>', 'if (-vCutP.z < cutDepth(vCutP.xy, vec4(' + [cut.at, cut.half, cut.deep, cut.ph].map((v) => v.toFixed(5)).join() + '), ' + o.H.toFixed(3) + ') - 0.001) discard;'); };
  shell.customProgramCacheKey = () => name;
  const house = new THREE.Mesh(new THREE.BoxGeometry(o.L, o.H, o.D), shell); house.position.set(o.L / 2, o.H / 2, -o.D / 2); house.castShadow = true; scene.add(house);
  const ruin = makeRuin(cut, { style: o.style, seed: o.seed }); scene.add(ruin.group); ruin.pose(t);
  const cam = new THREE.PerspectiveCamera(42, 1.6, 0.1, 400), s = Math.max(o.L * 0.8, o.H * 1.7), [a, h] = view; cam.position.set(o.at + Math.sin(a) * s * 1.5, o.H * h, -o.D * 0.3 + Math.cos(a) * s * 1.5); cam.lookAt(o.at, o.H * 0.42, -o.D * 0.3);
  r.render(scene, cam);
  let tris = 0, meshes = 0; ruin.group.traverse((m) => { if (m.isMesh) { meshes++; tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.count ?? 1); } });
  return { tris, meshes };
};`;
const { outputFiles } = await build({ stdin: { contents: entry, resolveDir: '.' }, bundle: true, format: 'esm', write: false });
writeFileSync('out/ruin/page.html', `<body style="margin:0"><script type="module">${outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 600 } });
let bad = 0; p.on('pageerror', (e) => { bad++; console.log('ERROR', e.stack.slice(0, 600)); }); p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('ERROR', m.text().slice(0, 600)); } });
await p.goto(pathToFileURL(resolve('out/ruin/page.html')).href); await p.waitForFunction(() => window.look, null, { timeout: 15000 });
const cells = [];
for (const name of ['bakery', 'school', 'offices']) for (const [when, t, view] of [['a-falling', 0.45, [0.5, 1]], ['b-falling', 1.0, [0.5, 1]], ['c-end', 9, [0.5, 1]], ['d-end-front', 9, [-0.25, 0.45]]]) {
  const s = await p.evaluate(([n, a, v]) => window.look(n, a, v), [name, t, view]);
  await p.screenshot({ path: `out/ruin/${name}-${when}.jpg`, type: 'jpeg', quality: 88 }); cells.push(`<img src="${name}-${when}.jpg" width="640">`);
  if (when === 'c-end') console.log(name, JSON.stringify(s));
}
writeFileSync('out/ruin/sheet.html', `<body style="margin:0;width:2560px;display:flex;flex-wrap:wrap">${cells.join('')}`);
await p.setViewportSize({ width: 2560, height: 1200 }); await p.goto(pathToFileURL(resolve('out/ruin/sheet.html')).href); await p.screenshot({ path: 'out/ruin/sheet.jpg', type: 'jpeg', quality: 85 });
await b.close(); console.log(bad ? `${bad} errors` : 'no errors'); process.exitCode = bad ? 1 : 0;

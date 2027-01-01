// Shaders, shapes and pictures of a scene are made ready for the card a few at a time. The first draw of everything at once stops the page for seconds.
import * as THREE from 'three';
import { breath } from './breath.js';
import { isPhone } from './quality.js';

const LAYER = 31;
/** A shader error is still told by the browser itself; asking for it after each program makes the page wait for the card three times. */
export const quiet = (renderer) => { renderer.debug.checkShaderErrors = false; };
const root = (list) => ({ traverse: (f) => list.forEach(f), traverseVisible() {} }); // what the compiler of three walks through
const drawn = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material;

/** the programs of these things, in the light of this scene, for the picture `target` (null: the screen). The card makes them beside the page */
export async function compileAll(renderer, list, camera, scene, target, tell = () => {}) {
  const waits = [], most = isPhone() ? 6 : 3; // behind a phone's first photo nothing else draws: a longer queue saves a fifth of the wait
  // too many at once fill the queue of the card, and then every call waits, also those of the city
  for (let i = 0; i < list.length; i += 4) {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    waits.push(renderer.compileAsync(root(list.slice(i, i + 4)), camera, scene));
    renderer.setRenderTarget(before);
    if (waits.length > most) await waits.shift();
    tell(i / list.length);
    await breath();
  }
  await Promise.all(waits);
}

const things = (scene) => { const list = []; scene.traverse((o) => { if (drawn(o)) list.push(o); }); return list; };
/** the programs of a whole scene. One of each kind is enough */
export async function compileScene(renderer, scene, camera, tell) {
  const seen = new Set(), tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  await compileAll(renderer, things(scene).filter((o) => { const k = `${[].concat(o.material).map((m) => m.uuid)} ${!!o.isInstancedMesh} ${!!o.instanceColor} ${o.receiveShadow} ${Object.keys(o.geometry?.attributes ?? {})}`; return !seen.has(k) && seen.add(k); }), camera, scene, tiny);
  tiny.dispose();
}

/** everything of a scene, also what is hidden or has nothing to draw yet: compiled, then drawn once into a tiny picture, in pieces */
export async function warmUp(renderer, scene, camera, alive = () => true, tell) {
  await compileScene(renderer, scene, camera, tell);
  const list = things(scene), lights = [];
  scene.updateMatrixWorld();
  scene.traverse((o) => { if (o.isLight) lights.push(o); });
  const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const eye = camera.clone(); // it sees only the piece at hand
  eye.layers.set(LAYER);
  let n = 4;
  for (let i = 0; i < list.length && alive();) {
    const undo = [], piece = list.slice(i, i += n), t0 = performance.now();
    for (const o of lights) { const m = o.layers.mask; o.layers.enable(LAYER); undo.push(() => { o.layers.mask = m; }); }
    for (const o of piece) {
      const g = o.geometry, was = { mask: o.layers.mask, culled: o.frustumCulled, count: o.count, instances: g?.instanceCount };
      o.layers.enable(LAYER); o.frustumCulled = false;
      if (o.isInstancedMesh && !o.count) o.count = 1;
      if (g?.isInstancedBufferGeometry && !g.instanceCount) g.instanceCount = 1;
      const hidden = []; for (let p = o; p; p = p.parent) if (!p.visible) { hidden.push(p); p.visible = true; }
      undo.push(() => { o.layers.mask = was.mask; o.frustumCulled = was.culled; if (o.isInstancedMesh) o.count = was.count; if (g?.isInstancedBufferGeometry) g.instanceCount = was.instances; for (const p of hidden) p.visible = false; });
    }
    const before = renderer.getRenderTarget(), shadows = renderer.shadowMap.needsUpdate;
    renderer.setRenderTarget(tiny);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, eye);
    renderer.shadowMap.needsUpdate = shadows;
    renderer.setRenderTarget(before);
    for (const back of undo.reverse()) back();
    const ms = performance.now() - t0;
    n = ms > 12 ? Math.max(1, n >> 1) : ms < 5 ? n * 2 : n;
    await breath();
  }
  tiny.dispose();
}

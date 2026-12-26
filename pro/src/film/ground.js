// What stands around the house, as one height for every square metre: the picture of the place from straight above, taken once.
// Trees, lamps, fences and houses count as solid from the ground up. The director asks only this table, never the scene.
import * as THREE from 'three';

const X0 = -170, Z0 = -130, W = 340, H = 340, FINE = 4, TOP = 63.75; // metres; pictures per metre; higher things count as this high

export function readGround(renderer, scene) {
  const n = scene.children.findIndex((o) => o.userData.setGoal);
  const stay = [scene.children[n], scene.children[n + 1]]; // the site, and the blast screens that the view puts right after it
  const target = new THREE.WebGLRenderTarget(W * FINE, H * FINE, { depthBuffer: true });
  const eye = new THREE.OrthographicCamera(X0, X0 + W, -Z0, -(Z0 + H), 1, 900);
  eye.position.set(0, 500, 0); eye.up.set(0, 0, -1); eye.lookAt(0, 0, 0);
  const paint = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { lean: { value: 0 } }, // a thin fence has no width from above: in the second picture everything leans by up to 0.8 m
    vertexShader: 'uniform float lean; varying float vY; void main() { vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n p = modelMatrix * p; vY = p.y; p.xz += lean * clamp(p.y, 0.0, 3.0); gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying float vY; void main() { gl_FragColor = vec4(clamp(vY / ${TOP.toFixed(2)}, 0.0, 1.0), 0.0, 0.0, 1.0); }`,
  });
  const was = scene.children.map((o) => o.visible), old = { sky: scene.background, fog: scene.fog, paint: scene.overrideMaterial, target: renderer.getRenderTarget(), shadow: renderer.shadowMap.needsUpdate, tint: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  scene.children.forEach((o) => { o.visible = stay.includes(o) && o.visible; });
  Object.assign(scene, { background: null, fog: null, overrideMaterial: paint });
  renderer.shadowMap.needsUpdate = false;
  renderer.setClearColor(0, 1);
  renderer.setRenderTarget(target);
  const wipe = renderer.autoClear;
  renderer.clear();
  renderer.autoClear = false;
  for (const lean of [0, 0.26]) { paint.uniforms.lean.value = lean; paint.uniformsNeedUpdate = true; renderer.render(scene, eye); } // the higher point wins
  renderer.autoClear = wipe;
  const px = new Uint8Array(W * FINE * H * FINE * 4);
  renderer.readRenderTargetPixels(target, 0, 0, W * FINE, H * FINE, px);
  renderer.setRenderTarget(old.target); renderer.setClearColor(old.tint, old.alpha);
  renderer.shadowMap.needsUpdate = old.shadow;
  Object.assign(scene, { background: old.sky, fog: old.fog, overrideMaterial: old.paint });
  scene.children.forEach((o, i) => { o.visible = was[i]; });
  target.dispose(); paint.dispose();
  const data = new Uint8Array(W * H);
  for (let y = 0; y < H * FINE; y++) { // the first row of a picture is its lower edge: the far +z side
    const j = H - 1 - (y / FINE | 0);
    for (let x = 0; x < W * FINE; x++) { const v = px[(y * W * FINE + x) * 4], k = j * W + (x / FINE | 0); if (v > data[k]) data[k] = v; }
  }
  return { x0: X0, z0: Z0, w: W, h: H, unit: TOP / 255, data };
}

/** Every shader is ready before the plunger comes up, also of the effects that are only seen later. */
export function warmShaders(renderer, scene, camera) {
  const picture = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), was = renderer.getRenderTarget(); // the effects draw into such a picture, not on the screen
  renderer.setRenderTarget(picture);
  renderer.compile(scene, camera);
  renderer.setRenderTarget(was);
  picture.dispose();
}

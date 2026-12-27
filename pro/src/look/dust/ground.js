// Where do houses stand? A coarse map from the triangles of the scene, so the dust front goes round them.
const CELL = 1.5;

/** wide: the dust of the highest tower runs further, between larger houses */
export function houseMap(scene, halfW, halfD, wide = false) {
  const HALF = wide ? 210 : 100, N = Math.ceil((HALF * 2) / CELL), BIG = wide ? 75 : 30;
  const map = new Uint8Array(N * N);
  const cell = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));
  scene.updateMatrixWorld();
  scene.traverseVisible((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position, index = o.geometry.index, e = o.matrixWorld.elements;
    const n = (index ? index.count : pos.count) / 3;
    for (let t = 0; t < n; t++) {
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, top = -1e9;
      for (let c = 0; c < 3; c++) {
        const i = index ? index.getX(t * 3 + c) : t * 3 + c, x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
        minX = Math.min(minX, wx); maxX = Math.max(maxX, wx); minZ = Math.min(minZ, wz); maxZ = Math.max(maxZ, wz); top = Math.max(top, wy);
      }
      if (top < 3.5 || top > 90 || maxX - minX > BIG || maxZ - minZ > BIG || maxX < -HALF || minX > HALF || maxZ < -HALF || minZ > HALF) continue;
      for (let k = cell(minZ); k <= cell(maxZ); k++) for (let i = cell(minX); i <= cell(maxX); i++) map[k * N + i] = 1;
    }
  });
  return (x, z) => !(Math.abs(x) < halfW + 4 && Math.abs(z) < halfD + 4) && Math.abs(x) < HALF && Math.abs(z) < HALF && map[cell(z) * N + cell(x)] === 1;
}

// The inside of a torn-open neighbour: the same every time, nothing in the air at the end, nothing where the house is gone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeCut } from '../src/look/cut.js';
import { makeRuin } from '../src/look/ruin.js';

const CASES = { bakery: [{ L: 14, H: 6, D: 10, at: 6, power: 0.9, seed: 5 }, 'brick'], school: [{ L: 14, H: 9, D: 12, at: 9, power: 0.6, seed: 11 }, 'brick'], offices: [{ L: 40, H: 20, D: 18, at: 18, power: 1, seed: 23 }, 'concrete'], corner: [{ L: 14, H: 6, D: 10, at: 0.5, power: 0.4, seed: 2 }, 'brick'] };
const all = (r) => r.group.children.filter((m) => m.isInstancedMesh).map((m) => [...m.instanceMatrix.array]);
for (const [name, [o, style]] of Object.entries(CASES)) test(name, () => {
  const cut = makeCut(o), r = makeRuin(cut, { style, seed: o.seed }), twin = makeRuin(cut, { style, seed: o.seed });
  r.pose(1); const one = all(r); r.pose(3); r.pose(1); assert.deepEqual(all(r), one); twin.pose(1); assert.deepEqual(all(twin), one);
  r.pose(9);
  for (const m of r.group.children.filter((c) => c.isInstancedMesh)) for (let i = 0; i < m.count; i++) { const [x, y, z] = m.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15); assert.ok(Number.isFinite(x) && y >= 0 && y < Math.max(3.2, o.H * 0.6) && z < 9 && z > -o.D, `${m.name} ${i}: ${x} ${y} ${z}`); }
  let tris = 0; for (const m of r.group.children) tris += ((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3) * (m.count ?? 1);
  assert.ok(r.group.children.length <= 10 && tris < 40000, `${tris} triangles`);
  const p = r.group.children.find((m) => m.name === 'rooms').geometry.attributes.position;
  for (let i = 0; i < p.count; i++) assert.ok(-p.getZ(i) > cut.depth(p.getX(i), p.getY(i)) - 0.6, `a room stands in the hole at ${p.getX(i)} ${p.getY(i)} ${p.getZ(i)}`);
});

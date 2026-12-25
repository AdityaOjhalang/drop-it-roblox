// A simple tall building in the load model's data format, only to look at and to measure: the first upper storey of
// the given building, repeated. It cannot be fired.
export function standIn(building, storeys) {
  const H = building.grid.height, bodies = [], members = [], index = new Map();
  const rename = (id, s) => (id.startsWith('F') ? id.replace(/^F\d+/, `F${s + 1}`) : id.replace(/-\d+$/, `-${s}`));
  const up = (pos, k) => [pos[0], pos[1] + k * H, pos[2]];
  for (let s = 0; s < storeys; s++) {
    const t = s ? 1 : 0;
    building.bodies.forEach((o, i) => {
      if (o.storey !== t) return;
      index.set(`${i}/${s}`, bodies.length);
      bodies.push({ ...o, id: rename(o.id, s), storey: s, pos: up(o.pos, s - t) });
    });
    for (const m of building.members) {
      if (m.storey === t) members.push({ ...m, id: rename(m.id, s), storey: s, pos: up(m.pos, s - t), body: index.get(`${m.body}/${s}`) ?? -1 });
    }
  }
  return { ...building, id: 'stand-in', grid: { ...building.grid, storeys }, bodies, members };
}

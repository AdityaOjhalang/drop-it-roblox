export function explain(x) {
  const { BUILDING, poses, tick, stride, smashed, absent, moving } = x;
  let cx = 0, cz = 0, all = 0, zone = 0, spread = 0, foot = 0;
  const z = BUILDING.zones[x.plan.goal ?? 'footprint'], f = BUILDING.zones.footprint;
  BUILDING.bodies.forEach((b, i) => {
    if (absent[i]) return;
    const p = tick * stride + i * 7, px = poses[p], pz = poses[p + 2];
    all += b.mass; cx += b.mass * (px - b.pos[0]); cz += b.mass * (pz - b.pos[2]);
    if (px > z.x0 && px < z.x1 && pz > z.z0 && pz < z.z1) zone += b.mass;
    if (px > f.x0 && px < f.x1 && pz > f.z0 && pz < f.z1) foot += b.mass;
  });
  return { dx: cx / all, dz: cz / all, inZonePct: zone / all * 100, foot: foot / all * 100 };
}

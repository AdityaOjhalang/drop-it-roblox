// Pure game-value blast power, salvo budgeting (for 30 charges/s), deterministic per-blast variation,
// and facade-opening jet geometry. Zero real-world explosive values.
import { seeded } from '../geo.js';

/** What kind of blast it is, for the eye only. Neighbours in a salvo never get the same one.
 * size, fire; flash: how bright; bursts (round: share of ball-shaped ones, wide, tall), jets (reach), soot: dark smoke above; streaks of grit; dusty */
const CALM = { size: 0.75, fire: 0.16, smoke: '#a39c91' };
const LOOKS = [
  { size: 1.18, fire: 1.3, flash: 1.0, bursts: 2, round: 0.5, wide: 1.1, tall: 1.05, jets: 1, reach: 0.9, soot: 1, streaks: 2, dusty: 0.9, smoke: '#5d554c' }, // a ball of fire
  { size: 0.86, fire: 0.75, flash: 1.3, bursts: 0, round: 0, wide: 1, tall: 1, jets: 1, reach: 0.75, soot: 0, streaks: 5, dusty: 1.0, smoke: '#857c6f' }, // nearly all flash and grit
  { size: 1.02, fire: 0.95, flash: 0.9, bursts: 1, round: 0.3, wide: 0.78, tall: 1.5, jets: 0, reach: 1, soot: 2, streaks: 1, dusty: 0.85, smoke: '#35322f' }, // a tall column of thick smoke
  { size: 0.98, fire: 1.3, flash: 1.15, bursts: 0, round: 0, wide: 1, tall: 1, jets: 2, reach: 1.35, soot: 1, streaks: 3, dusty: 0.95, smoke: '#5d554c' }, // tongues far out to the side
  { size: 1.08, fire: 0.6, flash: 0.75, bursts: 1, round: 0, wide: 1.55, tall: 0.72, jets: 1, reach: 0.8, soot: 0, streaks: 3, dusty: 1.35, smoke: '#857c6f' }, // low and broad, full of dust
];

/** Pre-index building openings (windows/facade bays) and member metadata for fast per-blast lookup. */
export function createBlastContext(H) {
  const halfW = H.size.w / 2, halfD = H.size.d / 2;
  const isBrick = H.bodies.filter((b) => b.kind === 'wall' && b.material === 'brick').length >= 12;
  const isSky = H.size.h >= 110 || !!H.belts;
  const isTower = H.size.h >= 50;
  const isTall = H.size.h >= 28;

  // Member lookup by id (from H.members -> body, kind, charges, strength)
  const memberInfo = new Map();
  if (H.members) {
    for (const [id, m] of H.members) {
      const b = H.bodies[m.body];
      memberInfo.set(id, {
        kind: b?.kind ?? 'column',
        mass: b?.mass ?? 12,
        storey: b?.storey ?? 0,
        pos: b?.pos ?? [0, 1.5, 0],
        size: b?.size ?? [0.6, 3.2, 0.6],
      });
    }
  }

  // Group windows by storey for fast opening-jet & ledge-dust lookup
  const windowsByStorey = new Map();
  for (const w of H.windows ?? []) {
    let arr = windowsByStorey.get(w.f);
    if (!arr) windowsByStorey.set(w.f, (arr = []));
    arr.push(w);
  }

  // Precompute facade ledges (spandrel/slab edges & balcony lips) per storey for shockwave ledge-dust jumps
  const ledges = [];
  const levels = H.levels ?? [0, H.size.h];
  for (let f = 1; f < levels.length; f++) {
    const y = levels[f];
    if (y > H.size.h - 0.8) continue; // never above roof top (keeps mid-fall roof dust check clean)
    const step = isSky ? 4.2 : isTower ? 3.4 : 2.8;
    for (let x = -halfW + 1.0; x <= halfW - 1.0; x += step) {
      ledges.push({ f, x, y, z: halfD + 0.12, nx: 0, nz: 1 });
      ledges.push({ f, x, y, z: -halfD - 0.12, nx: 0, nz: -1 });
    }
    for (let z = -halfD + 1.0; z <= halfD - 1.0; z += step) {
      ledges.push({ f, x: halfW + 0.12, y, z, nx: 1, nz: 0 });
      ledges.push({ f, x: -halfW - 0.12, y, z, nx: -1, nz: 0 });
    }
  }

  // Charge type map from optional plan (memberId + tick -> 'cut' | 'push')
  let chargeTypes = new Map();
  let memberChargeCount = new Map();
  let blastDensity = new Map(); // tick-bucket -> count of blasts in that 200ms window
  let seq = 0;

  function setRun(run, plan = null) {
    chargeTypes = new Map();
    memberChargeCount = new Map();
    blastDensity = new Map();
    seq = 0;
    if (plan?.charges) {
      for (const c of plan.charges) {
        const tick = (run?.fireTick ?? 30) + Math.round((c.delay ?? 0) * 10) * 6;
        chargeTypes.set(`${c.id}@${tick}`, c.type);
        if (!chargeTypes.has(c.id)) chargeTypes.set(c.id, c.type);
        memberChargeCount.set(c.id, (memberChargeCount.get(c.id) ?? 0) + 1);
      }
    }
    if (run?.events) {
      for (const e of run.events) {
        if (e.type !== 'blast') continue;
        if (!plan && e.member) memberChargeCount.set(e.member, (memberChargeCount.get(e.member) ?? 0) + 1);
        const bucket = Math.floor(e.tick / 12); // 200 ms bins
        blastDensity.set(bucket, (blastDensity.get(bucket) ?? 0) + 1);
      }
    }
  }

  /**
   * Compute pure game-value blast descriptor:
   * - Single light cut charge stays compact (power ~0.58): force must be earned!
   * - Push charges, heavy core charges, and tight multi-charge salvos scale up powerfully.
   * - Budget factor gracefully throttles per-charge particle count during 30-charge/s barrages
   *   so frame times stay smooth (< 50 ms max, > 60 fps at 1920x1080).
   */
  function describe(ev, camPos) {
    const id = ev.member ?? '';
    const info = memberInfo.get(id);
    const tick = ev.tick ?? 0;
    const chargeType = chargeTypes.get(`${id}@${tick}`) ?? chargeTypes.get(id) ?? 'cut';
    const onSameMember = memberChargeCount.get(id) ?? 1;
    const bucket = Math.floor(tick / 12);
    const salvo = (blastDensity.get(bucket) ?? 1)
      + 0.45 * (blastDensity.get(bucket - 1) ?? 0)
      + 0.45 * (blastDensity.get(bucket + 1) ?? 0);

    let basePower = chargeType === 'push' ? 1.16 : 0.62;
    if (info?.kind === 'core' || onSameMember >= 2) basePower *= 1.24;
    else if (info?.kind === 'wall') basePower *= 1.08;
    else if (info?.kind === 'partition') basePower *= 0.72;

    // Salvo synergy: a lone charge stays visibly small; 4+ coordinated charges feel big and striking
    const salvoBoost = salvo <= 1.2 ? 0.88 : Math.min(1.38, 0.94 + Math.log2(salvo) * 0.14);
    const power = Math.max(0.45, Math.min(1.65, basePower * salvoBoost * (ev.strength ?? 1)));

    // Particle budget factor: 1.0 for normal salvos, scales down smoothly when 15-30+ charges fire in 1 s
    const budget = salvo <= 4 ? 1.0 : Math.max(0.32, Math.pow(4 / salvo, 0.56));

    // Distance to camera & apparent-scale compensation for tall towers / skyscrapers
    const camDist = Math.hypot(camPos.x - ev.x, camPos.y - ev.y, camPos.z - ev.z);
    const farBoost = isSky
      ? Math.max(1.0, Math.min(3.4, camDist / 48))
      : isTower
        ? Math.max(1.0, Math.min(2.1, camDist / 56))
        : 1.0;

    // Outward direction from building center
    const out = Math.hypot(ev.x / halfW, ev.z / halfD) || 1;
    const ox = ev.x / halfW / out;
    const oz = ev.z / halfD / out;

    // Deterministic unique RNG per blast (never the same picture twice)
    const idx = ++seq;
    const seed = ((Math.round((ev.x + 90) * 13) * 73856093) ^ (Math.round((ev.y + 10) * 17) * 19349663) ^ (Math.round((ev.z + 90) * 19) * 83492791) ^ (idx * 2654435761)) >>> 0;
    const rand = seeded((seed % 99991) + 1);

    // Find 1-3 nearest facade openings on this storey so fire & dark smoke visibly jet out through windows/doors
    const openings = findOpenings(ev.x, ev.y, ev.z, ev.storey ?? info?.storey ?? 0, ox, oz, rand);

    // not every blast is the same picture; a light one has less fire
    const look = salvo <= 1.2 ? LOOKS[[0, 3, 2][(rand() * 3) | 0]] : LOOKS[(idx * 2 + Math.floor(idx / 5)) % 5]; // a lone one is never a poor one
    const size = look.size * rand(1.16, 0.86) * (isSky ? 15 : isTower ? 16 : isTall ? 12 : 10.5) * Math.pow(power, 0.85) * farBoost * (1 + 0.3 * Math.max(0, Math.min(1, (salvo - 8) / 12))); // many at one moment rise as one wall of fire
    const fire = look.fire * Math.min(1.2, 0.45 + 0.6 * power);
    return {
      // the glass tower is taken down floor by floor: short flashes and pale dust out of a row of windows, no balls of fire high up on it
      size: isSky ? size * CALM.size / farBoost * Math.min(farBoost, 1.5) : size, fire: isSky ? fire * CALM.fire : fire, look, late: salvo <= 1.2 ? 0 : rand(0.09), dusty: look.dusty * rand(1.1, 0.9),
      smoke: isSky ? CALM.smoke : look.smoke, dust: isBrick ? '#6e5648' : '#6d625a',
      x: ev.x, y: ev.y, z: ev.z,
      ox, oz,
      storey: ev.storey ?? info?.storey ?? 0,
      chargeType,
      power,
      budget,
      salvo,
      camDist,
      farBoost,
      openings,
      rand,
      seq: idx,
    };
  }

  function findOpenings(x, y, z, storey, ox, oz, rand) {
    const out = [];
    const list = windowsByStorey.get(storey) ?? [];
    if (list.length) {
      const scored = [];
      for (const w of list) {
        const wx = w.side === 'x+' || w.side === 'x-' ? w.at.x : (w.u0 + w.u1) * 0.5;
        const wz = w.side === 'z+' || w.side === 'z-' ? w.at.z : (w.u0 + w.u1) * 0.5;
        const wy = (w.y0 + w.y1) * 0.5;
        const d = Math.hypot(wx - x, (wy - y) * 1.4, wz - z);
        if (d < (isSky ? 18 : 11.5)) {
          const nx = w.side === 'x+' ? 1 : w.side === 'x-' ? -1 : 0;
          const nz = w.side === 'z+' ? 1 : w.side === 'z-' ? -1 : 0;
          scored.push({ x: wx, y: wy, z: wz, nx, nz, d: d + rand(1.6), // a column stands between two windows: not always the same one
            w: Math.abs(w.u1 - w.u0), h: Math.abs(w.y1 - w.y0) });
        }
      }
      scored.sort((a, b) => a.d - b.d);
      for (const s of scored.slice(0, 3)) out.push(s);
    }
    if (!out.length) {
      // Fallback: project onto nearest exterior facade face
      const distX = Math.abs(halfW - Math.abs(x)), distZ = Math.abs(halfD - Math.abs(z));
      if (distZ <= distX) {
        const nz = z >= -0.2 ? 1 : -1;
        out.push({ x, y: Math.max(0.9, y), z: nz * (halfD + 0.22), nx: 0, nz, d: distZ, w: 3.0, h: 2.2 });
      } else {
        const nx = x >= -0.2 ? 1 : -1;
        out.push({ x: nx * (halfW + 0.22), y: Math.max(0.9, y), z, nx, nz: 0, d: distX, w: 3.0, h: 2.2 });
      }
    }
    // Ensure primary blast direction also vents cleanly if charge is deeply interior
    const distX = halfW - Math.abs(x), distZ = halfD - Math.abs(z);
    if (distX > 0.6 && distZ > 0.6 && out.length === 1) {
      const nz = z >= -0.2 ? 1 : -1;
      const alt = { x: Math.max(-halfW + 1, Math.min(halfW - 1, x)), y: Math.max(1.0, y), z: nz * (halfD + 0.25), nx: 0, nz, d: distZ, w: 3.2, h: 2.2 };
      if (Math.hypot(alt.x - out[0].x, alt.z - out[0].z) > 2.5) out.push(alt);
    }
    return out;
  }

  /** where the dust of a charge comes out: [{ x, y, z, nx, nz, w, h, k: share, late: s, b: body of the wall }] */
  function openings(ev, b) {
    if (!isSky) return b.openings.map((o, i) => ({ ...o, w: Math.min(o.w, 3), k: [1, 0.6, 0.4][i] ?? 0.4, late: i * 0.02 }));
    const y = H.levels[ev.storey] + 1.75, list = windowsByStorey.get(ev.storey) ?? [], r = b.rand, out = [];
    const add = (nx, nz, u, k, late) => {
      const lim = (nx ? halfD : halfW) - 1.5, v = Math.max(-lim, Math.min(lim, u)), x = nx ? nx * (halfW + 0.1) : v, z = nz ? nz * (halfD + 0.1) : v;
      const own = list.find((w) => w.side === (nx ? (nx > 0 ? 'x+' : 'x-') : nz > 0 ? 'z+' : 'z-') && v >= w.u0 - 0.3 && v <= w.u1 + 0.3);
      out.push({ x, y: y + r(0.25, -0.25), z, nx, nz, w: 2.5, h: 2.2, k, late, b: own?.b ?? -1 });
    };
    const ex = Math.abs(ev.x) / halfW, ez = Math.abs(ev.z) / halfD;
    if (Math.max(ex, ez) < 0.6) for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (const s of [-1, 1]) add(nx, nz, s * r(6.5, 1.5), r(0.5, 0.28), 0.03 + r(0.03)); // from the middle of the house it comes out on all sides, weaker and later
    else { const [nx, nz] = ex > ez ? [Math.sign(ev.x), 0] : [0, Math.sign(ev.z)], u = nx ? ev.z : ev.x; add(nx, nz, u - r(1.9, 1.3), r(1.1, 0.75), 0); add(nx, nz, u + r(1.9, 1.3), r(1.1, 0.75), r(0.02)); add(nx, nz, u + (r() < 0.5 ? -1 : 1) * r(4.6, 3.8), r(0.6, 0.3), 0.02); }
    return out;
  }

  return { halfW, halfD, height: H.size.h, isBrick, isSky, isTower, isTall, ledges, setRun, describe, openings };
}

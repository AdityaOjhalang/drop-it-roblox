// What the inspection reads out. The simulation's own result is used as far as it has one; anything it does not
// give is measured here from the final poses and the log, so it only says what really happened.
import { money, windowCauses } from './rules.js';

const SIDE = { 'z+': 'to the front', 'z-': 'to the back', 'x+': 'to the right', 'x-': 'to the left' };
const LAID = {
  'z+': 'The front went first, so it lay down into the car park.',
  'z-': 'The back went first, so it lay down to the back.',
  'x+': 'The right side went first, so it lay down to the right.',
  'x-': 'The left side went first, so it lay down to the left.',
};
const LEANED = {
  'z+': 'It leaned over into the car park while it fell.',
  'z-': 'It leaned over to the back while it fell.',
  'x+': 'It leaned over to the right while it fell.',
  'x-': 'It leaned over to the left while it fell.',
};

/** True only when the earliest structural charges in `plan` (with final delays) actually lie on `side`. */
export function firstChargesOnSide(building, plan, side) {
  if (!side || !plan?.charges?.length || !building?.members?.length) return false;
  const memberMap = new Map(building.members.map((m) => [m.id, m]));
  const struct = plan.charges.filter((c) => {
    const k = memberMap.get(c.id)?.kind;
    return k === 'column' || k === 'core' || k === 'wall';
  });
  if (!struct.length) return false;
  const delays = struct.map((c) => c.delay ?? 0);
  const minD = Math.min(...delays), maxD = Math.max(...delays);
  if (maxD - minD < 0.2) return false;
  const first = struct.filter((c) => (c.delay ?? 0) <= minD + 0.15);
  if (!first.length) return false;
  const { x: xs, z: zs } = building.grid;
  const cx = (xs[0] + xs.at(-1)) / 2, cz = (zs[0] + zs.at(-1)) / 2;
  const halfX = Math.max(1, (xs.at(-1) - xs[0]) / 2), halfZ = Math.max(1, (zs.at(-1) - zs[0]) / 2);
  const mx = avg(first.map((c) => memberMap.get(c.id).pos[0])) - cx;
  const mz = avg(first.map((c) => memberMap.get(c.id).pos[2])) - cz;
  if (side === 'x+') return mx > halfX * 0.25;
  if (side === 'x-') return mx < -halfX * 0.25;
  if (side === 'z+') return mz > halfZ * 0.25;
  if (side === 'z-') return mz < -halfZ * 0.25;
  return false;
}

const hasCore = (standing = [], building) => {
  if (!standing.length) return false;
  const kind = new Map((building?.members ?? []).map((m) => [m.id, m.kind]));
  return standing.some((id) => (kind.get(id) ?? (String(id).startsWith('K') ? 'core' : '')) === 'core');
};

/**
 * Turns the simulation result into ONE plain sentence explaining what decided the fall
 * (no percentages, no lists of member ids) and ONE short "Try this" line.
 * @param building
 * @param res       result from the simulation ({how, side, standing, causes, advice, early})
 * @param m         measured facts ({fallenPct, inZonePct, top, dx, dz, neighbours})
 */
export function summarizeFall(building, res = {}, m = {}, plan = null) {
  const core = hasCore(res.standing, building);
  const how = res.how ?? inferHow(m);
  let summary;
  let fallback;
  if (res.early) {
    summary = 'The preparation took too much away, so it fell before you fired.';
    fallback = 'Weaken less.';
  } else if (how === 'stands') {
    summary = 'Too few supports gave way, so the building stayed up.';
    fallback = 'Charge more supports next to each other.';
  } else if (how === 'partly') {
    summary = core ? 'The core still stood, so part of the building hung on it.' : 'One part still had supports, so only the rest came down.';
    fallback = core ? 'Weaken the core and charge it too.' : 'Charge the supports that still stand.';
  } else if (how === 'turned') {
    summary = core ? 'The core still stood, so the building hung on it.' : 'One side held on longest, so the building twisted around it.';
    fallback = core ? 'Weaken the core and charge it too.' : 'Charge the support that held on longest.';
  } else if (how === 'folded') {
    summary = 'The middle went first and pulled the sides in.';
    fallback = (m.neighbours ?? 0) > 0
      ? 'Paint a slower order, so the middle has time to pull the walls in.'
      : (m.top ?? 0) > 10 ? 'Add charges on an upper floor to break up the top.' : '';
  } else if (how === 'dropped') {
    summary = 'Everything let go at once, so nothing pulled it together.';
    fallback = 'Paint an order from the middle outwards.';
  } else if (how === 'laid') {
    const matched = firstChargesOnSide(building, plan, res.side);
    summary = matched
      ? (LAID[res.side] ?? 'One side went first, so it lay down that way.')
      : (LEANED[res.side] ?? 'It leaned over while it fell.');
    fallback = (m.inZonePct ?? 0) < 70
      ? 'Start the order in the middle to fold it inwards.'
      : 'Start the order on the side you want it to fall towards.';
  } else {
    summary = 'The supports gave way and brought the building down.';
    fallback = '';
  }
  const tryThis = res.advice || fallback;
  return { summary, tryThis };
}

function inferHow(m) {
  const drift = Math.max(Math.abs(m.dx ?? 0), Math.abs(m.dz ?? 0));
  if ((m.fallenPct ?? 0) < 25) return 'stands';
  if ((m.fallenPct ?? 0) < 75) return 'partly';
  if (drift > 2.5) return 'laid';
  if ((m.top ?? 0) < 10) return 'folded';
  return 'dropped';
}

function rotateCorner(pose, p, lx, ly, lz) {
  const qx = pose[p + 3], qy = pose[p + 4], qz = pose[p + 5], qw = pose[p + 6];
  const tx = 2 * (qy * lz - qz * ly), ty = 2 * (qz * lx - qx * lz), tz = 2 * (qx * ly - qy * lx);
  return [
    pose[p] + lx + qw * tx + qy * tz - qz * ty,
    pose[p + 1] + ly + qw * ty + qz * tx - qx * tz,
    pose[p + 2] + lz + qw * tz + qx * ty - qy * tx,
  ];
}

function pieceName(body, floors) {
  const fNames = floors ?? ['ground floor', '1st floor', '2nd floor', '3rd floor', '4th floor', '5th floor'];
  const atFloor = (s) => fNames[Math.max(0, Math.min(fNames.length - 1, s))] ?? `${s}th floor`;
  if (body.kind === 'slab') {
    const label = body.storey + 1 < fNames.length ? fNames[body.storey + 1] : 'roof';
    const hasWall = body.facade?.some((f) => f.material === 'brick');
    return `${hasWall ? 'A wall' : 'A floor'} from the ${label}`;
  }
  if (body.kind === 'wall' || body.kind === 'partition') return `A wall from the ${atFloor(body.storey)}`;
  if (body.kind === 'column') return `A column from the ${atFloor(body.storey)}`;
  if (body.kind === 'core') return `The core from the ${atFloor(body.storey)}`;
  return 'A piece';
}

/** Finds which piece hit each neighbour, when, and where (for both text results and wall damage visuals). */
export function findNeighbourHits(building, run, floors) {
  const res = run.result ?? {};
  const out = [];
  const start = Math.max(0, run.fireTick ?? 0);
  const end = run.ticks ?? 0;
  for (const n of building.neighbours ?? []) {
    const simEntry = res.neighbours?.find((x) => x.id === n.id);
    const simHit = simEntry?.hit ?? null;
    if (simHit !== null && simHit <= 0.01) continue;
    let firstTick = typeof simEntry?.tick === 'number' ? simEntry.tick : -1;
    let firstBody = typeof simEntry?.first === 'number' && simEntry.first >= 0 ? simEntry.first : -1;
    let hitPos = null;
    if (firstBody >= 0 && firstTick >= 0 && firstTick <= end) {
      const pose = run.pose(firstTick), p = firstBody * 7;
      hitPos = [pose[p], Math.max(0.4, Math.min(n.height, pose[p + 1])), pose[p + 2]];
    } else {
      for (let t = start; t <= end; t += 2) {
        const pose = run.pose(t);
        for (let i = 0; i < building.bodies.length; i++) {
          const b = building.bodies[i], p = i * 7;
          const bx = pose[p], by = pose[p + 1], bz = pose[p + 2];
          if (by < -20 || bx < n.x0 - 4 || bx > n.x1 + 4 || bz < n.z0 - 4 || bz > n.z1 + 4) continue;
          const [sx, sy, sz] = b.size;
          for (let c = 0; c < 8; c++) {
            const [x, y, z] = rotateCorner(pose, p, sx * ((c & 1) - 0.5), sy * (((c >> 1) & 1) - 0.5), sz * (((c >> 2) & 1) - 0.5));
            if (x >= n.x0 - 0.2 && x <= n.x1 + 0.2 && z >= n.z0 - 0.2 && z <= n.z1 + 0.2 && y <= n.height + 0.2) {
              if (firstTick < 0) firstTick = t;
              if (firstBody < 0) firstBody = i;
              hitPos = [x, Math.max(0.4, y), z];
              break;
            }
          }
          if (hitPos) break;
        }
        if (hitPos) break;
      }
    }
    const hitVal = simHit ?? (firstBody >= 0 ? 0.2 : 0);
    if (hitVal <= 0.01) continue;
    const causeNeedle = `hit the ${n.name.toLowerCase()}`;
    const simCause = (res.causes ?? []).find((c) => c.text?.toLowerCase().includes(causeNeedle));
    const simWhat = simEntry?.what || (simCause ? simCause.text.split('.')[0].replace(/,\s*only lightly$/i, '') : '');
    const what = simWhat
      || (firstBody >= 0
        ? `${pieceName(building.bodies[firstBody], floors)} hit the ${n.name.toLowerCase()}`
        : `Rubble hit the ${n.name.toLowerCase()}`);
    out.push({
      id: n.id,
      name: n.name,
      hit: hitVal,
      tick: firstTick >= 0 ? firstTick : end,
      body: firstBody,
      pos: hitPos ?? [(n.x0 + n.x1) / 2, Math.min(2.5, n.height * 0.5), (n.z0 + n.z1) / 2],
      what,
    });
  }
  out.sort((a, b) => b.hit - a.hit);
  return out;
}

export function measure(building, run, goal, floors) {
  const pose = run.pose(run.ticks), zone = building.zones[goal];
  let all = 0, inside = 0, slabs = 0, fallen = 0, top = 0, dx = 0, dz = 0;
  building.bodies.forEach((b, i) => {
    const x = pose[i * 7], y = pose[i * 7 + 1], z = pose[i * 7 + 2];
    if (y < -20) return;
    all += b.mass;
    if (x > zone.x0 && x < zone.x1 && z > zone.z0 && z < zone.z1) inside += b.mass;
    if (b.kind !== 'slab') return;
    slabs += b.mass;
    if (b.pos[1] - y > 2.2) fallen += b.mass;
    top = Math.max(top, y + b.size[1] / 2);
    dx += (x - b.pos[0]) * b.mass; dz += (z - b.pos[2]) * b.mass;
  });
  const neighbourHits = findNeighbourHits(building, run, floors);
  const res = run.result ?? {};
  return {
    inZonePct: res.inZonePct ?? (inside / all) * 100,
    fallenPct: res.fallenPct ?? (slabs ? (fallen / slabs) * 100 : 0),
    top, dx: dx / slabs, dz: dz / slabs,
    neighbours: res.neighbours ? res.neighbours.filter((n) => n.hit > 0.1).length : neighbourHits.filter((n) => n.hit > 0.1).length,
    neighbourHits, early: !!res.early,
  };
}

/** Side of the building facing a neighbour box ('x-'|'x+'|'z-'|'z+'). */
function neighbourSide(building, n) {
  const { x: xs, z: zs } = building.grid;
  const cx = (n.x0 + n.x1) / 2, cz = (n.z0 + n.z1) / 2;
  if (n.x1 <= xs[0] + 1) return 'x-';
  if (n.x0 >= xs.at(-1) - 1) return 'x+';
  if (n.z1 <= zs[0] + 1) return 'z-';
  if (n.z0 >= zs.at(-1) - 1) return 'z+';
  return Math.abs(cx) > Math.abs(cz) ? (cx < 0 ? 'x-' : 'x+') : (cz < 0 ? 'z-' : 'z+');
}

function edgeSupports(building, floor, side) {
  const { x: xs, z: zs } = building.grid;
  const onEdge = (m) => {
    if (m.storey !== floor || !m.charges) return false;
    if (side === 'x-') return Math.abs(m.pos[0] - xs[0]) < 0.8;
    if (side === 'x+') return Math.abs(m.pos[0] - xs.at(-1)) < 0.8;
    if (side === 'z-') return Math.abs(m.pos[2] - zs[0]) < 0.8;
    return Math.abs(m.pos[2] - zs.at(-1)) < 0.8;
  };
  const cols = building.members.filter((m) => m.kind === 'column' && onEdge(m));
  if (cols.length) return cols;
  return building.members.filter((m) => (m.kind === 'wall' || m.kind === 'core') && onEdge(m));
}

/**
 * Produces a plan-aware tip from the FIRST missing star (goal -> clean street -> wish).
 * Never tells the player to do something they already did in `plan` / `fired` / `protect`.
 * @returns {{ text: string, step: 'prepare'|'charges'|'order'|'protect'|null, kind: string, cleanJob?: boolean, meta?: object }}
 */
export function planTip({ building, job, plan, fired, protect, res = {}, m = {}, s, prices }) {
  if (s.stars >= 3) return { text: '', step: null, kind: 'clean_job', cleanJob: true };

  const memberMap = new Map(building.members.map((o) => [o.id, o]));
  const { x: xs, z: zs } = building.grid;
  const cx = (xs[0] + xs.at(-1)) / 2, cz = (zs[0] + zs.at(-1)) / 2;
  const charges = fired?.charges ?? [];
  const prepMap = new Map((plan?.prep ?? []).map((p) => [p.id, p.action]));
  const countById = new Map();
  for (const c of charges) countById.set(c.id, (countById.get(c.id) ?? 0) + 1);
  const needOf = (id) => {
    const mem = memberMap.get(id);
    if (!mem) return 0;
    return mem.charges === 2 && prepMap.get(id) === 'weaken' ? 1 : mem.charges;
  };
  const isChargedEnough = (id) => (countById.get(id) ?? 0) >= needOf(id);

  // Structural charges and main charged floor
  const structCharges = charges.filter((c) => {
    const kind = memberMap.get(c.id)?.kind;
    return kind === 'column' || kind === 'core' || kind === 'wall';
  });
  const byFloor = new Map();
  for (const c of structCharges) {
    const f = memberMap.get(c.id).storey;
    byFloor.set(f, (byFloor.get(f) ?? 0) + 1);
  }
  let mainFloor = 0, mainCount = -1;
  for (const [f, n] of byFloor) if (n > mainCount) { mainFloor = f; mainCount = n; }
  const floorCharges = structCharges.filter((c) => memberMap.get(c.id).storey === mainFloor);
  const groundCharges = structCharges.filter((c) => memberMap.get(c.id).storey === 0);
  const upperCharges = structCharges.filter((c) => memberMap.get(c.id).storey > 0);
  const pushCount = charges.filter((c) => c.type === 'push').length;

  const delays = floorCharges.map((c) => c.delay);
  const minD = delays.length ? Math.min(...delays) : 0;
  const maxD = delays.length ? Math.max(...delays) : 0;
  const spread = maxD - minD;
  const allAtOnce = floorCharges.length >= 6 && spread < 0.2;
  const firstGroup = floorCharges.filter((c) => c.delay <= minD + 0.15);
  const lastGroup = floorCharges.filter((c) => c.delay >= maxD - 0.15);
  const radiusOf = (c) => { const p = memberMap.get(c.id).pos; return Math.hypot(p[0] - cx, p[2] - cz); };
  const middleWentFirst = !allAtOnce && spread >= 0.2 && firstGroup.length > 0 && lastGroup.length > 0
    && avg(firstGroup.map(radiusOf)) + 1.5 < avg(lastGroup.map(radiusOf));
  const frontWentFirst = !allAtOnce && spread >= 0.2 && firstGroup.length > 0 && lastGroup.length > 0
    && avg(firstGroup.map((c) => memberMap.get(c.id).pos[2])) > avg(lastGroup.map((c) => memberMap.get(c.id).pos[2])) + 1.5;

  const coreMain = building.members.filter((o) => o.kind === 'core' && o.storey === mainFloor && prepMap.get(o.id) !== 'remove');
  const coreUndercharged = coreMain.filter((o) => !isChargedEnough(o.id));
  const coreUnweakenedMain = coreMain.filter((o) => prepMap.get(o.id) !== 'weaken');
  const coreUnweakenedDouble = building.members.filter((o) => o.kind === 'core' && prepMap.get(o.id) !== 'weaken' && (countById.get(o.id) ?? 0) >= 2);

  // ---------------- Star 1: goal
  if (!s.goal) {
    if (res.early) {
      return { text: 'Weaken less.', step: 'prepare', kind: 'early' };
    }
    if (!s.down) {
      if (structCharges.length === 0) {
        return { text: 'Switch on the load view and charge the supports that carry weight on the ground floor.', step: 'charges', kind: 'charge_supports' };
      }
      if (groundCharges.length < 4 && upperCharges.length > 0) {
        return { text: 'Charge the supports on the ground floor so the whole building comes down.', step: 'charges', kind: 'charge_ground' };
      }
      if ((m.fallenPct ?? 0) < 25) {
        return { text: 'Too few supports gave way. Charge more supports next to each other on the ground floor.', step: 'charges', kind: 'more_charges' };
      }
      if (hasCore(res.standing, building) && coreUndercharged.length) {
        if (coreUnweakenedMain.length) {
          return { text: 'The core still stood. Weaken both core walls on the ground floor and charge them too.', step: 'prepare', kind: 'weaken_and_charge_core' };
        }
        return { text: 'The core still stood. Charge both core walls on the ground floor.', step: 'charges', kind: 'charge_core' };
      }
      return { text: 'One part still had supports. Charge the supports that still stood on the ground floor.', step: 'charges', kind: 'charge_standing' };
    }

    // Building is down, but inZonePct < job.need
    if (job.goal === 'footprint') {
      if (allAtOnce || !middleWentFirst) {
        return { text: 'Paint an order from the middle outwards so it folds into its own footprint.', step: 'order', kind: 'order_middle' };
      }
      if (pushCount > 0) {
        return { text: 'Swap the Push charges for Cut charges so rubble stays inside the zone.', step: 'charges', kind: 'swap_push_to_cut' };
      }
      const outerMissing = ['x-', 'x+', 'z-', 'z+'].flatMap((side) => edgeSupports(building, mainFloor, side))
        .filter((o, i, arr) => arr.findIndex((x) => x.id === o.id) === i && prepMap.get(o.id) !== 'remove' && !isChargedEnough(o.id));
      if (outerMissing.length > 0) {
        return { text: 'Charge the outer columns too, last, so the walls pull inwards into the zone.', step: 'charges', kind: 'charge_outer', meta: { missing: outerMissing.map((o) => o.id) } };
      }
      if (spread < 1.5) {
        return { text: 'Paint a slower order from the middle outwards, so the middle has time to pull the sides in.', step: 'order', kind: 'order_slower' };
      }
      if (upperCharges.length === 0) {
        return { text: 'Add charges on an upper floor so the top breaks up inside the zone.', step: 'charges', kind: 'charge_upper' };
      }
      return { text: 'Paint a slower order from the middle outwards, so the sides pull in tighter.', step: 'order', kind: 'order_slower' };
    }

    // Car park goal (zone is at +z front)
    const frontMissing = edgeSupports(building, 0, 'z+').filter((o) => prepMap.get(o.id) !== 'remove' && !isChargedEnough(o.id));
    const backCharged = edgeSupports(building, 0, 'z-').filter((o) => (countById.get(o.id) ?? 0) > 0);
    if (frontMissing.length > 0) {
      return { text: 'Charge the whole front row on the ground floor so the front drops first.', step: 'charges', kind: 'charge_front', meta: { missing: frontMissing.map((o) => o.id) } };
    }
    if (allAtOnce || !frontWentFirst) {
      return { text: 'Paint an order along a stroke from the front (car park) towards the back.', step: 'order', kind: 'order_front' };
    }
    if (coreUndercharged.length > 0) {
      return coreUnweakenedMain.length
        ? { text: 'Weaken and charge both core walls so the building can tip into the car park.', step: 'prepare', kind: 'weaken_and_charge_core' }
        : { text: 'Charge both core walls so the building can tip into the car park.', step: 'charges', kind: 'charge_core' };
    }
    if (backCharged.length >= 2) {
      return { text: 'Leave the back row uncharged so it holds as a hinge and tips the building into the car park.', step: 'charges', kind: 'drop_back_row', meta: { remove: backCharged.map((o) => o.id) } };
    }
    if (spread < 1.2) {
      return { text: 'Paint a slower order from front to back so the front drops well before the rest.', step: 'order', kind: 'order_slower' };
    }
    if (upperCharges.length === 0) {
      return { text: 'Add charges on the front row of the 1st floor too, so more of the building tips into the car park.', step: 'charges', kind: 'wedge_front' };
    }
    return { text: 'Paint a slower order from front to back so the building leans further into the car park.', step: 'order', kind: 'order_slower' };
  }

  // ---------------- Star 2: clean street
  if (!s.clean) {
    const bigHits = (m.neighbourHits ?? []).filter((nh) => nh.hit > 0.1);
    if (bigHits.length > 0) {
      const nh = bigHits[0];
      const nBox = building.neighbours.find((x) => x.id === nh.id);
      const side = nBox ? neighbourSide(building, nBox) : 'x-';
      const line = edgeSupports(building, mainFloor, side).filter((o) => prepMap.get(o.id) !== 'remove');
      const uncharged = line.filter((o) => !isChargedEnough(o.id));
      if (allAtOnce) {
        return {
          text: `Everything fired at once and threw rubble at the ${nh.name.toLowerCase()}. Paint an order from the middle outwards.`,
          step: 'order',
          kind: 'order_middle',
        };
      }
      if (uncharged.length > 0) {
        return {
          text: `The columns next to the ${nh.name.toLowerCase()} had no charge, so they fell against it. Charge them too, last.`,
          step: 'charges',
          kind: 'neighbour_columns',
          meta: { neighbour: nh.id, side, missing: uncharged.map((o) => o.id) },
        };
      }
      if (pushCount > 0) {
        return {
          text: `Push charges threw rubble towards the ${nh.name.toLowerCase()}. Swap them for Cut charges.`,
          step: 'charges',
          kind: 'swap_push_to_cut',
        };
      }
      return {
        text: 'Paint a slower order, so the middle has time to pull the walls in.',
        step: 'order',
        kind: 'neighbour_slower',
        meta: { neighbour: nh.id },
      };
    }

    if (s.windows > 0) {
      const wc = windowCauses(charges, protect ?? {});
      if (wc.bits > 0 && wc.bang > 0) {
        return { text: 'Flying bits and the bang broke windows. Wrap the columns and close it off with a screen, or fire fewer at the same moment.', step: 'protect', kind: 'windows_both' };
      }
      if (wc.bits > 0) {
        return { text: 'Flying bits broke windows. Wrap the columns.', step: 'protect', kind: 'windows_wrap' };
      }
      return { text: 'The bang broke windows. Close it off with a screen, or fire fewer at the same moment.', step: 'protect', kind: 'windows_screen' };
    }
  }

  // ---------------- Star 3: client's wish
  if (!s.wish) {
    if (job.wishMaxCharges != null && (plan?.charges?.length ?? 0) > job.wishMaxCharges) {
      const have = plan.charges.length, want = job.wishMaxCharges, extra = have - want;
      const backCharged = job.goal === 'carpark' ? edgeSupports(building, 0, 'z-').filter((o) => (countById.get(o.id) ?? 0) > 0) : [];
      if (coreUnweakenedDouble.length > 0) {
        const save = coreUnweakenedDouble.length;
        const rest = Math.max(0, extra - save);
        return {
          text: `You used ${have} charges, the client wants ${want}. Weaken the core to save ${save}${rest ? ` and leave out ${rest} that fire last` : ''}.`,
          step: 'prepare',
          kind: 'wish_weaken_core',
          meta: { cores: coreUnweakenedDouble.map((o) => o.id), extra },
        };
      }
      if (backCharged.length > 0) {
        const backIds = backCharged.slice(0, extra).map((o) => o.id);
        const rest = Math.max(0, extra - backIds.length);
        return {
          text: rest > 0
            ? `You used ${have} charges, the client wants ${want}. Leave out the back row (${backIds.length}) and ${rest} outer column${rest > 1 ? 's' : ''} so the back acts as a hinge.`
            : `You used ${have} charges, the client wants ${want}. Leave out ${extra} on the back row so it acts as a hinge.`,
          step: 'charges',
          kind: 'wish_drop_back',
          meta: { remove: backIds, extra },
        };
      }
      return {
        text: `You used ${have} charges, the client wants ${want}. Leave out ${extra} that fire last.`,
        step: 'charges',
        kind: 'wish_drop_charges',
        meta: { extra },
      };
    }

    if (job.wishMaxSpent != null && s.spent > job.wishMaxSpent) {
      const have = s.spent, want = job.wishMaxSpent, over = have - want;
      if (coreUnweakenedDouble.length > 0) {
        return {
          text: `You spent ${money(have)}, the client wants at most ${money(want)}. Weaken the core so each core wall only needs one charge.`,
          step: 'prepare',
          kind: 'wish_weaken_core',
          meta: { cores: coreUnweakenedDouble.map((o) => o.id), over },
        };
      }
      if (pushCount > 0) {
        return {
          text: `You spent ${money(have)}, the client wants at most ${money(want)}. Swap Push charges for cheaper Cut charges.`,
          step: 'charges',
          kind: 'wish_swap_push',
          meta: { over },
        };
      }
      if (protect?.screen && over <= (prices?.screen ?? 1500) && windowCauses(charges, { ...protect, screen: false }).bang === 0) {
        return {
          text: `You spent ${money(have)}, the client wants at most ${money(want)}. Your order already spreads the blasts, so you can drop the screen.`,
          step: 'protect',
          kind: 'wish_drop_screen',
          meta: { over },
        };
      }
      if (protect?.water && over <= (prices?.water ?? 800)) {
        return {
          text: `You spent ${money(have)}, the client wants at most ${money(want)}. Drop the water to save ${money(prices?.water ?? 800)}.`,
          step: 'protect',
          kind: 'wish_drop_water',
          meta: { over },
        };
      }
      const perCharge = (building.prices?.cut ?? 1000) + (protect?.wrap ? (prices?.wrap ?? 100) : 0);
      const dropN = Math.max(1, Math.ceil(over / perCharge));
      return {
        text: `You spent ${money(have)}, the client wants at most ${money(want)}. Leave out ${dropN} charge${dropN > 1 ? 's' : ''} at the outer corners, which fire last.`,
        step: 'charges',
        kind: 'wish_drop_charges',
        meta: { extra: dropN, over },
      };
    }
  }

  return { text: '', step: null, kind: 'none' };
}

/**
 * @param plan the plan as fired (final delays)
 * @param tipCtx optional { job, plan, protect, score, prices } for plan-aware next-star tip
 * @returns {{title:string, summary:string, tryThis:string, tip?:object, causes:{tick:number,text:string,members:string[]}[]}}
 */
export function report(building, run, plan, m, floors, tipCtx = null) {
  const res = run.result ?? {};
  if (res.title && res.causes?.length) {
    const together = plan.charges.length > 8 && new Set(plan.charges.map((c) => c.delay)).size === 1;
    const effective = together && m.fallenPct >= 75 ? { ...res, how: 'dropped' } : res;
    const { summary, tryThis: fallbackTip } = summarizeFall(building, effective, m, plan);
    const tip = tipCtx ? planTip({ building, job: tipCtx.job, plan: tipCtx.plan, fired: plan, protect: tipCtx.protect, res: effective, m, s: tipCtx.score, prices: tipCtx.prices }) : null;
    const title = together && m.fallenPct >= 75 ? 'It all let go at once and came down in one lump.' : res.title;
    return { title, summary, tryThis: tip ? tip.text : fallbackTip, tip, causes: res.causes };
  }
  const member = new Map(building.members.map((x) => [x.id, x]));
  const name = (i) => building.members[i].id;
  const log = run.log ?? [];
  const causes = [];
  const add = (tick, text, members = []) => causes.push({ tick, text, members: members.slice(0, 40) });

  if (!plan.charges.length) add(0, 'No charge was fired.');
  else {
    const first = Math.min(...plan.charges.map((c) => c.delay));
    const opening = plan.charges.filter((c) => c.delay <= first + 0.3).map((c) => c.id);
    const cols = opening.filter((id) => member.get(id).kind === 'column').map((id) => member.get(id).pos);
    const mid = cols.length ? [avg(cols.map((p) => p[0])), avg(cols.map((p) => p[2]))] : [0, 0];
    const spread = Math.max(...plan.charges.map((c) => c.delay)) - first;
    const where = spread < 0.2 ? 'All charges went off at the same moment' : mid[1] > 2 ? 'The front columns went first'
      : mid[1] < -2 ? 'The back columns went first' : Math.abs(mid[0]) < 6 ? 'The middle went first' : mid[0] < 0 ? 'The left end went first' : 'The right end went first';
    add(run.fireTick, `${where}: ${opening.length} charges on the ${floors[member.get(opening[0]).storey]}.`, opening);
  }
  const release = log.find((e) => e.type === 'release');
  if (release) add(release.tick, `Then nothing held the floors above any more, and everything above the ${floors[release.storey]} started down.`);
  const crushed = log.filter((e) => e.type === 'crushed');
  if (crushed.length) add(crushed[0].tick, `The falling floors smashed ${crushed.length} more columns that had no charge or had not fired yet.`, crushed.map((e) => name(e.member)));
  const over = log.filter((e) => e.type === 'fail');
  if (over.length) add(over[0].tick, `${over.length} columns gave way because they had to carry too much.`, over.map((e) => name(e.member)));

  const side = Math.abs(m.dz) > Math.abs(m.dx) ? (m.dz > 0 ? 'z+' : 'z-') : m.dx > 0 ? 'x+' : 'x-';
  const drift = Math.max(Math.abs(m.dx), Math.abs(m.dz));
  const standing = building.members.filter((x, i) => x.kind === 'column' || x.kind === 'core' ? run.use(run.ticks)[i] >= 0 : false);
  const how = inferHow(m);
  let title;
  if (m.fallenPct < 25) title = 'It stayed standing. The charges did not take away enough of what holds it up.';
  else if (m.fallenPct < 75) title = 'Only a part came down. The rest still has something to stand on.';
  else if (drift > 2.5) title = `It lay down ${SIDE[side]}: that side lost its legs first and the floors turned over the others.`;
  else if (m.top < 10) title = 'It folded in: what fell first pulled the rest towards itself.';
  else title = 'It dropped almost straight down and piled up high: everything gave way nearly at once.';
  if (release && m.fallenPct < 75 && standing.length) add(run.ticks - 1, `${standing.length} columns and core walls are still standing.`, standing.map((x) => x.id));
  else add(run.ticks - 1, `In the end ${Math.round(m.inZonePct)} % of the weight lies where the client wanted it.`);
  causes.sort((a, b) => a.tick - b.tick);
  const eff = { how, side, standing: standing.map((x) => x.id), causes, advice: res.advice };
  const { summary, tryThis: fallbackTip } = summarizeFall(building, eff, m, plan);
  const tip = tipCtx ? planTip({ building, job: tipCtx.job, plan: tipCtx.plan, fired: plan, protect: tipCtx.protect, res: eff, m, s: tipCtx.score, prices: tipCtx.prices }) : null;
  return { title, summary, tryThis: tip ? tip.text : fallbackTip, tip, causes };
}
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;

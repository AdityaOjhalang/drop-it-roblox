// What the inspection reads out. The simulation's own result is used as far as it has one; anything it does not
// give is measured here from the final poses and the log, so it only says what really happened.
import { activeNeighbours, money, windowCauses } from './rules.js';
import { notch } from './floor.js';
import { theatreTip } from './theatre.js';
import { drumTip } from './drum.js';

const SIDE = { 'z+': 'to the front', 'z-': 'to the back', 'x+': 'to the right', 'x-': 'to the left' };
const SIDE_END = { 'z+': 'front', 'z-': 'back', 'x+': 'right end', 'x-': 'left end' };
const OPPOSITE = { 'z+': 'z-', 'z-': 'z+', 'x+': 'x-', 'x-': 'x+' };
const sideLabel = (building, side) => building?.sides?.[side] ?? SIDE[side] ?? 'that way';
const sideDest = (building, side) => {
  const s = building?.sides?.[side];
  if (!s) return SIDE[side] ?? 'that way';
  const parts = s.split(', ');
  return parts.length > 1 ? parts[parts.length - 1] : s;
};
const laidText = (building, side) => {
  const where = sideDest(building, side);
  if (side === 'z+') return `The front went first, so it lay down ${where}.`;
  if (side === 'z-') return `The back went first, so it lay down ${where}.`;
  if (side === 'x+') return `The right side went first, so it lay down ${where}.`;
  if (side === 'x-') return `The left side went first, so it lay down ${where}.`;
  return 'One side went first, so it lay down that way.';
};
const leanedText = (building, side) => {
  const where = sideDest(building, side);
  return SIDE[side] ? `It leaned over ${where} while it fell.` : 'It leaned over while it fell.';
};
const hasColumns = (building) => !!building?.members?.some((m) => m.kind === 'column');
const supportWord = (building, plural = true) => (hasColumns(building) ? (plural ? 'columns' : 'column') : (plural ? 'walls' : 'wall'));

/** Which side the job's goal zone extends furthest towards, or null for a centred footprint zone. */
export function laySideOf(building, goal) {
  const zone = building?.zones?.[goal];
  if (!zone || !building?.grid) return null;
  const { x: xs, z: zs } = building.grid;
  const reaches = [
    ['x+', zone.x1 - xs.at(-1)],
    ['x-', xs[0] - zone.x0],
    ['z+', zone.z1 - zs.at(-1)],
    ['z-', zs[0] - zone.z0],
  ].sort((a, b) => b[1] - a[1]);
  return reaches[0][1] - reaches[1][1] > 8 ? reaches[0][0] : null;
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
export function summarizeFall(building, res = {}, m = {}) {
  const core = hasCore(res.standing, building);
  const how = res.how ?? inferHow(m);
  let summary;
  let fallback;
  if (res.early) {
    summary = how === 'stands' ? 'The preparation took too much away, so supports broke before you fired.' : 'The preparation took too much away, so it fell before you fired.';
    fallback = 'Weaken less.';
  } else if (how === 'stands') {
    summary = 'Too few supports gave way, so the building stayed up.';
    fallback = 'Charge more supports next to each other.';
  } else if (how === 'partly') {
    summary = res.base ? 'Only the floors above the cut came down. The floors below it kept their supports.' : core ? 'The core still stood, so part of the building hung on it.' : 'One part still had supports, so only the rest came down.';
    fallback = res.base ? 'Charge the ground floor too.' : core ? 'Weaken the core and charge it too.' : 'Charge the supports that still stand.';
  } else if (how === 'turned') {
    summary = core ? 'The core still stood, so the building hung on it.' : 'One side held on longest, so the building twisted around it.';
    fallback = core ? 'Weaken the core and charge it too.' : 'Charge the support that held on longest.';
  } else if (how === 'folded') {
    summary = res.first === 'middle' ? 'The middle went first and pulled the sides in.' : res.stub ? 'It sank into its own ground, but part of the stair core still stands.' : 'It sank into its own ground.';
    fallback = (m.neighbours ?? 0) > 0
      ? 'Fire the middle first and give the sides later numbers, so it has time to pull the walls in.'
      : (m.top ?? 0) > 10 ? 'Add charges on an upper floor to break up the top.' : '';
  } else if (how === 'dropped') {
    summary = res.first === 'all' ? 'Everything let go at once, so nothing pulled it together.' : 'It came down in one lump, because nothing pulled it together.';
    fallback = 'Change the order: fire the middle first, the sides last.';
  } else if (how === 'tall') {
    summary = 'All supports went, but the block above stayed in one piece.';
    fallback = 'Add charges on an upper floor to break up the top.';
  } else if (how === 'laid') {
    summary = res.side && res.first === res.side ? laidText(building, res.side) : leanedText(building, res.side);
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
export function findNeighbourHits(building, run, floors, goal) {
  const res = run.result ?? {};
  const out = [];
  const start = Math.max(0, run.fireTick ?? 0);
  const end = run.ticks ?? 0;
  for (const n of activeNeighbours(building, goal)) {
    const simEntry = res.neighbours?.find((x) => x.id === n.id);
    const simHit = simEntry?.hit ?? null;
    if (simHit !== null && simHit <= 0.01) continue;
    let firstTick = simEntry?.first?.tick ?? -1;
    let firstBody = simEntry?.first?.body ?? -1;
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
    const simWhat = simEntry?.first?.text?.split('.')[0].replace(/,\s*only lightly$/i, '');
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
  const neighbourHits = findNeighbourHits(building, run, floors, goal);
  const res = run.result ?? {};
  const tall = building.grid.storeys * building.grid.height;
  const heightLeftPct = res.heightLeftPct ?? (tall ? Math.min(100, (top / tall) * 100) : 0);
  return {
    inZonePct: res.inZonePct ?? (inside / all) * 100,
    fallenPct: res.fallenPct ?? (slabs ? (fallen / slabs) * 100 : 0),
    top, heightLeftPct, dx: dx / slabs, dz: dz / slabs,
    neighbours: res.neighbours ? res.neighbours.filter((n) => n.hit > hurts(res)).length : neighbourHits.filter((n) => n.hit > 0.1).length,
    neighbourHits, early: !!res.early, blow: !!res.blow, houses: res.houses, front: res.front, spiral: res.spiral, task: res.task,
  };
}

/** From how hard a hit on a neighbour counts. Broken columns that roll against a wall are nothing yet: a held front is lost from the same number on */
export const hurts = (res) => (res.front ? 0.149 : 0.1);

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
export function planTip({ building, job, plan, fired, protect, res = {}, m = {}, s, prices, misses }) {
  if (s.stars >= 3) return { text: '', step: null, kind: 'clean_job', cleanJob: true };

  if (res.task) return { text: res.task.tip || 'Same plan, next star: the three lines above say what is missing.', step: 'charges', kind: 'task' };

  if (building.houses) {
    const tip = streetTip({ building, job, plan, fired, protect, res, s, prices, misses });
    if (tip) return tip;
  }

  if (res.towers && !res.early) {
    const tip = towersTip({ building, job, plan, res, m, s, misses });
    if (tip) return tip;
  }

  if (res.front) {
    const tip = theatreTip({ building, job, plan, fired, protect, res, s, prices, misses });
    if (tip) return tip;
  }

  if (res.spiral) {
    const tip = drumTip({ building, job, plan, fired, protect, res, s, prices, misses });
    if (tip) return tip;
  }

  // a job that cuts whole floors (a tower) has its own advice for the fall; windows and the wish are as everywhere
  if (job.cuts) {
    const tip = towerTip({ building, job, plan, fired, res, m, s, misses });
    if (tip) return tip;
  }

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

  const colsMode = hasColumns(building);
  const noun = supportWord(building, true);
  const laySide = laySideOf(building, job.goal);
  const hingeSide = laySide ? OPPOSITE[laySide] : null;
  const partitionCharges = charges.filter((c) => memberMap.get(c.id)?.kind === 'partition');
  const floorWalls = building.members.filter((o) => o.kind === 'wall' && o.storey === 0 && prepMap.get(o.id) !== 'remove');
  const chargedFloorWalls = floorWalls.filter((o) => (countById.get(o.id) ?? 0) > 0);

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
  const sideWentFirst = (side) => {
    if (!side || allAtOnce || spread < 0.2 || !firstGroup.length) return false;
    const axis = side[0] === 'x' ? 0 : 2;
    const sign = side[1] === '+' ? 1 : -1;
    const centre = axis === 0 ? cx : cz;
    const half = Math.max(1, (axis === 0 ? xs.at(-1) - xs[0] : zs.at(-1) - zs[0]) / 2);
    return (avg(firstGroup.map((c) => memberMap.get(c.id).pos[axis])) - centre) * sign > half * 0.25;
  };
  const leadWentFirst = sideWentFirst(laySide);

  const coreMain = building.members.filter((o) => o.kind === 'core' && o.storey === mainFloor && prepMap.get(o.id) !== 'remove');
  const coreUndercharged = coreMain.filter((o) => !isChargedEnough(o.id));
  const coreUnweakenedMain = coreMain.filter((o) => prepMap.get(o.id) !== 'weaken');
  const coreUnweakenedDouble = building.members.filter((o) => o.kind === 'core' && prepMap.get(o.id) !== 'weaken' && (countById.get(o.id) ?? 0) >= 2);
  const coreUnweakenedAny = building.members.filter((o) => o.kind === 'core' && prepMap.get(o.id) !== 'weaken');

  // ---------------- Star 1: goal
  if (!s.goal) {
    if (res.early) {
      return { text: 'Weaken less.', step: 'prepare', kind: 'early' };
    }
    if (!s.down) {
      if (!colsMode && partitionCharges.length > 0 && chargedFloorWalls.length < 4) {
        return {
          text: laySide
            ? `Not every wall carries. Switch on the load view, leave the long dividing walls alone, and charge the cross walls on the ground floor (leave the ${SIDE_END[hingeSide]} wall as the hinge).`
            : 'Not every wall carries. Switch on the load view, leave the long dividing walls alone, and charge the cross walls on the ground floor.',
          step: 'charges',
          kind: 'charge_carrying_walls',
        };
      }
      if (structCharges.length === 0) {
        return { text: `Switch on the load view and charge the ${colsMode ? 'supports' : 'carrying cross walls'} that carry weight on the ground floor.`, step: 'charges', kind: 'charge_supports' };
      }
      if (groundCharges.length < 4 && upperCharges.length > 0) {
        return { text: `Charge the ${colsMode ? 'supports' : 'cross walls'} on the ground floor so the whole building comes down.`, step: 'charges', kind: 'charge_ground' };
      }
      if ((m.fallenPct ?? 0) < 25) {
        return {
          text: !colsMode && laySide
            ? `Too few walls gave way. Charge the cross walls on the ground floor from the ${SIDE_END[laySide]} across, leaving the ${SIDE_END[hingeSide]} wall as the hinge.`
            : `Too few ${colsMode ? 'supports' : 'walls'} gave way. Charge more ${colsMode ? 'supports' : 'cross walls'} next to each other on the ground floor.`,
          step: 'charges',
          kind: 'more_charges',
        };
      }
      if (hasCore(res.standing, building) && coreUndercharged.length) {
        if (coreUnweakenedMain.length) {
          return { text: 'The core still stood. Weaken both core walls on the ground floor and charge them too.', step: 'prepare', kind: 'weaken_and_charge_core' };
        }
        return { text: 'The core still stood. Charge both core walls on the ground floor.', step: 'charges', kind: 'charge_core' };
      }
      if (coreMain.length && !coreUndercharged.length && firstGroup.length && firstGroup.length < structCharges.length && !firstGroup.some((c) => memberMap.get(c.id)?.kind === 'core')) {
        return { text: 'It stayed up on its stair walls. Fire those walls first, then the columns.', step: 'order', kind: 'core_first' };
      }
      return { text: `One part still had ${colsMode ? 'supports' : 'walls'}. Charge the ${colsMode ? 'supports' : 'cross walls'} that still stood on the ground floor.`, step: 'charges', kind: 'charge_standing' };
    }

    // Building is down, but too much stayed up in one piece (core not weakened on every floor)
    if (s.pileOk === false && m.inZonePct >= job.need) {
      const topHalf = coreUnweakenedAny.filter((o) => o.storey >= building.grid.storeys / 2);
      if (topHalf.length > 0) {
        return {
          text: `Too much stayed up in one piece. Weaken the core on the upper floors, from the ${building.grid.names[building.grid.storeys / 2]} up, so they break when they land.`,
          step: 'prepare',
          kind: 'weaken_core_upper',
          meta: { cores: topHalf.map((o) => o.id) },
        };
      }
      if (coreUnweakenedAny.length > 0) {
        return {
          text: 'Too much stayed up in one piece. Weaken the core on every floor so it breaks down flat.',
          step: 'prepare',
          kind: 'weaken_core_all_floors',
          meta: { cores: coreUnweakenedAny.map((o) => o.id) },
        };
      }
      return {
        text: 'Too much stayed up in one piece. Add charges on an upper floor too.',
        step: 'charges',
        kind: 'charge_upper',
      };
    }

    // Building is down, but inZonePct < job.need
    if (!laySide) {
      if (allAtOnce || !middleWentFirst) {
        return { text: 'Change the order: fire the middle first, so it folds into its own footprint.', step: 'order', kind: 'order_middle' };
      }
      if (pushCount > 0) {
        return { text: 'Swap the Push charges for Cut charges so rubble stays inside the zone.', step: 'charges', kind: 'swap_push_to_cut' };
      }
      const outerMissing = ['x-', 'x+', 'z-', 'z+'].flatMap((side) => edgeSupports(building, mainFloor, side))
        .filter((o, i, arr) => arr.findIndex((x) => x.id === o.id) === i && prepMap.get(o.id) !== 'remove' && !isChargedEnough(o.id));
      if (outerMissing.length > 0) {
        return { text: `Charge the outer ${noun} too, last, so the walls pull inwards into the zone.`, step: 'charges', kind: 'charge_outer', meta: { missing: outerMissing.map((o) => o.id) } };
      }
      if (spread < 1.5) {
        return { text: 'Give the sides later numbers than the middle, so it has time to pull them in.', step: 'order', kind: 'order_slower' };
      }
      if (upperCharges.length === 0) {
        return { text: 'Add charges on an upper floor so the top breaks up inside the zone.', step: 'charges', kind: 'charge_upper' };
      }
      return { text: 'Use more numbers: the middle first, then step by step to the sides.', step: 'order', kind: 'order_slower' };
    }

    // Directional lay goal (derived from zone, e.g. carpark z+ or Brick House away x+)
    const dest = sideDest(building, laySide);
    const leadMissing = edgeSupports(building, 0, laySide).filter((o) => prepMap.get(o.id) !== 'remove' && !isChargedEnough(o.id));
    const hingeCharged = edgeSupports(building, 0, hingeSide).filter((o) => (countById.get(o.id) ?? 0) > 0);
    if (leadMissing.length > 0) {
      return {
        text: laySide === 'z+'
          ? 'Charge the whole front row on the ground floor so the front drops first.'
          : `Charge the ${SIDE_END[laySide]} wall on the ground floor so that side drops first.`,
        step: 'charges',
        kind: 'charge_front',
        meta: { side: laySide, missing: leadMissing.map((o) => o.id) },
      };
    }
    if (allAtOnce || !leadWentFirst) {
      return {
        text: laySide === 'z+'
          ? 'Change the order: fire the front row first, then row by row to the back.'
          : `Change the order: fire the ${SIDE_END[laySide]} first, then step by step to the ${SIDE_END[hingeSide]}.`,
        step: 'order',
        kind: 'order_front',
        meta: { side: laySide },
      };
    }
    if (coreUndercharged.length > 0) {
      return coreUnweakenedMain.length
        ? { text: `Weaken and charge both core walls so the building can tip ${dest}.`, step: 'prepare', kind: 'weaken_and_charge_core' }
        : { text: `Charge both core walls so the building can tip ${dest}.`, step: 'charges', kind: 'charge_core' };
    }
    if (hingeCharged.length >= 2) {
      return {
        text: laySide === 'z+'
          ? `Leave the back row uncharged so it holds as a hinge and tips the building ${dest}.`
          : `Leave the ${SIDE_END[hingeSide]} wall uncharged so it holds as a hinge and tips the building ${dest}.`,
        step: 'charges',
        kind: 'drop_back_row',
        meta: { side: hingeSide, remove: hingeCharged.map((o) => o.id) },
      };
    }
    if (spread < 1.2) {
      return {
        text: laySide === 'z+'
          ? 'Give each row its own number, from the front to the back, so the front drops well before the rest.'
          : `Use more numbers, from the ${SIDE_END[laySide]} to the ${SIDE_END[hingeSide]}, so that side drops well before the rest.`,
        step: 'order',
        kind: 'order_slower',
        meta: { side: laySide },
      };
    }
    if (upperCharges.length === 0) {
      return {
        text: `Add charges on the ${SIDE_END[laySide]} of the 1st floor too, so more of the building tips ${dest}.`,
        step: 'charges',
        kind: 'wedge_front',
        meta: { side: laySide },
      };
    }
    return { text: `Use more numbers, from the ${SIDE_END[laySide]} to the ${SIDE_END[hingeSide]}, so the building leans further ${dest}.`, step: 'order', kind: 'order_slower', meta: { side: laySide } };
  }

  // ---------------- Star 2: clean street
  if (!s.clean) {
    const bigHits = (m.neighbourHits ?? []).filter((nh) => nh.hit > 0.1);
    if (bigHits.length > 0) {
      const nh = bigHits[0];
      const nBox = activeNeighbours(building, job.goal).find((x) => x.id === nh.id);
      const side = nBox ? neighbourSide(building, nBox) : 'x-';
      const line = edgeSupports(building, mainFloor, side).filter((o) => prepMap.get(o.id) !== 'remove');
      const uncharged = line.filter((o) => !isChargedEnough(o.id));
      if (allAtOnce) {
        return {
          text: `Everything fired at once and threw rubble at the ${nh.name.toLowerCase()}. Change the order: fire the middle first.`,
          step: 'order',
          kind: 'order_middle',
        };
      }
      if (uncharged.length > 0) {
        return {
          text: uncharged.length < line.length
            ? `${uncharged.map((o) => o.short ?? o.id.split('-')[0]).join(' and ')} next to the ${nh.name.toLowerCase()} had no charge and held on longest. Charge ${uncharged.length > 1 ? 'them' : 'it'} too, last.`
            : `The ${noun} next to the ${nh.name.toLowerCase()} had no charge, so they fell against it. Charge them too, last.`,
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
        text: 'Fire the middle first and give the sides later numbers, so it has time to pull the walls in.',
        step: 'order',
        kind: 'neighbour_slower',
        meta: { neighbour: nh.id },
      };
    }

    if (s.windows > 0) {
      const wc = windowCauses(charges, protect ?? {});
      if (wc.bits > 0 && wc.bang > 0) {
        return { text: `Flying bits and the bang broke windows. Wrap the ${noun} and close it off with a screen, or fire fewer at the same moment.`, step: 'protect', kind: 'windows_both' };
      }
      if (wc.bits > 0) {
        return { text: `Flying bits broke windows. Wrap the ${noun}.`, step: 'protect', kind: 'windows_wrap' };
      }
      return { text: 'The bang broke windows. Close it off with a screen, or fire fewer at the same moment.', step: 'protect', kind: 'windows_screen' };
    }
  }

  // ---------------- Star 3: client's wish
  if (!s.wish) {
    if (job.wishMaxCharges != null && (plan?.charges?.length ?? 0) > job.wishMaxCharges) {
      const have = plan.charges.length, want = job.wishMaxCharges, extra = have - want;
      const hingeCharged = laySide ? edgeSupports(building, 0, hingeSide).filter((o) => (countById.get(o.id) ?? 0) > 0) : [];
      if (coreUnweakenedDouble.length > 0) {
        const save = coreUnweakenedDouble.length;
        const rest = Math.max(0, extra - save);
        const hingeHint = hingeCharged.length > 0 && rest > 0
          ? ` and leave out ${rest === hingeCharged.length ? `the ${SIDE_END[hingeSide]} wall as the hinge` : `${rest} that fire last`}`
          : rest ? ` and leave out ${rest} that fire last` : '';
        return {
          text: `You used ${have} charges, the client wants ${want}. Weaken the core to save ${save}${hingeHint}.`,
          step: 'prepare',
          kind: 'wish_weaken_core',
          meta: { cores: coreUnweakenedDouble.map((o) => o.id), extra, hinge: hingeCharged.map((o) => o.id) },
        };
      }
      if (hingeCharged.length > 0) {
        const hingeIds = hingeCharged.slice(0, extra).map((o) => o.id);
        const rest = Math.max(0, extra - hingeIds.length);
        const edgeName = laySide === 'z+' ? 'back row' : `${SIDE_END[hingeSide]} wall`;
        const restText = !colsMode && upperCharges.length > 0
          ? `${rest} that fire last`
          : `${rest} outer ${supportWord(building, rest > 1)}`;
        return {
          text: rest > 0
            ? `You used ${have} charges, the client wants ${want}. Leave out the ${edgeName} (${hingeIds.length}) and ${restText} so the ${laySide === 'z+' ? 'back' : SIDE_END[hingeSide]} acts as a hinge.`
            : `You used ${have} charges, the client wants ${want}. Leave out ${extra} on the ${edgeName} so it acts as a hinge.`,
          step: 'charges',
          kind: 'wish_drop_back',
          meta: { remove: hingeIds, extra },
        };
      }
      if (!colsMode && partitionCharges.length > 0) {
        const dropIds = partitionCharges.slice(0, extra).map((c) => c.id);
        return {
          text: `You used ${have} charges, the client wants ${want}. Leave out ${dropIds.length} long dividing wall${dropIds.length > 1 ? 's' : ''} — they carry nothing.`,
          step: 'charges',
          kind: 'wish_drop_partitions',
          meta: { remove: dropIds, extra },
        };
      }
      const all = building.members.filter((o) => o.charges && charges.some((c) => c.id === o.id)), far = (k) => Math.max(...all.map((o) => Math.abs(o.pos[k])));
      const edges = laySide ? [] : all.filter((o) => Math.abs(o.pos[0]) >= far(0) && Math.abs(o.pos[2]) >= far(2)).map((o) => o.id);
      if (edges.length && edges.length >= extra) return { text: `You used ${have} charges, the client wants ${want}. Leave out the corners: they break without your help.`, step: 'charges', kind: 'wish_drop_corners', meta: { remove: edges, extra } };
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
      // floors without a charge in the lower half are crushed by what lands on them, core or not
      const loaded = new Set(charges.map((c) => memberMap.get(c.id).storey));
      const crushed = building.members.filter((o) => o.kind === 'core' && prepMap.get(o.id) === 'weaken' && o.storey < building.grid.storeys / 2 && !loaded.has(o.storey));
      if (crushed.length > 0) {
        const names = building.grid.names, at = [...new Set(crushed.map((o) => o.storey))].sort((a, b) => a - b);
        const which = at.length > 1 ? `from the ${names[at[0]]} to the ${names[at.at(-1)]}` : `on the ${names[at[0]]}`;
        return {
          text: `You spent ${money(have)}, the client wants at most ${money(want)}. The lower floors get crushed anyway: leave the core whole ${which}.`,
          step: 'prepare',
          kind: 'wish_keep_core',
          meta: { cores: crushed.map((o) => o.id), over },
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

/** Dominoes and pins: only the first tower needs charges. The first miss says why, the next one names the legs. */
function towersTip({ building, job, plan, res, m, s, misses = 9 }) {
  const { why } = res.towers, [one] = building.piece, [a, b] = job.spots.map((ids) => ids.map((id) => id.split('-')[0]).join(', ')), legs = ` ${a} first, then ${b}.`;
  const step = ['once', 'wrong', 'weak', 'straight'].includes(why) ? 'order' : 'charges';
  if (why) return { text: `${res.advice}${misses < 1 ? '' : legs}`, step, kind: `towers_${why}` };
  const hit = (m.neighbourHits ?? []).find((n) => n.hit > 0.1);
  if (hit && !s.clean) return { text: `The ${hit.name.toLowerCase()} was hit. Let the first ${one} fall away from it:${legs}`, step: 'order', kind: 'towers_neighbour' };
  if (!s.goal || !s.clean || s.wish) return null;
  return { text: `You used ${plan.charges.length} charges, the client wants ${job.wishMaxCharges}. Only the first ${one} needs any.`, step: 'charges', kind: 'towers_wish' };
}

/** A row of houses: which one needs what, so that the push goes on. meta.house: the house the advice is about. */
function streetTip({ building, job, plan, fired, protect, res, s, prices, misses = 9 }) {
  const { houses } = building, charges = fired?.charges ?? [], prep = plan?.prep ?? [], last = houses.length - 1;
  const member = new Map(building.members.map((o) => [o.id, o]));
  const the = (k) => `the ${houses[k].name}`, of = (k) => charges.filter((c) => member.get(c.id).house === k);
  const tip = (house, step, kind, text, more) => ({ text, step, kind, meta: { house, ...more } });
  /** one house with its own push: three rows, the last one stays */
  const push = (k, to, only = '') => { const [a, b, c] = to === 'left' ? houses[k].grid.letters : [...houses[k].grid.letters].reverse(); return `harge ${only}rows ${a}, ${b} and ${c} on the ground floor of ${the(k)}, ${a} first`; };
  const brief = misses < 1 && !s.goal; // the first miss says why and gives a direction, the second one names the rows
  const lay = (k, to, why) => tip(k, 'charges', 'street_push', brief ? why : `${why} C${push(k, to)}.`, { to });
  const extra = [...new Set(charges.map((c) => member.get(c.id).house))];

  if (res.early) return tip(res.houses.findIndex((h) => h.early), 'prepare', 'street_early', res.advice);
  if (!charges.length) return lay(job.ends > 1 ? last : 0, job.ends > 1 ? 'left' : 'right', 'One house has to push first: one at the end of the row.');

  const near = activeNeighbours(building, job.goal)[0], hurt = (res.neighbours ?? []).find((n) => n.hit > 0.1);
  if (hurt) {
    const right = near.x0 > 0, k = right ? last : 0, to = right ? 'left' : 'right', name = near.name.toLowerCase();
    if (of(k).length) return lay(k, to, `${houses[k].name} fell towards the ${name}: make it fall the other way.`);
    if (job.ends > 1) return lay(k, to, `The last push had nowhere to go but the ${name}: let ${the(k)} fall the other way.`);
    return tip(k, 'charges', 'street_turn', `Every push goes on to the end of the row, so start at the ${name}.${brief ? '' : ` Take the other charges out and c${push(k, to)}.`}`, { to, clear: extra });
  }
  if (res.stop) {
    const { house, why, by } = res.stop, h = houses[house];
    if (why === 'few') return lay(house, house > last / 2 && job.ends > 1 ? 'left' : 'right', `Too little gave way in ${the(house)}: it needs more charges.`);
    if (why === 'high') return tip(by, 'charges', 'street_low', res.advice, { to: by < house ? 'right' : 'left' });
    if (why === 'straight') return tip(by, of(by).length ? 'order' : 'charges', 'street_order', res.advice, { to: by < house ? 'right' : 'left' });
    if (why === 'firm' || why === 'weak') {
      const far = by > house ? 0 : last; // the end that has not pushed yet
      if (job.ends > 1 && !of(far).length) return lay(far, far ? 'left' : 'right', `One push was not enough for ${the(house)}: it needs one from the other end too.`);
      const firm = h.members.filter((o) => o.storey === 0 && o.prep.includes('weaken') && !prep.some((p) => p.id === o.id));
      if (firm.length) return tip(house, 'prepare', 'street_weaken', brief ? `${h.name} uses only ${Math.round(res.houses[house].used * 100)} % of its strength, so the push ended there. Make it weaker before you fire.` : `${res.houses[house].used < 0.35 ? `${h.name} is the firm one: it uses only ${Math.round(res.houses[house].used * 100)} % of its strength. ` : ''}Weaken every ${h.members[0].kind === 'wall' ? 'wall' : 'column'} on the ground floor of ${the(house)}.`, { ids: firm.map((o) => o.id) });
    }
    if (why === 'away' && of(by).length && !(job.ends > 1 && (by === 0 || by === last))) return lay(by, by < house ? 'right' : 'left', `${houses[by].name} fell away from ${the(house)}, and a push goes one way only.`);
    // nothing reached it: an end house can push, a house in the middle needs its neighbour
    const from = house <= last / 2 || job.ends < 2 ? 0 : last;
    return lay(from, from ? 'left' : 'right', `Nothing pushed ${the(house)}: the push has to start at the end of the row.`);
  }
  if (!s.goal) return tip(extra[0], 'order', 'street_why', res.advice);
  if (!s.clean || s.wish) return null; // windows: as for every house

  // ---------------- the wish: what does not have to be paid
  const have = `You spent ${money(s.spent)}, the client wants at most ${money(job.wishMaxSpent)}.`, over = s.spent - job.wishMaxSpent;
  const idle = [...new Set(extra)].filter((k) => k > 0 && k < last && extra.length > job.ends);
  if (idle.length) return tip(idle[0], 'charges', 'street_idle', `${have} ${houses[idle[0]].name} gets a push anyway: take its charges off.`, { clear: idle });
  const hinge = extra.find((k) => new Set(of(k).map((c) => member.get(c.id).pos[0])).size > 3);
  if (hinge !== undefined && new Set(of(hinge).map((c) => c.delay)).size < 2) { const to = hinge ? 'left' : 'right'; return tip(hinge, 'charges', 'street_push', `${have} C${push(hinge, to, 'only ')}: the last row breaks by itself.`, { to }); }
  if (hinge !== undefined) return tip(hinge, 'charges', 'street_hinge', `${have} The last row in ${the(hinge)} breaks by itself: take its charges off.`);
  const spare = [...new Set(prep.map((p) => member.get(p.id).house))].filter((k) => k !== job.firm);
  if (spare.length) return tip(spare[0], 'prepare', 'street_spare', `${have} ${houses[spare[0]].name} gives way without help: leave it whole.`, { spare });
  if (protect?.screen) return tip(extra[0], 'protect', 'wish_drop_screen', `${have} Your order already spreads the blasts: you can drop the screen.`);
  if (protect?.water && over <= prices.water) return tip(extra[0], 'protect', 'wish_drop_water', `${have} Drop the water to save ${money(prices.water)}.`);
  return null;
}
/**
 * Advice for a tower: job.cuts names the storeys to cut, the first one first (each may also be a neighbour of it in the
 * same section), job.wait the seconds from one cut to the next. Null: nothing tower-like to say.
 * misses: earlier falls of this job without its goal. The first miss says only why, the second names the floors, then all.
 */
function towerTip({ building, job, plan, fired, res, m, s, misses = 9 }) {
  const { names, levels, x: xs, z: zs } = building.grid, { belts } = building;
  const member = new Map(building.members.map((o) => [o.id, o]));
  const charges = fired?.charges ?? [], prep = plan?.prep ?? [];
  const on = (f) => charges.filter((c) => member.get(c.id).storey === f);
  const charged = [...new Set(charges.map((c) => member.get(c.id).storey))].sort((a, b) => a - b);
  const near = (f, cut) => Math.abs(f - cut) <= 1 && !(belts && (belts.over[f] >= 0 || belts.section[f] !== belts.section[cut]));
  // the last cut stays where it is: a stump under it would stand
  const needed = job.cuts.map((cut, k) => (k < job.cuts.length - 1 ? charged.find((f) => near(f, cut)) : undefined) ?? cut);
  const extra = charged.filter((f) => !needed.includes(f));
  const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
  const the = (list) => and(list.map((f) => `the ${names[f]}`));
  const clear = () => {
    const under = belts ? extra.filter((f) => belts.over[f] >= 0) : [];
    return `${under.length ? `A belt holds ${the(under)}: a cut there does little. ` : ''}Take the charges off ${the(extra)} (“Clear this floor”)`;
  };
  const side = laySideOf(building, job.goal);
  const corner = (o) => !side && xs.indexOf(o.pos[0]) % (xs.length - 1) === 0 && zs.indexOf(o.pos[2]) % (zs.length - 1) === 0;

  if (s.goal && s.clean && (s.wish || !extra.length)) return null;
  if (s.goal && s.clean) return { text: `${clear()}: the other cuts do the work.`, step: 'charges', kind: 'tower_clear', meta: { clear: extra } };

  /** what the cut lacks: enough on every support, nothing on the far row (the hinge), the front or the middle clearly before the last */
  const lacks = (f) => {
    const want = notch(building, job.goal, f, prep), have = on(f);
    const musts = want.charges.filter((c) => !corner(member.get(c.id))); // corners between free sides break on their own
    const count = (list, id) => list.filter((c) => c.id === id).length;
    const out = [];
    if (musts.some((c) => count(have, c.id) < count(want.charges, c.id))) out.push('charge every support');
    if (side && (out.length || want.hinge.some((id) => count(have, id)))) out.push('take the charges off the back row, the hinge the tower turns on');
    const last = Math.max(...musts.map((c) => c.base)), first = Math.min(...musts.map((c) => c.base));
    const at = (base) => have.filter((c) => musts.some((w) => w.id === c.id && w.base === base)).map((c) => c.delay);
    if (out[0]?.startsWith('charge') || Math.max(...at(first)) >= Math.min(...at(last)) - 0.3) out.push(side ? 'fire the front row first and the back last' : 'fire the middle first');
    return out;
  };
  const steps = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')}, then ${list.at(-1)}` : list[0]);
  const start = (f) => Math.min(...on(f).map((c) => c.delay));
  const ready = needed.every((f) => on(f).length);
  /** how much earlier each cut comes than it should, against the first one */
  const early = (wait) => needed.map((f, k) => (ready ? wait * k - (start(f) - start(needed[0])) : 0));
  const waitTip = (by) => {
    const waits = needed.map((f, k) => [f, Math.round(Math.max(0, Math.min(6, (plan.floorExtra?.[f] ?? 0) + by[k])) * 10) / 10]).filter(([f], k) => k && Math.abs(by[k]) > 0.05);
    if (!waits.length) return null;
    const text = `The cuts go one after the other, from the top down. Change the order: first ${needed.map((f) => `the ${names[f]}`).join(', then ')}.`;
    return { text, step: 'order', kind: 'tower_wait', meta: { waits } };
  };

  if (s.goal) return null; // the goal is met, the street is not clean: as for every house
  if (res.early) return null;
  // floors that lack the same are said together
  const lack = needed.map((f) => [f, lacks(f)]).filter(([, l]) => l.length);
  const same = lack.filter(([, l]) => l.join() === lack[0][1].join()).map(([f]) => f);
  const missing = needed.filter((f) => !on(f).length);
  if (missing.length && needed.length > 1 && misses < 2) {
    const why = side ? `One hinge lays all ${Math.round(levels.at(-1))} m on the ground: too long.` : belts ? 'The belts stop a collapse: a part between them without its own cut stays whole.' : 'One cut is not enough for a building this high.';
    const next = misses < 1 ? (side ? 'Where would a second hinge fold it?' : 'Which parts had no cut?') : `A cut is missing on ${the(missing)}.`;
    return { text: `${why} ${next}`, step: 'charges', kind: 'tower_floor', meta: { clear: extra, storeys: same } };
  }
  if (extra.length) {
    return { text: lack.length ? `${clear()}. Then on ${the(same)}: ${steps(lack[0][1])}.` : `${clear()}.`, step: 'charges', kind: 'tower_floor', meta: { clear: extra, storeys: same } };
  }
  if (lack.length) {
    const why = !on(same[0]).length && needed.length > 1 && same[0] !== 0
      ? (side ? `One hinge lays all ${Math.round(levels.at(-1))} m on the ground: too long. Make a second hinge. ` : belts ? 'The belts stop a collapse, so each part between them needs its own cut. ' : '')
      : '';
    return { text: `${why}On ${the(same)}, ${steps(lack[0][1])}.`, step: 'charges', kind: 'tower_floor', meta: { clear: [], storeys: same } };
  }
  const room = Math.min(0.5, (job.wait ?? 0) * 0.4), off = early(job.wait ?? 0);
  if (off.some((d) => d > room)) return waitTip(off);
  const soft = building.members.filter((o) => (belts ? needed.includes(o.storey) && o.kind === 'core' : o.storey === 0 && (o.kind === 'core' || o.kind === 'stair')) && !prep.some((p) => p.id === o.id));
  if (soft.length) return { text: belts ? `Weaken both core walls on ${the([...new Set(soft.map((o) => o.storey))].reverse())}.` : 'Weaken both core walls on the ground floor and cut the stairs there.', step: 'prepare', kind: 'tower_weaken', meta: { ids: soft.map((o) => [o.id, o.kind === 'stair' ? 'remove' : 'weaken']) } };
  return { text: (belts && res.advice) || 'The cuts are where they belong. Read “Show why”: it says what let go too early or too late.', step: 'charges', kind: 'tower_why' };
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
    const effective = together && m.fallenPct >= 75 ? { ...res, how: 'dropped', first: 'all' } : res;
    const { summary, tryThis: fallbackTip } = res.summary ? { summary: res.summary, tryThis: res.advice } : summarizeFall(building, effective, m); // a street and a theatre tell their own story
    const tip = tipCtx ? planTip({ building, job: tipCtx.job, plan: tipCtx.plan, fired: plan, protect: tipCtx.protect, res: effective, m, s: tipCtx.score, prices: tipCtx.prices, misses: tipCtx.misses }) : null;
    const title = res.title;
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
  const { summary, tryThis: fallbackTip } = summarizeFall(building, eff, m);
  const tip = tipCtx ? planTip({ building, job: tipCtx.job, plan: tipCtx.plan, fired: plan, protect: tipCtx.protect, res: eff, m, s: tipCtx.score, prices: tipCtx.prices, misses: tipCtx.misses }) : null;
  return { title, summary, tryThis: tip ? tip.text : fallbackTip, tip, causes };
}
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;

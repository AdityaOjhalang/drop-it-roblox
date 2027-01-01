// The drawing on a contract: the house from the side, its neighbours to scale, the ground where it may land and the way down.
// Everything comes from the data of the building, so a new job draws itself.
import { activeNeighbours } from '../game/rules.js';
import { laySideOf } from '../game/report.js';

const W = 360, INK = '#e3edf8', RED = '#ffc61a';
const n = (v) => +v.toFixed(1);

export function jobDrawing(level, job, H = 250) { // H: lower on a phone, where the words stand above it
  const b = level.building(), front = b.front, side = front ? 'z-' : laySideOf(b, job.goal), zone = b.zones[job.goal], tall = b.grid.levels.at(-1);
  const ball = job.task === 'golf' && b.golf, stays = job.task && !ball; // Hole in One: a ball and its green; The Wobbly Tower: it must not fall
  // seen from the front, or from the side when it falls to the front
  const alongZ = side === 'z+' || side === 'z-', axis = alongZ ? 'z' : 'x', other = alongZ ? 'x' : 'z';
  const u = b.grid[axis], v = b.grid[other], a = u[0], c = u.at(-1), z0 = zone[`${axis}0`], z1 = zone[`${axis}1`];
  const near = activeNeighbours(b, job.goal).filter((o) => o[`${other}0`] < v.at(-1) && o[`${other}1`] > v[0]);
  const lo = Math.min(a, z0, ...near.map((o) => o[`${axis}0`])), hi = Math.max(c, z1, ...near.map((o) => o[`${axis}1`]));
  const s = Math.min((W - 74) / (hi - lo), (H - 72) / (tall + (ball ? ball.radius * 2 : 0))), ground = H - 40, mid = (W + 22) / 2 - ((lo + hi) / 2) * s;
  const X = (m) => n(mid + m * s), Y = (m) => n(ground - m * s);
  const line = (x0, y0, x1, y1, more = '') => `<path d="M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}" ${more}/>`;
  // an outline as a draughtsman pulls it: the strokes cross at the corners
  const frame = (x0, y0, x1, y1, o = 2.5) => line(x0 - o, y0, x1 + o, y0) + line(x0 - o, y1, x1 + o, y1) + line(x0, y0 - o, x0, y1 + o) + line(x1, y0 - o, x1, y1 + o);

  let out = '';
  for (let i = 1; i < W / 12; i++) out += line(i * 12, 0, i * 12, H, `stroke="#7fa3c4" stroke-width="${i % 5 ? 0.35 : 0.8}" opacity=".45"`);
  for (let i = 1; i < H / 12; i++) out += line(0, i * 12, W, i * 12, `stroke="#7fa3c4" stroke-width="${i % 5 ? 0.35 : 0.8}" opacity=".45"`);

  // the landing zone, hatched
  const green = ball ? ball.greens[job.goal] : null;
  const p0 = X(z0), p1 = X(z1), hatch = [];
  for (let x = p0 + 4; x < p1; x += 7) hatch.push(`M${n(x)} ${ground + 1}l-6 9`);
  if (stays) out += `<text x="${n((p0 + p1) / 2)}" y="${ground + 27}" text-anchor="middle" fill="${RED}">${job.task === 'lean' ? 'IT LEANS, IT STAYS' : 'IT MUST NOT FALL'}</text>`;
  else if (ball) out += `<path d="M${p0} ${ground + 1}H${p1}V${ground + 10}H${p0}Z" fill="#7fc450" opacity=".55"/><text x="${n((p0 + p1) / 2)}" y="${ground + 27}" text-anchor="middle" fill="#a9e07c">THE GREEN</text>`;
  else out += `<path d="M${p0} ${ground + 1}H${p1}V${ground + 10}H${p0}Z" fill="${RED}" opacity=".16"/><path d="${hatch.join('')}" stroke="${RED}" stroke-width="1.2"/>`
    + `<path d="M${p0} ${ground - 3}V${ground + 14}M${p1} ${ground - 3}V${ground + 14}" stroke="${RED}" stroke-width="1.8"/>`
    + `<text x="${n(Math.max((p0 + p1) / 2, b.ring && side ? X(b.vault.x1) + 82 : 0))}" y="${ground + 27}" text-anchor="middle" fill="${RED}">${side ? 'LAND HERE' : 'ON ITS OWN GROUND'}${front ? '' : ` · ${Math.round(z1 - z0)} m`}</text>`;
  out += line(6, ground, W - 6, ground, `stroke="${INK}" stroke-width="2"`);

  for (const o of near.map((o) => (b.ring ? { ...o, name: 'houses' } : o))) {
    const x0 = X(o[`${axis}0`]), x1 = X(o[`${axis}1`]), top = Y(o.height), left = o[`${axis}1`] <= a && x1 > 30 + o.name.length * 7.6; // the name grows away from the house
    out += `<g stroke="${INK}" stroke-width="1.1"><rect x="${x0}" y="${top}" width="${n(x1 - x0)}" height="${n(ground - top)}" fill="#3d678f" opacity=".75" stroke="none"/>${frame(x0, top, x1, ground, 2)}${line(x0, ground, x1, top, 'opacity=".5"')}</g>`;
    const edge = !left && x0 + o.name.length * 7.6 > W - 6; // no room to the right: it ends at the edge of the paper
    out += `<text x="${edge ? W - 6 : left ? x1 : x0}" y="${n(top - 6)}" text-anchor="${left || edge ? 'end' : 'start'}" class="s">${o.name}</text>`;
  }

  // the house: floors, and windows as far as they can be seen at this size
  const x0 = X(a), x1 = X(c), top = Y(tall), floors = b.grid.floors;
  const elevation = (x0, x1, top, wide, ground = Y(0), floors = b.grid.floors) => {
  const step = (ground - top) / floors, bays = Math.max(3, Math.round(wide / (tall > 100 ? 2.4 : 4.2)));
  let house = `<rect x="${x0}" y="${top}" width="${n(x1 - x0)}" height="${n(ground - top)}" fill="#1c4870"/>`;
  const bay = (x1 - x0) / bays;
  for (let f = 0; f < floors; f++) {
    const y = ground - step * (f + 1);
    if (f) house += line(x0, y + step, x1, y + step, 'stroke-width=".7" opacity=".7"');
    for (let k = 0; k < bays; k++) house += `<rect x="${n(x0 + bay * (k + 0.2))}" y="${n(y + step * 0.25)}" width="${n(bay * 0.6)}" height="${n(step * 0.5)}" fill="#9fc0e0" opacity="${(k * 7 + f * 5) % 11 ? 0.75 : 0.35}" stroke="none"/>`;
  }
  return house + frame(x0, top, x1, ground, 3);
  };
  /** a round car park: open floors with low walls, and the ramp that winds up in the middle */
  const round = () => {
    const step = (ground - top) / floors, mid = (x0 + x1) / 2, r = b.spiral.r1 * s, wall = step * 0.36;
    let house = `<rect x="${x0}" y="${top}" width="${n(x1 - x0)}" height="${n(ground - top)}" fill="#0f2b47" stroke="none"/>`;
    for (const k of [-0.93, -0.62, 0.62, 0.93]) house += line(mid + k * (x1 - mid), top, mid + k * (x1 - mid), ground, 'stroke-width="2.6"');
    house += `<rect x="${n(mid - r)}" y="${top}" width="${n(2 * r)}" height="${n(ground - top)}" fill="#0b2239" stroke="none"/>`;
    for (let f = 0; f <= floors; f++) house += `<rect x="${x0}" y="${n(ground - step * f - wall * 0.75)}" width="${n(x1 - x0)}" height="${n(wall)}" fill="#1c4870" stroke-width=".8"/>`;
    // each turn: up in front, and round behind
    for (let f = 0; f < floors; f++) { const y = ground - step * f; house += line(mid - r, y - step * 0.05, mid + r, y - step * 0.55, 'stroke="#ff9d3c" stroke-width="3.4"') + line(mid + r, y - step * 0.55, mid - r, y - step * 1.05, 'stroke="#ff9d3c" stroke-width="1.4" stroke-dasharray="3 2"'); }
    return house + frame(x0, top, x1, ground, 3) + (b.vault?.goals.includes(job.goal) ? (() => { const a0 = X(b.vault.x0), a1 = X(b.vault.x1), y = ground + 12; return `<path d="M${a0} ${ground + 28}V${y + 8}Q${n((a0 + a1) / 2)} ${ground - 4} ${a1} ${y + 8}V${ground + 28}" stroke="#a5552f" stroke-width="2.4" fill="#e9cdb4"/><text x="${n(a0 - 5)}" y="${ground + 26}" text-anchor="end" fill="#a5552f" stroke="none">VAULT</text>`; })() : '');
  };
  // a house whose storeys differ in width: one box for each width
  const boxes = b.shape?.flatMap((o, k) => [...new Map((o.parts ?? [o]).map((p) => [`${p[axis]}`, p[axis]])).values()].map(([i, j]) => { const { from } = o; const to = b.shape[k + 1]?.from ?? floors; return elevation(X(u[i]), X(u[j]), Y(b.grid.levels[to]), u[j] - u[i], Y(b.grid.levels[from]), to - from); }));
  const spans = (b.houses ?? [b]).map(({ grid }) => [X(grid.x[0]), X(grid.x.at(-1)), Y(grid.levels.at(-1)), grid.x.at(-1) - grid.x[0]]);
  // a wall that must stay is seen from the side: the hall is lower than the stage tower, and the wall stands on its own before them
  const house = b.ring ? round() : boxes ? boxes.join('') : !front ? spans.map((o) => elevation(...o)).join('')
    : elevation(X(a), X(u[1]), top, u[1] - a) + elevation(X(u[1]), x1, Y(front.storeys * front.height), c - u[1])
      + `<rect x="${X(front.z - 0.6)}" y="${Y(front.storeys * front.height + 2)}" width="${n(Math.max(6, 1.5 * s))}" height="${n(ground - Y(front.storeys * front.height + 2))}" fill="${INK}" stroke-width="2"/>${line(X(front.z), top - 18, X(front.z), Y(front.storeys * front.height + 3), 'stroke-width="1.2"')}<text x="${W - 6}" y="${n(top - 23)}" text-anchor="end" fill="${INK}" stroke="none">THIS WALL STAYS</text>`;

  let way = '';
  const arrow = (x, y, deg) => `<path d="M0 0L-9 -4.5L-7 0L-9 4.5Z" transform="translate(${n(x)} ${n(y)}) rotate(${n(deg)})" fill="${RED}" stroke="none"/>`;
  if (b.houses) {
    // the house at the bakery's end leans on the next, and the push goes on away from the bakery
    const dir = near.some((o) => o.x0 > 0) ? -1 : 1, row = dir > 0 ? spans : [...spans].reverse();
    const [l, r, roof] = row[0], foot = dir > 0 ? r : l, back = dir > 0 ? l : r;
    way += `<g transform="rotate(${17 * dir} ${foot} ${ground})" stroke="${RED}" stroke-width="1.5" stroke-dasharray="4 3"><path d="M${foot} ${ground}V${roof}H${back}V${ground}"/></g>`;
    for (const k of [0, 1]) { const from = (row[k][0] + row[k][1]) / 2, to = (row[k + 1][0] + row[k + 1][1]) / 2, y = top - 9; way += `<path d="M${n(from)} ${n(y)}Q${n((from + to) / 2)} ${n(y - 20)} ${n(to - 3 * dir)} ${n(y - 2)}" stroke="${RED}" stroke-width="2.2"/>${arrow(to, y, dir > 0 ? 38 : 142)}`; }
  } else if (front) { // away from the wall: into the yard, or down into the hall
    const y0 = top - 8, y1 = Y(front.storeys * front.height) - 8, room = job.goal === 'yard';
    if (room) way = `<path d="M${n(x0 + 6)} ${n(y0)}Q${n(X(a - 8))} ${n(y0 - 6)} ${n(X(a - 12))} ${n(Y(8))}" stroke="${RED}" stroke-width="2.4"/>${arrow(X(a - 12), Y(7), 100)}`;
    else for (const m of [(u[1] + u[2]) / 2, (u[2] + u[3]) / 2]) way += line(X(m), y1 - 4, X(m), Y(5), `stroke="${RED}" stroke-width="2.4"`) + arrow(X(m), Y(4), 90);
  } else if (ball) { // the ball flies over, touches the ground before the green and rolls
    const R = ball.radius * s, cx = (x0 + x1) / 2, dir = side.endsWith('+') ? 1 : -1, hole = X(green[axis]), half = green.hole * s, land = hole - dir * 17 * s, w = green.wall;
    way += `<path d="M${n(cx + dir * R * 1.4)} ${n(top - R * 1.5)}Q${n(land - dir * 2 * s)} ${n(top - R * 1.5)} ${n(land)} ${n(ground - R * 0.6)}Q${n(land + dir * 5 * s)} ${n(ground - R * 2)} ${n(hole - dir * 4)} ${n(ground - 5)}" stroke="${RED}" stroke-width="2.4" stroke-dasharray="6 4"/>${arrow(hole - dir * 2, ground - 3, dir > 0 ? 42 : 138)}`
      + `<path d="M${n(hole - half)} ${ground}V${n(ground + 9)}H${n(hole + half)}V${ground}" fill="#0b2239"/>${line(hole + dir * half, ground, hole + dir * half, ground - 17 * s, 'stroke-width="2"')}<path d="M${n(hole + dir * half)} ${n(ground - 17 * s)}l${dir * 15} 5l${-dir * 15} 5Z" fill="#d8402f" stroke="none"/>`
      + `<circle cx="${n(cx)}" cy="${n(top - R)}" r="${n(R)}" fill="#f4f7fa"/>${[[-0.4, -0.3], [0.1, -0.5], [0.45, -0.1], [-0.1, 0], [-0.5, 0.25], [0.2, 0.4]].map(([p, q]) => `<circle cx="${n(cx + p * R)}" cy="${n(top - R + q * R)}" r="${n(R * 0.1)}" fill="#9db2c6" stroke="none"/>`).join('')}`
      + (w ? `<rect x="${X(w[`${axis}0`])}" y="${Y(w.height)}" width="${n(Math.max(4, (w[`${axis}1`] - w[`${axis}0`]) * s))}" height="${n(ground - Y(w.height))}" fill="#c98a62"/>` : '');
  } else if (stays) { // as it swings: leaning a little to both sides, or to the left
    for (const deg of job.task === 'lean' ? [-5] : [-3.5, 3.5]) way += `<g transform="rotate(${deg} ${n((x0 + x1) / 2)} ${ground})" stroke="${RED}" stroke-width="1.6" stroke-dasharray="5 4"><path d="M${x0} ${ground}V${top}H${x1}V${ground}"/></g>`;
    way += `<path d="M${n(x0 - 12)} ${n(top + 20)}q-9 12 0 24M${n(x0 - 21)} ${n(top + 17)}q-12 15 0 30${job.task === 'lean' ? '' : `M${n(x1 + 12)} ${n(top + 20)}q9 12 0 24M${n(x1 + 21)} ${n(top + 17)}q12 15 0 30`}" stroke="${RED}" stroke-width="1.8"/>`;
  } else if (side) {
    // it turns round its foot; the arc shows the way, not how far it reaches
    const dir = side.endsWith('+') ? 1 : -1, foot = dir > 0 ? x1 : x0, back = dir > 0 ? x0 : x1, lean = 26;
    way += `<g transform="rotate(${dir * lean} ${foot} ${ground})" stroke="${INK}" stroke-width="1.3" stroke-dasharray="5 4" opacity=".75"><path d="M${foot} ${ground}V${top}H${back}V${ground}"/></g>`;
    const r = (ground - top) * 0.8, at = (deg) => [foot + dir * Math.sin((deg * Math.PI) / 180) * r, ground - Math.cos((deg * Math.PI) / 180) * r];
    const [ax, ay] = at(lean + 5), [bx, by] = at(66);
    way += `<path d="M${n(ax)} ${n(ay)}A${n(r)} ${n(r)} 0 0 ${dir > 0 ? 1 : 0} ${n(bx)} ${n(by)}" stroke="${RED}" stroke-width="2.4"/>${arrow(bx, by, dir > 0 ? 70 : 110)}`;
  } else {
    const h = Math.max(9, (tall * (job.maxHeightPct ?? 25) * s) / 100), w = p1 - p0;
    const heap = [[0.03, 0], [0.12, 0.4], [0.24, 0.55], [0.36, 0.95], [0.52, 0.8], [0.66, 1], [0.78, 0.5], [0.9, 0.42], [0.97, 0]].map(([k, y]) => `${n(p0 + w * k)} ${n(ground - h * y)}`).join('L');
    way += `<path d="M${heap}" stroke="${INK}" stroke-width="1.5" stroke-dasharray="4 3" fill="#3d678f" fill-opacity=".8"/>`;
    for (const x of [x0 - 13, x1 + 13]) way += line(x, top + 8, x, top + (ground - top) * 0.52, `stroke="${RED}" stroke-width="2.4"`) + arrow(x, top + (ground - top) * 0.52 + 4, 90);
  }
  // how high it is
  const m = 22;
  const size = `<g stroke="${INK}" stroke-width=".9">${line(m, top, m, ground)}${line(m - 5, top + 5, m + 5, top - 5)}${line(m - 5, ground + 5, m + 5, ground - 5)}${line(m + 6, top, x0 - 6, top, 'opacity=".45" stroke-dasharray="2 3"')}</g><text x="${m}" y="${n(top - 10)}" text-anchor="middle">${Math.round(tall)} m</text>`;
  const y0 = b.houses ? n(top - 48) : front ? n(Math.min(0, top - 44)) : 0; // words over the house need their room
  return `<svg class="drawing" viewBox="0 ${y0} ${W} ${n(H - y0)}" role="img" aria-label="Drawing: ${level.name}, ${job.title}" fill="none" stroke-linecap="round">${out}<g stroke="${INK}" stroke-width="1.6">${side && !ball && !b.houses && !front ? way + house : house + way}</g>${size}</svg>`;
}

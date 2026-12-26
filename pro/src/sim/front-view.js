// The wall that must stay, as plain numbers: what each strip can stand, what pulls at it, and its pieces. No physics engine. This file goes to Roblox as it is.
// Moments are in tonne metres around the foot of a strip. Plus: towards the street. Minus: towards the house.
const { abs, max, min } = Math;

export const tieId = (letter, floor) => `T-${letter}${floor}`; // floor 1 to 4: 1 the lowest, 4 at the roof beam
export const propId = (letter) => `P-${letter}`;

/** The pieces of the wall, strip by strip, from the ground up. The canopy (a third of the extra weight) hangs on the 2nd piece, the figures and the top (two thirds) on the last one. */
export function frontBodies(f, { x: X, letters: L }) {
  return f.strips.flatMap((s, i) => Array.from({ length: f.storeys }, (_, k) => {
    const size = [f.width - 0.06, f.height, f.thick], parts = [{ pos: [0, 0, 0], size, mass: size[0] * size[1] * size[2] * f.density }];
    const extra = k === 1 ? s.extra / 3 : k === f.storeys - 1 ? s.extra * 2 / 3 : 0;
    if (extra) parts.push({ pos: [0, k === 1 ? 0 : 1.2, s.out], size: [size[0], 1, 1.2], mass: extra });
    return { id: `front-${L[i]}${k}`, kind: 'front', member: null, strip: i, storey: k, pos: [X[i], (k + 0.5) * f.height, f.z], size, parts, mass: parts.reduce((m, p) => m + p.mass, 0), nodes: [], material: 'brick', rebar: false, facade: [], beams: [], rooms: [] };
  }));
}
/** What a strip can stand on its own, and what hangs on it. */
export function strips(f) {
  const H = f.storeys * f.height, wall = f.width * H * f.thick * f.density;
  return f.strips.map((s) => ({ weight: wall + s.extra, own: (wall + s.extra) * f.thick / 2, lean: s.extra * s.out, H }));
}
/** Neighbouring strips are one wall: they help each other until both work equally hard, but only up to `bond`. Returns the use of every strip (over 1: it tips). */
export function share(net, cap, bond) {
  const m = net.slice(), flow = net.map(() => 0); // flow[i]: what strip i hands to i + 1
  for (let round = 0; round < 40; round++) for (let i = 0; i < net.length - 1; i++) {
    if (!(cap[i] > 0 && cap[i + 1] > 0)) continue;
    const even = (m[i] * cap[i + 1] - m[i + 1] * cap[i]) / (cap[i] + cap[i + 1]), next = max(-bond, min(bond, flow[i] + even)), d = next - flow[i];
    flow[i] = next; m[i] -= d; m[i + 1] += d;
  }
  return m.map((v, i) => (cap[i] > 0 ? abs(v) / cap[i] : 0));
}
/** What the plan leaves of the ties and puts in as props. cut: tie ids, props: letters */
export function holding(building, plan = {}) {
  const done = new Set((plan.prep ?? []).map((p) => p.id)), { fittings, grid } = building, list = [...fittings.values()];
  return { cut: list.filter((f) => f.kind === 'tie' && done.has(f.id)).map((f) => f.id), props: list.filter((f) => f.kind === 'prop' && done.has(f.id)).map((f) => grid.letters[f.strip]) };
}
/**
 * The view before firing, per strip, 1 = it tips.
 * stand: how near the wall is to tipping now. alone: with nothing but its props, the house gone. pull: when the house goes, first with the ties that are left pulling, then alone: the worse of the two.
 */
export function frontView(building, plan) {
  const { front: f, grid: { letters: L } } = building, { cut, props } = holding(building, plan), list = strips(f), gone = new Set(cut);
  const left = (i) => Array.from({ length: f.storeys }, (_, k) => k + 1).filter((k) => !gone.has(tieId(L[i], k))).reduce((s, k) => s + f.tie.force * k * f.height, 0);
  const own = list.map((s, i) => s.own + (props.includes(L[i]) ? f.prop.force * f.prop.at : 0));
  const alone = share(list.map((s) => s.lean), own, f.bond), pull = share(list.map((s, i) => s.lean - left(i)), own, f.bond).map((u, i) => max(u, alone[i]));
  return { stand: share(list.map((s) => s.lean), own.map((v, i) => v + left(i)), f.bond), pull, alone };
}

// The training: seven small things to do, one after the other. Pure steps, no DOM: src/ui/school.js draws them, main.js tells what happened.
//   say    one sentence; touch: the same for fingers
//   ready  said instead, once the plunger is there
//   note   said when the player does something else, until the next right thing

/** the same six columns twice: from the left to the right, and the middle before the sides */
export const FIRST = ['A1-0', 'A2-0', 'B1-0', 'B2-0', 'C1-0', 'C2-0'];
export const SECOND = ['B1-0', 'B2-0', 'A1-0', 'C1-0', 'A2-0', 'C2-0'];

/** the tick that shows best how it falls: just as it lands on the hut, or on its way straight down */
export function telling(building, run, hits) {
  if (hits.length) return Math.min(run.ticks, Math.min(...hits.map((h) => h.tick)) + 6);
  const top = building.grid.levels.at(-1), roof = building.bodies.flatMap((b, i) => (b.kind === 'slab' && b.storey === building.grid.storeys - 1 ? [i] : []));
  let t = run.fireTick;
  while (t < run.ticks && roof.reduce((s, i, _, a) => s + run.pose(t)[i * 7 + 1] / a.length, 0) > top * 0.62) t += 2;
  return t;
}

export const STEPS = [
  { id: 'look', no: 1, say: 'Drag to look around. Turn the wheel to come closer.', touch: 'Drag to look around. Pinch to come closer.' },
  { id: 'floor', no: 2, say: 'Open the ground floor: click G.', touch: 'Open the ground floor: tap G.' },
  { id: 'place', no: 3, say: 'Place 6 charges: click where the arrow points.', touch: 'Place 6 charges: tap where the arrow points.' },
  { id: 'fire', no: 4, say: 'They fire in this order: 1, 2, 3 …', ready: 'They fire from 1 to 6. Drag the plunger down.' },
  { id: 'see', no: 4, say: 'Left side first: it tipped to the left, onto the hut.' },
  { id: 'order', no: 5, say: 'Change the order: click the middle ones first.', touch: 'Change the order: tap the middle ones first.' },
  { id: 'again', no: 6, say: 'Now the middle fires first, the sides last.', ready: 'Middle first, sides last. Drag the plunger down.' },
  { id: 'done', no: 7, say: 'Same charges, middle first: it came straight down.' },
];
export const COUNT = STEPS.at(-1).no;

export function createLesson() {
  let i = 0, n = 0, note = '', dragged = false, zoomed = false;
  const now = () => STEPS[i].id, next = () => { i++; n = 0; note = ''; return true; }, miss = (text) => { note = text; return false; };
  const goes = (count, list) => { n = count; note = ''; return n >= list.length && next(); }, wrong = () => miss('Follow the yellow arrow.');
  const on = {
    look: { drag: () => { dragged = true; return zoomed && next(); }, zoom: () => { zoomed = true; return dragged && next(); }, wait: () => dragged && next() },
    floor: { floor: (f) => (f === 0 ? next() : miss(f === null ? 'That shows the whole house. G is at the bottom.' : `That is floor ${f}. G is the ground floor.`)) },
    place: { charges: (count) => goes(count, FIRST), wrong },
    fire: { fire: next, up: () => miss('Further! All the way down.') },
    see: { stand: next },
    order: { pick: (id) => (id === SECOND[n] ? goes(n + 1, SECOND) : wrong()), wrong },
    again: { fire: next, up: () => miss('Further! All the way down.') },
    done: {},
  };
  const list = () => ({ place: FIRST, order: SECOND })[now()];
  return {
    get id() { return now(); }, get step() { return STEPS[i]; }, get note() { return note; },
    /** the column to click now, and how many are done */
    get next() { return list()?.[n] ?? null; },
    get count() { return list() ? `${n} of ${list().length}` : ''; },
    /** → true when this was the thing to do and the next step begins */
    tell: (what, value) => !!on[now()][what]?.(value),
  };
}

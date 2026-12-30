// The training: seven small things to do, one after the other. Pure steps, no DOM: src/ui/school.js draws them, main.js tells what happened.
//   say    one sentence; touch: the same for fingers
//   ready  said instead, once the plunger is there
//   note   said when the player does something else, until the next right thing

/** the same eight columns twice: from the left to the right, and from the middle outwards */
export const FIRST = ['A2-0', 'B1-0', 'B3-0', 'B2-0', 'C1-0', 'C3-0', 'C2-0', 'D2-0'];
export const SECOND = ['B2-0', 'C2-0', 'B1-0', 'C1-0', 'B3-0', 'C3-0', 'A2-0', 'D2-0'];

export const STEPS = [
  { id: 'look', no: 1, say: 'Drag to look around. Turn the wheel to come closer.', touch: 'Drag to look around. Pinch to come closer.' },
  { id: 'floor', no: 2, say: 'Open the ground floor: click G.', touch: 'Open the ground floor: tap G.' },
  { id: 'place', no: 3, say: 'Place 8 charges: click where the arrow points.', touch: 'Place 8 charges: tap where the arrow points.' },
  { id: 'fire', no: 4, say: 'They fire in this order: 1, 2, 3 …', ready: 'They fire from 1 to 8. Drag the plunger down.' },
  { id: 'see', no: 4, say: 'The left side fired first, so it fell over to the left.' },
  { id: 'order', no: 5, say: 'Change the order: click the middle ones first.', touch: 'Change the order: tap the middle ones first.' },
  { id: 'again', no: 6, say: 'Now the middle fires first, the sides last.', ready: 'Middle first, sides last. Drag the plunger down.' },
  { id: 'done', no: 7, say: 'Same charges, new order: it folded into the yellow zone.' },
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

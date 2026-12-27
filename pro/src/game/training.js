// The training: eight small things to do, one after the other. Pure steps, no DOM: src/ui/school.js draws them, main.js tells what happened.
//   say    one sentence; touch: the same for fingers
//   ready  said instead, once the plunger is there
//   note   said when the player does something else, until the next right thing
export const LIT = ['B2-0', 'C2-0', 'B3-0']; // the first charges
const START = 3.6; // metres: a stroke that begins this near to the middle begins in the middle

export const STEPS = [
  { id: 'look', no: 1, say: 'Drag to look around. Turn the wheel to come closer.', touch: 'Drag to look around. Pinch to come closer.' },
  { id: 'floor', no: 2, say: 'Open the ground floor: click G.', touch: 'Open the ground floor: tap G.' },
  { id: 'charge', no: 3, say: 'Columns carry the house. Charge three: click where the arrow points.', touch: 'Columns carry the house. Charge three: tap where the arrow points.' },
  { id: 'all', no: 4, say: 'Now every column. Click “Charge this floor”.', touch: 'Now every column. Tap “Charge this floor”.' },
  { id: 'fire', no: 5, say: 'All will fire at once. Drag the plunger all the way down.', touch: 'All will fire at once. Drag the plunger all the way down.' },
  { id: 'see', no: 5, say: 'Fired all together, it smashed both huts. Now the middle first.' },
  { id: 'order', no: 6, say: 'Paint the order: drag from the middle to the right.' },
  { id: 'again', no: 7, say: 'Now the middle fires first, the sides later.', ready: 'Middle first, sides later. Drag the plunger down.' },
  { id: 'done', no: 8, say: 'Same charges, other order: it folded into the yellow zone.' },
];
export const COUNT = STEPS.at(-1).no;

/** columns: how many the ground floor has */
export function createLesson(columns = 12) {
  let i = 0, note = '', dragged = false, zoomed = false;
  const now = () => STEPS[i].id, next = () => { i++; note = ''; return true; }, miss = (text) => { note = text; return false; };
  const on = {
    look: { drag: () => { dragged = true; return zoomed && next(); }, zoom: () => { zoomed = true; return dragged && next(); }, wait: () => dragged && next() },
    floor: { floor: (f) => (f === 0 ? next() : miss(f === null ? 'That shows the whole house. G is at the bottom.' : `That is floor ${f}. G is the ground floor.`)) },
    charge: { charges: (n) => (n >= columns ? (i++, next()) : n >= LIT.length ? next() : (note = '', false)), floor: () => miss('Stay here: click a column.') },
    all: { charges: (n) => n >= columns && next() },
    fire: { fire: next, up: () => miss('Further! All the way down.') },
    see: { stand: next },
    order: { stroke: ([x, z]) => (Math.hypot(x, z) <= START ? next() : miss('Start in the middle, at the yellow ring.')) },
    again: { fire: next, up: () => miss('Further! All the way down.') },
    done: {},
  };
  return {
    get id() { return now(); }, get step() { return STEPS[i]; }, get note() { return note; },
    /** → true when this was the thing to do and the next step begins */
    tell: (what, value) => !!on[now()][what]?.(value),
  };
}

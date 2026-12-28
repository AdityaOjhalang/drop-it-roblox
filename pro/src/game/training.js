// The training: seven small things to do, one after the other. Pure steps, no DOM: src/ui/school.js draws them, main.js tells what happened.
//   say    one sentence; touch: the same for fingers
//   ready  said instead, once the plunger is there
//   note   said when the player does something else, until the next right thing
const START = 3.6; // metres: a start this near to the middle is the middle

export const STEPS = [
  { id: 'look', no: 1, say: 'Drag to look around. Turn the wheel to come closer.', touch: 'Drag to look around. Pinch to come closer.' },
  { id: 'floor', no: 2, say: 'Open the ground floor: click G.', touch: 'Open the ground floor: tap G.' },
  { id: 'all', no: 3, say: 'Columns carry the house. Click “Charge this floor”.', touch: 'Columns carry the house. Tap “Charge this floor”.' },
  { id: 'fire', no: 4, say: 'All will fire at once. Drag the plunger all the way down.', touch: 'All will fire at once. Drag the plunger all the way down.' },
  { id: 'see', no: 4, say: 'Fired all together, it smashed both huts. Now the middle first.' },
  { id: 'order', no: 5, say: 'Click the middle: the blast starts there and runs outwards.', touch: 'Tap the middle: the blast starts there and runs outwards.' },
  { id: 'again', no: 6, say: 'Now the middle fires first, the sides later.', ready: 'Middle first, sides later. Drag the plunger down.' },
  { id: 'done', no: 7, say: 'Same charges, other order: it folded into the yellow zone.' },
];
export const COUNT = STEPS.at(-1).no;

/** columns: how many the ground floor has */
export function createLesson(columns = 12) {
  let i = 0, note = '', dragged = false, zoomed = false;
  const now = () => STEPS[i].id, next = () => { i++; note = ''; return true; }, miss = (text) => { note = text; return false; };
  const on = {
    look: { drag: () => { dragged = true; return zoomed && next(); }, zoom: () => { zoomed = true; return dragged && next(); }, wait: () => dragged && next() },
    floor: { floor: (f) => (f === 0 ? next() : miss(f === null ? 'That shows the whole house. G is at the bottom.' : `That is floor ${f}. G is the ground floor.`)) },
    all: { charges: (n) => n >= columns && next() },
    fire: { fire: next, up: () => miss('Further! All the way down.') },
    see: { stand: next },
    order: { stroke: ([x, z]) => (Math.hypot(x, z) <= START ? next() : miss('That is not the middle. Follow the yellow ring.')) },
    again: { fire: next, up: () => miss('Further! All the way down.') },
    done: {},
  };
  return {
    get id() { return now(); }, get step() { return STEPS[i]; }, get note() { return note; },
    /** → true when this was the thing to do and the next step begins */
    tell: (what, value) => !!on[now()][what]?.(value),
  };
}

// "Less motion": one value for the whole page. No shaking, no slow motion, no flashes, no moving shots.
// It follows the wish of the system until the player chooses in the settings; `calm` is a live import, always the newest value.
const system = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
let chosen = null;
export let calm = false;
function settle() {
  calm = chosen ?? !!system?.matches;
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('calm', calm);
}
/** true, false, or null: as the system wants it */
export function setCalm(value) { chosen = value ?? null; settle(); }
system?.addEventListener?.('change', settle);
settle();

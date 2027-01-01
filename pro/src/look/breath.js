// Long work in small pieces: a builder is a generator that yields wherever it may pause, and the page draws its next picture there.
// So the photo, the buttons and the living city never stand still while a house or a town is built.
/** how far the house is that is being built, 0..1, for the bar of the waiting message */
export const built = { part: 0 };
const PIECE = 9, MOST = 60; // ms of work before the page gets its turn. A slow page draws long pictures: then the work gets as long a turn as they, or it never ends
let piece = PIECE;
let from = 0, ready = null, gate = null;
const line = typeof MessageChannel === 'function' && typeof window === 'object' ? new MessageChannel() : null; // a timer waits 4 ms each time, this does not
if (line) line.port1.onmessage = () => { const go = ready; ready = null; for (const f of go ?? []) f(); };
const turn = () => new Promise((ok) => { if (!line) setTimeout(ok, 0); else if (ready) ready.push(ok); else { ready = [ok]; line.port2.postMessage(0); } });

/** all this work stands still until then: a flight of the camera gets all the time */
export const pauseWork = (until) => { const mine = gate = until.then(() => { if (gate === mine) gate = null; }); };
/** the page gets its turn when this piece has been long enough. now: in any case */
export async function breath(now = false) {
  if (!now && !gate && performance.now() - from < piece) return;
  const t = performance.now();
  await turn();
  const took = performance.now() - t;
  while (gate) await gate;
  from = performance.now();
  piece = Math.min(MOST, Math.max(PIECE, took));
}
/** a builder, with pauses */
export async function slowly(work) {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
    if (gate || performance.now() - from >= piece) await breath(true);
  }
}
/** the same builder in one go */
export function atOnce(work) { for (;;) { const { done, value } = work.next(); if (done) return value; } }
/** for a list that is made once and kept: `block.slowly()` before it is needed, `block()` gives it */
export function once(make) {
  let made = null;
  const get = () => (made ??= atOnce(make()));
  get.slowly = async () => { if (!made) { const m = await slowly(make()); made ??= m; } return made; };
  return get;
}

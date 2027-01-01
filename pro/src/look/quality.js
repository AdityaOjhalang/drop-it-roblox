// The three steps of the picture, and Auto, which chooses among them. No three.js here.
// Only the eye notices a step: looks and rules stay the same, and the fall is the same on every machine.
//   ratio, most   size of the picture: screen pixels per CSS pixel at most, and pixels in all at most
//   shadow        side of the sun's shadow picture
//   ao, contact   samples of the corner shading (0: none) and steps of the short shadows where things touch
//   dust          the dust's three steps (dust/volume.js) and the share of puffs and loose bits
//   detail        thin frames, rails and far houses of the house and its town (0: left out)
//   rubble        torn edges, hanging strips and rubble kinds of the broken house (bodies.js, break.js)
//   trees         crowns and trunks of the trees (below 1: the simple ones)
//   glass         share of the glass pieces
//   bloom, lens   light glow, and the soft lens of the photo moments
export const QUALITY = {
  high: { ratio: 2, most: 6e6, shadow: 4096, ao: 16, contact: 8, bloom: true, lens: true, dust: 1, detail: 1, rubble: 1, trees: 1, glass: 1 },
  middle: { ratio: 1.6, most: 3e6, shadow: 2048, ao: 10, contact: 5, bloom: true, lens: true, dust: 0.6, detail: 1, rubble: 0.6, trees: 1, glass: 0.6 },
  low: { ratio: 1.25, most: 0.9e6, shadow: 1536, ao: 0, contact: 0, bloom: false, lens: false, dust: 0.35, detail: 0, rubble: 0.35, trees: 0.35, glass: 0.35 },
};
export const STEPS = ['low', 'middle', 'high'];
/** older names still work: a saved "Light" and the addresses of the test pages */
export const stepName = (name) => ({ pc: 'high', phone: 'low', light: 'low' })[name] ?? name;

export const isPhone = () => matchMedia('(pointer: coarse)').matches;

/** the first guess, before anything was measured: from the card's name, the pixels of the screen, and phone or not */
export function guess({ card = '', pixels = 2e6, phone = false }) {
  if (phone) return /apple/i.test(card) ? 'middle' : 'low'; // an iPhone draws the sharper picture easily, and a first visit does not measure
  if (/swiftshader|llvmpipe|software|basic render|mali|adreno|powervr|videocore|intel.*\bu?hd\b/i.test(card)) return 'low';
  const strong = /rtx\s?(a[4-6]000|[345]0[6-9]0|[6-9]0[6-9]0)|rx\s?(6[6-9]|7[6-9]|9[0-9])\d\d|apple m\d+ (pro|max|ultra)/i.test(card);
  return strong && pixels < 9e6 ? 'high' : 'middle';
}

const KEY = 'dropit-pro-quality-2'; // 2: older saves may hold the blurred step
/** ms of a picture: slower than `slow` in the game goes down a step; a measure under `up` behind the loading picture goes up */
export const LIMITS = { pc: { slow: 1000 / 50, down: 15, up: 7 }, phone: { slow: 1000 / 28, down: 28, up: 12 } };

/** the step Auto chose here before, if it did */
export const savedStep = (storage) => { try { const s = JSON.parse(storage.getItem(KEY))?.step; return QUALITY[s] ? s : undefined; } catch { return undefined; } };

/** What Auto knows of this device. `hold`: so many levels are opened before it dares to go up again after a slow one. */
export function createAuto(storage, device) {
  const limit = LIMITS[device.phone ? 'phone' : 'pc'], top = device.phone ? 1 : 2;
  // a strong card is only slow while something else uses it, another game for example: never the blurred step, and nothing of it is remembered
  const strong = guess(device) === 'high', bottom = strong ? 1 : 0;
  let saved = null;
  try { saved = JSON.parse(storage.getItem(KEY)); } catch { /* none */ }
  if (!saved || !QUALITY[saved.step]) saved = null;
  let step = strong ? 'high' : saved?.step ?? guess(device), hold = strong ? 0 : saved?.hold ?? 0;
  const keep = () => { try { storage.setItem(KEY, JSON.stringify(strong ? { step: 'high', hold: 0 } : { step, hold })); } catch { /* no storage */ } };
  const move = (by) => { const i = Math.max(bottom, Math.min(top, STEPS.indexOf(step) + by)), next = STEPS[i], moved = next !== step; step = next; return moved; };
  let frames = [], sum = 0, rest = 0;
  return {
    limit,
    /** nothing is known of this device yet: true once, then the guess is kept */
    first() { if (saved) return false; saved = { step }; keep(); return true; },
    get step() { return step; },
    /**
     * The measure behind the loading picture: `time()` gives the ms of one picture of the real scene with a test cloud at the
     * step it is told. It goes down as long as that is too slow, and up by one when there is much room.
     */
    async measured(time) {
      let ms = await time(step);
      while (ms > limit.down && move(-1)) { ms = await time(step); hold = 3; }
      if (hold > 0) hold -= 1;
      else if (ms < limit.up) move(1);
      keep();
      return ms;
    },
    /** the game was busy with something else than the picture: these pictures say nothing about the card */
    forget() { frames = []; sum = 0; },
    /** one picture of the game, ms. True: the middle of the last second was too slow, a step was taken down */
    frame(ms, mayMove) {
      if (ms > 250) { frames = []; sum = 0; return false; } // a tab that was away, not a slow machine
      frames.push(ms); sum += ms;
      while (sum - frames[0] > 1000) sum -= frames.shift();
      rest -= ms;
      if (sum < 1000 || rest > 0 || !mayMove) return false;
      const middle = [...frames].sort((a, b) => a - b)[frames.length >> 1];
      if (middle <= limit.slow * 1.04 || !move(-1)) return false; // 4 %: a screen with exactly this rate is not slow
      hold = 3; frames = []; sum = 0; rest = 2500;
      keep();
      return true;
    },
  };
}

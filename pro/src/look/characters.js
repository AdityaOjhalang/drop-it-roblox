// What the faces of the surprise buildings are like. Each character has its own way to say what every face says (MOODS in faces.js); what is missing here it
// says like the others. early, notice: how much it minds what comes before it is near, and how many ticks before the bang it sees it.
// Which one a house gets is said by its number (src/sim/buildings/random.js). Numbers only.
const naps = { lid: 0.88, open: 0.16, wide: 0.42, curve: 0.2, bub: 1 }, blissful = { eye: 1.1, pupil: 0.8, brow: 0.7, open: 0.3, curve: 1.3, teeth: 0.6, aim: -1 };
export const CHARACTERS = {
  // sleeps through everything, with a bubble; one eye opens when it is nearly there. After that it is wide awake
  sleepy: { early: 0, notice: 34, calm: naps, wary: { lid: 0.88, wink: 0.5, curve: -0.3, wide: 0.5 }, worry: { ...naps, bub: 1.35 }, dread: { lid: 0.85, wink: 0.75, pupil: 0.8, brow: 0.3, curve: -0.6, wide: 0.55 },
    bang: { eye: 1.35, pupil: 0.3, brow: 1.2, tilt: 0.3, open: 1.3, wide: 0.75, tongue: 0.3 }, shock: { eye: 1.35, pupil: 0.28, brow: 1.2, tilt: 0.3, open: 0.8, wide: 0.45 }, smug: { ...naps, bub: 1.2 } },
  // has a word with everybody
  grumpy: { calm: { lid: 0.4, tilt: -0.5, brow: -0.6, curve: -1.1, wide: 0.85 }, wary: { lid: 0.5, low: 0.25, tilt: -0.6, brow: -0.7, curve: -1.4, wide: 0.7 }, worry: { lid: 0.36, low: 0.2, pupil: 0.8, tilt: -0.6, brow: -0.6, open: 0.45, curve: -0.8, teeth: 1 },
    dread: { lid: 0.2, eye: 1.1, pupil: 0.6, tilt: -0.65, brow: -0.2, open: 1, curve: -0.8, teeth: 0.3 }, shock: { lid: 0.2, eye: 1.15, pupil: 0.5, tilt: -0.6, open: 0.5, curve: -0.9, teeth: 1 }, smug: { lid: 0.5, tilt: -0.45, brow: -0.5, curve: -1.2, wide: 0.7 } },
  // does not look. Only a little, with one eye
  scared: { calm: { pupil: 0.55, eye: 1.12, brow: 0.7, tilt: 0.5, curve: -0.6, wave: 0.6, wide: 0.7 }, wary: { pupil: 0.35, eye: 1.28, brow: 1, tilt: 0.5, open: 0.6, wide: 0.4 }, worry: { lid: 1, shut: 1, brow: 0.1, tilt: 0.5, open: 0.45, curve: -0.4, wave: 1, teeth: 1 },
    dread: { lid: 1, shut: 1, wink: 1, pupil: 0.4, eye: 1.2, brow: 0.6, tilt: 0.5, open: 0.5, curve: -0.4, wave: 1, teeth: 1 }, bang: { lid: 1, shut: 1, tilt: 0.5, open: 1.5, curve: -0.35, teeth: 0.25, tongue: 0.5, tear: 0.8 }, smug: { pupil: 0.6, eye: 1.15, brow: 0.9, tilt: 0.5, open: 0.35, curve: 0.9, wave: 0.5, teeth: 1 } },
  // looks at you, not at it: a pout for the last picture
  vain: { early: 0.3, notice: 45, calm: { lid: 0.5, brow: 0.6, tilt: -0.12, curve: 0.8, wide: 0.6 }, wary: { lid: 0.55, brow: 0.9, curve: -1, wide: 0.45 }, worry: { lid: 0.58, brow: 0.9, tilt: 0.1, open: 0.3, wide: 0.3, aim: 0.1 }, dread: { lid: 0.62, wink: 0.62, eye: 1.1, pupil: 0.7, brow: 1.1, open: 0.34, wide: 0.3 },
    shock: { pupil: 0.36, eye: 1.28, brow: 1, tilt: 0.4, open: 0.8, wide: 0.5, tear: 0.7 }, dizzy: { pupil: 0.55, eye: 1.2, brow: 0.6, tilt: 0.5, open: 0.8, curve: -0.5, wave: 0.8, spin: 1, tear: 1 }, out: { cross: 1, eye: 1.1, brow: 0.3, tilt: 0.5, open: 0.5, curve: -0.6, tongue: 1, wide: 0.7, tear: 1.2 }, smug: { lid: 0.3, wink: -0.8, brow: 0.8, tilt: -0.1, curve: 1.2, wide: 0.6 } },
  // sticks its tongue out at the plunger
  cheeky: { calm: { lid: 0.42, wink: 0.35, brow: 0.35, tilt: -0.25, curve: 1.3 }, wary: { lid: 0.5, low: 0.2, tilt: -0.35, open: 0.35, curve: 1.3, teeth: 1 }, worry: { squint: 0.9, eye: 1.08, pupil: 0.85, brow: 0.7, open: 0.5, curve: 0.7, tongue: 1.3 }, dread: { eye: 1.2, pupil: 0.7, brow: 1, open: 0.7, curve: 0.9, tongue: 1.9, teeth: 0.2 },
    smug: { squint: 1, brow: 0.8, open: 0.5, curve: 1, tongue: 1.6 } },
  // has waited for this all its life. It is sad when it still stands
  mad: { calm: { eye: 1.05, pupil: 0.6, brow: 0.5, tilt: -0.15, open: 0.36, curve: 1.2, teeth: 1 }, wary: { eye: 1.2, pupil: 0.5, brow: 1, open: 0.8, curve: 1, teeth: 0.3 }, worry: { eye: 1.2, pupil: 0.42, brow: 1, tilt: -0.3, open: 0.62, curve: 1.4, teeth: 1 }, dread: { eye: 1.3, pupil: 0.36, brow: 1.2, tilt: -0.2, open: 1.05, curve: 1.3, teeth: 0.3, tongue: 0.35 },
    bang: { lid: 1, shut: 1, glee: 1, brow: 0.8, open: 1.3, curve: 1.2, teeth: 0.32, tongue: 0.4 }, shock: { lid: 1, shut: 1, glee: 1, brow: 1, open: 1.05, curve: 1.3, teeth: 0.32, tongue: 0.4 }, dizzy: { eye: 1.25, pupil: 0.5, brow: 0.9, open: 1.05, curve: 1.3, teeth: 0.3, tongue: 0.5, spin: 1 }, out: { cross: 1, eye: 1.1, brow: 0.7, open: 0.85, curve: 1.3, teeth: 0.32, tongue: 1 }, smug: { lid: 0.35, brow: 0.1, tilt: 0.5, curve: -1.4, wide: 0.7 } },
  // starts early
  weepy: { calm: { lid: 0.25, brow: 0.3, tilt: 0.55, curve: -1, wide: 0.75 }, wary: { lid: 0.15, brow: 0.4, tilt: 0.6, curve: -1.2, wave: 0.6, wide: 0.75, tear: 0.35 }, worry: { lid: 0.15, brow: 0.5, tilt: 0.6, open: 0.42, curve: -1.1, wave: 0.7, tear: 0.9 }, dread: { eye: 1.1, pupil: 0.8, brow: 0.7, tilt: 0.6, open: 0.95, curve: -0.9, teeth: 0.2, tongue: 0.2, tear: 1.3 },
    bang: { lid: 1, shut: 1, tilt: 0.55, open: 1.4, curve: -0.6, teeth: 0.2, tongue: 0.4, tear: 1.7 }, shock: { eye: 1.2, pupil: 0.5, brow: 0.9, tilt: 0.6, open: 0.8, curve: -0.6, wide: 0.7, tear: 1.3 }, dizzy: { pupil: 0.55, eye: 1.2, brow: 0.6, tilt: 0.5, open: 0.9, curve: -0.7, wave: 0.8, spin: 1, tear: 1.2 }, out: { cross: 1, eye: 1.1, tilt: 0.5, open: 0.5, curve: -0.9, tongue: 1, wide: 0.85, tear: 1.4 }, smug: { lid: 0.2, brow: 0.5, tilt: 0.5, open: 0.36, curve: 1.1, teeth: 1, tear: 0.6 } },
  // looks the wrong way until it is there
  clueless: { early: 0, notice: 20, calm: blissful, wary: { ...blissful, open: 0.15, wide: 0.7 }, worry: { ...blissful, open: 0.42 }, dread: { eye: 1.38, pupil: 0.3, brow: 1.3, tilt: 0.2, open: 0.9, wide: 0.45 }, smug: { ...blissful, open: 0.42 } },
};
export const NAMES = Object.keys(CHARACTERS);

// The sounds of the work: clack, tape, saw, cloth, plunger, stars. The same small parts as in src/menu/sounds.js:
// n = noise through a band [from, to] Hz, t = tone [from, to] Hz (w: its wave); at, len in seconds.
export const WORK = {
  // a charge snaps on: a wooden knock with a note in it, then the tape
  clack: [{ n: [2900, 1100], q: 1, gain: 0.5, len: 0.022 }, { t: [540, 505], gain: 0.34, len: 0.085 }, { t: [1620, 1560], gain: 0.09, len: 0.05 }, { t: [150, 90], gain: 0.3, len: 0.05 }],
  tape: [{ n: [1500, 4600], q: 2.2, gain: 0.13, len: 0.15, soft: 0.03 }, { n: [3600, 2200], q: 3, gain: 0.2, at: 0.17, len: 0.02 }],
  lamp: [{ t: [2093, 2093], gain: 0.05, len: 0.09 }],
  // and off again: the tape rips, the note falls
  rip: [{ n: [4600, 1300], q: 1.6, gain: 0.2, len: 0.11, soft: 0.02 }, { t: [430, 300], gain: 0.26, at: 0.05, len: 0.09 }, { n: [1500, 700], q: 1, gain: 0.25, at: 0.05, len: 0.025 }],
  tick: [{ n: [3600, 2700], q: 5, gain: 0.5, len: 0.014 }, { t: [784, 780], gain: 0.16, len: 0.12 }, { t: [1568, 1560], gain: 0.05, len: 0.07 }],
  chalk: [{ n: [3000, 4400], q: 1.4, gain: 0.06, len: 0.05, soft: 0.02 }],
  saw: [{ t: [610, 540], w: 'sawtooth', gain: 0.045, len: 0.5, soft: 0.05 }, { t: [923, 806], w: 'sawtooth', gain: 0.03, len: 0.5, soft: 0.05 }, { n: [5200, 6900], q: 1.6, gain: 0.24, len: 0.52, soft: 0.04 }, { n: [900, 400], q: 1, gain: 0.3, at: 0.56, len: 0.05 }],
  drill: [{ t: [72, 84], w: 'square', gain: 0.1, len: 0.46, soft: 0.03 }, { t: [143, 160], w: 'sawtooth', gain: 0.06, len: 0.46, soft: 0.03 }, { n: [1900, 2600], q: 1.2, gain: 0.26, len: 0.48, soft: 0.03 }, { n: [700, 300], q: 0.8, gain: 0.5, at: 0.5, len: 0.09 }, { n: [1100, 500], q: 1.5, gain: 0.3, at: 0.62, len: 0.05 }, { n: [900, 420], q: 1.5, gain: 0.22, at: 0.7, len: 0.05 }],
  cloth: [{ n: [500, 2300], q: 0.7, gain: 0.26, len: 0.2, soft: 0.09 }, { n: [2200, 900], q: 0.8, gain: 0.16, at: 0.24, len: 0.12, soft: 0.03 }, { n: [2600, 1500], q: 2, gain: 0.3, at: 0.37, len: 0.02 }],
  pole: [{ t: [702, 690], gain: 0.13, len: 0.2 }, { t: [1871, 1850], gain: 0.07, len: 0.12 }, { n: [2600, 1100], q: 1, gain: 0.35, len: 0.025 }],
  jet: [{ n: [900, 3400], q: 0.5, gain: 0.34, len: 0.7, soft: 0.12 }, { n: [5200, 2200], q: 0.7, gain: 0.12, at: 0.2, len: 0.9, soft: 0.2 }],
  // the plunger: teeth of a rack, the click at the bottom, a heart
  tooth: [{ n: [1700, 800], q: 2.5, gain: 0.42, len: 0.018 }, { t: [205, 130], gain: 0.2, len: 0.035 }],
  bottom: [{ n: [2100, 420], q: 0.8, gain: 1, len: 0.035 }, { t: [128, 46], gain: 0.95, len: 0.15 }, { t: [1310, 1290], gain: 0.13, at: 0.012, len: 0.16 }, { n: [3400, 2600], q: 3, gain: 0.3, at: 0.055, len: 0.016 }],
  heart: [{ t: [66, 41], gain: 1, len: 0.13 }, { t: [58, 37], gain: 0.65, at: 0.17, len: 0.13 }],
  horn: [{ t: [311, 309], w: 'square', gain: 0.07, len: 0.42, soft: 0.02 }, { t: [370, 368], w: 'square', gain: 0.06, len: 0.42, soft: 0.02 }],
  // the inspection
  star: [{ t: [135, 48], gain: 0.8, len: 0.16 }, { n: [1000, 220], q: 0.7, gain: 0.6, len: 0.06 }, { t: [880, 877], gain: 0.2, at: 0.01, len: 0.5 }, { t: [2217, 2210], gain: 0.06, at: 0.01, len: 0.32 }],
  // a new building: a key turns, the lock gives, three notes go up
  unlock: [{ n: [2600, 1500], q: 2, gain: 0.4, len: 0.02 }, { n: [2100, 900], q: 1.5, gain: 0.45, at: 0.11, len: 0.03 }, { t: [320, 200], gain: 0.25, at: 0.11, len: 0.07 }, ...[523, 659, 784].map((f, i) => ({ t: [f, f], gain: 0.15, at: 0.22 + i * 0.11, len: i === 2 ? 0.55 : 0.2 })), { t: [1568, 1565], gain: 0.05, at: 0.44, len: 0.5 }],
  coin: [{ t: [1760, 1750], gain: 0.05, len: 0.035 }, { n: [4200, 3200], q: 3, gain: 0.1, len: 0.012 }],
  till: [{ t: [1318, 1316], gain: 0.13, len: 0.3 }, { t: [1976, 1972], gain: 0.1, at: 0.07, len: 0.42 }, { n: [2400, 1300], q: 1, gain: 0.25, len: 0.03 }],
  slip: [{ t: [880, 250], w: 'triangle', gain: 0.16, len: 0.34, soft: 0.02 }, { t: [140, 80], gain: 0.4, at: 0.42, len: 0.07 }, { t: [130, 76], gain: 0.22, at: 0.54, len: 0.06 }],
  // the end of a failed drop: a cricket in the silence, and somebody who says something
  cricket: [0, 0.055, 0.11, 0.3, 0.355, 0.41].map((at) => ({ t: [4300, 4450], gain: 0.05, at, len: 0.04, soft: 0.008 })),
  mutter: [[210, 260], [270, 215], [235, 300], [260, 180]].map((t, i) => ({ t, w: 'triangle', gain: 0.16, at: i * 0.1, len: 0.085, soft: 0.015 })),
  up: [{ n: [2500, 3300], q: 2, gain: 0.07, len: 0.016 }],
};
/** a scale that never sounds wrong, up and up: note n as a factor on the pitch */
export const step = (n) => 2 ** ((12 * Math.floor(Math.min(n, 14) / 5) + [0, 2, 4, 7, 9][Math.min(n, 14) % 5]) / 12);

// How a demolition looks and sounds in real life: formulas and constants, SI units (m, s, m/s, kg/m3).
// Every number is marked: [M] measured by others, [R] read by us from a video, [E] estimated.
// "bent" marks what we change on purpose, with the reason. Energies are invented game values that fit the size on
// the screen; nothing here comes from a product or an amount. No three.js, no state, no chance.

export const G = 9.81;
export const SOUND = 343; // [M] speed of sound in air at 20 C
export const AIR = 1.2; // density of air
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;

/** The two looks. Same clock, light and smoke; they differ only in how much fire is seen and for how long.
 *  fire: share of the burst that glows. flash: s of the white light. fireTime: times as long as in the video.
 *  "real" is a concrete building with wrapped columns [R AfE-Turm: thin orange lines for about 0.03 s, then grey dust].
 *  "film" has the fire of an open steel tower [R NASA], bent: a third longer, because at 1/60 s a picture the order of the charges must be readable. */
export const MIX = {
  real: { fire: 0.06, flash: 0.03, fireTime: 0.12, smoke: '#8d8982', dark: 0.25 },
  film: { fire: 1, flash: 0.1, fireTime: 1.35, smoke: '#4b4744', dark: 1 },
};

// ---------------------------------------------------------------- shock and sound

/** A game value for the push of one blast: the radius (m) the front has when it has slowed to the speed of sound. */
export const shockSize = (power) => 1.6 * Math.cbrt(Math.max(0, power)); // [E] fits a burst of about 10 m

/** Radius of the front after t seconds. Near: R = c t^(2/5) (Taylor, Sedov: R = (E t^2 / rho)^(1/5)). From the moment
 *  its speed has fallen to that of sound it runs on as sound. Both pieces meet without a jump in place or speed. */
export function shockRadius(t, power = 1) {
  if (t <= 0) return 0;
  const r = shockSize(power), t1 = (0.4 * r) / SOUND; // dR/dt = 2/5 R/t = SOUND
  return t < t1 ? r * (t / t1) ** 0.4 : r + SOUND * (t - t1);
}

/** Seconds until the front is d metres away. */
export function shockTime(d, power = 1) {
  const r = shockSize(power), t1 = (0.4 * r) / SOUND;
  return d <= 0 ? 0 : d < r ? t1 * (d / r) ** 2.5 : t1 + (d - r) / SOUND;
}

/** Seconds until you hear something d metres away. [R] NASA: bang and jolt of the camera in the same picture, 0.88 s after the light. */
export const soundDelay = (d) => Math.max(0, d) / SOUND;

/** How strong the front still is at d, 1 at one burst radius and less beyond. */
export const shockStrength = (d, power = 1) => Math.min(1, (3 * shockSize(power)) / Math.max(0.01, d));

/** When a pane d metres from the blast breaks, or null when the front is too weak there.
 *  tough: 0 weak old glass to 1 good glass. bent: real panes need a moment to give way that nobody sees, here 0 to 0.03 s so that a wall of glass ripples. */
export function windowBreaks(d, power = 1, tough = 0.5) {
  const s = shockStrength(d, power);
  return s < mix(0.12, 0.45, clamp(tough)) ? null : shockTime(d, power) + 0.03 * clamp(tough);
}

// ---------------------------------------------------------------- fire and smoke of one blast

/** Share of the greatest fire that still shows t seconds after the light, 0 to 1. [R] NASA, close camera, 60 pictures a second:
 *  greatest at 0.08 s, half at 0.23 s, a sixth at 0.35 s, a tenth at 0.45 s, nothing at 0.7 s. */
const FIRE = [[0, 0.35], [0.05, 0.77], [0.083, 1], [0.15, 0.7], [0.25, 0.44], [0.3, 0.33], [0.35, 0.16], [0.5, 0.07], [0.6, 0.032], [0.7, 0.01], [0.75, 0]];
export function fireShare(t, look = MIX.film) {
  const s = t / look.fireTime;
  if (s < 0 || s >= 0.75) return 0;
  let i = 1;
  while (FIRE[i][0] < s) i++;
  const [t0, a] = FIRE[i - 1], [t1, b] = FIRE[i];
  return mix(a, b, (s - t0) / (t1 - t0));
}

/** Temperature in K that gives the seen colour: white-yellow, orange at 0.25 s, dull red when it goes out. [E] fitted to the colours in the NASA pictures. */
export const fireKelvin = (t, look = MIX.film) => 1000 + 1700 * Math.exp(-Math.max(0, t) / look.fireTime / 0.22);

/** Colour of glowing soot, linear sRGB, brightest channel 1. Fit of the black body colour, good from 1000 to 3000 K. */
export function glow(kelvin) {
  const k = clamp(kelvin, 1000, 3000) / 100;
  const srgb = [1, clamp((99.4708 * Math.log(k) - 161.1196) / 255), k <= 19 ? 0 : clamp((138.5177 * Math.log(k - 10) - 305.0448) / 255)];
  return srgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
}

/** Everything the fire needs at time t: share, colour (linear), light on the surroundings (heat rises with the fourth power, bent to the third: with four the end of the fire is black). */
export function fireAt(t, look = MIX.film) {
  const share = fireShare(t, look), kelvin = fireKelvin(t, look);
  return { share: share * look.fire, kelvin, color: glow(kelvin), light: share * look.fire * (kelvin / 2700) ** 3 };
}

/** How far the smoke of a burst has pushed out. [R] NASA: about 11 m sideways, two thirds of it in the first 0.2 s, then almost still. */
export const burstReach = (t, size = 11) => (t <= 0 ? 0 : size * (1 - Math.exp(-t / 0.2)) + 0.12 * size * (1 - Math.exp(-t / 1.5)));

/** Smoke from dark to the pale of the dust it mixes with: 1 dark, 0 pale. [R] NASA: black at 0.3 s, mid grey at 2 s, pale by 5 s. */
export const smokeDark = (t, look = MIX.film) => look.dark * Math.exp(-Math.max(0, t - 0.3) / 1.9);

// ---------------------------------------------------------------- fall

/** Share of free fall. [R] AfE-Turm: frame 0.90, core 0.64; Radio Network House, folding over: 0.43. */
export const FALL = { frame: 0.9, core: 0.64, fold: 0.43 };
export const fallTime = (h, share = FALL.core) => Math.sqrt((2 * Math.max(0, h)) / (share * G));
export const fallSpeed = (h, share = FALL.core) => Math.sqrt(2 * share * G * Math.max(0, h));

// ---------------------------------------------------------------- air and dust pressed out of the storeys

/** Speed of the air out of the openings when a storey closes at `fall` m/s: what the floor sweeps must leave through the holes.
 *  floor, openings: m2. leak: share that leaves another way (stairs, cracks, up) [E].
 *  bent: at most 45 m/s, about the fastest puff we could read [R 39 m/s], else small windows shoot like guns. */
export const jetSpeed = (fall, floor, openings, leak = 0.5) => Math.min(45, (Math.max(0, fall) * floor * (1 - leak)) / Math.max(0.1, openings));

/** How far such a jet reaches after t: it takes in air and slows. [R] AfE-Turm: 14 m/s at first, 10 m/s over the next second. */
export const jetReach = (t, speed, tau = 1.4) => (t <= 0 ? 0 : speed * tau * (1 - Math.exp(-t / tau)));

// ---------------------------------------------------------------- the big cloud

/** Room (m3) the thick cloud fills when it is born. [M] a planning model: twice as wide as the house, a quarter higher than it. */
export const cloudStart = (w, d, h) => 2 * w * 2 * d * 1.25 * h;

/** Kilograms of dust in the air. solid: m3 of concrete or brick that came down. share: floating part of its mass, 0.2 % [E]. */
export const dustMass = (solid, share = 0.002, density = 2400) => Math.max(0, solid) * density * share;

/** Room (m3) this dust fills at a density in the air (kg/m3): 0.05 thick, a wall; 0.001 a haze [E]. */
export const dustVolume = (solid, loading = 0.05) => dustMass(solid) / loading;

/** g': weight of dusty air against clean air, m/s2. loading in kg of dust per m3. */
export const heavier = (loading) => (G * Math.max(0, loading)) / AIR;

/** Speed of a heavy front h metres deep: k sqrt(g' h). [M] k is about 1, 0.7 to 1.4 in measurements. */
export const frontSpeed = (h, loading, k = 1) => k * Math.sqrt(heavier(loading) * Math.max(0, h));

/** The front along the ground after landing, for a house h metres high: {r, v, high} = metres from its wall, speed, depth.
 *  [R] Wyndford (about 73 m): wall + 27 m at landing, 58 m after 4 s, 71 m after 8 s, 89 m after 15 s; Radio Network House (61 m): 14 m/s in the second of landing.
 *  Lengths go with h, times with sqrt(h), as for every flow driven by weight. energy 0 to 1: how much of the house came down.
 *  bent through `reach` (default 1 = real): a street of the game is shorter than the real cloud is wide. */
export function dustFront(t, h, { energy = 1, reach = 1 } = {}) {
  if (t < 0 || energy <= 0 || h <= 0) return { r: 0, v: 0, high: 0 };
  const e = Math.sqrt(clamp(energy)), L = h * reach * e, T = Math.sqrt(h / 73), s = t / T;
  // (r/h)^2 grows evenly with time, as in every heavy pool that spreads, plus a push in the first seconds from the fall itself
  const r = Math.sqrt(0.137 + 0.077 * s + 0.18 * (1 - Math.exp(-s / 2)));
  const d = (0.077 + 0.09 * Math.exp(-s / 2)) / (2 * r);
  return { r: L * r, v: (L * d) / T, high: h * e * (0.14 + 0.16 * (1 - Math.exp(-s / 2.5))) };
}

/** Height of the billows over the pile. [R] Radio Network House: half the house at landing; AfE-Turm: rises 2.9 m/s, as high as the tower was about 24 s later.
 *  bent through `most`: the inspection needs a clear view, so the game may stop it at a share of h. */
export function cloudHeight(t, h, { energy = 1, most = 1 } = {}) {
  if (t < 0 || h <= 0) return 0;
  const T = Math.sqrt(h / 116);
  return h * Math.sqrt(clamp(energy)) * Math.min(most, 0.25 + 0.75 * (1 - Math.exp(-t / T / 9)));
}

/** What is left of the thickness: thick at first, thinned by spreading and wind. [M] Baltimore: back to normal air in 15 min at most places.
 *  bent through `hurry` (1 = real, 12 = the game): 15 minutes become about 75 seconds, the pile is readable after about 8. */
export const dustLeft = (t, hurry = 1) => 1 / (1 + ((Math.max(0, t) * hurry) / 60) ** 1.5);

/** Falling speed of a grain (diameter in m) in still air: Stokes, with the drag of larger grains. 10 um 0.007, 66 um 0.25, 1 mm about 6 m/s. */
export function settleSpeed(diameter, density = 2400) {
  const mu = 1.81e-5, slow = (density * G * diameter * diameter) / (18 * mu);
  const fast = Math.sqrt((4 * density * G * diameter) / (3 * AIR * 0.45));
  return (slow * fast) / (slow + fast);
}

/** Wind in m/s at height y from the wind at 10 m: slow at the ground, so the top of the cloud leans over. */
export const windAt = (y, wind = 1.8) => wind * (clamp(y, 0.5, 200) / 10) ** 0.2;

/** Share of light that passes through `path` metres of dust. visible: metres you can see in it (contrast falls to 2 %). [M] Koschmieder: 3.912 / visible */
export const lightThrough = (path, visible) => Math.exp((-3.912 * Math.max(0, path)) / Math.max(0.1, visible));

/** Dust in sun, sRGB. [R] from the videos, sunny side and shadow inside. The two are far apart: that is what makes it look solid. */
export const DUST = {
  concrete: { sun: '#e6ddd0', shade: '#81786c' }, // AfE-Turm, 5 % and 95 % of the brightness
  brick: { sun: '#d8c4bb', shade: '#6f5b54' }, // [E] the same step, pulled to red-brown
  glass: { sun: '#d2d0ce', shade: '#5a5c62' }, // [E] steel and glass tower, colder and darker
};

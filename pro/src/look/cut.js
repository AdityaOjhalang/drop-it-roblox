// The part of a neighbour that a falling house tears away, as one function: how deep the house is gone, seen from the wall that was hit.
// Local frame of that wall: u from 0 to L along it, y up from 0 to H, depth from 0 (the wall) to D (the far wall).
// The same function stands in GLSL below: the shader leaves the drawn house away there, ruin.js builds what is seen behind it.

/** at: where along the wall it was hit; power 0..1 how hard; seed: any number; flat: a hut, crushed from end to end */
export function makeCut({ L, H, D, at, power, seed = 0, flat = false }) {
  const half = flat ? L * 1.2 : Math.min(2.5 + 6.5 * power, L * 0.62), deep = D * (flat ? 0.92 : 0.35 + 0.45 * power), ph = (seed % 97) * 0.37;
  /** metres that are gone at this place of the wall; 0: the wall stands */
  const depth = (u, y) => {
    const t = Math.min(1, Math.max(0, (1 - Math.abs(u - at) / half) / 0.45)), side = t * t * (3 - 2 * t);
    if (side <= 0) return 0;
    const jag = 0.3 * Math.sin(u * 2.1 + ph) + 0.2 * Math.sin(u * 4.7 + y * 1.9 + ph * 2) + 0.12 * Math.sin(y * 7.3 + u * 1.1 + ph * 3);
    return Math.max(0, deep * (0.32 + 0.68 * Math.min(1, y / H)) * side + jag * side);
  };
  return { L, H, D, at, power, half, deep, ph, depth };
}

/** float cutDepth(vec2 uy, vec4 a, float H): a = at, half, deep, ph; H: height */
export const CUT_GLSL = /* glsl */ `
float cutDepth(vec2 p, vec4 a, float H) {
  float t = clamp((1.0 - abs(p.x - a.x) / a.y) / 0.45, 0.0, 1.0), side = t * t * (3.0 - 2.0 * t);
  float jag = 0.3 * sin(p.x * 2.1 + a.w) + 0.2 * sin(p.x * 4.7 + p.y * 1.9 + a.w * 2.0) + 0.12 * sin(p.y * 7.3 + p.x * 1.1 + a.w * 3.0);
  return max(0.0, a.z * (0.32 + 0.68 * min(1.0, p.y / H)) * side + jag * side);
}`;

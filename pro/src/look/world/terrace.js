/** The roof terrace from which people watch the Glass Tower: its middle, the height of its floor, and the direction in which one looks at the
 * tower. No three.js here: the film asks it too. The sun stands a little to the right of the tower from there. */
const x = -533, z = 370, l = Math.hypot(x, z);
export const TERRACE = { x, z, floor: 46, look: [-x / l, -z / l] };

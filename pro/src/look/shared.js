// What several houses use together (rubble, leaves, signs) outlives each of them. Three.js lets such a thing hold on to every renderer that ever drew
// it, and with the renderer the whole game behind it. So each view lets go of all of them when it goes; the next one loads them again by itself.
const all = new Set();
export const keep = (o) => { all.add(o); return o; };
export const release = () => { for (const o of all) o.dispose(); };

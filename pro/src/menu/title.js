// The title: steel stencil letters on a beam, drawn here. The last one has already begun to fall.
// Each letter: its outline (100 high), its width, and the bridges a stencil needs (cut out of the plate).
const LETTERS = {
  D: ['M0 0H46L64 18V82L46 100H0ZM22 21V79H37L42 73V27L37 21Z', 64, [[27, -2, 6, 26], [27, 76, 6, 26]]],
  R: ['M0 0H47L64 17V47L54 57L68 100H44L33 64H22V100H0ZM22 21V44H36L42 38V27L36 21Z', 66, [[27, -2, 6, 26], [-2, 70, 26, 6]]],
  O: ['M18 0H46L64 18V82L46 100H18L0 82V18ZM22 28V72L28 79H36L42 72V28L36 21H28Z', 64, [[29, -2, 6, 26], [29, 76, 6, 26]]],
  P: ['M0 0H47L64 17V49L47 66H22V100H0ZM22 21V45H36L42 39V27L36 21Z', 62, [[27, -2, 6, 26], [-2, 72, 26, 6]]],
  I: ['M0 0H23V100H0Z', 23, [[-2, 47, 28, 6]]],
  T: ['M0 0H68V22H46V100H22V22H0Z', 68, [[20, 25, 28, 6]]],
};
export function titleSvg() {
  let x = 6, out = '';
  const layer = (inner, more) => `<span ${more}><svg viewBox="-4 -2 466 142" aria-hidden="true">${inner}</svg></span>`;
  [...'DROP IT'].forEach((c, i) => {
    if (c === ' ') { x += 24; return; }
    const [d, w, cuts] = LETTERS[c], id = `cut${i}`, red = i > 4;
    const mask = `<mask id="${id}" maskUnits="userSpaceOnUse" x="-4" y="-4" width="90" height="120"><rect x="-4" y="-4" width="90" height="120" fill="#fff"/>${cuts.map(([a, b, p, q]) => `<rect x="${a}" y="${b}" width="${p}" height="${q}" fill="#000"/>`).join('')}</mask>`;
    const plate = (dx, dy, fill, more = '') => `<g transform="translate(${dx} ${dy})"><path mask="url(#${id})" d="${d}" fill-rule="evenodd" fill="${fill}" ${more}/></g>`;
    const depth = [...Array(9).keys()].reverse().map((k) => plate((k + 1) * 0.95, (k + 1) * 0.8, red ? '#5c1609' : k ? '#23282d' : '#3b4248')).join('');
    const bolts = [[5.5, 6], ...(c === 'T' ? [[62, 6]] : []), ...(c === 'O' ? [] : [[c === 'T' ? 27.5 : 5.5, 94]])].filter(() => c !== 'O').map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.7" fill="rgba(20,18,14,.55)"/>`).join('');
    // every letter is a layer of its own: it falls smoothly even while the page is busy building the city
    const foot = [c === 'T' ? x + 44 : x + w / 2, c === 'T' ? 116 : 66];
    out += layer(`<defs>${mask}</defs><g transform="translate(${x} 16)">${depth}${plate(0, 0, red ? 'url(#plateR)' : 'url(#plate)')}${bolts}</g>`, `class="l${c === 'T' ? ' tip' : ''}" style="--i:${i};transform-origin:${((foot[0] + 4) / 4.66).toFixed(1)}% ${((foot[1] + 2) / 1.42).toFixed(1)}%"`);
    x += w + 9;
  });
  return `${layer(`<defs>
    <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset=".55" stop-color="#f3e7cc"/><stop offset="1" stop-color="#d9c8a3"/></linearGradient>
    <linearGradient id="plateR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0593a"/><stop offset=".6" stop-color="#cf3f22"/><stop offset="1" stop-color="#a92d14"/></linearGradient></defs>
    <g><rect x="0" y="119" width="388" height="4" fill="#59626a"/><rect x="0" y="123" width="388" height="7" fill="#343b41"/><rect x="0" y="130" width="388" height="4" fill="#20252a"/>${[...Array(13).keys()].map((k) => `<circle cx="${12 + k * 30.3}" cy="126.5" r="1.5" fill="#79838b"/>`).join('')}</g>`, 'class="beam"')}${out}`;
}

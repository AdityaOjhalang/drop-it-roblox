// A round house with a spiral, on the desk: the ramp unrolled (ten turns, each a button; whole turns in a row are one chain) and the ring
// from above (createRingPlan: the same functions as createPlan of plan2d.js, for a house that is a circle).
import { readStroke } from '../game/drum.js';
import { runs, spiralView } from '../sim/index.js';
import { turnList } from '../sim/explain-drum.js';
import { BAND } from './bands.js';
import { lettering } from './type.js';

const { atan2, cos, hypot, max, min, round, sin, PI } = Math, TAU = 2 * PI;
const tone = (u) => BAND.find(([top]) => u * 100 <= top)[1], pct = (u) => round(u * 100);
const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);

/** What the ramp does with this plan, in one sentence */
export function turnWords(building, plan) {
  const view = spiralView(building, plan), weak = view.filter((t) => t.use > 1).map((t) => t.storey);
  if (weak.length) return `<b>It falls before you fire.</b> Without ${turnList(weak)} the columns there cannot carry the house.${weak.some((s) => view[s].by === 'hand') ? ' Cut low turns by charge.' : ''}`;
  const chains = runs(view.map((t) => !t.by)).filter(([a, b]) => b > a);
  if (chains.length === 1 && chains[0][1] - chains[0][0] === view.length - 1) return '<b>The ramp is whole.</b> The house hangs in it, even without its columns.';
  if (chains.length) return `<b>Turns ${and(chains.map(([a, b]) => (b - a > 1 ? `${a} to ${b}` : `${a} + ${b}`)))} are whole.</b> Whole turns in a row hold the house up.`;
  if (!view[0].by) return '<b>Turn 0 is whole.</b> It holds the house up when the columns go.';
  return '<b>No two whole turns in a row.</b> The ramp lets go.';
}

/** The ramp unrolled, from the ground (left) to the roof (right). Under every turn the columns of its floor with their load. by: what a tap does, 'hand' or 'charge' */
export function turns(building, plan, by) {
  const view = spiralView(building, plan), n = view.length, W = 100 / n, up = (s) => 76 - s * 5.4; // y of the start of a turn, of 100
  const bar = (s, a, b, cls) => `<path class="${cls}" d="M${(s + a) * W} ${up(s + a)}L${(s + b) * W} ${up(s + b)}"/>`;
  const road = view.map(({ storey: s, by: cut, use, chain }) => `<path class="legs" style="stroke:${tone(use)}" d="M${(s + 0.5) * W} ${up(s + 0.5)}V100"/>${cut ? bar(s, 0.04, 0.96, `gone ${cut}`) : `${bar(s, chain && s > chain[0] ? 0 : 0.06, chain && s < chain[1] ? 1 : 0.94, chain ? 'edge chain' : 'edge')}${bar(s, chain && s > chain[0] ? 0 : 0.09, chain && s < chain[1] ? 1 : 0.91, chain ? 'road chain' : 'road')}`}`);
  const say = { hand: 'cut by hand', charge: 'cut by charge' };
  const button = ({ storey: s, by: cut, use, chain }) => `<button data-act="turn ${s}" aria-pressed="${!!cut}" aria-label="Turn ${s}: ${cut ? say[cut] : chain ? `whole, together with turns ${chain[0]} to ${chain[1]}` : 'whole'}. Columns ${pct(use)} %. ${cut === by ? 'Make it whole' : `Cut it by ${by}`}">${cut ? `<em class="${cut}" style="top:${(up(s + 0.5) * 1.04).toFixed(1)}px">${cut === 'hand' ? 'hand' : '0.0'}</em>` : ''}<i class="${use > 1 ? 'over' : ''}">${pct(use)}</i><b>${s}</b></button>`;
  return `<div class="turns"><div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${road.join('')}</svg>${view.map(button).join('')}</div><p><span>ground</span><span>load of the columns under each turn</span><span>roof</span></p></div>`;
}

export const drumStyle = `
#planwrap.ring{height:300px}
#chargeBox:has(.drumdesk),#tray.plan .drumdesk+.side{min-height:0}
#tray.plan:has(.drumdesk){padding-bottom:16px}
.drumdesk{display:flex;flex-direction:column;gap:12px;width:470px;flex:none}
.turns{background:#f7f1e0;border:2px solid var(--ink);border-radius:3px}
.turns>div{position:relative;display:flex;height:150px}
.turns svg{position:absolute;left:0;top:0;width:100%;height:104px}
.turns path{fill:none;vector-effect:non-scaling-stroke}
.turns .legs{stroke-width:12px}
.turns .edge{stroke:var(--ink);stroke-width:19px}
.turns .road{stroke:#b9b4a8;stroke-width:14px}
.turns .edge.chain{stroke:var(--marker);stroke-width:23px}
.turns .road.chain{stroke:#ffd23f}
.turns .gone{stroke:#8d8574;stroke-width:2px;stroke-dasharray:4 4}
.turns button{flex:1 1 0;min-width:0;padding:0;border:0;background:none;position:relative;color:var(--ink)}
.turns button:hover{background:rgba(255,210,63,.28)}
.turns em{position:absolute;left:50%;transform:translate(-50%,-50%);padding:2px 3px;border:2px solid var(--ink);border-radius:3px;font:var(--t-label);font-style:normal;color:#fff;background:#d8392b}
.turns em.hand{color:var(--ink);background:#ff9a3c}
.turns i,.turns button>b{position:absolute;left:0;right:0;text-align:center}
.turns i{bottom:24px;font:var(--t-label);font-style:normal}
.turns i::after{content:"%"}
.turns i.over{color:#fff;background:var(--marker)}
.turns button>b{bottom:1px;font:var(--t-button)}
.turns>p{display:flex;justify-content:space-between;padding:1px 8px 3px;font:var(--t-label);color:var(--soft);max-width:none}
@media (min-width:901px) and (max-width:1420px) and (min-height:521px){.drumdesk{width:420px}#planwrap.ring{height:240px}}
@media (max-width:820px),(max-height:520px){#chargeBox:has(.drumdesk){gap:8px}.drumdesk{width:100%}.turns em{padding:2px 0;border-width:1px;min-width:34px}#planwrap.ring{height:auto;aspect-ratio:1.25/1}}
`;

// ---------------- the ring from above
export function createRingPlan(canvas, building) {
  const g = canvas.getContext('2d'), { ring, grid, members } = building, R = ring.radii[1], byId = new Map(members.map((m) => [m.id, m]));
  // the plan is no map: the inner ring is drawn wider so that a finger meets one column, and the houses stand nearer. [metres, metres on the paper]
  const STOPS = [[0, 0], [ring.radii[0], 7.6], [R, R], [R + 1, R + 1], [R + 8, R + 4.6], [R + 60, R + 32]];
  const bend = (r, from, to) => { const k = min(STOPS.length - 1, max(1, STOPS.findIndex((s) => s[from] >= r))), a = STOPS[k], b = STOPS[k - 1]; return b[to] + (r - b[from]) / (a[from] - b[from]) * (a[to] - b[to]); };
  const HALF = R + 6.2; // metres of paper from the middle to the upper edge
  let w = 1, h = 1, scale = 1, goal = null;
  const paper = (x, z) => { const r = hypot(x, z), k = r < 0.01 ? 1 : bend(r, 0, 1) / r; return [w / 2 + x * k * scale, h / 2 + z * k * scale]; };
  const pol = (r, a) => [w / 2 + cos(a) * r * scale, h / 2 + sin(a) * r * scale]; // r on the paper
  function fit() {
    const r = canvas.getBoundingClientRect(), dpr = min(2, devicePixelRatio || 1);
    w = max(1, r.width); h = max(1, r.height);
    if (canvas.width !== round(w * dpr) || canvas.height !== round(h * dpr)) { canvas.width = round(w * dpr); canvas.height = round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = min(w, h) / (2 * HALF);
  }
  // a quarter of the ramp is pressed and marked at its own middle, nearer to the centre than the inner columns
  const spot = (m) => (m.kind === 'ramp' ? pol(4, (m.quarter + 0.5) * TAU / 4) : paper(m.pos[0], m.pos[2]));
  /** pointer (page pixels) to metres */
  const toPlan = (cx, cy) => { fit(); const r = canvas.getBoundingClientRect(), x = (cx - r.left - w / 2) / scale, z = (cy - r.top - h / 2) / scale, d = hypot(x, z), k = d < 0.01 ? 1 : bend(d, 1, 0) / d; return [x * k, z * k]; };
  /** where a member sits on the page */
  const toPage = (id) => { fit(); const r = canvas.getBoundingClientRect(), [x, y] = spot(byId.get(id)); return [r.left + x, r.top + y]; };
  function memberAt(cx, cy, floor) {
    fit();
    const r = canvas.getBoundingClientRect(); let best = null, d = 26;
    for (const m of members) if (m.storey === floor) { const [x, y] = spot(m), k = hypot(cx - r.left - x, cy - r.top - y); if (k < d) { d = k; best = m.id; } }
    return best;
  }
  const circle = (r) => { g.beginPath(); g.arc(w / 2, h / 2, r * scale, 0, TAU); };
  const word = (t, x, y) => { g.lineWidth = 4; g.strokeStyle = '#173a5e'; g.strokeText(t, x, y); g.fillText(t, x, y); };

  /** @param s as in plan2d.js. chain: storeys whose turn belongs to a chain */
  function draw(s) {
    fit(); goal = s.goal ?? goal;
    g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const small = max(14, round(scale * 1.5)), size = max(26, min(34, scale * 3.6));
    g.font = lettering('label', small);
    const has = (o) => !o.goals || !goal || o.goals.includes(goal);
    // round it: the vault, the houses, the park
    const cellar = building.vault && has(building.vault) ? building.vault : null;
    if (cellar) {
      const x = paper(cellar.x1, 0)[0];
      g.save(); g.beginPath(); g.rect(0, 0, x, h); g.clip(); g.strokeStyle = 'rgba(255,190,120,0.3)'; g.lineWidth = 2;
      for (let k = -h; k < x; k += 13) { g.beginPath(); g.moveTo(k, h); g.lineTo(k + h, 0); g.stroke(); }
      g.restore(); g.setLineDash([7, 6]); g.strokeStyle = '#ffbe78'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(120,190,110,0.28)'; const edge = pol(R + 1.6, 0)[0]; g.fillRect(edge, 0, w - edge, h);
    }
    for (const n of building.neighbours) if (has(n)) {
      const cx = (n.x0 + n.x1) / 2, cz = (n.z0 + n.z1) / 2, side = Math.abs(cx) > Math.abs(cz), near = max(R + 7, side ? min(Math.abs(n.x0), Math.abs(n.x1)) : min(Math.abs(n.z0), Math.abs(n.z1))), [px, py] = side ? paper(Math.sign(cx) * near, 0) : paper(0, Math.sign(cz) * near), wide = 24 * 0.62 * scale, deep = 7 * scale;
      const box = side ? [cx > 0 ? px : px - deep, py - wide / 2, deep, wide] : [px - wide / 2, cz > 0 ? py : py - deep, wide, deep];
      g.fillStyle = '#d9a08a'; g.strokeStyle = '#5b2f22'; g.lineWidth = 2; g.fillRect(...box); g.strokeRect(...box);
    }
    // the house: outer wall, edge of the hole, axes
    g.fillStyle = 'rgba(190,220,255,0.12)'; circle(R + 1.4); g.fill(); g.strokeStyle = 'rgba(235,245,255,0.85)'; g.lineWidth = 2; g.stroke();
    g.setLineDash([4, 5]); g.strokeStyle = 'rgba(210,232,255,0.3)'; g.lineWidth = 1;
    for (let a = 0; a < ring.axes; a++) { g.beginPath(); g.moveTo(...pol(6.6, a * TAU / ring.axes)); g.lineTo(...pol(R + 1.4, a * TAU / ring.axes)); g.stroke(); }
    for (const r of [7.6, R]) { circle(r); g.stroke(); }
    g.setLineDash([]);
    // the turn of this floor: four quarters
    const own = members.filter((m) => m.storey === s.floor), quarter = own.filter((m) => m.kind === 'ramp'), n = (id) => s.charges.get(id)?.n ?? 0;
    const broken = quarter.some((m) => s.removed.has(m.id) || n(m.id) >= m.charges);
    for (const m of quarter) {
      const a = m.quarter * TAU / 4 + 0.05, b = a + TAU / 4 - 0.1, gone = s.removed.has(m.id);
      g.beginPath(); g.arc(w / 2, h / 2, 5.6 * scale, a, b); g.arc(w / 2, h / 2, 2.6 * scale, b, a, true); g.closePath();
      if (gone) { g.setLineDash([4, 4]); g.lineWidth = 2; g.strokeStyle = '#ff9a3c'; g.stroke(); g.setLineDash([]); } else { g.fillStyle = broken ? 'rgba(185,180,168,0.55)' : s.chain?.includes(s.floor) ? '#ffd23f' : '#d6d2c6'; g.fill(); }
    }
    // the columns
    const half = max(9, scale * 1.3) / 2;
    for (const m of own) if (m.kind === 'column') {
      const [x, y] = spot(m), u = s.use?.[m.id];
      g.fillStyle = u !== undefined && u >= 0 ? tone(u) : '#e8f1ff'; g.fillRect(x - half, y - half, half * 2, half * 2);
      if (s.weakened.has(m.id)) { g.strokeStyle = '#ff9a3c'; g.lineWidth = 3; g.strokeRect(x - half - 2, y - half - 2, half * 2 + 4, half * 2 + 4); }
    }
    g.fillStyle = '#dcecff';
    for (let a = 0; a < ring.axes; a++) word(grid.letters[a], ...pol(R + (a % 2 ? 3.4 : 2.9), a * TAU / ring.axes));
    // the brush stroke
    if (s.stroke?.length) {
      const pts = s.stroke.map((p) => paper(...p));
      g.strokeStyle = 'rgba(255,196,64,0.6)'; g.lineWidth = max(12, scale * 1.6); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
      if (pts.length > 1) { // an arrow says which way
        const e = pts.at(-1), b = pts[max(0, pts.length - 4)], a = atan2(e[1] - b[1], e[0] - b[0]), l = max(15, scale * 2.2);
        g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(e[0] + cos(a) * l, e[1] + sin(a) * l); g.lineTo(e[0] + cos(a + 2.3) * l, e[1] + sin(a + 2.3) * l); g.lineTo(e[0] + cos(a - 2.3) * l, e[1] + sin(a - 2.3) * l); g.fill();
      }
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(...pts[0], max(11, scale * 1.4), 0, TAU); g.fill(); g.fillStyle = '#1c2a3a'; g.fillText('1', pts[0][0], pts[0][1] + 0.5);
    }
    // charges: painted boxes with their second
    g.font = lettering('button', max(15, round(size * 0.56)));
    for (const [id, c] of s.charges) {
      const m = byId.get(id); if (m?.storey !== s.floor) continue;
      const [x, y] = spot(m), flash = s.flash?.has(id), k = flash ? 1.3 : 1;
      g.fillStyle = flash ? '#fff3b0' : c.type === 'push' ? '#2f6fd6' : '#d8392b'; g.strokeStyle = '#1b130f'; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(x - size * k / 2, y - size * k / 2.6, size * k, size * k / 1.3, 3); g.fill(); g.stroke();
      g.fillStyle = flash ? '#1b130f' : '#fff'; g.fillText(c.delay.toFixed(1), x, y + 0.5);
    }
    // rings round what is chosen or hinted at
    const mark = (id, color, dash, grow = 0) => { const m = byId.get(id); if (m?.storey !== s.floor) return; g.strokeStyle = color; g.lineWidth = 3; g.setLineDash(dash); g.beginPath(); g.arc(...spot(m), max(17, scale * 2) + grow, 0, TAU); g.stroke(); g.setLineDash([]); };
    if (s.selected) mark(s.selected, '#4fe3ff', []);
    for (const id of s.hint ?? []) mark(id, '#ffd23f', [5, 4], sin(performance.now() / 160) * 3);
    if (s.wrapped) for (const id of s.wrapped) mark(id, '#d9c393', []);
    // words last, on top
    g.font = lettering('label', small); g.fillStyle = '#dcecff'; g.textAlign = 'left'; word(`Floor ${s.floor}`, 10, small);
    if (cellar) { const x = paper(cellar.x1, 0)[0]; g.fillStyle = '#ffd9b0'; word('old vault', 10, small * 2.4); g.textAlign = 'center'; g.fillStyle = '#d4f0c8'; word('park', w - 34, h / 2 + small * 1.8); }
    if (s.stroke?.length > 2) { // what the stroke means
      g.fillStyle = 'rgba(16,38,62,0.9)'; g.fillRect(0, h - small * 1.35, w, small * 1.35); g.fillStyle = '#ffe9a8'; g.textAlign = 'center'; g.fillText(readStroke(building, s.stroke).text, w / 2, h - small * 0.64);
    }
    if (s.box) { const [a, b] = s.box.map((p) => paper(...p)); g.strokeStyle = '#ffd23f'; g.fillStyle = 'rgba(255,210,63,0.15)'; g.lineWidth = 2; g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); g.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
  }
  return { draw, toPlan, toPage, memberAt };
}

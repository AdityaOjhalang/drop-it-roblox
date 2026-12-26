// The desk of the Drum alone, for tools/drum-plan.mjs: the unrolled ramp and the ring plan of src/ui/drum.js with the tray of the game round them.
// It has the same two steps and the same brush as the page; it cannot fire.
import { cutTurn, DRUM, paintRing, readStroke } from '../src/game/drum.js';
import { getBuilding, liveUse, spiralView } from '../src/sim/index.js';
import { createRingPlan, drumStyle, turns, turnWords } from '../src/ui/drum.js';
import { letteringReady } from '../src/ui/type.js';

const B = getBuilding('the-drum'), $ = (q) => document.querySelector(q), job = DRUM.jobs.find((j) => j.goal === new URLSearchParams(location.search).get('goal')) ?? DRUM.jobs[0];
document.head.insertAdjacentHTML('beforeend', `<style>${drumStyle}</style>`);
const ui = window.__drum = { step: 'prepare', plan: job.start(), stroke: null, live: null, said: '' }, canvas = document.createElement('canvas'), view = createRingPlan(canvas, B);
canvas.id = 'plan';
const mode = () => (ui.step === 'prepare' ? 'hand' : 'charge'), sim = () => ({ building: B.id, goal: job.goal, prep: ui.plan.prep, charges: ui.plan.charges.map((c) => ({ id: c.id, type: c.type, delay: c.base })) });

function render() {
  const charges = ui.step === 'charges', tap = matchMedia('(pointer:coarse)').matches ? 'Tap' : 'Click';
  $('#steps').innerHTML = ['prepare', 'charges'].map((s) => `<button data-act="step ${s}" class="${ui.step === s ? 'now' : ''}"><i></i>${s[0].toUpperCase() + s.slice(1)}</button>`).join('');
  const strip = turns(B, ui.plan, mode()), ring = '<div id="planslot"></div>';
  $('#tray').innerHTML = `<div id="chargeBox"><div class="drumdesk">${charges ? ring + strip : strip}</div><div class="side"><h2>${charges ? 'Charges and their order' : 'Prepare the ramp'}</h2><div class="info">${turnWords(B, ui.plan)}</div>
    <p class="note">${charges ? `${tap} a turn to cut it by charge. Drag over the ring to paint the order.` : `${tap} a turn to cut it by hand. That is cheap, but the columns there must carry alone.`}</p></div></div>`;
  const wrap = document.createElement('div'); wrap.id = 'planwrap'; wrap.className = 'ring'; wrap.append(canvas); $('#planslot')?.replaceWith(wrap);
  canvas.classList.toggle('brush', charges);
  draw();
}
function draw() {
  if (!canvas.isConnected) return;
  const charges = new Map(), use = liveUse(sim()).use;
  for (const c of ui.live ?? ui.plan.charges) charges.set(c.id, { delay: c.base, type: c.type, n: (charges.get(c.id)?.n ?? 0) + 1 });
  view.draw({ goal: job.goal, floor: 0, charges: ui.step === 'charges' ? charges : new Map([...charges].filter(([id]) => id[0] === 'R')), use, stroke: ui.stroke, removed: new Set(ui.plan.prep.filter((p) => p.action === 'remove').map((p) => p.id)), weakened: new Set(), chain: spiralView(B, sim()).filter((t) => t.chain).map((t) => t.storey) });
}
document.addEventListener('click', (e) => {
  const [act, v] = (e.target.closest('[data-act]')?.dataset.act ?? '').split(' ');
  if (act === 'step') ui.step = v;
  if (act === 'turn') { const now = spiralView(B, sim())[v].by; cutTurn(ui.plan, B, Number(v), now === mode() ? null : mode()); }
  if (act) render();
});
let pts = null;
canvas.addEventListener('pointerdown', (e) => { if (ui.step !== 'charges') return; canvas.setPointerCapture(e.pointerId); pts = [view.toPlan(e.clientX, e.clientY)]; });
canvas.addEventListener('pointermove', (e) => {
  if (!pts) return;
  const p = view.toPlan(e.clientX, e.clientY), last = pts.at(-1);
  if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.7) pts.push(p);
  if (pts.length > 2) { ui.stroke = pts; ui.live = paintRing(ui.plan.charges, B, pts); draw(); }
});
canvas.addEventListener('pointerup', () => { if (pts?.length > 2) { ui.plan.charges = paintRing(ui.plan.charges, B, pts); ui.said = readStroke(B, pts).text; } pts = ui.live = null; render(); });
canvas.addEventListener('pointercancel', () => { pts = ui.live = ui.stroke = null; draw(); });
addEventListener('resize', draw);
letteringReady().then(() => { render(); ui.ready = true; });

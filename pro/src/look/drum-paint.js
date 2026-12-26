// Paint, signs, rust and water marks of the Drum, and the two materials only it needs. One call from materials.js.
import * as THREE from 'three';
import { CELLS } from './drum-cells.js';
import { seeded } from './geo.js';
import { canvasTexture } from './materials.js';

const { cos, sin } = Math;

// ---------------- what is painted or has run down: one picture with 8 x 4 fields
function paintSheet() {
  const S = 256, t = canvasTexture(S * 8, S * 4, (g) => {
    const r = seeded(1964), cell = (n, draw) => { g.save(); g.beginPath(); g.rect((n % 8) * S, (n >> 3) * S, S, S); g.clip(); g.translate((n % 8) * S, (n >> 3) * S); draw(); g.restore(); };
    /** old paint: small bites out of it */
    const worn = (n) => { g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < n; k++) { g.globalAlpha = r(0.9, 0.3); g.beginPath(); g.ellipse(r(S), r(S), r(7, 1), r(4, 1), r(3), 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < 10; k++) cell(k, () => { g.fillStyle = '#f2ecd8'; g.font = '700 250px "Arial Narrow", Arial, sans-serif'; g.fillText(k, S / 2, S * 0.54); worn(90); });
    cell(CELLS.arrow, () => { g.fillStyle = '#f2ecd8'; g.beginPath(); for (const [x, y] of [[128, 8], [196, 112], [148, 112], [148, 248], [108, 248], [108, 112], [60, 112]]) g.lineTo(x, y); g.fill(); worn(110); });
    cell(CELLS.park, () => { g.fillStyle = '#f2ecd8'; g.font = '800 250px Arial, sans-serif'; g.fillText('P', S / 2, S * 0.54); worn(60); });
    const blob = (n, rgb, a, many) => cell(n, () => { for (let k = 0; k < many; k++) { const x = 128 + r(70, -70), y = 128 + r(70, -70), R = r(56, 14), f = g.createRadialGradient(x, y, 0, x, y, R); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(0, 0, S, S); } });
    blob(CELLS.stain, '22,20,17', 0.3, 13); blob(CELLS.stain2, '30,28,24', 0.2, 18);
    cell(CELLS.tyre, () => { for (const x of [62, 194]) { const f = g.createLinearGradient(x - 26, 0, x + 26, 0); f.addColorStop(0, 'rgba(24,23,21,0)'); f.addColorStop(0.5, 'rgba(24,23,21,0.42)'); f.addColorStop(1, 'rgba(24,23,21,0)'); g.fillStyle = f; g.fillRect(x - 26, 0, 52, S); } });
    cell(CELLS.crack, () => { g.strokeStyle = 'rgba(26,24,21,0.85)'; for (let k = 0; k < 4; k++) { let x = 128, y = 128, a = k * 1.6 + r(0.8); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 12; i++) { a += r(0.6, -0.6); x += cos(a) * 11; y += sin(a) * 11; g.lineTo(x, y); } g.stroke(); } });
    // runs that start at the top and fade on their way down
    const run = (n, rgb, a, many, wide) => cell(n, () => { for (let k = 0; k < many; k++) { const x = r(S - 20, 20), w = r(wide, 3), h = r(S, S * 0.3), f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(0.35, `rgba(${rgb},${a * 0.55})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; for (const s of [1, 0.6, 0.3]) g.fillRect(x - w * s / 2, 0, w * s, h * (0.8 + s * 0.2)); } });
    run(CELLS.rust, '132,62,22', 0.42, 7, 20); run(CELLS.rust2, '118,58,26', 0.36, 11, 13);
    run(CELLS.water, '32,33,28', 0.3, 13, 34); run(CELLS.water2, '46,52,38', 0.26, 17, 26);
    cell(CELLS.walk, () => { g.fillStyle = '#d9a527'; for (let k = -4; k < 8; k++) { g.beginPath(); for (const [x, y] of [[0, 0], [32, 0], [288, 256], [256, 256]]) g.lineTo(x + k * 64 - 64, y); g.fill(); } worn(120); });
    cell(CELLS.noway, () => { g.fillStyle = '#b3372b'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.fillStyle = '#f2ecd8'; g.fillRect(44, 104, 168, 48); worn(50); });
    cell(CELLS.exit, () => { g.fillStyle = '#1f5b46'; g.fillRect(0, 48, S, 160); g.fillStyle = '#f2ecd8'; g.font = '700 104px Arial, sans-serif'; g.fillText('EXIT', S / 2, 134); worn(50); });
    cell(CELLS.block, () => { g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); worn(60); });
  }, { repeat: false });
  t.anisotropy = 8;
  return t;
}
/** the materials only this house needs. Call it before the materials are patched for moving bodies */
export function drumMaterials(M) {
  const paint = { map: paintSheet(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.86, vertexColors: true, envMapIntensity: 0.6 };
  M.drumPaint = new THREE.MeshStandardMaterial(paint);
  const board = (w, h, draw) => new THREE.MeshStandardMaterial({ map: canvasTexture(w, h, (g) => { draw(g); const r = seeded(w); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(70,48,28,${r(0.2)})`; g.fillRect(r(w), r(h), r(6, 1), r(18, 1)); } }, { repeat: false }), roughness: 0.6, vertexColors: true });
  M.drumSign = board(1024, 160, (g) => { g.fillStyle = '#1d3f52'; g.fillRect(0, 0, 1024, 160); g.strokeStyle = '#efe5c6'; g.lineWidth = 6; g.strokeRect(12, 12, 1000, 136); g.fillStyle = '#efe5c6'; g.font = '700 92px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KETTLEDRUM CAR PARK', 512, 86, 940); });
  M.drumP = board(256, 256, (g) => { g.fillStyle = '#1f5f94'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f4efe0'; g.lineWidth = 10; g.strokeRect(14, 14, 228, 228); g.fillStyle = '#f4efe0'; g.font = '800 210px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 128, 140); });
  M.drumHut = board(512, 128, (g) => { g.fillStyle = '#d8a02a'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#22201c'; g.font = '700 84px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TICKETS', 256, 70); });
  // light that the sunny edge of each floor throws back under the floor above: the round floors are 14 m deep and would be black from outside
  for (const [name, from, glow] of [['drumFloor', 'ceiling', 0.1], ['drumPost', 'column', 0.09]]) {
    const m = M[name] = M[from].clone();
    m.onBeforeCompile = M[from].onBeforeCompile; m.customProgramCacheKey = M[from].customProgramCacheKey;
    m.emissive = new THREE.Color('#fff1dc'); m.emissiveMap = m.map; m.emissiveIntensity = glow;
  }
  return M;
}

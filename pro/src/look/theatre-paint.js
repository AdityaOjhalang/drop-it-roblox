// Paint, gold and cloth of the old theatre: its name, its posters, the painted ceiling. One call from materials.js, for every house and the city.
import * as THREE from 'three';
import { seeded } from './geo.js';
import { canvasTexture } from './materials.js';

const NAME = 'THE GOLDEN HERON', TAU = Math.PI * 2;

/** the round painting in the ceiling of the hall: evening sky, clouds, herons on the wing, a golden wreath */
function sky(g) {
  const W = 1024, H = 683, r = seeded(1911), cx = W / 2, cy = H / 2;
  g.fillStyle = '#e6d6b4'; g.fillRect(0, 0, W, H);
  // coffers with gold edges round it
  const n = 12, m = 8, w = W / n, h = H / m;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    g.fillStyle = (i + j) % 2 ? '#8f2f2c' : '#2c5560'; g.fillRect(i * w + 9, j * h + 9, w - 18, h - 18);
    g.strokeStyle = '#d6a43c'; g.lineWidth = 5; g.strokeRect(i * w + 9, j * h + 9, w - 18, h - 18);
    g.fillStyle = '#e4b84e'; g.beginPath();
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, q = k % 2 ? 9 : 22; g.lineTo(i * w + w / 2 + Math.cos(a) * q, j * h + h / 2 + Math.sin(a) * q); }
    g.fill();
  }
  g.save(); g.translate(cx, cy); g.scale(1.12, 1);
  for (const [q, c] of [[318, '#c08a2a'], [308, '#f0cf78'], [296, '#7c241f'], [276, '#e0b04a']]) { g.fillStyle = c; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fill(); }
  for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU; g.fillStyle = '#ffe6a2'; g.beginPath(); g.arc(Math.cos(a) * 286, Math.sin(a) * 286, 6, 0, TAU); g.fill(); }
  g.beginPath(); g.arc(0, 0, 268, 0, TAU); g.clip();
  const s = g.createRadialGradient(0, 0, 30, 0, 0, 270);
  s.addColorStop(0, '#fff1c4'); s.addColorStop(0.4, '#f1b78a'); s.addColorStop(0.75, '#6f9cbc'); s.addColorStop(1, '#2f5c8c');
  g.fillStyle = s; g.fillRect(-300, -300, 600, 600);
  for (let k = 0; k < 90; k++) { const a = r(TAU), q = 110 + r(150); g.fillStyle = `rgba(255,${225 + r(25) | 0},${200 + r(40) | 0},${r(0.32, 0.1)})`; g.beginPath(); g.ellipse(Math.cos(a) * q, Math.sin(a) * q, r(60, 20), r(24, 9), a, 0, TAU); g.fill(); }
  for (let k = 0; k < 7; k++) { // the herons fly in a ring
    g.save(); g.rotate((k / 7) * TAU); g.translate(165, 0); g.fillStyle = '#fffaf0'; g.strokeStyle = '#8a6a3c'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -52); g.quadraticCurveTo(-8, -20, 0, 8); g.quadraticCurveTo(46, -8, 74, 22); g.quadraticCurveTo(38, 14, 8, 26); g.lineTo(4, 62); g.lineTo(-4, 62); g.lineTo(-8, 26); g.quadraticCurveTo(-38, 14, -74, 22); g.quadraticCurveTo(-46, -8, -5, 8); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  g.restore();
  g.save(); g.translate(cx, cy);
  for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; g.fillStyle = k % 2 ? '#d9a63c' : '#f4d98c'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 54, a, a + TAU / 24); g.fill(); }
  g.restore();
}

/** four posters side by side: invented plays */
function bills(g) {
  const list = [['#7a1f24', '#f3dfb0', 'THE', 'PAPER', 'MOON'], ['#1f4a58', '#f4e6c4', 'A NIGHT', 'OF', 'MASKS'], ['#e8d6a8', '#7a1f24', 'LAST', 'DANCE', 'TONIGHT'], ['#2f3b2c', '#e8c873', 'THE', 'CLOCK', 'THIEF']];
  list.forEach(([bg, ink, ...words], k) => {
    const x = k * 128;
    g.fillStyle = bg; g.fillRect(x, 0, 128, 192); g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(x + 7, 7, 114, 178);
    g.fillStyle = ink; g.beginPath(); if (k % 2) g.ellipse(x + 64, 52, 22, 30, 0, 0, TAU); else g.arc(x + 64, 50, 27, 0, TAU); g.fill();
    g.fillStyle = bg;
    if (k % 2) { for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + 64 + s * 9, 46, 5, 3, 0, 0, TAU); g.fill(); } g.beginPath(); g.arc(x + 64, 60, 9, 0.2, 2.9); g.fill(); } else { g.beginPath(); g.arc(x + 76, 44, 22, 0, TAU); g.fill(); }
    g.fillStyle = ink; g.textAlign = 'center'; g.font = '700 25px Georgia, serif';
    words.forEach((t, i) => g.fillText(t, x + 64, 112 + i * 28, 104));
  });
}

export function theatreMaterials(M, pbr) {
  const std = (more) => new THREE.MeshStandardMaterial({ vertexColors: true, ...more });
  M.warmStone = pbr('plaster', 1.7, { color: new THREE.Color('#fff4e2').multiplyScalar(1.45), sat: 0.75, streak: 0.24, grime: 0.3, blotch: 0.2, normal: 1.3 });
  M.oldBrick = pbr('brick', 1.15, { color: '#ffd9c0', sat: 0.72, streak: 0.16, grime: 0.3, blotch: 0.35, normal: 1.3 });
  M.gilt = std({ color: '#c48a2c', roughness: 0.34, metalness: 0.88, envMapIntensity: 1.35, emissive: '#8a5510', emissiveIntensity: 0.3 });
  M.velvet = std({ color: '#ffffff', roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 1, emissive: '#6a0a12', emissiveIntensity: 0.35 });
  // paper with the glow of the hall on it. clone() leaves the weathering behind
  M.hallPaper = M.wallpaper.clone(); M.hallPaper.onBeforeCompile = M.wallpaper.onBeforeCompile; M.hallPaper.customProgramCacheKey = M.wallpaper.customProgramCacheKey;
  M.hallPaper.emissive.set('#5a1014'); M.hallPaper.emissiveIntensity = 0.12;
  M.bulb = std({ color: '#fff3cf', roughness: 0.4, emissive: '#ffcf73', emissiveIntensity: 2.2 });
  M.theatreName = std({ roughness: 0.5, map: canvasTexture(2048, 176, (g) => {
    g.fillStyle = '#4a1518'; g.fillRect(0, 0, 2048, 176);
    g.font = '700 132px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '26px';
    for (const [d, c] of [[7, '#1c0607'], [0, '#f3c965']]) { g.fillStyle = c; g.fillText(NAME, 1037 + d, 94 + d, 1960); }
  }, { repeat: false }) });
  M.theatreBills = std({ roughness: 0.8, map: canvasTexture(512, 192, bills, { repeat: false }) });
  M.theatreSky = std({ roughness: 0.85, envMapIntensity: 0.6, map: canvasTexture(1024, 683, sky, { repeat: false }) });
  M.theatreSky.emissiveMap = M.theatreSky.map; M.theatreSky.emissive.set('#ffffff'); M.theatreSky.emissiveIntensity = 0.12; // the light the hall throws back
  return M;
}

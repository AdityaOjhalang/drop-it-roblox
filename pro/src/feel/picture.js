// The picture to keep: the best moment with a bar under it, saved as a PNG. All on this computer, nothing is sent.
import { lettering } from '../ui/type.js';

/** a word as a rubber stamp, slightly tilted, `width` CSS pixels wide with its tilt; sharp on every screen */
export function stamp(text, width) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), px = Math.min(2, window.devicePixelRatio || 1), tilt = -0.09;
  g.font = lettering('main', 100);
  const w = g.measureText(text).width + 90, h = 150, W = w * Math.cos(tilt) + h * Math.sin(-tilt), H = h * Math.cos(tilt) + w * Math.sin(-tilt), k = Math.min(1, width / W);
  c.width = Math.ceil(W * k * px); c.height = Math.ceil(H * k * px); c.style.width = `${W * k}px`;
  g.scale(k * px, k * px); g.translate(W / 2, H / 2); g.rotate(tilt);
  g.fillStyle = '#f7f1e3'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 16); g.fill();
  g.strokeStyle = g.fillStyle = '#d3290f'; g.lineWidth = 8; g.beginPath(); g.roundRect(-w / 2 + 11, -h / 2 + 11, w - 22, h - 22, 9); g.stroke();
  g.font = lettering('main', 100); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 7);
  return c;
}

/** shot: a canvas. note: the damage or the stars. mark: the word of the replay, or nothing */
export function framed(shot, { name, note, mark }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), W = c.width = shot.width, bar = Math.round(W * 0.06), H = shot.height, pad = W * 0.02;
  c.height = H + bar;
  g.drawImage(shot, 0, 0);
  if (mark) { const s = stamp(mark, W * 0.36), k = Math.min(1, W * 0.36 / s.width); g.drawImage(s, W - pad - s.width * k, H - pad - s.height * k, s.width * k, s.height * k); }
  g.fillStyle = '#161a20'; g.fillRect(0, H, W, bar);
  g.fillStyle = '#ffc61a'; g.fillRect(0, H, W, 4);
  g.textBaseline = 'middle';
  const y = H + bar / 2 + 4, put = (text, x, align, color, size) => { g.font = lettering('main', bar * size); g.textAlign = align; g.fillStyle = color; g.fillText(text, x, y); };
  put(name, pad, 'left', '#f3f5f7', 0.4); put(note, W / 2, 'center', '#ffc61a', 0.46); put('Drop It', W - pad, 'right', '#f3f5f7', 0.4);
  return c;
}

/** also from a page that was opened by double click */
export const save = (canvas, name) => new Promise((ok) => canvas.toBlob((blob) => {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = `${name}.png`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
  ok();
}, 'image/png'));

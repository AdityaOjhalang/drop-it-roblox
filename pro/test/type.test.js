// The embedded letters are cut down to what the game shows: a text with a character they lack is caught here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { charsOf } from './woff2.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]));
const bytes = (f) => readFileSync(`${root}assets/fonts/${f}`);
/** the cmap of our own little font: one format 4 segment for each sign */
const signs = () => { const b = bytes('signs.ttf'), n = b.readUInt16BE(4); for (let i = 0; i < n; i++) { const e = 12 + i * 16; if (b.toString('latin1', e, e + 4) === 'cmap') { const o = b.readUInt32BE(e + 8) + 12, segs = b.readUInt16BE(o + 6) / 2; return new Set(Array.from({ length: segs - 1 }, (_, k) => b.readUInt16BE(o + 14 + k * 2))); } } return new Set(); };

/** every character of the sources that can reach the screen: comments left out */
function shown() {
  const used = new Map();
  for (const file of [...walk(`${root}src`), `${root}index.html`]) {
    if (!/\.(js|html)$/.test(file) || file.endsWith('.test.js')) continue;
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
    for (const c of code) if (c.codePointAt(0) > 126 && !used.has(c)) used.set(c, file.slice(root.length));
  }
  for (let c = 32; c < 127; c++) used.set(String.fromCharCode(c), 'ASCII');
  return used;
}

test('every character the game can show is in the embedded letters', () => {
  const own = signs(), used = shown();
  assert.ok(used.has('★') && used.has('…'), 'the texts were read');
  for (const face of ['barlow-500', 'barlow-700', 'barlow-condensed-700']) {
    const has = charsOf(bytes(`${face}.woff2`));
    const lacking = [...used].filter(([c]) => !has.has(c.codePointAt(0)) && !own.has(c.codePointAt(0))).map(([c, file]) => `${c} (U+${c.codePointAt(0).toString(16)}, ${file})`);
    assert.deepEqual(lacking, [], `${face} lacks: ${lacking.join(', ')}. Add it to the text in tools/get-fonts.mjs and load again, or draw it in tools/make-signs.mjs.`);
  }
});

test('the letters stay small', () => {
  const size = ['barlow-500.woff2', 'barlow-700.woff2', 'barlow-condensed-700.woff2', 'signs.ttf'].reduce((s, f) => s + bytes(f).length, 0);
  assert.ok(size < 150 * 1024, `${size} bytes`);
});

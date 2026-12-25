// Puts the old and the new stills side by side.  node tools/turn.mjs node tools/look-compare.mjs  (old ones: out/look/before-*.png)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const src = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
const cell = (label, f) => `<figure><img src="${src(f)}"><figcaption>${label}</figcaption></figure>`;
const rows = [['outside', 'still-outside'], ['inside', 'still-inside']]
  .map(([n, after]) => cell(`before, ${n}`, `out/look/before-${n}.png`) + cell(`after, ${n}`, `../release/${after}.png`)).join('');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1092 } });
  await page.setContent(`<style>body{margin:0;background:#111;display:grid;grid-template-columns:1fr 1fr;gap:8px 8px}figure{margin:0;position:relative}img{width:100%;display:block}
    figcaption{position:absolute;left:10px;top:10px;font:600 22px Arial;color:#fff;background:#000a;padding:4px 12px}</style>${rows}`);
  await page.screenshot({ path: '../release/look-before-after.png', fullPage: true });
} finally {
  await browser.close();
}

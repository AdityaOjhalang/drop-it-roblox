// Re-encodes the textures in assets/ so the one-file page stays small.  node tools/turn.mjs node tools/look-shrink.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

process.chdir(fileURLToPath(new URL('../assets', import.meta.url)));
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  for (const file of readdirSync('.').filter((f) => f.endsWith('.jpg'))) {
    if (statSync(file).size < 230 * 1024) continue;
    const size = /_rough/.test(file) ? 512 : /_nor/.test(file) ? 768 : 1024;
    const out = await page.evaluate(async ([b64, size]) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      return c.toDataURL('image/jpeg', 0.8).split(',')[1];
    }, [readFileSync(file).toString('base64'), size]);
    writeFileSync(file, Buffer.from(out, 'base64'));
  }
} finally {
  await browser.close();
}

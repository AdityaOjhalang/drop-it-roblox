// The photo of the city that the page opens with: assets/start_wide.webp and start_tall.webp. Make it again when the city changes.
//   node build.mjs out/train/try.html; node tools/turn.mjs node tools/make-still.mjs out/train/try.html
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const url = pathToFileURL(resolve(process.argv[2])).href;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const [name, width, height] of [['wide', 2560, 1152], ['tall', 900, 1600]]) {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  await page.goto(url);
  await page.evaluate(() => { document.head.insertAdjacentHTML('beforeend', '<style>#menu>:not(#cityhold){visibility:hidden!important}</style>'); });
  await page.waitForFunction(() => document.querySelector('.city.seen'), null, { timeout: 90000 });
  await page.evaluate(() => window.menu.city.pause(true));
  await page.waitForTimeout(900);
  const png = (await page.screenshot()).toString('base64');
  const webp = await page.evaluate(async (data) => { // Chrome itself makes the webp
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), c = document.createElement('canvas');
    c.width = bitmap.width; c.height = bitmap.height;
    c.getContext('2d').drawImage(bitmap, 0, 0);
    return c.toDataURL('image/webp', 0.82).split(',')[1];
  }, png);
  writeFileSync(`assets/start_${name}.webp`, Buffer.from(webp, 'base64'));
  console.log(name, Math.round(webp.length * 0.75 / 1024), 'KB');
}
await browser.close();

// A contact sheet: node tools/sheet.mjs out/sheet.jpg columns picture picture ...
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [to, cols, ...list] = process.argv.slice(2), page = await (await chromium.launch({ channel: 'chrome' })).newPage({ viewport: { width: 1800, height: 600 } }), html = resolve('out/sheet.html');
writeFileSync(html, `<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;font:15px sans-serif">${list.map((f) => `<div>${basename(f)}<img style="width:100%;display:block" src="${pathToFileURL(resolve(f)).href}"></div>`).join('')}`);
await page.goto(pathToFileURL(html).href); await page.waitForTimeout(400); await page.screenshot({ path: to, type: 'jpeg', quality: 86, fullPage: true }); await page.context().browser().close();

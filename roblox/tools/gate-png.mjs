// node roblox/tools/gate-png.mjs <svg name without .svg> ...   svg -> out/gate/*.png, only to look at them
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { RESULTS, ROBLOX } from './gate-lib.mjs';
const { chromium } = createRequire(path.join(ROBLOX, '../pro/package.json'))('playwright-core');
const dir = path.join(ROBLOX, 'out/gate'); fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome' });
try { for (const n of process.argv.slice(2)) { const p = await b.newPage({ viewport: { width: 1150, height: 800 } }); await p.setContent(`<body style="margin:0">${fs.readFileSync(path.join(RESULTS, `${n}.svg`), 'utf8')}`); await p.screenshot({ path: path.join(dir, `${n}.png`), fullPage: true }); await p.close(); } } finally { await b.close(); }

// What the film tools share: the page in Chrome, one open job after the other, and the plans they play.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { examples, levelPlans } from '../src/sim/index.js';
import { everything, floorsOf } from './load-peel.mjs';
import { getBuilding } from '../src/sim/index.js';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const OUT = `${root}out/film`;
mkdirSync(OUT, { recursive: true });
const few = { goal: 'footprint', prep: [], charges: ['B4', 'C4', 'B3'].map((c, k) => ({ id: `${c}-0`, type: 'cut', delay: k * 0.3 })) };
const of = (b, goal) => { const p = levelPlans[b][goal]; return { good: p.good[0][1], bad: p.obvious[0][1], few: p.few[0]?.[1] }; };
/** the Pencil Office laid over to each side: the feet on that side go first, the row opposite is the hinge */
const leans = (side) => {
  const rank = (c) => { const i = 'ABCD'.indexOf(c[0]), k = c[1] - 1, n = side[0] === 'x' ? i : k; return side[1] === '+' ? 3 - n : n; };
  const columns = [...'ABCD'].flatMap((l) => [1, 2, 3, 4].map((k) => `${l}${k}`)).filter((c) => !/[BC][23]/.test(c) && rank(c) < 3);
  return { goal: 'strip', prep: [{ id: 'S-0', action: 'remove' }, { id: 'K1-0', action: 'weaken' }, { id: 'K2-0', action: 'weaken' }], charges: [...columns.map((c) => ({ id: `${c}-0`, type: 'cut', delay: rank(c) * 0.5 })), { id: side === 'z-' ? 'K1-0' : 'K2-0', type: 'cut', delay: 0.6 }, { id: side === 'z-' ? 'K2-0' : 'K1-0', type: 'cut', delay: 0.9 }] };
};
/** the same charges, the floors in the reversed order: the last one first */
const reversed = (plan) => {
  const floors = {}; for (const c of plan.charges) { const s = c.id.split('-')[1]; floors[s] = Math.min(floors[s] ?? Infinity, c.delay); }
  const order = Object.keys(floors).sort((a, b) => floors[a] - floors[b]), at = (s) => floors[order.at(-1 - order.indexOf(s))];
  return { ...plan, charges: plan.charges.map((c) => { const s = c.id.split('-')[1]; return { ...c, delay: +(c.delay - floors[s] + at(s)).toFixed(2) }; }) };
};
/** [name, level, job, plans]: good, bad (it falls, but wrong, or stays up) and few (it stays up) */
export const JOBS = [
  ['harbour-fold', 'harbour', 'footprint', { good: { goal: 'footprint', ...examples.foldWell }, bad: { goal: 'footprint', ...examples.allAtOnce }, few }],
  ['harbour-lay', 'harbour', 'carpark', { good: examples.carpark, bad: { ...examples.foldWell, goal: 'carpark' }, few: { ...few, goal: 'carpark' } }],
  ['brick-fold', 'brick', 'footprint', { ...of('brick-house', 'footprint'), wrong: reversed(of('brick-house', 'footprint').good) }],
  ['brick-lay', 'brick', 'away', of('brick-house', 'away')],
  ['pencil-strip', 'pencil', 'strip', { ...of('pencil-office', 'strip'), front: leans('z+'), right: leans('x+'), left: leans('x-'), back: leans('z-') }],
  ['pencil-sections', 'pencil', 'sections', of('pencil-office', 'sections')],
  ['glass-square', 'glass', 'square', { ...of('glass-tower', 'sections-down'), back: reversed(of('glass-tower', 'sections-down').good) }],
  ['glass-park', 'glass', 'park', of('glass-tower', 'gap')],
  ['street-row', 'street', 'row', { ...of('old-street', 'row'), roll: levelPlans['old-street'].row.second[1][1], bakery: levelPlans['old-street'].row.obvious[3][1] }],
  ['street-one', 'street', 'one', of('old-street', 'one')],
  ['theatre-yard', 'theatre', 'yard', of('old-theatre', 'yard')],
  ['theatre-workshop', 'theatre', 'workshop', { ...of('old-theatre', 'workshop'), few: { ...levelPlans['old-theatre'].yard.few[0][1], goal: 'workshop' } }],
  ['drum-down', 'drum', 'down', { ...of('the-drum', 'down'), few: levelPlans['the-drum'].down.obvious[1][1] }],
  ['drum-vault', 'drum', 'vault', { ...of('the-drum', 'vault'), few: levelPlans['the-drum'].vault.obvious[1][1] }],
];
// all, all2, all3: every support of 1, 2 or 3 floors at one moment, what a new player tries first
const ID = { harbour: 'harbour-house', brick: 'brick-house', pencil: 'pencil-office', glass: 'glass-tower' };
for (const [, l, , p] of JOBS) if (ID[l]) floorsOf[ID[l]].forEach((s, i) => { p[i ? `all${i + 1}` : 'all'] = everything(getBuilding(ID[l]), s, p.good.goal); });
export const SIZES = { pc: [1600, 900], hd: [1920, 1080], tall: [390, 796], wide: [844, 390], desk: [1440, 810], phone: [390, 844] };
export const arg = (name, otherwise = null) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? otherwise : process.argv[i + 1]; };
export const has = (name) => process.argv.includes(`--${name}`);

/** opens the page and runs fn(page, job) for the jobs whose name begins with one of --only a,b */
export async function withJobs({ size = 'pc', extra = [], init = null }, fn) {
  const file = pathToFileURL(resolve(arg('page', `${root}../release/drop-it-pro.html`))).href, only = arg('only')?.split(',');
  const [width, height] = SIZES[size], touch = Math.min(width, height) < 500, errors = [];
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...extra] });
  try {
    for (const job of JOBS.filter(([name]) => !only || only.some((o) => name.startsWith(o)))) {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage();
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${job[0]}: ${m.text().slice(0, 300)}`); });
      page.on('pageerror', (e) => errors.push(`${job[0]}: ${e.stack.slice(0, 500)}`));
      await page.addInitScript(() => localStorage.setItem('dropit-pro-story', JSON.stringify({ tutor: 3, shots: {} })));
      if (init) await page.addInitScript(init);
      await page.goto(`${file}?open=1&level=${job[1]}${['q', 'px'].map((k) => (arg(k) ? `&${k}=${arg(k)}` : '')).join('')}`);
      await page.waitForFunction(() => window.game && window.film && window.menu.scene === 'off', null, { timeout: 90000 });
      await page.evaluate(([l, j]) => { const b = document.createElement('button'); b.dataset.act = `job ${l} ${j}`; document.body.append(b); b.click(); b.remove(); }, [job[1], job[2]]);
      await page.waitForTimeout(400);
      await fn(page, job);
      await context.close();
    }
  } finally { await browser.close(); }
  if (errors.length) { console.log(`ERRORS:\n${[...new Set(errors)].join('\n')}`); process.exitCode = 1; }
}

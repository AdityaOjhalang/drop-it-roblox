// The lettering on every screen: nothing cut off, nothing over anything, nothing off the screen, nothing too small.
//   node tools/turn.mjs node tools/page-type.mjs [pc|small|phone|short] [--page file.html]
// One picture of every screen goes to out/type-check/.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), dir = `${root}out/type-check`;
const SIZES = { pc: [1440, 900], small: [1280, 720], phone: [390, 844], short: [375, 600] };
const own = process.argv.indexOf('--page'), file = pathToFileURL(own > 0 ? resolve(process.argv[own + 1]) : `${root}../release/drop-it-pro.html`).href;
const asked = process.argv.slice(2).filter((a) => SIZES[a]), modes = asked.length ? asked : Object.keys(SIZES);
mkdirSync(dir, { recursive: true });

/** Runs in the page: what is wrong with the letters one can see now. */
function look({ phone, main }) {
  const out = [], seen = [];
  const name = (el) => `${el.id ? `#${el.id}` : el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? `.${el.className.trim().replace(/\s+/g, '.')}` : ''}`;
  const short = (t) => `“${t.length > 28 ? `${t.slice(0, 28)}…` : t}”`;
  /** the part of a box that is not cut away by a parent; a parent that scrolls hides it, that is allowed */
  const view = (el, r) => {
    let { left, top, right, bottom } = r, cutX = false, scrolled = false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const c = p.getBoundingClientRect(), scrollX = /auto|scroll/.test(s.overflowX), scrollY = /auto|scroll/.test(s.overflowY);
      if (right > c.right + 1.5 || left < c.left - 1.5) { if (scrollX && p.scrollWidth > p.clientWidth + 1 && p.id === 'steps') scrolled = true; else cutX = true; }
      if (bottom > c.bottom + 1.5 || top < c.top - 1.5) { if (scrollY) scrolled = true; else cutX = true; }
      left = Math.max(left, c.left); right = Math.min(right, c.right); top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom);
    }
    return { left, top, right, bottom, cut: cutX, gone: right - left < 2 || bottom - top < 2, part: scrolled };
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walk.nextNode());) {
    const text = node.textContent.trim(), el = node.parentElement;
    if (!text || !el || el.closest('script,style,title,#loading,.crumb,[inert]') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    const style = getComputedStyle(el);
    let size = parseFloat(style.fontSize);
    const svg = el.closest('svg');
    if (svg) { const v = svg.viewBox.baseVal, r = svg.getBoundingClientRect(); size *= Math.min(r.width / v.width, r.height / v.height); }
    // sentences: at least four words that end like a sentence; all else is a label
    const sentence = text.split(/\s+/).length >= 5 && /[.!?”"]$/.test(text);
    const least = sentence ? (phone ? 15 : 16) : phone ? 13 : 14;
    if (size < least - 0.3) out.push(`too small: ${short(text)} ${size.toFixed(1)} px (${least}) in ${name(el)}`);
    for (const r of rects) {
      const v = view(el, r);
      if (v.gone) continue;
      if (v.cut) out.push(`cut off: ${short(text)} in ${name(el)}`);
      if (!v.part && (v.left < -1 || v.top < -1 || v.right > innerWidth + 1 || v.bottom > innerHeight + 1)) out.push(`off the screen: ${short(text)} in ${name(el)}`);
      // something else lies over the middle of the letters (only for what can be hit)
      const x = (v.left + v.right) / 2, y = (v.top + v.bottom) / 2, top = style.pointerEvents !== 'none' && !v.part && document.elementFromPoint(x, y);
      if (top && top !== el && !el.contains(top) && !top.contains(el) && !top.closest('#hand,#pointer') && top.id !== 'view' && !top.closest('#cityhold') && !svg) out.push(`covered: ${short(text)} in ${name(el)} by ${name(top)}`);
      // the letters themselves: a line box reaches above and below them
      const half = svg ? (v.bottom - v.top) / 2 : Math.min(v.bottom - v.top, size * 0.8) / 2;
      seen.push({ el, text, v: { left: v.left, right: v.right, top: y - half, bottom: y + half, part: v.part } });
    }
    // letters that run out of their own button or plate
    const box = el.closest('.btn,.tab,.tag,.card,#money,#gauge,#steps button,.street>*,.stamp');
    if (box) { const b = box.getBoundingClientRect(); if (rects.some((r) => r.left < b.left - 1 || r.right > b.right + 1)) out.push(`runs out: ${short(text)} of ${name(box)}`); }
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth && style.overflowX !== 'visible') out.push(`too wide: ${short(text)} in ${name(el)}`);
  }
  // letters over letters
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
    const a = seen[i], b = seen[j];
    if (a.el === b.el || a.v.part || b.v.part || a.el.getAnimations().length || b.el.getAnimations().length) continue; // a number that is just stamped on may be larger for a moment
    const w = Math.min(a.v.right, b.v.right) - Math.max(a.v.left, b.v.left), h = Math.min(a.v.bottom, b.v.bottom) - Math.max(a.v.top, b.v.top);
    // line boxes are higher than the letters: a quarter of the smaller one may touch
    if (w > 2 && h > Math.min(a.v.bottom - a.v.top, b.v.bottom - b.v.top) * 0.25) out.push(`overlap: ${short(a.text)} (${name(a.el)}) and ${short(b.text)} (${name(b.el)})`);
  }
  // the plan is painted, so it has no letters in the page: nothing may lie over its corners
  const plan = document.querySelector('#planwrap'), box = plan?.checkVisibility() && plan.getBoundingClientRect();
  if (box) for (const [x, y] of [[box.left + 6, box.top + 6], [box.right - 6, box.top + 6], [box.left + 6, box.bottom - 6], [box.right - 6, box.bottom - 6]]) {
    const tray = document.querySelector('#tray').getBoundingClientRect(); // a point scrolled out of the tray is not covered
    const top = x < innerWidth && y > tray.top && y < tray.bottom && document.elementFromPoint(x, y);
    if (top && !plan.contains(top) && !top.closest('#hand,#pointer,#tray')) out.push(`the plan is covered by ${name(top)}`);
  }
  // drawings and the time scale
  for (const span of document.querySelectorAll('#timeline span')) if (span.getClientRects().length && span.getBoundingClientRect().top < span.parentElement.getBoundingClientRect().bottom - 1) out.push(`the seconds “${span.textContent}” sit on their line`);
  // every main action is large on a big screen
  if (!phone) for (const b of document.querySelectorAll(main)) if (b.checkVisibility() && parseFloat(getComputedStyle(b).fontSize) < 20) out.push(`main action under 20 px: ${b.textContent.trim().slice(0, 30)}`);
  return [...new Set(out)];
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const bad = [];
try {
  for (const mode of modes) {
    const [width, height] = SIZES[mode], phone = width < 800;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone });
    await context.addInitScript(() => { if (!localStorage.getItem('dropit-pro-1')) localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'harbour', job: 'carpark', plans: {}, protect: {}, stars: { 'harbour:footprint': 1 } })); });
    const page = await context.newPage();
    page.on('pageerror', (e) => bad.push(`${mode} page: ${e.message}`));
    await page.goto(file);
    const wait = (ms) => page.waitForTimeout(ms);
    let n = 0;
    const check = async (screen, pause = 700) => {
      await wait(pause);
      await page.screenshot({ path: `${dir}/${mode}-${String(++n).padStart(2, '0')}-${screen}.png` });
      const found = await page.evaluate(look, { phone, main: '.btn.red' });
      for (const f of found) bad.push(`${mode} ${screen}: ${f}`);
      console.log(found.length ? 'BAD ' : 'ok  ', mode, screen, found.length || '');
    };
    const click = async (s) => { const el = page.locator(s).filter({ visible: true }).first(); await el.waitFor({ state: 'visible', timeout: 15000 }); await el.click({ timeout: 15000 }); await wait(350); };
    const act = (a) => click(`[data-act="${a}"]`);
    const scene = (s) => page.waitForFunction((s) => window.menu?.scene === s && !window.menu.busy, s, { timeout: 90000 });

    await scene('start'); await check('start', 2500);
    await click('#menu [data-go="settings"]'); await scene('settings'); await check('settings');
    await page.keyboard.press('Escape'); await scene('start');
    await click('#menu [data-go="board"]'); await scene('board'); await check('board', 2500);
    await click('#menu [data-go="house harbour"]'); await scene('house');
    await click('#menu [data-go="job carpark"]'); await check('contract', 1500);
    await click('#menu [data-go="take"]');
    await page.waitForFunction(() => window.menu.scene === 'off' && window.game?.level.id === 'harbour', null, { timeout: 90000 });
    await check('briefing', 2500);
    await act('step look'); await check('look');
    await act('step prepare'); await check('prepare');
    await act('step charges'); await act('chargefloor'); await page.evaluate(() => { const t = document.querySelector('#tray'); t.scrollTop = 0; }); await check('charges', 1500);
    await act('brush'); await check('order');
    await act('step protect'); await act('toggle street'); await check('protect');
    await act('step fire'); await check('ready');
    await act('clear');
    await page.waitForFunction(() => window.game.ui.phase === 'count', null, { timeout: 30000 }); await check('countdown', 500);
    await page.waitForFunction(() => window.game.ui.phase === 'plunger', null, { timeout: 60000 }); await check('plunger');
    if (phone) {
      const cdp = await context.newCDPSession(page), b = await page.locator('#handle').boundingBox(), send = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: b.x + b.width / 2, y }] });
      await send('touchStart', b.y + 15);
      for (let i = 1; i <= 8; i++) { await send('touchMove', b.y + 15 + i * 19); await wait(16); }
      await wait(500); await send('touchEnd');
    } else { await page.keyboard.down('Space'); await wait(900); await page.keyboard.up('Space'); }
    await page.waitForFunction(() => window.game.ui.phase === 'playing', null, { timeout: 30000 }); await check('film', 1800);
    await page.waitForFunction(() => window.game.ui.phase === 'done', null, { timeout: 90000 });
    await check('result', 3500);
    // on 390 x 844 the verdict and the main button stand there without scrolling
    const fold = await page.evaluate(() => { const t = document.querySelector('#tray'), low = Math.min(t.getBoundingClientRect().bottom, innerHeight); return [...t.querySelectorAll('.verdict,.score,.tryline,.keys .btn.red')].filter((e) => e.getBoundingClientRect().bottom > low + 1).map((e) => e.className); });
    if (mode !== 'short' && mode !== 'small' && fold.length) bad.push(`${mode} result: below the fold: ${fold.join(', ')}`);
    await page.evaluate(() => { const t = document.querySelector('#tray'); t.scrollTop = t.scrollHeight; });
    await check('result-end');
    if (await page.locator('[data-act="money"]').count()) { await act('money'); await page.evaluate(() => { const t = document.querySelector('#tray'); t.scrollTop = t.scrollHeight; }); await check('result-money'); }
    await act('why'); await check('remarks');
    await click('[data-act="cause 0"]'); await check('inspection');

    // the theatre: a wall that must stay, with its ties, its props and its two bars
    await page.evaluate(() => localStorage.setItem('dropit-pro-1', JSON.stringify({ level: 'theatre', job: 'yard', plans: {}, protect: {}, stars: { 'street:row': 1 } })));
    await page.goto(file);
    await scene('start'); await click('#menu [data-go="board"]'); await scene('board');
    await click('#menu [data-go="house theatre"]'); await scene('house'); await check('theatre-contract', 1500);
    await click('#menu [data-go="take"]');
    await page.waitForFunction(() => window.menu.scene === 'off' && window.game?.level.id === 'theatre', null, { timeout: 90000 });
    await check('theatre-briefing', 2500);
    await act('step prepare'); await check('theatre-prepare');
    await act('fitrow 3'); await act('fit P-B'); await check('theatre-cut');
    await act('step charges'); await check('theatre-charges'); await act('brush'); await check('theatre-order');
    await act('step protect'); await act('toggle street'); await act('step fire'); await check('theatre-ready');
    await act('step job'); await act('job theatre workshop'); await check('theatre-workshop', 1500);
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(bad.length ? `\n${bad.length} findings\n${bad.join('\n')}` : '\nall letters whole');
process.exit(bad.length ? 1 : 0);

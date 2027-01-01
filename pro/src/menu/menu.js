// The start screen and the contract board: a city, a few sheets of paper, and the way into a job and back.
// It knows nothing about the game except: load(level), enter(...) and leave().
import { createMusic } from './music.js';
import { money } from '../game/rules.js';
import { chaosJob, medal } from '../game/chaos.js';
import { DARED, dareFor } from '../game/dares.js';
import { dayOf, dayText } from '../game/today.js';
import { STAMPS } from '../feel/moment.js';
import { createCity } from './city.js';
import { built, pauseWork } from '../look/breath.js';
import { jobDrawing } from './drawing.js';
import { titleSvg } from './title.js';
import { calm as reduced, setCalm } from '../film/motion.js';

const $ = (s, from = document) => from.querySelector(s);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** so many pictures later; a page in the background draws none */
const pictures = (n) => Promise.race([new Promise((ok) => { const f = () => { if (n-- > 0) requestAnimationFrame(f); else ok(); }; f(); }), wait(400)]);
const starText = (n) => `<span class="stars" aria-label="${n} of 3 stars">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>`;
const LOCK = '<svg class="lock" viewBox="0 0 16 18" aria-hidden="true"><path d="M4 8V5.5a4 4 0 0 1 8 0V8" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="1.5" y="8" width="13" height="9" rx="1.2" fill="currentColor"/></svg>';

export const DICE = '<svg class="dice" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M9 3h14a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6zM7.3 10a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0zM19.3 10a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0zM13.3 16a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0zM7.3 22a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0zM19.3 22a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0z"/></svg>';

/** host: { load(levelId) → { ready }, has(levelId), enter(levelId, jobId, cameraPose), leave(cameraPose, seconds), rest(), arrive(), sleep(), graphics(), drop() } */
export function createMenu({ levels, training, state, sounds, host, setSound }) {
  const root = document.createElement('div');
  root.id = 'menu';
  root.hidden = true;
  root.innerHTML = `<div id="cityhold"></div>
    <h1 id="title">${titleSvg()}</h1>
    <nav id="mainkeys"></nav>
    <div id="bar"></div>
    <div id="tags"></div>
    <section id="contract" aria-live="polite" hidden></section>
    <section id="settings" class="paper" aria-label="Settings" hidden></section>
    <section id="book" class="paper" aria-label="Stamp book" hidden></section>
    <p id="wait" class="paper" hidden>Unrolling the drawings…<i></i></p>
    <p id="keyhelp" class="paper"></p>`;
  document.body.append(root);
  const music = createMusic(() => state.settings.music !== false); // the start screen and the board
  const tags = $('#tags', root), sheet = $('#contract', root), settings = $('#settings', root), book = $('#book', root), hold = $('#cityhold', root);

  let scene = 'off', at = null, job = null, city = null, live = false, busy = false, came = false, skip = null, ask = false, loadSoon = 0, still = null; // still: the photo of the city, until the city itself is there
  const small = () => matchMedia('(max-width:820px),(max-height:520px)').matches;
  const flat = () => matchMedia('(max-height:520px)').matches;
  const level = (id) => (id === training.id ? training : id === 'random' ? state.guest : levels.find((l) => l.id === id));
  let wild = false; // the chaos mode: the same board, every house open, no jobs
  let quarter = false; // which board: the harbour, or the odd quarter
  const spot = (id) => (id === training.id ? levels[0].id : id); // the training yard has no place of its own in the city
  /** the first Play of all leads to the training */
  const open = (l) => wild || state.isUnlocked(l), short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : `${Math.round(n / 1000)} K`);
  const learns = () => state.fresh && !state.trained;
  /** where Continue leads: the job at hand, or after its three stars the next open one that has none */
  const onward = () => {
    if (state.job.chaos) return { l: state.level, j: state.job, stars: 0 };
    const all = levels.flatMap((l) => l.jobs.map((j) => ({ l, j, stars: state.stars(`${l.id}:${j.id}`) }))), here = all.findIndex((o) => o.l === state.level && o.j === state.job);
    return (all[here].stars === 3 && [...all.slice(here + 1), ...all.slice(0, here)].find((o) => !o.stars && state.isUnlocked(o.l))) || all[here];
  };
  const key = (l, j) => `${l.id}:${j.id}`;
  const starsOf = (l) => l.jobs.reduce((sum, j) => sum + state.stars(key(l, j)), 0);
  const btn = (act, text, cls = '', more = '') => `<button class="btn ${cls}" data-go="${act}" ${more}>${text}</button>`;

  // ---------------- the city behind it all
  /** before: what has to be over before one sees it */
  function openCity(first, before = null) {
    const ready = asleep?.suits(state.settings.graphics, host.step?.()) ? asleep : null;
    if (asleep && !ready) drop(asleep);
    asleep = null;
    const old = city, canvas = ready?.renderer.domElement ?? document.createElement('canvas');
    canvas.className = 'city';
    hold.append(canvas);
    const mine = city = ready ?? createCity(canvas, { levels, locked: (l) => !open(l), guest: () => state.guest, quality: state.settings.graphics, step: host.step?.() });
    if (!ready) mine.fly(first);
    live = false;
    root.classList.add('blind'); // until the city can be seen the name tags stand in a list
    mine.gone = mine.ready.then(async (ok) => {
      if (!ok || city !== mine) return false;
      if (ready) await mine.wake(first);
      if (before) { mine.pause(true); await before(); if (city !== mine) return false; }
      if (before || ready) { mine.pause(false); await pictures(2); }
      live = true;
      free();
      root.classList.remove('blind');
      canvas.classList.add('seen');
      if (old || still || before) await wait(reduced ? 0 : 420);
      if (old) drop(old);
      still?.remove(); still = null;
      return true;
    }).catch((e) => { console.warn('The city cannot be drawn here:', e.message); return false; });
    return mine;
  }
  let asleep = null; // the city behind the game: made once, so the way back is free. A phone has no room for it
  function drop(c) { const canvas = c.renderer.domElement; c.dispose(); canvas.remove(); }
  /** the picture's middle goes where no paper lies */
  function free() {
    if (!live) return;
    const paper = scene === 'house' && !sheet.hidden ? sheet : null;
    if (!paper) { // beside or above the buttons
      const first = scene === 'start' || scene === 'settings';
      city.setFree(first && flat() ? innerWidth * 0.17 : 0, first && small() && !flat() ? 70 : 0);
      return;
    }
    const h = innerHeight; // offsetLeft and offsetTop: where the sheet comes to rest, not where it is now
    if (small() && !flat()) city.setFree(0, (h - paper.offsetTop) / 2 - 26);
    else city.setFree(-(innerWidth - paper.offsetLeft) / 2 * 0.94, 0);
  }

  // ---------------- what stands on the screen
  function show(next, house = null) {
    const before = scene, from = at;
    scene = next; at = house;
    music.play(next !== 'off');
    if (!city && (next === 'board' || next === 'house')) openCity(next === 'house' ? { house } : quarter ? 'odd' : next); // sooner than planned
    if (next === 'house') quarter = !!level(house).odd;
    root.dataset.scene = next;
    root.hidden = next === 'off';
    settings.hidden = next !== 'settings';
    book.hidden = next !== 'stamps';
    sheet.hidden = next !== 'house';
    if (next === 'start' || next === 'settings') { if (before !== 'start' && before !== 'settings') city?.fly('start', 1.7); }
    if (next === 'board') city?.fly(quarter ? 'odd' : 'board', before === 'off' ? 1.9 : 1.4);
    if (next === 'house') {
      if (from !== house || before !== 'house') { city?.fly({ house }, 1.35); sounds.play('flight'); }
      const l = level(house);
      job = wild ? chaosJob(l) : l.jobs.find((j) => l === state.level && j === state.job) ?? l.jobs.find((j) => !state.stars(key(l, j))) ?? l.jobs[0];
      drawSheet(true);
    }
    city?.hover(null);
    for (const t of tags.children) t.classList.remove('hot');
    if (next === 'settings') { ask = false; drawSettings(); }
    if (next === 'stamps') drawBook();
    drawKeys(); drawBar(); drawTags(); free();
    $('#keyhelp', root).textContent = { start: '↑ ↓ choose · Enter', board: '← → choose a building · Enter · Esc back', house: '← → next building · ↑ ↓ choose · Enter · Esc back', settings: '↑ ↓ choose · ← → change · Esc back', stamps: 'Esc back' }[next] ?? '';
    clearTimeout(loadSoon);
  }
  function drawKeys() {
    const { l, j } = onward();
    const play = state.fresh ? btn('play', '<b>Play</b>', 'red plate', 'id="play"') : btn('play', `<b>Continue</b><small>${j.title} · ${l.name}</small>`, 'red plate', 'id="play"');
    $('#mainkeys', root).innerHTML = play + btn('board', 'Contracts', 'steel plate') + btn('chaos', '<b>Chaos mode</b>', 'steel plate') + btn('train', 'How to play', 'steel plate') + btn('settings', 'Settings', 'steel plate');
  }
  function drawBar() {
    const all = levels.reduce((sum, l) => sum + starsOf(l), 0), most = levels.reduce((sum, l) => sum + l.jobs.length * 3, 0);
    $('#bar', root).innerHTML = scene === 'board'
      ? `${btn('start', '‹ Start', 'steel')}<div class="paper boardname">${wild ? '<b>Chaos: pick a building</b>' : `<b>Contract board</b><span><i class="star">★</i> ${all} of ${most}</span>`}</div>${wild ? btn('stamps', `Stamps ${state.stampCount}/${STAMPS.length}`, 'steel') : ''}<span class="pair quarters">${btn('quarter', 'Harbour', quarter ? 'steel' : 'on', `aria-pressed="${!quarter}"`)}${btn('quarter odd', 'Odd Quarter', quarter ? 'on' : 'steel', `aria-pressed="${quarter}"`)}</span>${wild ? btn('another', `${DICE}Surprise building`, 'red') : ''}${came ? btn('play', `Back to ${wild ? state.level.name : state.job.title}`, '') : ''}`
      : scene === 'house' ? `${btn('board', '‹ City', 'steel')}<span class="pair" ${at === 'random' ? 'hidden' : ''}>${btn('prev', '‹', 'steel', 'aria-label="the building before"')}${btn('next', '›', 'steel', 'aria-label="the next building"')}</span>` : '';
  }
  function drawTags() {
    if (scene !== 'board') { tags.innerHTML = ''; return; }
    const slim = quarter && small(); // twelve names on a phone: one short line each
    tags.classList.toggle('slim', slim);
    const guest = wild && quarter ? state.guest : null;
    tags.innerHTML = [...levels.filter((l) => !!l.odd === quarter), ...(guest ? [guest] : [])].map((l) => {
      if (wild) { const most = l === guest ? state.here : state.best(`${l.id}:chaos`)?.damage, got = most && medal(l.building(), most).got; return `<button class="tag" data-go="house ${l.id}" data-house="${l.id}"><b>${l.name}</b><span>${got ? `<i class="medal ${got.id}"></i>` : ''}${most ? `${slim ? '' : 'Damage '}${short(most)}` : slim ? '' : 'still whole'}${state.dared(l.id) ? ` ${DARED}` : ''}</span></button>`; }
      const open = state.isUnlocked(l);
      return `<button class="tag ${open ? '' : 'shut'}" data-go="house ${l.id}" data-house="${l.id}"><b>${l.name}</b><span>${open ? `<i class="star">★</i> ${starsOf(l)}${slim ? '' : ` of ${l.jobs.length * 3}`}` : slim ? LOCK : `${LOCK} closed`}</span></button>`;
    }).join('');
    placeTags();
  }
  function placeTags() {
    if (!live) return;
    tags.classList.toggle('early', city.flying);
    const bar = $('#bar', root), low = bar.offsetTop + bar.offsetHeight + 10; // under the bar, which has up to four rows on a phone
    city.setTop(low - 10);
    const list = [...tags.children].map((el) => {
      const p = city.above(el.dataset.house), w = el.offsetWidth, h = el.offsetHeight;
      return { el, w, h, x: Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, p[0])), y: Math.max(h + low, p[1]) };
    }).sort((a, b) => b.y - a.y);
    // two tags never cover each other: the higher one goes further up, into the sky, and the houses stay free
    // and where the sky ends at the bar, down
    list.forEach((t, i) => {
      const free = (y) => list.slice(0, i).every((o) => Math.abs(o.x - t.x) >= (o.w + t.w) / 2 + 6 || Math.abs(o.y - y) >= t.h + 5);
      if (list.every((o) => o.x <= t.x)) for (let n = 0; n < 9 && !free(t.y) && t.x + t.w / 2 + 12 <= innerWidth; n++) t.x += 4; // the outermost one has room beside it
      let up = t.y, down = t.y;
      while (up - t.h >= low && !free(up)) up -= 4;
      while (!free(down)) down += 4;
      t.y = up - t.h >= low ? up : down;
    });
    for (const t of list) t.el.style.transform = `translate(${Math.round(t.x - t.w / 2)}px,${Math.round(t.y - t.h)}px)`;
  }

  // ---------------- the contract
  function drawSheet(fresh) {
    const l = level(at), b = l.building(), open = state.isUnlocked(l), best = state.best(key(l, job)), stars = state.stars(key(l, job));
    const head = `<header><div><h2>${l.name}</h2><p>${b.grid.floors} floors · ${Math.round(b.grid.levels.at(-1))} m high</p></div>${open && !wild ? `<span class="count"><i class="star">★</i> ${starsOf(l)} of ${l.jobs.length * 3}</span>` : ''}</header>`;
    let body;
    if (wild) {
      const top = state.best(key(l, job))?.damage, most = l.no ? state.here : top, { got, next } = medal(b, most);
      body = `<div class="page paper">${head}<p class="blurb">${l.blurb}</p><p class="why">${l.no ? (state.isToday ? `Building of the day, ${dayText(dayOf())}. ` : `No. ${l.no}. `) : ''}No budget, no rules, no stars. Only damage.</p><dl><div><dt>${l.no ? 'This one' : 'Your record'}</dt><dd>${got ? `<i class="medal ${got.id}"></i>` : ''}${most ? money(most) : 'still whole'}</dd></div>${next ? `<div><dt>Next medal</dt><dd><i class="medal ${next.id}"></i>${next.name} at ${money(next.at)}</dd></div>` : ''}${l.no && state.isToday ? (state.bestToday ? `<div><dt>Best today</dt><dd>${money(state.bestToday)}</dd></div>` : '') : l.no && top ? `<div><dt>Best surprise</dt><dd>${money(top)}</dd></div>` : ''}${dareFor(l) ? `<div class="best"><dt>Dare</dt><dd>${dareFor(l).text}${state.dared(l.id) ? ` ${DARED}` : ''}</dd></div>` : ''}</dl><footer>${l.no ? btn('another', `${DICE}Another one`, 'big') : ''}${l.no && !state.isToday ? btn('today', "Today's building") : ''}${btn('take', 'Wreck it', 'red big')}</footer></div>`;
    } else if (!open) {
      const [need] = l.unlock.key.split(':');
      body = `<div class="page paper shut">${head}<div class="closed">${LOCK}<b>Closed</b></div><p class="why">${l.unlock.text}</p><p class="blurb">${l.blurb}</p>
        <footer>${btn(`house ${need}`, `Go to ${level(need).name}`, 'big')}</footer></div>`;
    } else {
      const tabs = l.jobs.map((j, i) => `<button class="tab ${j === job ? 'now' : ''}" data-go="job ${j.id}" aria-pressed="${j === job}"><b>${i + 1}. ${j.title}</b>${starText(state.stars(key(l, j)))}</button>`).join('');
      body = `<div class="tabs">${tabs}</div><div class="page paper">${head}
        <div class="body"><figure>${jobDrawing(l, job, small() && !flat() ? 172 : 250)}${stars ? `<span class="stamp ${stars === 3 ? 'clean' : ''}">${stars === 3 ? 'Clean job' : 'Done'}</span>` : ''}</figure>
        <div class="words"><h3>${job.title}</h3><p>${job.brief}</p><p class="client">${job.client}</p></div></div>
        <dl><div><dt>Budget</dt><dd>${money(job.budget)}</dd></div><div><dt>Fee</dt><dd>${money(job.fee)}</dd></div><div class="wish"><dt>Wish</dt><dd>${job.wish}</dd></div>
        <div class="best"><dt>Best</dt><dd>${best ? `${money(best.pay)} earned · ${best.charges} charges` : stars ? `${stars} of 3 stars` : 'not done yet'}</dd></div></dl>
        <footer>${btn('take', 'Take this job', 'red big')}</footer></div>`;
    }
    sheet.innerHTML = body;
    sheet.className = fresh ? 'in' : '';
    if (fresh && !reduced) { void sheet.offsetWidth; }
    // the drawings of this house can be unrolled while the player reads; with a phone's memory only after the choice
    clearTimeout(loadSoon);
    if (open && host.roomy()) loadSoon = setTimeout(() => prepare(at), 1500);
  }

  // ---------------- settings
  const GRAPHICS = [['auto', 'Auto'], ['high', 'High'], ['middle', 'Middle'], ['low', 'Low']];
  function drawSettings() {
    const s = state.settings, on = document.activeElement?.dataset?.go;
    const flip = (act, title, text, yes) => `<button class="btn steel switch ${yes ? 'on' : ''}" data-go="${act}" role="switch" aria-checked="${yes}"><i></i><span>${title}<small>${text}</small></span></button>`;
    settings.innerHTML = `<h2>Settings</h2>
      <label class="line"><span>Volume</span><input id="volume" type="range" min="0" max="1" step="0.05" value="${s.volume}" style="--at:${s.volume * 100}%"><output>${Math.round(s.volume * 100)} %</output></label>
      ${flip('mute', 'Sound', s.muted ? 'off' : 'on', !s.muted)}
      ${flip('music', 'Music', s.music === false ? 'off' : 'on', s.music !== false)}
      <div class="line"><span>Graphics</span><span class="seg">${GRAPHICS.map(([k, t]) => btn(`graphics ${k}`, t, s.graphics === k ? 'on' : 'steel', `aria-pressed="${s.graphics === k}"`)).join('')}</span></div>
      <p class="note" id="measured"></p>
      ${flip('slow', 'Slow motion', reduced ? 'off with Less motion' : s.slow ? 'when a house lets go' : 'never by itself', s.slow && !reduced)}
      ${flip('film', 'Film', s.film !== false ? 'a camera crew shows the fall' : 'you choose the view yourself', s.film !== false)}
      ${flip('calm', 'Less motion', reduced ? 'no shaking, no flights, no slow motion' : 'everything moves', reduced)}
      <div class="wipe">${ask ? `<p><b>Tear up all contracts, plans and stars?</b> This cannot be undone.</p><span class="row">${btn('wipe', 'Tear them up', 'steel')}${btn('keep', 'Keep them', 'red')}</span>` : btn('ask', 'Reset progress…', 'steel')}</div>
      <footer>${btn('start', 'Close', 'big')}</footer>`;
    measured();
    if (on) $(`[data-go="${on}"]`, settings)?.focus();
  }
  // ---------------- the stamp book: the words of the replays, kept
  function drawBook() {
    const all = state.stampCount >= STAMPS.length;
    book.innerHTML = `<h2>Stamp book</h2>${all ? '<p class="all">All of them. The city is proud. And insured.</p>' : ''}<div class="grid">${STAMPS.map((s, i) => state.stamped(s.word)
      ? `<div class="cell found" style="rotate:${-3 + (i * 2 % 5) * 1.5}deg"><span>${s.word}</span></div>`
      : `<div class="cell miss"><small>${s.hint}</small></div>`).join('')}</div><footer>${btn('board', 'Close', 'big')}</footer>`;
  }
  const TEXT = { auto: 'Auto tries your screen, chooses a step and lowers it when it gets slow.', high: 'High: sharp picture, soft shadows, light glow, full dust.', middle: 'Middle: a little less sharp, lighter shadows and dust.', low: 'Low: fewer pixels, simple shadows, less dust. For phones and older computers.' };
  function measured() {
    const el = $('#measured', settings), ms = live ? city.stats.frameMs : 0;
    if (el) el.textContent = `${TEXT[state.settings.graphics]}${ms ? ` Now: ${Math.round(1000 / ms)} pictures a second.` : ''}`;
  }

  // ---------------- into a job, and back
  /** build the game behind the city. That stops the picture for a moment, so the city holds its breath until it is done */
  async function prepare(id) {
    if (host.has(id)) return;
    const mine = city;
    mine.hold(true);
    await wait(700); // the motion has to come to rest
    if (!busy && scene === 'house' && at === id) await host.load(id).ready;
    mine.hold(false);
  }
  async function take(levelId, jobId) {
    if (busy || (jobId !== 'chaos' && !state.isUnlocked(level(levelId)))) return;
    busy = true;
    music.play(false); // the work begins
    clearTimeout(loadSoon);
    const far = scene !== 'house' || at !== levelId;
    root.classList.add('leaving');
    sounds.play(scene === 'house' ? 'stamp' : 'slab');
    if (!live) { if (city) drop(city); city = null; } // Play never waits for the city
    else { scene = 'going'; city.hover(null); city.setFree(0, 0, true); city.fly({ house: spot(levelId) }, far ? 1.5 : 0.7); }
    if (live && !reduced) { // first the flight, then the building of the house: both at once make it stutter
      const t0 = performance.now(), flight = Promise.race([(async () => { while (!city.landed && performance.now() - t0 < 3000) await wait(16); })(), new Promise((ok) => { skip = ok; })]);
      pauseWork(flight);
      await flight;
      skip = null;
    }
    if (live) { city.land(); await pictures(2); }
    else if (!reduced) pauseWork(wait(620)); // the letters and the buttons leave smoothly, then the building goes on
    const game = host.load(levelId);
    if (live) city.hold(true); // softly to a stop, then the house gets all the time
    const bar = $('#wait i', root), tell = () => { bar.style.scale = `${built.part} 1`; };
    tell();
    const note = setTimeout(() => { $('#wait', root).hidden = false; }, 150), ticks = setInterval(tell, 100);
    await game.ready;
    clearTimeout(note); clearInterval(ticks);
    $('#wait', root).hidden = true;
    host.enter(levelId, jobId, live ? city.local(spot(levelId)) : null);
    if (live || still) {
      city?.pause(true); await pictures(2); // its last picture fades over the first one of the game
      hold.classList.add('fading');
      root.classList.add('through'); // the hands are already in the game
      scene = 'off';
      await wait(reduced ? 0 : 560);
      if (city && live && host.roomy()) { asleep = city; city.sleep(); city.renderer.domElement.classList.remove('seen'); } else if (city) drop(city);
      city = null;
      still?.remove(); still = null;
      await pictures(2); // giving back the large pictures may take a moment: the camera still stands
      host.arrive();
    }
    live = false;
    hold.classList.remove('fading');
    root.classList.remove('leaving', 'through', 'opening');
    show('off');
    busy = false;
  }
  /** from the job back to the board; next: another job to go to at once */
  async function back(next = null, to = 'board') {
    if (busy || scene !== 'off') return;
    busy = true; came = !next;
    const here = spot(state.level.id);
    wild = !!state.job.chaos && !next;
    root.hidden = false;
    root.dataset.scene = 'coming';
    document.body.classList.add('menu');
    sounds.play('sheet');
    host.rest(); // one standing picture, and the city gets all the time
    const mine = openCity({ house: here }, () => host.leave(mine.local(here), reduced ? 0 : 0.7));
    await mine.gone; // the camera of the game goes to its place first, then the city fades in there
    host.sleep();
    busy = false;
    if (next) { show('house', next.level); job = level(next.level).jobs.find((j) => j.id === next.job); root.classList.add('leaving'); for (const t0 = performance.now(); city && !city.landed && performance.now() - t0 < 3000;) await wait(16); await take(next.level, next.job); return; }
    if (to === 'another') { came = false; does.another(); return; }
    if (to === 'today') came = false;
    if (to === 'start') came = false;
    show(to);
    focusFirst();
  }
  /** the page opens here */
  function start() {
    document.body.classList.add('menu');
    hold.prepend((still = $('#still')));
    $('#loading').remove();
    show('start');
    root.classList.add('opening');
    // First the job behind the Play button, then the city: building stops the picture for moments at a time, and the photo hides that.
    // The city begins to move only when nothing is left to build.
    setTimeout(async () => { // the title lands first, smoothly
      if (!busy) await host.load(learns() ? training.id : onward().l.id).ready.catch((e) => console.warn('The job could not be prepared:', e.message));
      if (!city && !busy && scene !== 'off') openCity('start');
    }, reduced ? 60 : 1000);
  }

  // ---------------- what the buttons do
  const step = (by) => { if (at === 'random') { does.another(); return; } const i = levels.findIndex((l) => l.id === at); show('house', levels[(i + by + levels.length) % levels.length].id); };
  const does = {
    play: () => { if (learns()) { does.train(); return; } const { l, j } = onward(); take(l.id, j.id); },
    train: () => take(training.id, training.jobs[0].id),
    take: () => take(at, job.id),
    start: () => { came = false; wild = false; city?.relock(); show('start'); focusFirst(); },
    chaos: () => { wild = true; city?.relock(); quarter = !!state.level.odd; show('board'); focusFirst(); },
    board: () => { if (scene === 'stamps') { show('board'); refocus('stamps'); return; } if (scene === 'start') { quarter = !!state.level.odd; wild = false; city?.relock(); } show('board'); focusFirst(); },
    quarter: (odd) => { quarter = !!odd; show('board'); focusFirst(); refocus(`quarter${odd && ' odd'}`); },
    settings: () => { show('settings'); focusFirst(); },
    stamps: () => { show('stamps'); focusFirst(); },
    house: (id) => { show('house', id); focusFirst(); },
    /** a building nobody has seen, in the place of the last one; the very first one is today's */
    another: () => { host.drop(); if (state.guest) state.roll(); else state.today(); city?.receive(); at = null; show('house', 'random'); focusFirst(); },
    /** today's building, in the place of the last one */
    today: () => { host.drop(); state.today(); city?.receive(); at = null; show('house', 'random'); focusFirst(); },
    prev: () => { step(-1); refocus('prev'); },
    next: () => { step(1); refocus('next'); },
    job: (id) => { job = level(at).jobs.find((j) => j.id === id); drawSheet(false); $('.page', sheet).classList.add('turned'); refocus(`job ${id}`); },
    mute: () => { state.set('muted', !state.settings.muted); setSound(); drawSettings(); },
    music: () => { state.set('music', state.settings.music === false); music.play(true); drawSettings(); },
    slow: () => { state.set('slow', !state.settings.slow); drawSettings(); },
    film: () => { state.set('film', state.settings.film === false); drawSettings(); },
    calm: () => { state.set('calm', !reduced); setCalm(!reduced); drawSettings(); },
    graphics: (v) => {
      if (v === state.settings.graphics) return;
      state.set('graphics', v);
      host.graphics();
      drawSettings();
      if (!live || !city.setQuality(v)) openCity('start');
    },
    ask: () => { ask = true; drawSettings(); refocus('keep'); },
    keep: () => { ask = false; drawSettings(); refocus('ask'); },
    wipe: () => { state.wipe(); host.wiped(); ask = false; came = false; sounds.play('sheet'); openCity('start'); show('start'); focusFirst(); },
  };
  const NOISE = { play: null, train: null, take: null, board: 'paper', chaos: 'stamp', quarter: 'paper', house: null, another: 'stamp', today: 'stamp', job: 'paper', prev: null, next: null, mute: 'switch', music: 'switch', slow: 'switch', film: 'switch', calm: 'switch', settings: 'sheet', stamps: 'paper', start: 'paper', wipe: null };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b || busy) return;
    const [name, ...rest] = b.dataset.go.split(' ');
    if (NOISE[name] !== null) sounds.play(NOISE[name] ?? 'steel');
    does[name](rest.join(' '));
  });
  root.addEventListener('input', (e) => {
    if (e.target.id !== 'volume') return;
    const v = Number(e.target.value);
    state.set('volume', v);
    if (v && state.settings.muted) { state.set('muted', false); }
    setSound();
    e.target.style.setProperty('--at', `${v * 100}%`);
    e.target.nextElementSibling.textContent = `${Math.round(v * 100)} %`;
    const sw = $('[data-go="mute"]', settings);
    sw.classList.toggle('on', !state.settings.muted); sw.setAttribute('aria-checked', !state.settings.muted); $('small', sw).textContent = state.settings.muted ? 'off' : 'on';
    sounds.play('brass');
  });

  // ---------------- hands on the city: point, click, swipe
  let down = null;
  const light = (id) => {
    if (!live) return;
    if (id && id !== root.dataset.hot) sounds.play('hover');
    root.dataset.hot = id ?? '';
    city.hover(id);
    hold.classList.toggle('hand', !!id);
    for (const t of tags.children) t.classList.toggle('hot', t.dataset.house === id);
  };
  const pick = (e) => { const id = city.pick(e.clientX, e.clientY); return id === 'random' && !wild ? null : id; }; // it belongs to the chaos mode
  const reachable = () => scene === 'start' || scene === 'board' || scene === 'house';
  hold.addEventListener('pointermove', (e) => {
    if (!live) return;
    city.look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    if (down) { if (Math.abs(e.clientX - down.x) > 8) city.turn((down.last - e.clientX) * 0.0012); down.last = e.clientX; } else if (reachable() && e.pointerType !== 'touch') { const id = pick(e); light(scene === 'house' && id === at ? null : id); }
  });
  hold.addEventListener('pointerleave', () => light(null));
  hold.addEventListener('pointerdown', (e) => { if (skip) { skip(); return; } down = { x: e.clientX, y: e.clientY, last: e.clientX }; });
  addEventListener('pointerup', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    if (!live || busy || !reachable()) return;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { // a swipe goes to the next building, like turning a page
      if (scene === 'house') step(dx < 0 ? 1 : -1);
      else if (scene === 'board') does.quarter(dx < 0 ? 'odd' : '');
      return;
    }
    if (Math.hypot(dx, dy) > 12) return;
    const id = pick(e);
    if (id && !(scene === 'house' && id === at)) does.house(id);
  });
  tags.addEventListener('pointerover', (e) => light(e.target.closest('.tag')?.dataset.house ?? null));
  tags.addEventListener('pointerout', () => light(null));
  root.addEventListener('focusin', (e) => { if (e.target.matches('.tag:focus-visible')) light(e.target.dataset.house); });
  root.addEventListener('pointerover', (e) => { const b = e.target.closest('.btn,.tab'); if (b && !b.contains(e.relatedTarget) && e.pointerType === 'mouse') sounds.play('hover'); });

  // ---------------- keys
  const inScene = () => [...({ start: $('#mainkeys', root), board: tags, house: sheet, settings, stamps: book }[scene] ?? root).querySelectorAll('button,input')].filter((b) => b.getClientRects().length);
  const refocus = (go) => $(`[data-go="${go}"]`, root)?.focus({ focusVisible: root.classList.contains('keys') });
  function focusFirst() {
    const list = inScene(), want = scene === 'house' ? list.at(-1) : scene === 'board' ? list.find((t) => t.dataset.house === state.level.id) : list[0];
    want?.focus({ preventScroll: true, focusVisible: root.classList.contains('keys') });
  }
  addEventListener('pointerdown', () => root.classList.remove('keys'), true);
  addEventListener('keydown', (e) => {
    if (scene === 'off') return;
    root.classList.add('keys');
    if (skip) { skip(); e.preventDefault(); return; }
    if (busy) { e.preventDefault(); return; }
    const list = inScene(), i = list.indexOf(document.activeElement), move = (by) => { e.preventDefault(); list[i < 0 ? 0 : (i + by + list.length) % list.length]?.focus(); sounds.play('hover'); };
    const slider = document.activeElement?.type === 'range';
    if (e.code === 'Escape') {
      e.preventDefault();
      const to = { board: 'start', house: 'board', settings: ask ? 'keep' : 'start', stamps: 'board' }[scene];
      if (to) { sounds.play('paper'); does[to](); }
    } else if (e.code === 'ArrowDown') move(1);
    else if (e.code === 'ArrowUp') move(-1);
    else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !slider) {
      const by = e.code === 'ArrowRight' ? 1 : -1; const picks = document.activeElement?.dataset.go?.startsWith('graphics ') && GRAPHICS.findIndex(([k]) => k === state.settings.graphics) + by;
      if (scene === 'house') { e.preventDefault(); step(by); focusFirst(); } else if (GRAPHICS[picks]) { e.preventDefault(); does.graphics(GRAPHICS[picks][0]); refocus(`graphics ${GRAPHICS[picks][0]}`); sounds.play('steel'); } else if (picks === false || picks === undefined) move(by);
    }
  });

  addEventListener('resize', () => { if (scene !== 'off') setTimeout(free, 60); });
  let ticks = 0;
  (function tick() {
    requestAnimationFrame(tick);
    if (scene === 'board') placeTags();
    if (scene === 'settings' && ++ticks % 40 === 0) measured();
  }());

  /** the training is over or was skipped: on to the first job, or back to where it was started from */
  const trained = async () => { while (busy) await wait(50); if (state.fresh) { const [l] = levels; back({ level: l.id, job: l.jobs[0].id }); } else back(null, 'start'); };

  return { start, back, trained, get scene() { return scene; }, get city() { return city; }, get busy() { return busy; } };
}

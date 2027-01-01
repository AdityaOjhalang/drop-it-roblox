// The inspection as a small ceremony: stars are stamped on one by one, the money is counted, crumbs fall from the sheet,
// and a miss gets a marker drawing. Only decoration: every word and number of the result is on the sheet from the start.
import { step } from './voices.js';
import { calm as reduced } from '../film/motion.js';

const RED = 'stroke="#c63d22"', HOUSE = 'M20 54V18h32v36z', HEAP = 'M8 54l8-10 6 3 7-12 8 8 6-6 6 10 7-3 8 10z';
// [what it is about, the words, the lines of the marker]
const MISS = {
  early: ['It could not wait for you.', `<path d="M14 52l8-35 31 7-8 34z"/><path d="M27 28l5 1M40 31l5 1M30 42q7-5 11 3"/><path ${RED} d="M60 12v12M60 30v1M8 20l4 5M4 32l6 2"/>`],
  ball: ['The crane had to finish it.', `<path d="M8 6h50M46 6v20M10 56l7-9 8 4 6-9 8 8 6-4 7 10"/><circle cx="46" cy="34" r="8"/><path ${RED} d="M28 26l5 4M26 35h6M29 44l5-3"/>`],
  up: ['Still standing. It says hello.', `<path d="${HOUSE}"/><path d="M28 28v4M43 28v4M28 40q8 7 15 0"/><path ${RED} d="M52 34q9-3 10-15M58 20l4-5 4 6M20 36q-8 4-9 11"/>`],
  next: ['', `<path d="M14 54V26l19-13 19 13v28z"/><path d="M23 28l8 4M43 28l-8 4M25 36v2M41 36v2M25 48q8-7 16 0"/><path ${RED} d="M60 10l-3 9 7 1-4 9M9 14l-4 5"/>`],
  hill: ['The town has a new hill.', `<path d="M4 54l13-20 6 5 11-25 10 17 6-4 16 27z"/><path ${RED} d="M34 14V2l13 5-13 4"/>`],
  walk: ['It is down. It just went for a walk.', `<path d="${HEAP}" transform="translate(4 -10)"/><path d="M28 44v10h6M46 44v10h6M31 34v2M41 34v2"/><path ${RED} d="M4 14h16M14 8l7 6-7 6"/>`],
  front: ['The front was meant to stay.', `<path d="M10 54V20h30v34z"/><path d="M16 27h6v7h-6zM28 27h6v7h-6zM16 41h6v7h-6zM28 41h6v7h-6z"/><path ${RED} d="M46 16q14 4 18 24M59 35l5 6 4-7M5 12l40 46"/>`],
  fell: ['It lay down. It was tired.', `<path d="${HEAP}"/><path d="M24 46v3M36 46v3"/><path ${RED} d="M18 30l6-22 12 4-7 20M44 14q9 3 12 12M58 20l-2 7-6-4"/>`],
  more: ['It did not even notice.', `<path d="${HOUSE}"/><path d="M26 29h6M41 29h6M29 42h14"/><path ${RED} d="M58 14q7-3 5-9M60 24q9-1 9-9"/>`],
  golf: ['Fore! Mind your heads.', `<circle cx="44" cy="40" r="13"/><path d="M39 36v1M47 34v1M43 42v1M50 41v1M6 54h60"/><path ${RED} d="M28 40h-8M29 32l-7-5M30 48l-7 3M10 54V12l13 5-13 5"/>`],
  putt: ['One putt away. He counts strokes.', `<circle cx="24" cy="43" r="11"/><path d="M20 39v1M27 38v1M24 45v1M4 54h38M56 54h12"/><path ${RED} d="M49 54V10l14 6-14 6"/>`],
  wish: ['So close. The client sighs.', `<circle cx="34" cy="32" r="21"/><path d="M22 27q4-4 8 0M38 27q4-4 8 0M27 43h14"/><path ${RED} d="M58 22q7-3 5-9M60 32q9-1 9-9"/>`],
};
export function miss(r, neighbour) {
  if (r.early) return 'early';
  if (r.ball) return 'ball';
  if (r.task?.kind === 'golf') { if (r.task.why === 'neighbour') { MISS.next[0] = 'Next door felt that one.'; return 'next'; } return r.goal ? (r.wish ? null : 'putt') : r.task.why === 'stays' && !r.down ? 'up' : 'golf'; }
  if (r.task) return r.goal ? null : r.task.why === 'more' || !r.task.count ? 'more' : 'fell';
  if (!r.down) return 'up';
  if (['hangs', 'stands'].includes(r.front?.why)) return 'up'; // the front wall is fine, the house is the one that stayed
  if (!r.goal && r.front && r.front.why !== 'neighbour') return 'front';
  if (!r.goal && !r.front) return r.pileOk === false ? 'hill' : 'walk';
  if (!r.clean) { MISS.next[0] = (r.neighbourHits?.some((n) => n.hit > 0.1) ? [`The ${neighbour} would like a word.`, 'Down. And a bit more than that.', 'Next door felt that one.'] : [`The ${neighbour} would like a word.`, `The ${neighbour} has fresh air now.`, 'Good news for the glazier.'])[Math.floor(Math.abs(r.pay) / 100 + r.windows) % 3]; return 'next'; }
  return r.wish ? null : 'wish';
}

/** Do headline and reason say the same? Two words in a row, or two of the telling words. */
export function saidTwice(a, b) {
  const filler = new Set('the a an it its and so of to in on at was is came went that this what but not by up down building one all'.split(' '));
  const words = (t) => t.toLowerCase().match(/[a-z]+/g) ?? [], x = words(a), y = words(b);
  const pairs = new Set(x.slice(1).map((w, i) => `${x[i]} ${w}`));
  if (y.slice(1).some((w, i) => (!filler.has(w) || !filler.has(y[i])) && pairs.has(`${y[i]} ${w}`))) return true;
  return [...new Set(y)].filter((w) => !filler.has(w) && x.includes(w)).length >= 2;
}

export function createResult({ sounds, crowd, money }) {
  let show = null; // { t0, stars, pay, n: stamped, coin, done }
  const crumbs = (x, y, n, into) => {
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i'), s = 2 + Math.random() * 5, dx = (Math.random() - 0.5) * 90;
      c.className = 'crumb';
      c.style.cssText = `left:${x + (Math.random() - 0.5) * 36}px;top:${y}px;width:${s}px;height:${s * 0.8}px;rotate:${Math.random() * 90}deg`;
      into.append(c);
      c.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.6}px,-14px)`, offset: 0.25, easing: 'cubic-bezier(.5,0,1,.7)' }, { transform: `translate(${dx}px,${110 + Math.random() * 90}px) rotate(200deg)`, opacity: 0.2 }], { duration: 480 + Math.random() * 260, easing: 'ease-out' }).onfinish = () => c.remove();
    }
  };
  return {
    html(r, neighbour) {
      const n = r.ball ? 0 : r.stars, kind = miss(r, neighbour);
      return `<div class="score">${kind ? `<svg viewBox="0 0 72 60" aria-hidden="true">${MISS[kind][1]}</svg>` : ''}<div><span class="stars">${[0, 1, 2].map((i) => `<i class="${i < n ? 'got' : ''}">${i < n ? '★' : '☆'}</i>`).join('')}</span>${kind ? `<em>${MISS[kind][0]}</em>` : ''}</div><b class="pay ${r.pay < 0 ? 'red' : ''}">${money(r.pay)}</b></div>`;
    },
    /** the same ceremony without a sound on a sheet nobody sees: the graphics card builds its programs for it now, not under the first result */
    rehearse(sheet, r) { show = { t0: performance.now(), stars: r.stars, pay: r.pay, n: 0, coin: 0, row: sheet.querySelector('.score'), quiet: true }; },
    /** the first time the sheet is seen */
    begin(r) {
      show = null;
      if (reduced) { sounds.work(r.stars ? 'till' : 'slip'); crowd(r.stars, 0.4); return; }
      show = { t0: performance.now(), stars: r.stars, pay: r.pay, n: 0, coin: 0, row: document.querySelector('.score') };
      document.querySelector('#tray').classList.add('landed');
    },
    frame(now) {
      if (!show) return;
      const { row, stars, pay, quiet } = show, play = quiet ? () => {} : sounds.work, t = (now - show.t0) / 1000;
      if (!row?.isConnected) { show = null; return; } // the player has gone on: nothing is left over
      const all = row.querySelectorAll('.stars i');
      if (!show.hid) { show.hid = true; all.forEach((s) => { s.style.opacity = 0; }); }
      while (show.n < 3 && t > 0.1 + show.n * 0.17) {
        const i = show.n++, s = all[i], r = s.getBoundingClientRect();
        s.style.opacity = '';
        if (i < stars) {
          s.animate([{ scale: 3.4, rotate: '-34deg', opacity: 0 }, { scale: 0.86, rotate: '3deg', opacity: 1, offset: 0.62 }, { scale: 1.08, rotate: '-2deg', offset: 0.82 }, { scale: 1, rotate: '0deg' }], { duration: 200, easing: 'cubic-bezier(.5,0,.8,.6)' });
          row.animate([{ translate: '0' }, { translate: '0 3px' }, { translate: '0' }], { duration: 110, delay: 110 });
          play('star', { pitch: step(i * 2), at: 0.1 });
          crumbs(r.left + r.width / 2, r.top + r.height * 0.6, 7, quiet ? row : document.body);
        } else {
          // it hangs on one corner, thinks about it, and stays an empty outline
          s.animate([{ translate: '0 -16px', rotate: '0deg', opacity: 0 }, { translate: '0', rotate: '26deg', opacity: 1, offset: 0.3 }, { rotate: '-20deg', offset: 0.55 }, { rotate: '12deg', offset: 0.78 }, { rotate: '0deg' }], { duration: 420 });
          if (i === stars) play('slip', { at: 0.05 });
        }
      }
      const k = Math.min(1, Math.max(0, (t - 0.12) / 0.55)), b = row.querySelector('.pay');
      b.textContent = money(k < 1 ? Math.round((pay * (1 - (1 - k) ** 2.2)) / 10) * 10 : pay);
      if (k < 1 && t - show.coin > 0.055 && pay) { show.coin = t; play('coin', { pitch: 0.9 + k * 0.5 }); }
      if (k === 1 && show.n === 3) {
        if (pay > 0) { b.animate([{ scale: 1.22 }, { scale: 1 }], { duration: 180, easing: 'cubic-bezier(.3,1.5,.5,1)' }); play('till'); }
        if (quiet) { show = null; return; }
        crowd(stars, 0.05);
        show = null;
      }
    },
  };
}

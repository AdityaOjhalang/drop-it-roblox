// The panels of the game as things in the hand: every button answers the press, the drawer follows the finger,
// and the arrow keys walk over the buttons. Works for whatever the game draws; it knows only the panel names.
const PANELS = '#desk,#top,#floors,#cams,#betbar';
const LIVE = 'button:not(:disabled),input:not(:disabled),summary';

/** snap: (height, speed, start) → the game puts the drawer where it belongs */
export function createPanels({ sounds, reduced }) {
  let pressed = -1e9;
  const menuOpen = () => document.body.classList.contains('menu');
  addEventListener('pointerdown', (e) => {
    document.body.classList.remove('keys');
    const b = e.target.closest?.('button,summary');
    if (!b || !b.closest(PANELS)) return;
    pressed = performance.now();
    if (b.disabled) { refuse(b); return; }
    sounds.play(b.closest('#steps') || b.matches('.card,summary,.causes button') ? 'paper' : b.matches('.switch') ? 'switch' : b.matches('.steel') || b.closest('#floors') ? 'steel' : 'brass');
  }, true);
  /** a dull knock and a short shake: not now */
  function refuse(b) {
    sounds.play('dull');
    if (!reduced) b.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '-2px' }, { translate: '0' }], { duration: 180 });
  }

  // ---------------- arrow keys: to the nearest button in that direction
  const WAY = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  addEventListener('keydown', (e) => {
    if (menuOpen()) return;
    const now = document.activeElement, on = now?.closest?.(PANELS) && now.matches(LIVE) ? now : null;
    if (e.code === 'Enter' && on && !e.repeat) { pressed = performance.now(); sounds.play(on.matches('.steel') ? 'steel' : 'brass'); return; }
    const way = WAY[e.code];
    if (!way || (now?.type === 'range' && way[0])) return;
    const all = [...document.querySelectorAll(PANELS)].flatMap((p) => [...p.querySelectorAll(LIVE)]).filter((b) => b.getClientRects().length);
    if (!all.length) return;
    e.preventDefault();
    document.body.classList.add('keys');
    let next = null;
    if (!on) next = all.find((b) => b.matches('#tray .red')) ?? all.find((b) => b.closest('#tray')) ?? all[0];
    else {
      const mid = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r]; }, [x, y, r] = mid(on);
      let best = Infinity;
      for (const b of all) {
        if (b === on) continue;
        const [bx, by, br] = mid(b), dx = bx - x, dy = by - y, ahead = dx * way[0] + dy * way[1];
        if (ahead < 4) continue;
        // sideways it costs only what does not overlap
        const gap = way[0] ? Math.max(0, br.top - r.bottom, r.top - br.bottom) : Math.max(0, br.left - r.right, r.left - br.right);
        const cost = ahead + gap * 3 + Math.abs(way[0] ? dy : dx) * 0.25 + (b.closest(PANELS) === on.closest(PANELS) ? 0 : 60);
        if (cost < best) { best = cost; next = b; }
      }
    }
    if (next) { next.focus({ focusVisible: true }); next.scrollIntoView({ block: 'nearest' }); sounds.play('hover'); }
  });

  return {
    refuse,
    /** a sound of the game that would only double the click of the button just pressed */
    justPressed: () => performance.now() - pressed < 350,
    /** the drawer on a phone: it hangs on the finger; let go: `done(height, speed)`. A tap: done(null) */
    drawer(grip, desk, signal, done) {
      grip.addEventListener('pointerdown', (e) => {
        const y0 = e.clientY, h0 = desk.offsetHeight, one = new AbortController();
        let last = [performance.now(), y0], speed = 0, moved = false;
        grip.setPointerCapture(e.pointerId);
        grip.addEventListener('pointermove', (ev) => {
          if (!moved && Math.abs(ev.clientY - y0) < 8) return;
          moved = true;
          const now = performance.now();
          speed = speed * 0.5 + ((last[1] - ev.clientY) / Math.max(8, now - last[0])) * 0.5; // px per ms, up is more
          last = [now, ev.clientY];
          const h = h0 + y0 - ev.clientY, top = innerHeight * 0.66;
          desk.classList.add('held');
          document.body.style.setProperty('--drawer', `${Math.round(h > top ? top + (h - top) * 0.25 : Math.max(120, h))}px`); // past its end it pulls back
        }, { signal: one.signal });
        const end = () => { one.abort(); desk.classList.remove('held'); sounds.play('sheet'); if (moved) done(h0 + y0 - last[1], speed); else done(null); };
        grip.addEventListener('pointerup', end, { signal: one.signal });
        grip.addEventListener('pointercancel', end, { signal: one.signal });
      }, { signal });
    },
  };
}

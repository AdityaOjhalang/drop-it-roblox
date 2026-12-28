// The training on the screen: one card with one sentence, the thing to press is lit, and "Skip training". The steps are in src/game/training.js.
import { COUNT, createLesson } from '../game/training.js';

const $ = (s) => document.querySelector(s);

/** the moving hand that shows a stroke. path: { from, to } on the page, or null: away */
export function createStroker(parent) {
  const ghost = document.createElement('div');
  ghost.id = 'ghost'; ghost.hidden = true;
  parent.append(ghost);
  return {
    path(path, now) {
      ghost.hidden = !path;
      if (!path) return;
      const t = (now % 2200) / 2200, k = Math.max(0, Math.min(1, (t - 0.2) / 0.5)), e = k * k * (3 - 2 * k);
      ghost.style.transform = `translate(${path.from[0] + (path.to[0] - path.from[0]) * e}px,${path.from[1] + (path.to[1] - path.from[1]) * e}px)`;
      ghost.style.opacity = t > 0.8 ? (1 - t) * 5 : Math.min(1, t * 10);
      ghost.classList.toggle('down', t > 0.14 && t < 0.78);
    },
    dispose() { ghost.remove(); },
  };
}
/** game: { columns, touch(), ready() → the plunger is there, at(...selectors) → () => spot, middle() → { from, to } on the plan, enter(stepId), painting(), after() → the last button, leave(how) } */
export function createSchool(game) {
  const lesson = createLesson(game.columns), root = document.createElement('div');
  root.id = 'school';
  root.innerHTML = '<div id="lesson" class="paper" aria-live="polite"></div><button id="skipschool" class="btn steel" data-school="skip">Skip training</button>';
  document.body.append(root);
  const card = $('#lesson'), stroker = createStroker(root), pictures = [];
  let last = '', since = 0, dragged = 0, wrong = 0, result = null, snap = null;

  function tell(what, value) {
    const note = lesson.note, on = lesson.tell(what, value);
    if (on) { since = performance.now(); game.enter(lesson.id); }
    else if (lesson.note && (lesson.note !== note || what !== 'charges')) wrong++;
    draw();
    return on;
  }
  function draw() {
    const { no, say, touch, ready, id } = lesson.step, text = ready && game.ready() ? ready : game.touch() ? touch ?? say : say;
    const more = id === 'see' ? '<button class="btn red big" data-school="stand">Stand it up again</button>'
      : id === 'done' ? `<div class="pair"><figure><img src="${pictures[0]}" alt=""><figcaption>All at once</figcaption></figure><figure><img src="${pictures[1]}" alt=""><figcaption>Middle first</figcaption></figure></div>
        <ul>${result.map(([ok, name, t]) => `<li><i>${ok ? '★' : '☆'}</i><b>${name}</b><span>${t}</span></li>`).join('')}</ul><button class="btn red big" data-school="end">${game.after()}</button>` : '';
    const html = `<small>Training · ${no} of ${COUNT}</small><p>${text}</p>${lesson.note ? `<p class="note">${lesson.note}</p>` : ''}${more}`;
    if (html === last) return;
    const fresh = !last.includes(text);
    card.innerHTML = last = html;
    card.className = `paper ${id} ${lesson.note ? 'no' : ''}`;
    if (fresh || lesson.note) { card.style.animation = 'none'; void card.offsetWidth; card.style.animation = ''; }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-school]');
    if (!b) return;
    const what = b.dataset.school;
    if (what === 'stand') { pictures.push(snap()); tell('stand'); } else game.leave(lesson.id === 'done' ? 'done' : 'skipped');
  });
  // the picture was really dragged, and the wheel or two fingers were used
  const touches = new Map();
  let wide = 0;
  const hands = {
    pointerdown(e) { touches.set(e.pointerId, [e.clientX, e.clientY]); wide = 0; },
    pointermove(e) {
      const p = touches.get(e.pointerId);
      if (!p) return;
      const d = Math.hypot(e.clientX - p[0], e.clientY - p[1]);
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (touches.size > 1) { wide += d; if (wide > 60) { wide = -1e9; tell('zoom'); } } else if ((dragged += d) > 40) { dragged = -1e9; since = performance.now(); tell('drag'); }
    },
    pointerup(e) { touches.delete(e.pointerId); }, pointercancel(e) { touches.delete(e.pointerId); },
    wheel() { tell('zoom'); },
  };
  return {
    lesson, tell,
    get id() { return lesson.id; }, get wrong() { return wrong; },
    hand(e) { if (lesson.id === 'look') hands[e.type]?.(e); },
    /** the fall is over: photo() takes its picture; lines: [won, name, text] */
    fell(photo, lines) { snap = photo; result = lines; if (lesson.id === 'again') pictures.push(snap()); tell('fire'); },
    /** what is lit now: a spot for the game's own pointer */
    pointer() {
      const id = lesson.id;
      if (id === 'floor') return game.at('#floors [data-act="floor 0"]')();
      if (id === 'all') return game.at('[data-act="chargefloor"]')();
      return null;
    },
    frame(now) {
      if (lesson.id === 'again') draw(); // the plunger has come
      if (lesson.id === 'look' && dragged < 0 && now - since > 6000) tell('wait');
      const path = lesson.id === 'look' && dragged >= 0 ? { from: [innerWidth * 0.42, innerHeight * 0.62], to: [innerWidth * 0.6, innerHeight * 0.62] } : lesson.id === 'order' && !game.painting() ? game.middle() : null;
      stroker.path(path, now);
    },
    show() { root.hidden = false; draw(); game.enter(lesson.id); },
    dispose() { root.remove(); },
  };
}

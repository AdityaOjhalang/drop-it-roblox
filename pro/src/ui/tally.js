// Chaos mode: the damage as a large number that runs up during the fall and takes the colour of each medal it passes.
import { calm as reduced } from '../film/motion.js';
import { money } from '../game/rules.js';

const INK = { bronze: '#e0935a', silver: '#cdd5db', gold: '#ffc61a', much: '#ff6248' }; // the medals, light enough for letters on the dark paper

/** medals: medalsOf() of the building; passed: called at each medal */
export function createTally(medals, passed) {
  const box = document.createElement('div');
  let shown = 0, got = null, laid = 0; // laid: for which size of the window
  box.id = 'tally'; box.className = 'paper'; box.hidden = true; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<small></small><b></b>';
  document.body.append(box);
  const [name, sum] = box.children;
  name.style.cssText = 'display:block;font:var(--t-label);color:var(--soft)';
  return {
    /** value: the damage at this moment, null: not now */
    frame(value, dt) {
      if (!value) { box.hidden = true; shown = 0; got = null; return; }
      if (box.hidden || laid !== innerWidth + innerHeight / 1e4) {
        laid = innerWidth + innerHeight / 1e4;
        const slim = innerWidth <= 820 && innerHeight > 520; // a phone: over the middle, where the sky is. Else in the corner
        box.style.cssText = `position:fixed;top:14px;z-index:3;pointer-events:none;padding:8px 18px 10px;transform-origin:${slim ? '50%' : '0'} 0;${slim ? 'left:50%;translate:-50% 0;text-align:center' : 'left:16px'}`;
        sum.style.cssText = `display:block;font:var(--t-hero);${innerWidth > 820 && innerHeight > 520 ? 'font-size:60px;' : ''}color:${got ? INK[got.id] : 'var(--ink)'}`;
        name.textContent = got?.name ?? 'Damage'; box.hidden = false;
      }
      shown = reduced || value - shown < 2000 ? value : shown + (value - shown) * (1 - Math.exp(-dt * 9));
      const text = money(Math.round(shown / 1000) * 1000), now = medals.findLast((o) => shown >= o.at) ?? null;
      if (sum.textContent !== text) sum.textContent = text;
      if (now === got) return;
      const up = now && (!got || now.at > got.at);
      got = now; name.textContent = now?.name ?? 'Damage'; sum.style.color = now ? INK[now.id] : 'var(--ink)';
      if (!up) return; // wound back
      if (!reduced) box.animate([{ scale: 1.22 }, { scale: 0.97, offset: 0.6 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
      passed();
    },
    dispose() { box.remove(); },
  };
}

// What the picture needs only while one of the two films of the Glass Tower or of Pencil Office runs: the people on the terrace, the charges as props, a lower sun
// for the two far pictures, a lens with depth, and little shake. The film says it in its shots { look, evening, clear, focus, shake }; when no film runs
// all is as before.
import * as THREE from 'three';
import { SUN_DIR } from './sky.js';
import { TERRACE } from './world/terrace.js';
import { createPeople } from './film-people.js';
import { createFilmCharges } from './film-charges.js';

const RAD = Math.PI / 180;
export function createFilmSet({ sound, scene, H, M, sky, site, post, cameras, fitSun, camera, fx, far: afar }) { // afar: this film has its two far pictures with people, in an evening light
  const people = afar ? createPeople() : null, charges = createFilmCharges(scene, H), day = SUN_DIR.clone(), dusk = new THREE.Vector3(), beam = new THREE.Vector3(), green = new THREE.Color('#a9c672'), lawn = M.grass?.color.clone();
  let crowd = null; site.traverse((o) => { if (o.userData.crowd) crowd = o; });
  if (people) scene.add(people.root);
  let far = null, on = false, before = null, fast = 0, close = false;
  const toward = (out, side, up) => { const [lx, lz] = TERRACE.look, c = Math.cos(side * RAD), s = Math.sin(side * RAD); return out.set((lx * c - lz * s) * Math.cos(up * RAD), Math.sin(up * RAD), (lz * c + lx * s) * Math.cos(up * RAD)); };
  /** the light of the evening: the sun one sees stands low beside the tower, the light on the houses comes more from the side, so the tower has a bright edge */
  function evening(want, tall) {
    if (!people) return;
    const key = want ? `${tall}` : null; if (key === far) return; far = key;
    if (want) { toward(dusk, tall ? 3.9 : 6.6, tall ? 8.2 : 6.6); SUN_DIR.copy(dusk); fitSun(toward(beam, 52, 15)); } else { SUN_DIR.copy(day); fitSun(day); }
    post.haze.value = want ? 0.8 : 1;
    people.root.visible = want; if (crowd) crowd.visible = !want;
    fx.far = want; for (const v of fx.volumes) v.glow(want ? 0.75 : 0);
  }
  /** the air of the place: wind of the flight and of a roof, the dust that comes nearer, quiet people, and silence round the last cut */
  function heard(c, shot, tick) {
    if (!shot) { before = null; return; }
    if (before && before.shot !== shot) { cameras.still(); sound.cut(shot.hear?.cut ?? { seconds: 0.4 }); before = null; }
    const dt = before ? c.t - before.t : 0;
    if (dt > 0) fast += (Math.hypot(...c.pos.map((v, i) => v - before.pos[i])) / dt - fast) * Math.min(1, dt * 6); else if (!before) fast = 0;
    before = { shot, t: c.t, pos: c.pos };
    const d = fx.front(), away = Math.hypot(c.pos[0] - d.x, c.pos[2] - d.z) - d.radius, roll = d.amount * Math.max(0, Math.min(1, away > 0 ? 1 - away / 110 : 1 + away / 160)), { wind = 0.15, talk = 0, still = null, loud = [1, 1, 0, 1] } = shot.hear ?? {}, [l0, l1, from, to] = loud, k = Math.max(0, Math.min(1, (c.t - from) / (to - from)));
    const silent = still && c.t > still[0] && c.t < still[1] ? 1 : 0, back = still && c.t >= still[1] ? Math.min(1, (c.t - still[1]) / 1.2) : 1;
    sound.film({ silent, loud: l0 + (l1 - l0) * k, wind: silent ? 0 : wind * back, talk: silent ? 0 : talk * back, rush: silent ? 0 : Math.min(1, fast / 70) * (shot.hear?.rush ?? 1), roll: silent || shot.look ? 0 : roll * (l0 + (l1 - l0) * k) });
  }
  return {
    ready(run, seen) { charges.ready(run, seen); },
    prepare: charges.prepare,
    /** c: the camera of this moment, { shot, t, movie }, or null */
    update(c, tick, sharp) {
      const shot = c?.movie ? c.shot : null;
      if (!shot && !on) return;
      heard(c, shot, tick);
      if (!!shot !== on) { on = !!shot; if (people) M.grass?.color.copy(on ? green : lawn); if (!on) cameras.setShake(1); }
      evening(shot?.look === 'far', camera.aspect < 1); sky.material.uniforms.dusk.value = shot?.evening ?? 0; // one evening over all shots of a film
      if (shot) fx.clear = shot.clear ?? null;
      charges.show(on && shot.look !== 'far', tick, c?.t ?? 0);
      const inside = shot?.look === 'inside'; if (inside !== close) { close = inside; for (const v of fx.volumes) v.bare(inside ? 9 : 1); } // no veil between the lens and the charge
      fx.blastShare(!inside ? 1 : tick < (shot.charge?.go ?? Infinity) ? 0.3 : 0.01); // the packs are read before they fire: the core next to them burns already
      if (shot?.look === 'far') people.pose(c.t, shot.name === 'gap' ? c.t - shot.from + 0.001 : 0, camera.aspect < 1);
      if (on) cameras.setShake(shot.shake ?? 0.3);
      const deep = sharp && (shot?.look === 'far' ? [0.066, 650, 0.012] : shot?.focus ? [0.045, shot.focus, 0.025] : null);
      const up = camera.aspect < 1 ? 0.6 : 1; // the smear is a share of the height, and a phone held upright is high
      post.final.lens.value.set(...(deep ? [deep[0] * up, deep[1], deep[2] * up] : [0, 1, 0.01]));
    },
  };
}

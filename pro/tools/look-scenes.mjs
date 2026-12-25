// What the camera looks at. Each function runs in the page; time is stepped by hand.
const settle = 'for (let i = 0; i < 40; i++) v.render(1 / 20);';
const scene = (body) => `(() => { const v = window.__look.view; v.setRun(null); v.setCut(null); v.setXray(false); v.setUse(null); ${body}; ${settle} v.render(1/60); return v.stats.calls + ' draws ' + Math.round(v.stats.triangles / 1000) + 'k'; })()`;

export const SCENES = {
  stills: {
    'release:still-outside': scene(`v.setCamera([33, 13.5, 47], [-1, 7.6, 2])`),
    'release:still-inside': scene(`v.setCamera([-13.4, 8.15, 1.9], [0, 7.6, -0.9])`),
  },
};

const HOME = `v.setCamera([35, 17, 46], [0, 8, 3])`;
/** a run of the demo plan, shown `after` seconds after the first charge */
const fired = (after, camera, extra = '', plan = 'wedge') => `(async () => { const L = window.__look, v = L.view; v.setCut(null); v.setXray(false); v.setUse(null); const r = (window.__runs ??= {})['${plan}'] ??= await L.run(L.demoPlan('${plan}')); v.setRun(null); v.setRun(r); ${camera}; ${extra};
  const from = r.fireTick - 30, want = Math.round(r.fireTick + ${after} * 60), to = Math.min(r.ticks, want);
  v.setPose(from); for (let t = from; t <= to; t += 2) { v.setPose(t); v.render(1 / 30); }
  for (let t = to; t < want; t += 2) v.render(1 / 30);
  return 'tick ' + to + '/' + r.ticks + ' ' + (r.result?.how ?? '') + ' ' + v.stats.calls + ' draws ' + Math.round(v.stats.triangles / 1000) + 'k'; })()`;

SCENES.pile = {
  'release:still-pile': fired(14, `v.setCamera([27, 13, 35], [0, 2.2, 2])`, '', 'fold'),
  'pile-close': fired(14, `v.setCamera([14, 6.5, 18], [0, 2.2, 1])`, '', 'fold'),
  'pile-wedge': fired(14, `v.setCamera([30, 16, 38], [0, 3, 8])`, '', 'wedge'),
  'blast-check': fired(0.12, `v.setCamera([26, 8, 36], [0, 6, 4])`, '', 'wedge'),
};

SCENES.brick = {
  'release:still-brick-house': scene(`v.setCamera([38, 13, 62], [0, 17, 0])`),
  'brick-house-cut': scene(`v.setCut(5); v.setCamera([16, 30, 24], [0, 14.5, 0])`),
  'brick-house-foot': scene(`v.jump('foot', 0.001)`),
};

SCENES.tower = {
  // low-elevation hero shot clear of trees, showing full height from street/lobby to rooftop plant room + layered skyline
  'release:still-tower': scene(`v.setCamera([-6, 4.5, 118], [0, 39, 0])`),
  'tower-foot': scene(`v.jump('foot', 0.001)`),
  'tower-aerial': scene(`v.setCamera([115, 92, 115], [0, 14, 32])`),
  'tower-low-side': scene(`v.setCamera([23, 4.8, 86], [-2, 24, 24])`),
  'office-tower-cut': scene(`v.setCut(10); v.setCamera([16, 48, 22], [0, 33, 0])`),
};

SCENES.pencil = {
  'pencil-blast': fired(0.65, `v.setCamera([24, 4.2, 102], [-2, 28, 22])`, '', 'strip'),
  'pencil-lean': fired(3.2, `v.setCamera([24, 4.2, 102], [-2, 22, 26])`, '', 'strip'),
  'pencil-impact': fired(5.5, `v.setCamera([24, 5.5, 102], [0, 12, 34])`, '', 'strip'),
  'pencil-pile': fired(11.0, `v.setCamera([82, 56, 86], [0, 3, 36])`, '', 'strip'),
};

SCENES.sky50 = {
  'office-tower-50': scene(`v.setCamera([95, 12, 235], [0, 88, 0])`),
  'sky50-foot': scene(`v.jump('foot', 0.001)`),
};

Object.assign(SCENES, {
  views: {
    'outside': scene(HOME),
    'inside': scene(`v.inside(2, 0.01)`),
    'cut3': scene(`v.setCut(3); v.setCamera([17, 30, 24], [0, 9.5, 0])`),
    'xray': scene(`v.setXray(true); v.setUse(window.__look.usePercent()); v.setCamera([28, 15, 34], [0, 8.5, 0])`),
    'xraycut': scene(`v.setCut(0); v.setXray(true); v.setUse(window.__look.usePercent()); v.setCamera([13, 17, 21], [0, 1, 0])`),
    'marks': scene(`v.setCut(0); v.mark('C4-0', 'charged', { delay: 0.6 }); v.mark('D4-0', 'weakened'); v.mark('E4-0', 'wrapped'); v.mark('B4-0', 'chosen'); v.mark('F4-0', 'charged', { delay: 1.2, type: 'push' }); v.setCamera([3, 6, 18], [0, 0.6, 6])`),
  },
  run: {
    'blast': fired(0.12, `v.setCamera([26, 8, 36], [0, 6, 4])`),
    'blast2': fired(0.55, `v.setCamera([24, 9, 38], [0, 5, 4])`, '', 'fold'),
    'blast3': fired(1.15, `v.setCamera([30, 12, 40], [0, 5, 4])`, '', 'fold'),
    'falling': fired(2.2, `v.setCamera([38, 15, 46], [0, 7, 6])`),
    'dust': fired(4.5, `v.setCamera([38, 14, 48], [0, 5, 8])`),
    'settled': fired(14, `v.setCamera([30, 16, 38], [0, 3, 8])`),
    'close': fired(9, `v.setCamera([27, 7, 6], [13, 1.5, -3])`),
    'fold': fired(7, `v.setCamera([30, 14, 40], [0, 4, 2])`, '', 'fold'),
    'foldclose': fired(13, `v.setCamera([15, 6, 18], [2, 2, 3])`, '', 'fold'),
  },
});

SCENES.views.bands = scene(`v.setXray(true); const u = window.__look.usePercent(); ['A4-0','B4-0','C4-0','D4-0','E4-0','F4-0','K2-0'].forEach((id, i) => u[id] = [30, 65, 82, 104, 82, 65, 95][i]); v.setUse(u); v.setCamera([2, 6, 22], [0, 1.5, 3])`);

SCENES.views.home = scene(`v.jump('home', 0.001)`);

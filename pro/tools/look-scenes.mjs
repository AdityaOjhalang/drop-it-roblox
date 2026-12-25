// What the camera looks at. Each function runs in the page; time is stepped by hand.
const settle = 'for (let i = 0; i < 40; i++) v.render(1 / 20);';
const scene = (body) => `(() => { const v = window.__look.view; v.setRun(null); v.setCut(null); v.setXray(false); v.setUse(null); ${body}; ${settle} v.render(1/60); return v.stats.calls + ' draws ' + Math.round(v.stats.triangles / 1000) + 'k'; })()`;

export const SCENES = {
  stills: {
    'release:still-outside': scene(`v.setCamera([33, 13.5, 47], [-1, 7.6, 2])`),
    'release:still-inside': scene(`v.setCamera([-13.4, 8.15, 1.9], [0, 7.6, -0.9])`),
  },
};

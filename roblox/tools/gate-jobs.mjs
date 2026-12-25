const PLANS = ['middle', 'side', 'nocore'];
const all = (o) => PLANS.map((plan) => ({ plan, frames: true, ...o }));
const CUT = { 500: { slab: [2, 1, 2] }, 1500: { slab: [4, 1, 4] }, 3000: { slab: [8, 1, 4], column: [1, 2, 1] } };
// everything let go at once, no joints: loose = every part for itself, welded = still 252 pieces
const costs = [500, 1500, 3000].flatMap((n) => [{ loose: true }, { loose: false }].map((o) => ({ plan: 'nocore', method: 'cards', dropAll: true, cut: CUT[n], name: `${n} ${o.loose ? 'loose' : 'welded'}`, ...o })))
  .concat([{ plan: 'nocore', method: 'cards', dropAll: true, loose: true, cut: CUT[3000], perFrame: 5, name: '3000 loose, 5 pieces per frame' }]);
const high = (house, block) => ['middle', 'side'].flatMap((plan) => [{ name: 'blocks', block }, { name: 'weld then socket', method: 'weldsocket', own: true }, { name: 'sockets' }].map((o) => ({ house, plan, live: true, batch: 0.1, frames: true, limit: 45, wall: 90, ...o })));
const tall = [...high('tall_24_8', 4), ...high('tall_50_10', 5)];
export const JOBS = {
  forces: { jobs: [{ kind: 'forces', name: 'forces' }] },
  methods: { minutes: 12, jobs: ['socket', 'weldsocket', 'weld', 'cards'].flatMap((method) => all({ method })) },
  // why are the sockets slow? one thing changed at a time
  slow: { jobs: [{ name: 'as before' }, { name: 'no friction', torque: 0 }, { name: 'touching pairs', collide: true }, { name: 'strips', strips: true }, { name: 'block 1', block: 1 }, { name: 'block 2', block: 2 }, { name: 'live crush, strips', strips: true, live: true }].map((o) => ({ plan: 'side', frames: true, ...o })) },
  // cheaper ways that keep the shape of the fall
  cheap: { minutes: 14, jobs: [{ name: 'weld then socket', method: 'weldsocket' }, { name: 'weld then socket, strips', method: 'weldsocket', strips: true }, { name: 'strips, batch', strips: true, batch: 0.2 }, { name: 'block 1, batch', block: 1, batch: 0.2 }, { name: 'live crush', live: true }].flatMap(all) },
  // as little told by the web version as possible: only the blasts and the first failures
  own: { minutes: 14, jobs: [{ name: 'soft', torque: 0.15 }, { name: 'own bending, soft', own: true, torque: 0.15 }, { name: 'own bending, live crush', own: true, live: true, batch: 0.1, torque: 0.4 }].flatMap((o) => all({ method: 'weldsocket', ...o })) },
  // the same plan again and again
  repeat: { minutes: 14, jobs: PLANS.flatMap((plan) => Array.from({ length: 10 }, () => ({ plan }))) },
  repeat2: { minutes: 14, jobs: PLANS.flatMap((plan) => Array.from({ length: 5 }, () => ({ plan }))) },
  adaptive: { stepping: 'Adaptive', jobs: [...all({}), ...all({ method: 'weldsocket' }), ...costs] },
  cost: { jobs: [...costs, { plan: 'middle', name: 'released 10 per frame', perFrame: 10, frames: true }, { plan: 'middle', name: 'released 1 per frame', perFrame: 1, frames: true }] },
  soft: { jobs: [0.3, 0.1].flatMap((torque) => all({ torque, name: `corners bend at ${torque * 100} %` })) },
  tall: { minutes: 25, jobs: tall },
};

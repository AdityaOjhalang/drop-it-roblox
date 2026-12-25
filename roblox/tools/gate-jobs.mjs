const PLANS = ['middle', 'side', 'nocore'];
const all = (o) => PLANS.map((plan) => ({ plan, frames: true, ...o }));
export const JOBS = {
  forces: { jobs: [{ kind: 'forces', name: 'forces' }] },
  methods: { minutes: 12, jobs: ['socket', 'weldsocket', 'weld', 'cards'].flatMap((method) => all({ method })) },
  // why are the sockets slow? one thing changed at a time
  slow: { jobs: [{ name: 'as before' }, { name: 'no friction', torque: 0 }, { name: 'touching pairs', collide: true }, { name: 'strips', strips: true }, { name: 'block 1', block: 1 }, { name: 'block 2', block: 2 }, { name: 'live crush, strips', strips: true, live: true }].map((o) => ({ plan: 'side', frames: true, ...o })) },
  // cheaper ways that keep the shape of the fall
  cheap: { minutes: 14, jobs: [{ name: 'weld then socket', method: 'weldsocket' }, { name: 'weld then socket, strips', method: 'weldsocket', strips: true }, { name: 'strips, batch', strips: true, batch: 0.2 }, { name: 'block 1, batch', block: 1, batch: 0.2 }, { name: 'live crush', live: true }].flatMap(all) },
};

const PLANS = ['middle', 'side', 'nocore'];
const all = (o) => PLANS.map((plan) => ({ plan, frames: true, ...o }));
export const JOBS = {
  forces: { jobs: [{ kind: 'forces', name: 'forces' }] },
  methods: { minutes: 12, jobs: ['socket', 'weldsocket', 'weld', 'cards'].flatMap((method) => all({ method })) },
};

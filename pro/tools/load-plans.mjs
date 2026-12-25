export * from '../src/sim/examples.js';
import { atOnce, few, fold, lay, noCore, rough, wedge } from '../src/sim/examples.js';
export const plans = { none: { prep: [], charges: [] }, fold: fold(), lay: lay(), wedge: wedge(), few: few(), nocore: noCore(), rough: rough(), all: atOnce(rough()), once: atOnce(fold()) };
// the plans of the other levels: brick-footprint-good1, brick-away-obvious1, ...
import { levelPlans } from '../src/sim/index.js';
for (const [id, goals] of Object.entries(levelPlans)) for (const [goal, L] of Object.entries(goals)) for (const [kind, list] of Object.entries(L)) if (Array.isArray(list)) list.forEach(([, p], i) => { plans[`${id.split('-')[0]}-${goal}-${kind}${i + 1}`] = p; });

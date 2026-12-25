export * from '../src/sim/examples.js';
import { atOnce, few, fold, lay, noCore, rough, wedge } from '../src/sim/examples.js';
export const plans = { none: { prep: [], charges: [] }, fold: fold(), lay: lay(), wedge: wedge(), few: few(), nocore: noCore(), rough: rough(), all: atOnce(rough()), once: atOnce(fold()) };

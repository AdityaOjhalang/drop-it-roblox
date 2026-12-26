import { getBuilding } from './building.js';
import { brickExamples, brickPlans } from './examples-brick.js';
import { glassExamples, glassPlans } from './examples-glass.js';
import { pencilExamples, pencilPlans } from './examples-pencil.js';
import { streetExamples, streetPlans } from './examples-street.js';
export { createRun, loadSim } from './run.js';
export { addBuilding, getBuilding } from './building.js';
export { checkPlan, liveUse, previewPrep } from './plan.js';
export { examples } from './examples.js';
export const prices = getBuilding().prices;
/** The other buildings: levelExamples[building][goal] = { bad, good }, ready plans. levelPlans: all plans that are measured. */
export const levelExamples = { 'brick-house': brickExamples, 'pencil-office': pencilExamples, 'glass-tower': glassExamples, 'old-street': streetExamples };
export const levelPlans = { 'brick-house': brickPlans, 'pencil-office': pencilPlans, 'glass-tower': glassPlans, 'old-street': streetPlans };

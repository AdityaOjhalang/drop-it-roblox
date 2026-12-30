import { getBuilding } from './building.js';
import { brickExamples, brickPlans } from './examples-brick.js';
import { drumExamples, drumPlans } from './examples-drum.js';
import { glassExamples, glassPlans } from './examples-glass.js';
import { mushroomExamples, mushroomPlans, pyramidExamples, pyramidPlans, tExamples, tPlans, chairPlans, archPlans, robotPlans, zigzagPlans, hourglassPlans, donutPlans, stairsPlans, dinoPlans, twinsPlans, example } from './examples-odd.js';
import { pencilExamples, pencilPlans } from './examples-pencil.js';
import { streetExamples, streetPlans } from './examples-street.js';
import { theatreExamples, theatrePlans } from './examples-theatre.js';
export { createRun, loadSim } from './run.js';
export { addBuilding, getBuilding } from './building.js';
export { checkPlan, liveUse, previewPrep } from './plan.js';
export { frontView } from './front-view.js';
export { runs, spiralView } from './spiral-view.js';
export { examples } from './examples.js';
export const prices = getBuilding().prices;
/** The other buildings: levelExamples[building][goal] = { bad, good }, ready plans. levelPlans: all plans that are measured. */
export const levelExamples = { 'brick-house': brickExamples, 'pencil-office': pencilExamples, 'glass-tower': glassExamples, 'old-street': streetExamples, 'old-theatre': theatreExamples, 'the-drum': drumExamples, 'the-mushroom': mushroomExamples, 'the-pyramid': pyramidExamples, 'the-t': tExamples, 'the-chair': example(chairPlans, 'front'), 'the-arch': example(archPlans, 'footprint'), 'the-robot': example(robotPlans, 'front'), 'the-zigzag': example(zigzagPlans, 'footprint'), 'the-hourglass': example(hourglassPlans, 'footprint'), 'the-donut': example(donutPlans, 'front'), 'the-stairs': example(stairsPlans, 'footprint'), 'the-dino': example(dinoPlans, 'footprint'), 'the-twins': example(twinsPlans, 'right') };
export const levelPlans = { 'brick-house': brickPlans, 'pencil-office': pencilPlans, 'glass-tower': glassPlans, 'old-street': streetPlans, 'old-theatre': theatrePlans, 'the-drum': drumPlans, 'the-mushroom': mushroomPlans, 'the-pyramid': pyramidPlans, 'the-t': tPlans, 'the-chair': chairPlans, 'the-arch': archPlans, 'the-robot': robotPlans, 'the-zigzag': zigzagPlans, 'the-hourglass': hourglassPlans, 'the-donut': donutPlans, 'the-stairs': stairsPlans, 'the-dino': dinoPlans, 'the-twins': twinsPlans };

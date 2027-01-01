import { getBuilding } from './building.js';
import { brickExamples, brickPlans } from './examples-brick.js';
import { drumExamples, drumPlans } from './examples-drum.js';
import { glassExamples, glassPlans } from './examples-glass.js';
import { mushroomPlans, pyramidPlans, tPlans, chairPlans, archPlans, robotPlans, zigzagPlans, hourglassPlans, donutPlans, stairsPlans, dinoPlans, twinsPlans, dominoPlans, pinPlans, thronePlans, cakePlans, wobblePlans, teePlans, examplesOf } from './examples-odd.js';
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
export const levelExamples = { 'brick-house': brickExamples, 'pencil-office': pencilExamples, 'glass-tower': glassExamples, 'old-street': streetExamples, 'old-theatre': theatreExamples, 'the-drum': drumExamples, 'the-mushroom': examplesOf(mushroomPlans), 'the-pyramid': examplesOf(pyramidPlans), 'the-t': examplesOf(tPlans), 'the-chair': examplesOf(chairPlans), 'the-arch': examplesOf(archPlans), 'the-robot': examplesOf(robotPlans), 'the-zigzag': examplesOf(zigzagPlans), 'the-hourglass': examplesOf(hourglassPlans), 'the-donut': examplesOf(donutPlans), 'the-stairs': examplesOf(stairsPlans), 'the-dino': examplesOf(dinoPlans), 'the-twins': examplesOf(twinsPlans), 'the-dominoes': examplesOf(dominoPlans), 'the-pins': examplesOf(pinPlans), 'the-throne': examplesOf(thronePlans), 'the-cake': examplesOf(cakePlans), 'the-wobble': examplesOf(wobblePlans), 'the-tee': examplesOf(teePlans) };
export const levelPlans = { 'brick-house': brickPlans, 'pencil-office': pencilPlans, 'glass-tower': glassPlans, 'old-street': streetPlans, 'old-theatre': theatrePlans, 'the-drum': drumPlans, 'the-mushroom': mushroomPlans, 'the-pyramid': pyramidPlans, 'the-t': tPlans, 'the-chair': chairPlans, 'the-arch': archPlans, 'the-robot': robotPlans, 'the-zigzag': zigzagPlans, 'the-hourglass': hourglassPlans, 'the-donut': donutPlans, 'the-stairs': stairsPlans, 'the-dino': dinoPlans, 'the-twins': twinsPlans, 'the-dominoes': dominoPlans, 'the-pins': pinPlans, 'the-throne': thronePlans, 'the-cake': cakePlans, 'the-wobble': wobblePlans, 'the-tee': teePlans };

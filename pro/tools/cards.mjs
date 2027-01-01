// The screens and cards of the time measurements (first10.mjs, ways.mjs).
import { execFileSync } from 'node:child_process';

/** the number Windows gives the small card until the next start */
const small = () => execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\DirectX', '/s'], { encoding: 'utf8' }).split(/HKEY_/).filter((t) => /Radeon\(TM\) Graphics|Intel/.test(t)).map((t) => parseInt(/AdapterLuid\s+REG_QWORD\s+(0x\w+)/.exec(t)[1], 16))[0];
// cpu: processor four times slower. retina: 1800x1008 at pixel ratio 2, processor twice slower. mac: as retina, through Vulkan: like Apple's Metal it
// makes its programs for one kind of picture. weak: the small card inside the processor (Windows only) with 1280x720
export const SETS = {
  cpu: { width: 1440, height: 810, ratio: 1, slow: 4 }, retina: { width: 1800, height: 1008, ratio: 2, slow: 2 },
  mac: { width: 1800, height: 1008, ratio: 2, slow: 2, flags: () => ['--use-angle=vulkan'] }, weak: { width: 1280, height: 720, ratio: 1, slow: 2, flags: () => [`--use-adapter-luid=0,${small()}`] },
};

// node roblox/tools/port2-check.mjs
// Runs a local test server (1 client) in Roblox Studio to verify port2:
// - good plan (fold) 5 of 5 right falls
// - Push plan completes cleanly
// - stars/results match Luau rules, trace matches Failures
// - zero errors in output
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';

const at = (f) => ({ $path: path.join(ROBLOX, f) });
const file = place('port2-check', (t) => {
  t.ServerScriptService.Test = at('studio/port2-check.server.luau');
  return t;
});

const r = await studio(file, { players: 1, minutes: 10, args: '{}' });
fs.mkdirSync(RAW, { recursive: true });
fs.writeFileSync(path.join(RAW, 'port2-check.json'), JSON.stringify(r));

const ownErrors = r.trouble.filter((l) => /DropIt|Error|ScriptContext/i.test(l) && !/CoreGui|Stack Begin|Stack End/i.test(l));
if (ownErrors.length) {
  console.log('ERRORS/WARNINGS:');
  console.log(ownErrors.slice(0, 20).join('\n'));
}

let bad = 0;
const chk = (yes, msg) => {
  if (!yes) bad++;
  console.log(yes ? 'ok  ' : 'BAD ', msg);
};

const goods = r.results.filter((x) => x.kind === 'good');
const pushes = r.results.filter((x) => x.kind === 'push');
for (const x of r.results) {
  console.log(
    `  ${x.name}: how=${x.how} first=${x.first} zone=${x.inZonePct.toFixed(1)}% fallen=${x.fallenPct.toFixed(1)}% h=${x.heightLeftPct.toFixed(1)}% lead=${x.middleLead.toFixed(2)}s neigh=${x.neighbours} explainStars=${x.explainStars} scoreStars=${x.scoreStars} pay=${x.scorePay} trace=${x.sameTrace} fall=${x.fallTime.toFixed(1)}s comp=${x.computeTime.toFixed(1)}s freeze=${(x.longestFrame * 1000).toFixed(0)}ms hiddenLeft=${x.hiddenLeft}`
  );
}

chk(!r.error, r.error ?? 'Studio ended cleanly');
chk(goods.length === 5, `good plan ran ${goods.length}/5 times`);
chk(goods.filter((x) => x.how === 'folded').length === 5, `good plan folded ${goods.filter((x) => x.how === 'folded').length}/5`);
chk(goods.every((x) => x.sameTrace), 'all good runs match Failures trace');
chk(goods.every((x) => !x.hiddenLeft), 'no HiddenRun left behind');
chk(pushes.length === 1, `push plan ran ${pushes.length}/1 times`);
chk(pushes.every((x) => x.how === 'laid' && x.pushCharges > 0), `push plan laid=${pushes[0]?.how} pushCharges=${pushes[0]?.pushCharges}`);
chk(pushes.every((x) => x.sameTrace), 'push plan matches Failures trace');
chk(pushes.every((x) => !x.hiddenLeft), 'push plan left no HiddenRun behind');
chk(ownErrors.length === 0, `errors in output: ${ownErrors.length}`);

console.log(bad === 0 ? 'PORT2 STUDIO CHECK PASS' : `PORT2 STUDIO CHECK FAIL (${bad})`);
process.exit(bad ? 1 : 0);

// node roblox/tools/party-story.mjs   every sentence of party/shared/Story.luau for the falls recorded by party-falls.mjs, to read them all
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, RAW, ROBLOX } from './studio-lib.mjs';
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', num = (c) => [...c].reduce((v, d) => v * 64 + AZ.indexOf(d), 0), lua = (o) => (Array.isArray(o) ? `{${o.map(lua).join(',')}}` : o && typeof o === 'object' ? `{${Object.entries(o).map(([k, v]) => `[${JSON.stringify(k)}]=${lua(v)}`).join(',')}}` : JSON.stringify(o));
const falls = [];
for (const h of ['harbour-house', 'brick-house']) for (const x of JSON.parse(fs.readFileSync(process.argv[2] ? path.join(process.argv[2], `party-falls-${h}.json`) : path.join(RAW, `party-falls-${h}.json`), 'utf8')).results) {
  const p = x.frames.at(-1).p, last = [];
  for (let i = 0; i * 17 < p.length; i++) { const c = p.slice(i * 17, i * 17 + 17), q = (k) => num(c.slice(9 + k * 2, 11 + k * 2)) / 2047 - 1; last.push([(num(c.slice(3, 6)) - 131072) / 100, 1 - 2 * (q(0) ** 2 + q(2) ** 2)]); }
  falls.push(`{name=${JSON.stringify(`${h} ${x.job.name} ${x.job.plan}`)},how="${x.how}",plan=${lua(x.job.own_plan)},last=${lua(last)},smashed=${lua(x.smashed.map((s) => s[0]))}}`);
}
const file = path.join(OUT, 'story.luau'), src = (f) => fs.readFileSync(path.join(ROBLOX, f), 'utf8');
fs.writeFileSync(file, `local folder = {} function folder:WaitForChild(n) return if n == "DropIt" then self else n end
local game = { GetService = function() return folder end }
local real = require
local MODULES = { ${['Building', 'Plan', 'Failures'].map((n) => `${n} = real("../shared/${n}")`).join(', ')} }
local function load(f) return f(function(n) return MODULES[n] end) end
local Plans = load(function(require) ${src('party/shared/Plans.luau')} end)
local Story = load(function(require) ${src('party/shared/Story.luau')} end)
local falls = {}
${falls.map((f) => `falls[#falls+1]=${f}`).join('\n')}
for _, f in falls do
	local b = MODULES.Building.getBuilding(f.plan.building)
	local smashed, heights = table.create(#b.bodies, 0), {}
	for _, i in f.smashed do smashed[i] = 1 end
	for i, v in f.last do heights[i] = v[1] end
	local down = Plans.down(b, heights, smashed)
	local best, stands = nil, false
	if down >= Plans.DOWN then best, stands = Story.best(f.plan, {}) end
	local ids = {}
	for _, c in f.plan.charges do table.insert(ids, c.id) end
	print(string.format("%s, %s, %.0f %%, best %s: %s   [%s]", f.name, f.how, down, best and f.plan.charges[best].id or "-", Story.sentence(b, f.plan, down, best, stands, f.last, smashed), table.concat(ids, " ")))
end`);
console.log(execFileSync(path.join(ROBLOX, '../tools/bin/luau/luau.exe'), [file], { encoding: 'utf8' }));

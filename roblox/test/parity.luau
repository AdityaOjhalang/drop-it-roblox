--!strict
-- Parity test: runs the 40 plans recorded from JavaScript (roblox/test/plans.luau)
-- plus building, wave, previewPrep, explain, rubbleBox, fitPct and money checks through Luau.
-- Tolerance for 64-bit floating-point numbers: 1e-9.

local Building = require("../shared/Building")
local Explain = require("../shared/Explain")
local Failures = require("../shared/Failures")
local Jobs = require("../shared/Jobs")
local Load = require("../shared/Load")
local Plan = require("../shared/Plan")
local Rules = require("../shared/Rules")
local Wave = require("../shared/Wave")

local data: any = require("./plans")

local EPS = 1e-9
local maxDiff = 0

local function trackDiff(a: number, b: number, ctx: string)
	local d = math.abs(a - b)
	if d > maxDiff then
		maxDiff = d
	end
	if d > EPS or a ~= a or b ~= b then
		error(string.format("Float mismatch [%s]: got %.17g, expected %.17g (diff %.3e)", ctx, a, b, d))
	end
end

local function assertEq<T>(actual: T, expected: T, ctx: string)
	if actual ~= expected then
		error(string.format("Mismatch [%s]: got %s, expected %s", ctx, tostring(actual), tostring(expected)))
	end
end

local function assertStringList(actual: { string }, expected: { string }, ctx: string)
	assertEq(#actual, #expected, ctx .. ".len")
	for i = 1, #expected do
		assertEq(actual[i], expected[i], string.format("%s[%d]", ctx, i))
	end
end

local function assertNumberList(actual: { number }, expected: { number }, ctx: string)
	assertEq(#actual, #expected, ctx .. ".len")
	for i = 1, #expected do
		trackDiff(actual[i], expected[i], string.format("%s[%d]", ctx, i))
	end
end

local building = Building.getBuilding("harbour-house")
local members = building.members
local level = Jobs.findLevel("harbour")
local jobsById: { [string]: Jobs.Job } = {}
for _, j in level.jobs do
	jobsById[j.id] = j
end

-- 1. Building expansion check
do
	local bc = data.buildingCheck
	assertEq(#building.members, bc.memberCount, "building.memberCount")
	assertEq(#building.bodies, bc.bodyCount, "building.bodyCount")
	assertEq(#building.rooms, bc.roomCount, "building.roomCount")
	local totalMass = 0
	local holdsCount = 0
	for _, b in building.bodies do
		totalMass += b.mass
		if b.holds then
			holdsCount += 1
		end
	end
	trackDiff(totalMass, bc.totalMass, "building.totalMass")
	assertEq(holdsCount, bc.holdsCount, "building.holdsCount")
	for _, sm in bc.sampleMembers do
		local m = building.members[sm.idx]
		assertEq(m.id, sm.id, "member.id " .. sm.id)
		assertEq(m.kind, sm.kind, "member.kind " .. sm.id)
		assertEq(m.name, sm.name, "member.name " .. sm.id)
		assertEq(m.storey, sm.storey, "member.storey " .. sm.id)
		trackDiff(m.strength, sm.strength, "member.strength " .. sm.id)
		assertEq(m.body, sm.body, "member.body " .. sm.id)
		assertNumberList(m.pos, sm.pos, "member.pos " .. sm.id)
	end
	for _, sb in bc.sampleBodies do
		local b = building.bodies[sb.idx]
		assertEq(b.id, sb.id, "body.id " .. sb.id)
		assertEq(b.kind, sb.kind, "body.kind " .. sb.id)
		trackDiff(b.mass, sb.mass, "body.mass " .. sb.id)
		assertEq(b.holds, sb.holds, "body.holds " .. sb.id)
		assertEq(b.mate, sb.mate, "body.mate " .. sb.id)
		assertNumberList(b.pos, sb.pos, "body.pos " .. sb.id)
		assertNumberList(b.size, sb.size, "body.size " .. sb.id)
	end
end

-- 2. 40 plans parity table
local plans: { any } = data.plans
local catCounts: { [string]: { total: number, ok: number, fails: number } } = {}
local catOrder: { string } = {}
local totalEvents = 0
local totalFailed = 0

print(string.format("%-26s %-12s %-5s %-8s %-7s %-6s %-6s %-5s %s",
	"PLAN", "CATEGORY", "OK", "PRICE", "WARN", "FAILS", "EVENTS", "STARS", "PAY"))
print(string.rep("-", 98))

for _, rec in plans do
	local label: string = rec.label
	local cat: string = rec.category
	if not catCounts[cat] then
		catCounts[cat] = { total = 0, ok = 0, fails = 0 }
		table.insert(catOrder, cat)
	end
	catCounts[cat].total += 1

	-- checkPlan
	local chk = Plan.checkPlan(rec.plan)
	local expChk = rec.expectedCheck
	assertEq(chk.ok, expChk.ok, label .. ".check.ok")
	assertStringList(chk.errors, expChk.errors, label .. ".check.errors")
	trackDiff(chk.price, expChk.price, label .. ".check.price")
	assertEq(chk.warning, expChk.warning, label .. ".check.warning")
	assertEq(chk.warningText, expChk.warningText, label .. ".check.warningText")
	assertStringList(chk.tight, expChk.tight, label .. ".check.tight")
	for i, m in members do
		trackDiff(chk.use[m.id], expChk.useArray[i], label .. ".check.use." .. m.id)
	end

	-- liveUse
	local live = Plan.liveUse(rec.plan)
	local expLive = rec.expectedLive
	assertNumberList(live.loose, expLive.loose, label .. ".live.loose")
	for i, m in members do
		trackDiff(live.moved[m.id], expLive.movedArray[i], label .. ".live.moved." .. m.id)
	end

	-- score
	local gamePlan = Jobs.fromSim(rec.plan, building.grid.storeys)
	gamePlan.floorExtra = rec.floorExtra
	local fired = Rules.simPlan(gamePlan, building).charges
	local job = jobsById[rec.jobId]
	local facts: Rules.ScoreFacts = {
		inZonePct = rec.facts.inZonePct,
		fallenPct = rec.facts.fallenPct,
		top = rec.facts.top,
		neighbours = rec.facts.neighbours,
		betPct = rec.facts.betPct,
		betPays = rec.facts.betPays,
		price = chk.price,
		surcharge = rec.facts.surcharge,
	}
	local sc = Rules.score(job, gamePlan, fired, rec.protect, facts, level.prices)
	local expSc = rec.expectedScore
	assertEq(sc.goal, expSc.goal, label .. ".score.goal")
	assertEq(sc.clean, expSc.clean, label .. ".score.clean")
	assertEq(sc.wish, expSc.wish, label .. ".score.wish")
	assertEq(sc.down, expSc.down, label .. ".score.down")
	assertEq(sc.windows, expSc.windows, label .. ".score.windows")
	trackDiff(sc.spent, expSc.spent, label .. ".score.spent")
	trackDiff(sc.betPaid, expSc.betPaid, label .. ".score.betPaid")
	assertEq(sc.stars, expSc.stars, label .. ".score.stars")
	trackDiff(sc.pay, expSc.pay, label .. ".score.pay")
	assertEq(#sc.lines, #expSc.lines, label .. ".score.lines.len")
	for i = 1, #expSc.lines do
		assertEq(sc.lines[i].label, expSc.lines[i].label, string.format("%s.score.lines[%d].label", label, i))
		trackDiff(sc.lines[i].amount, expSc.lines[i].amount, string.format("%s.score.lines[%d].amount", label, i))
	end

	-- failure order & timing
	local failCount = 0
	local eventCount = 0
	if rec.expectedFailures ~= nil then
		local expF = rec.expectedFailures
		local f = Failures.traceFailures(rec.plan)
		assertEq(f.early, expF.early, label .. ".fail.early")
		assertEq(f.released, expF.released, label .. ".fail.released")
		assertEq(f.releaseTick, expF.releaseTick, label .. ".fail.releaseTick")
		assertEq(f.ticks, expF.ticks, label .. ".fail.ticks")
		assertEq(#f.failed, #expF.failed, label .. ".fail.failed.len")
		for i = 1, #expF.failed do
			assertEq(f.failed[i].tick, expF.failed[i].tick, string.format("%s.failed[%d].tick", label, i))
			assertEq(f.failed[i].member, expF.failed[i].member, string.format("%s.failed[%d].member", label, i))
			assertEq(f.failed[i].how, expF.failed[i].how, string.format("%s.failed[%d].how", label, i))
			assertEq(f.failed[i].storey, expF.failed[i].storey, string.format("%s.failed[%d].storey", label, i))
		end
		assertEq(#f.events, #expF.events, label .. ".fail.events.len")
		for i = 1, #expF.events do
			local ae = f.events[i]
			local ee = expF.events[i]
			assertEq(ae.tick, ee.tick, string.format("%s.events[%d].tick", label, i))
			assertEq(ae.type, ee.type, string.format("%s.events[%d].type", label, i))
			assertEq(ae.member, ee.member, string.format("%s.events[%d].member", label, i))
			assertEq(ae.storey, ee.storey, string.format("%s.events[%d].storey", label, i))
			if ee.use ~= nil then
				trackDiff(ae.use :: number, ee.use, string.format("%s.events[%d].use", label, i))
			else
				assertEq(ae.use, nil, string.format("%s.events[%d].use", label, i))
			end
		end
		for i, m in members do
			trackDiff(f.use[m.id], expF.useArray[i], label .. ".fail.use." .. m.id)
		end
		failCount = #f.failed
		eventCount = #f.events
		totalFailed += failCount
		totalEvents += eventCount
	end

	catCounts[cat].ok += 1
	catCounts[cat].fails += failCount

	print(string.format("%-26s %-12s %-5s %-8d %-7s %-6d %-6d %-5d %d",
		label, cat, tostring(chk.ok), chk.price, chk.warning, failCount, eventCount, sc.stars, sc.pay))
end

-- 3. Wave / paint cases
for _, wc in data.waveCases do
	local out = Wave.paint(wc.charges, function(id: string)
		return building.members[building.index[id]].pos
	end, wc.stroke, wc.mode, wc.perMetre)
	assertEq(#out, #wc.expected, "wave." .. wc.label .. ".len")
	for i = 1, #wc.expected do
		assertEq(out[i].id, wc.expected[i].id, "wave." .. wc.label .. ".id")
		assertEq(out[i].type, wc.expected[i].type, "wave." .. wc.label .. ".type")
		trackDiff(out[i].base, wc.expected[i].base, "wave." .. wc.label .. ".base")
	end
end

-- 4. previewPrep cases
for _, pc in data.previewCases do
	local out = Plan.previewPrep(pc.plan, pc.step)
	assertEq(out.warning, pc.expected.warning, "preview." .. pc.label .. ".warning")
	assertEq(out.warningText, pc.expected.warningText, "preview." .. pc.label .. ".warningText")
	assertStringList(out.tight, pc.expected.tight, "preview." .. pc.label .. ".tight")
	for i, m in members do
		trackDiff(out.use[m.id], pc.expected.useArray[i], "preview." .. pc.label .. ".use." .. m.id)
		trackDiff(out.moved[m.id], pc.expected.movedArray[i], "preview." .. pc.label .. ".moved." .. m.id)
	end
end

-- 5. Explain cases
for _, ec in data.explainCases do
	local inp = ec.input
	local chk = Plan.checkPlan(inp.plan)
	local load = Load.createLoad(building)
	for i = 1, #members do
		load.gone[i] = inp.loadGone[i]
		load.weak[i] = inp.loadWeak[i]
	end
	load.flow()
	local res = Explain.explain({
		plan = inp.plan,
		check = chk,
		BUILDING = building,
		load = load,
		log = inp.log,
		poses = inp.poses,
		tick = inp.tick,
		stride = inp.stride,
		absent = inp.absent,
		smashed = inp.smashed,
		knocks = inp.knocks,
		mass = inp.mass,
		hits = inp.hits,
		early = inp.early,
		LEAD = inp.LEAD,
	})
	local exp = ec.expected
	assertEq(res.how, exp.how, "explain." .. ec.label .. ".how")
	assertEq(res.title, exp.title, "explain." .. ec.label .. ".title")
	assertEq(res.side, exp.side, "explain." .. ec.label .. ".side")
	trackDiff(res.inZonePct, exp.inZonePct, "explain." .. ec.label .. ".inZonePct")
	trackDiff(res.fallenPct, exp.fallenPct, "explain." .. ec.label .. ".fallenPct")
	trackDiff(res.heightLeftPct, exp.heightLeftPct, "explain." .. ec.label .. ".heightLeftPct")
	trackDiff(res.shock, exp.shock, "explain." .. ec.label .. ".shock")
	trackDiff(res.blastShock, exp.blastShock, "explain." .. ec.label .. ".blastShock")
	trackDiff(res.middleLead, exp.middleLead, "explain." .. ec.label .. ".middleLead")
	trackDiff(res.move[1], exp.move[1], "explain." .. ec.label .. ".move[1]")
	trackDiff(res.move[2], exp.move[2], "explain." .. ec.label .. ".move[2]")
	assertEq(res.early, exp.early, "explain." .. ec.label .. ".early")
	trackDiff(res.price, exp.price, "explain." .. ec.label .. ".price")
	assertEq(res.stars, exp.stars, "explain." .. ec.label .. ".stars")
	assertEq(res.advice, exp.advice, "explain." .. ec.label .. ".advice")
	assertStringList(res.standing, exp.standing, "explain." .. ec.label .. ".standing")
	assertEq(#res.causes, #exp.causes, "explain." .. ec.label .. ".causes.len")
	for i = 1, #exp.causes do
		assertEq(res.causes[i].tick, exp.causes[i].tick, string.format("explain.%s.causes[%d].tick", ec.label, i))
		assertEq(res.causes[i].text, exp.causes[i].text, string.format("explain.%s.causes[%d].text", ec.label, i))
		assertStringList(res.causes[i].members, exp.causes[i].members, string.format("explain.%s.causes[%d].members", ec.label, i))
	end
end

-- 6. rubbleBox + fitPct + money
do
	local rc = data.rubbleCases
	local pose1: { number } = table.create(#building.bodies * 7, 0)
	local pose2: { number } = table.create(#building.bodies * 7, 0)
	for i, b in building.bodies do
		local p = (i - 1) * 7 + 1
		pose2[p] = b.pos[1]
		pose2[p + 1] = b.pos[2]
		pose2[p + 2] = b.pos[3]
		pose2[p + 6] = 1
		pose1[p] = b.pos[1]
		pose1[p + 1] = b.pos[2]
		pose1[p + 2] = b.pos[3]
		pose1[p + 6] = 1
		if (i - 1) % 7 == 0 then
			pose1[p + 1] = -50
		else
			pose1[p] += 1.5
			pose1[p + 2] += 3.0
			local a = 0.25
			pose1[p + 3] = math.sin(a)
			pose1[p + 6] = math.cos(a)
		end
	end
	local b1 = Rules.rubbleBox(building, pose1)
	local b2 = Rules.rubbleBox(building, pose2)
	trackDiff(b1.x0, rc.box1.x0, "rubble.box1.x0")
	trackDiff(b1.x1, rc.box1.x1, "rubble.box1.x1")
	trackDiff(b1.z0, rc.box1.z0, "rubble.box1.z0")
	trackDiff(b1.z1, rc.box1.z1, "rubble.box1.z1")
	trackDiff(b2.x0, rc.box2.x0, "rubble.box2.x0")
	trackDiff(b2.x1, rc.box2.x1, "rubble.box2.x1")
	trackDiff(b2.z0, rc.box2.z0, "rubble.box2.z0")
	trackDiff(b2.z1, rc.box2.z1, "rubble.box2.z1")
	assertEq(Rules.fitPct(b1, b2), rc.fit, "rubble.fitPct")
	for _, mc in rc.money do
		assertEq(Rules.money(mc.input), mc.expected, "money." .. tostring(mc.input))
	end
end

print(string.rep("-", 98))
print(string.format(
	"PARITY PASS: %d/%d plans | %d failures | %d events | %d explain | %d wave | %d preview | max diff %.3e (tol %.0e)",
	#plans,
	#plans,
	totalFailed,
	totalEvents,
	#data.explainCases,
	#data.waveCases,
	#data.previewCases,
	maxDiff,
	EPS
))
return "done"

--!strict
-- Parity test: runs the 80 plans recorded from JavaScript (40 Harbour House, 20 Brick House, 20 Pencil Office)
-- plus building, activeNeighbours, windowCauses, wave, previewPrep, explain, rubbleBox, fitPct and money checks through Luau.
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

local function jobsMap(levelId: string): (Jobs.Level, { [string]: Jobs.Job })
	local lvl = Jobs.findLevel(levelId)
	local map: { [string]: Jobs.Job } = {}
	for _, j in lvl.jobs do
		map[j.id] = j
	end
	return lvl, map
end

-- 1. Building expansion checks (all three buildings)
for _, bc in data.buildingChecks do
	local b = Building.getBuilding(bc.id)
	assertEq(#b.members, bc.memberCount, bc.id .. ".memberCount")
	assertEq(#b.bodies, bc.bodyCount, bc.id .. ".bodyCount")
	assertEq(#b.rooms, bc.roomCount, bc.id .. ".roomCount")
	local totalMass = 0
	local holdsCount = 0
	for _, bd in b.bodies do
		totalMass += bd.mass
		if bd.holds then
			holdsCount += 1
		end
	end
	trackDiff(totalMass, bc.totalMass, bc.id .. ".totalMass")
	assertEq(holdsCount, bc.holdsCount, bc.id .. ".holdsCount")
	for _, sc in bc.shortCheck do
		assertEq(b.members[sc.idx].short, sc.short, bc.id .. ".member.short " .. tostring(sc.idx))
	end
	for _, sm in bc.sampleMembers do
		local m = b.members[sm.idx]
		assertEq(m.id, sm.id, bc.id .. ".member.id " .. sm.id)
		assertEq(m.kind, sm.kind, bc.id .. ".member.kind " .. sm.id)
		assertEq(m.name, sm.name, bc.id .. ".member.name " .. sm.id)
		assertEq(m.short, sm.short, bc.id .. ".member.short " .. sm.id)
		assertEq(m.storey, sm.storey, bc.id .. ".member.storey " .. sm.id)
		trackDiff(m.strength, sm.strength, bc.id .. ".member.strength " .. sm.id)
		assertEq(m.body, sm.body, bc.id .. ".member.body " .. sm.id)
		assertNumberList(m.pos, sm.pos, bc.id .. ".member.pos " .. sm.id)
	end
	for _, sb in bc.sampleBodies do
		local bd = b.bodies[sb.idx]
		assertEq(bd.id, sb.id, bc.id .. ".body.id " .. sb.id)
		assertEq(bd.kind, sb.kind, bc.id .. ".body.kind " .. sb.id)
		trackDiff(bd.mass, sb.mass, bc.id .. ".body.mass " .. sb.id)
		assertEq(bd.holds, sb.holds, bc.id .. ".body.holds " .. sb.id)
		assertEq(bd.mate, sb.mate, bc.id .. ".body.mate " .. sb.id)
		assertEq(bd.heavy, sb.heavy, bc.id .. ".body.heavy " .. sb.id)
		assertEq(#bd.parts, sb.partCount, bc.id .. ".body.partCount " .. sb.id)
		assertEq(bd.balcony ~= nil, sb.hasBalcony, bc.id .. ".body.hasBalcony " .. sb.id)
		assertNumberList(bd.pos, sb.pos, bc.id .. ".body.pos " .. sb.id)
		assertNumberList(bd.size, sb.size, bc.id .. ".body.size " .. sb.id)
	end
end

-- 1b. activeNeighbours & windowCauses
for _, anc in data.activeNeighboursCases do
	local b = Building.getBuilding(anc.buildingId)
	local act = Rules.activeNeighbours(b, anc.goal)
	local ids: { string } = {}
	for _, n in act do
		table.insert(ids, n.id)
	end
	assertStringList(ids, anc.expected, "activeNeighbours." .. anc.buildingId .. "." .. anc.goal)
end
for _, wcc in data.windowCausesCases do
	local wc = Rules.windowCauses(wcc.fired, wcc.protect)
	assertEq(wc.bits, wcc.expected.bits, "windowCauses." .. wcc.label .. ".bits")
	assertEq(wc.bang, wcc.expected.bang, "windowCauses." .. wcc.label .. ".bang")
	assertEq(wc.total, wcc.expected.total, "windowCauses." .. wcc.label .. ".total")
	assertEq(wc.maxTogether, wcc.expected.maxTogether, "windowCauses." .. wcc.label .. ".maxTogether")
end

-- 2. 80 plans parity table (40 Harbour House, 20 Brick House, 20 Pencil Office)
local plans: { any } = data.plans
local catCounts: { [string]: { total: number, ok: number, fails: number } } = {}
local catOrder: { string } = {}
local byBuilding: { [string]: number } = {}
local totalEvents = 0
local totalFailed = 0

print(string.format("%-28s %-12s %-5s %-8s %-7s %-6s %-6s %-5s %s",
	"PLAN", "CATEGORY", "OK", "PRICE", "WARN", "FAILS", "EVENTS", "STARS", "PAY"))
print(string.rep("-", 100))

for _, rec in plans do
	local label: string = rec.label
	local cat: string = rec.category
	local b = Building.getBuilding(rec.buildingId)
	local bMembers = b.members
	local lvl, jobsById = jobsMap(rec.levelId)
	byBuilding[rec.buildingId] = (byBuilding[rec.buildingId] or 0) + 1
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
	for i, m in bMembers do
		trackDiff(chk.use[m.id], expChk.useArray[i], label .. ".check.use." .. m.id)
	end

	-- liveUse
	local live = Plan.liveUse(rec.plan)
	local expLive = rec.expectedLive
	assertNumberList(live.loose, expLive.loose, label .. ".live.loose")
	for i, m in bMembers do
		trackDiff(live.moved[m.id], expLive.movedArray[i], label .. ".live.moved." .. m.id)
	end

	-- score
	local gamePlan = Jobs.fromSim(rec.plan, b.grid.storeys)
	gamePlan.floorExtra = rec.floorExtra
	local fired = Rules.simPlan(gamePlan, b).charges
	local job = jobsById[rec.jobId]
	local facts: Rules.ScoreFacts = {
		inZonePct = rec.facts.inZonePct,
		fallenPct = rec.facts.fallenPct,
		top = rec.facts.top,
		heightLeftPct = rec.facts.heightLeftPct,
		early = rec.facts.early,
		neighbours = rec.facts.neighbours,
		betPct = rec.facts.betPct,
		betPays = rec.facts.betPays,
		price = chk.price,
		surcharge = rec.facts.surcharge,
	}
	local sc = Rules.score(job, gamePlan, fired, rec.protect, facts, lvl.prices)
	local expSc = rec.expectedScore
	assertEq(sc.goal, expSc.goal, label .. ".score.goal")
	assertEq(sc.clean, expSc.clean, label .. ".score.clean")
	assertEq(sc.wish, expSc.wish, label .. ".score.wish")
	assertEq(sc.wishRaw, expSc.wishRaw, label .. ".score.wishRaw")
	assertEq(sc.down, expSc.down, label .. ".score.down")
	assertEq(sc.pileOk, expSc.pileOk, label .. ".score.pileOk")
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
		for i, m in bMembers do
			trackDiff(f.use[m.id], expF.useArray[i], label .. ".fail.use." .. m.id)
		end
		failCount = #f.failed
		eventCount = #f.events
		totalFailed += failCount
		totalEvents += eventCount
	end

	catCounts[cat].ok += 1
	catCounts[cat].fails += failCount

	print(string.format("%-28s %-12s %-5s %-8d %-7s %-6d %-6d %-5d %d",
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
	local eb = Building.getBuilding(ec.buildingId)
	local eMembers = eb.members
	local chk = Plan.checkPlan(inp.plan)
	local load = Load.createLoad(eb)
	for i = 1, #eMembers do
		load.gone[i] = inp.loadGone[i]
		load.weak[i] = inp.loadWeak[i]
	end
	load.flow()
	local res = Explain.explain({
		plan = inp.plan,
		check = chk,
		BUILDING = eb,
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
		joints = inp.joints,
	})
	local exp = ec.expected
	assertEq(res.how, exp.how, "explain." .. ec.label .. ".how")
	assertEq(res.title, exp.title, "explain." .. ec.label .. ".title")
	assertEq(res.side, exp.side, "explain." .. ec.label .. ".side")
	assertEq(res.first, exp.first, "explain." .. ec.label .. ".first")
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
	assertEq(res.base, exp.base, "explain." .. ec.label .. ".base")
	assertEq(res.stars, exp.stars, "explain." .. ec.label .. ".stars")
	assertEq(res.advice, exp.advice, "explain." .. ec.label .. ".advice")
	assertStringList(res.standing, exp.standing, "explain." .. ec.label .. ".standing")
	assertEq(#res.neighbours, #exp.neighbours, "explain." .. ec.label .. ".neighbours.len")
	for i = 1, #exp.neighbours do
		local an = res.neighbours[i]
		local en = exp.neighbours[i]
		assertEq(an.id, en.id, string.format("explain.%s.neighbours[%d].id", ec.label, i))
		trackDiff(an.hit, en.hit, string.format("explain.%s.neighbours[%d].hit", ec.label, i))
		if en.first == nil then
			assertEq(an.first, nil, string.format("explain.%s.neighbours[%d].first", ec.label, i))
		else
			local af = an.first :: Explain.NeighbourFirst
			assertEq(af.body, en.first.body, string.format("explain.%s.neighbours[%d].first.body", ec.label, i))
			assertEq(af.member, en.first.member, string.format("explain.%s.neighbours[%d].first.member", ec.label, i))
			assertEq(af.tick, en.first.tick, string.format("explain.%s.neighbours[%d].first.tick", ec.label, i))
			assertEq(af.text, en.first.text, string.format("explain.%s.neighbours[%d].first.text", ec.label, i))
		end
	end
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

print(string.rep("-", 100))
print(string.format(
	"PARITY PASS: %d/%d plans (harbour=%d brick=%d pencil=%d) | %d failures | %d events | %d explain | %d wave | %d preview | max diff %.3e (tol %.0e)",
	#plans,
	#plans,
	byBuilding["harbour-house"] or 0,
	byBuilding["brick-house"] or 0,
	byBuilding["pencil-office"] or 0,
	totalFailed,
	totalEvents,
	#data.explainCases,
	#data.waveCases,
	#data.previewCases,
	maxDiff,
	EPS
))
return "done"

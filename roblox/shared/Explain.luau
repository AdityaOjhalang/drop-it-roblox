--!strict
-- Turns the facts of a run into a result and a chain of causes in game words. It only says what the log shows.
-- Ported from pro/src/sim/explain.js (commit 15f5a85).
-- Note: Luau arrays are 1-based; member/body/first indices in inputs are 1-based, while tick, storey and node ids are 0-based.

local Building = require("./Building")
local Load = require("./Load")
local Plan = require("./Plan")

local G = Load.G
local SHOCK_FULL = 5 -- times its own weight on the ground, over a quarter second, counts as shock 100

local TURN: { [string]: string } = {
	["x+"] = "to the right",
	["x-"] = "to the left",
	["z+"] = "to the front",
	["z-"] = "to the back",
}

export type JointRef = {
	a: number,
	b: number,
	node: number,
}

export type JointState = {
	a: number,
	b: number,
	alive: boolean,
}

export type LogEntry = {
	type: string,
	tick: number,
	member: number?,
	storey: number?,
	use: number?,
	share: number?,
	joint: JointRef?,
}

export type HitEntry = {
	id: string,
	name: string,
	hit: number,
	tick: number,
	first: number,
	text: string?,
}

export type ExplainInput = {
	plan: Plan.SimPlan,
	check: Plan.CheckResult,
	BUILDING: Building.Building,
	load: Load.Load,
	log: { LogEntry },
	poses: { number },
	tick: number,
	stride: number,
	absent: { number },
	smashed: { number },
	knocks: { number },
	mass: number,
	hits: { HitEntry },
	early: boolean,
	LEAD: number,
	joints: { JointState }?,
}

export type NeighbourFirst = {
	body: number,
	member: string?,
	tick: number,
	text: string,
}

export type NeighbourOut = {
	id: string,
	name: string,
	hit: number,
	first: NeighbourFirst?,
}

export type Cause = {
	tick: number,
	text: string,
	members: { string },
}

export type ExplainResult = {
	how: string,
	title: string,
	side: string?,
	inZonePct: number,
	fallenPct: number,
	heightLeftPct: number,
	first: string?,
	neighbours: { NeighbourOut },
	shock: number,
	standing: { string },
	early: boolean,
	price: number,
	stars: number,
	advice: string,
	causes: { Cause },
	base: number,
	move: { number },
	middleLead: number,
	blastShock: number,
}

type TowerInfo = {
	over: boolean,
	side: string?,
	upper: number,
	cut: { number },
	sections: number,
	reach: number,
	k: number,
	sign: number,
}

local function jsRound(x: number): number
	return math.floor(x + 0.5)
end

local function fmtFixed(x: number, digits: number): string
	local scale = if digits == 0 then 1 else 10 ^ digits
	local sign = if x < 0 then "-" else ""
	local v = math.floor(math.abs(x) * scale + 0.5) / scale
	if digits == 0 then
		return string.format("%s%.0f", sign, v)
	end
	return string.format("%s%." .. tostring(digits) .. "f", sign, v)
end

local function dedupeStrings(items: { string }): { string }
	local seen: { [string]: boolean } = {}
	local out: { string } = {}
	for _, s in items do
		if not seen[s] then
			seen[s] = true
			table.insert(out, s)
		end
	end
	return out
end

local function containsString(items: { string }, target: string): boolean
	for _, s in items do
		if s == target then
			return true
		end
	end
	return false
end

local function countDistinctNumbers(items: { number }): number
	local seen: { [number]: boolean } = {}
	local n = 0
	for _, v in items do
		if not seen[v] then
			seen[v] = true
			n += 1
		end
	end
	return n
end

local function bears(m: Building.Member): boolean
	return m.kind == "column" or m.kind == "core" or m.kind == "wall"
end

local function slice<T>(arr: { T }, firstIdx: number, lastIdx: number): { T }
	local out: { T } = {}
	local lo = math.max(1, firstIdx)
	local hi = math.min(#arr, lastIdx)
	for i = lo, hi do
		table.insert(out, arr[i])
	end
	return out
end

local function explain(args: ExplainInput): ExplainResult
	local plan = args.plan
	local check = args.check
	local BUILDING = args.BUILDING
	local load = args.load
	local log = args.log
	local poses = args.poses
	local tick = args.tick
	local stride = args.stride
	local absent = args.absent
	local smashed = args.smashed
	local knocks = args.knocks
	local mass = args.mass
	local hits = args.hits
	local early = args.early
	local LEAD = args.LEAD
	local joints: { JointState } = args.joints or {}

	local SIDE: { [string]: string } = {}
	for k, v in TURN do
		SIDE[k] = v
	end
	if BUILDING.sides then
		for k, v in BUILDING.sides do
			SIDE[k] = v
		end
	end

	local bodies = BUILDING.bodies
	local members = BUILDING.members
	local grid = BUILDING.grid
	local S = grid.storeys
	local NZ = #grid.z
	local NODES = #grid.x * NZ
	local halfX = grid.x[#grid.x]
	local halfZ = grid.z[#grid.z]
	local half = { halfX, halfZ }
	local long = if halfX >= halfZ then 0 else 1 -- 0 = x, 1 = z
	local high = grid.levels[S + 1]
	local goal = plan.goal or BUILDING.goalOrder[1]
	local zone = BUILDING.zones[goal]
	local G0 = BUILDING.goals[goal]

	local function at(i: number, t: number?): number
		local tt = if t ~= nil then t else tick
		return tt * stride + (i - 1) * 7 + 1
	end

	local function fired(t: number): number
		return math.max(t, LEAD)
	end

	local function sec(t: number): string
		return fmtFixed((fired(t) - LEAD) / 60, 1)
	end

	local function what(l: LogEntry): Building.Member
		return members[l.member :: number]
	end

	-- --- measure ------------------------------------------------------------------------------
	local all = 0
	local fallen = 0
	local inside = 0
	local dx = 0
	local dz = 0
	local top = 0
	local still: { number } = table.create(#bodies, 0)

	for i, b in bodies do
		if absent[i] == 0 then
			local p = at(i)
			local up = 1 - 2 * (poses[p + 3] * poses[p + 3] + poses[p + 5] * poses[p + 5])
			all += b.mass
			dx += b.mass * (poses[p] - b.pos[1])
			dz += b.mass * (poses[p + 2] - b.pos[3])
			if smashed[i] == 0 then
				top = math.max(top, poses[p + 1] + b.size[2] / 2 * math.max(0, up))
			end
			if smashed[i] == 0 and b.pos[2] - poses[p + 1] < 1 and up > 0.94 then
				still[i] = 1
			else
				fallen += b.mass
				local points: { { number } } = if b.kind == "slab"
					then { { -1, -1 }, { 1, -1 }, { -1, 1 }, { 1, 1 } }
					else { { 0, 0 } }
				for _, pt in points do
					local x = pt[1] * b.size[1] / 4
					local z = pt[2] * b.size[3] / 4
					local qx = poses[p + 3]
					local qy = poses[p + 4]
					local qz = poses[p + 5]
					local qw = poses[p + 6]
					local tx = 2 * qy * z
					local ty = 2 * (qz * x - qx * z)
					local tz = -2 * qy * x
					local wx = poses[p] + x + qw * tx + qy * tz - qz * ty
					local wz = poses[p + 2] + z + qw * tz + qx * ty - qy * tx
					if wx > zone.x0 and wx < zone.x1 and wz > zone.z0 and wz < zone.z1 then
						inside += b.mass / #points
					end
				end
			end
		end
	end

	dx /= all
	dz /= all
	local fallenPct = fallen / all * 100
	local inZonePct = inside / all * 100

	-- hardest knock: force on the ground over a quarter second, in weights of the building
	local peak = 0
	local sum = 0
	local peakTick = 0
	for t = 0, #knocks - 1 do
		sum += knocks[t + 1] - (if t >= 15 then knocks[t - 15 + 1] else 0)
		if sum > peak then
			peak = sum
			peakTick = t
		end
	end

	-- charges that fire together shake the ground as well
	local booms: { LogEntry } = {}
	for _, l in log do
		if l.type == "boom" then
			table.insert(booms, l)
		end
	end
	local most = 0
	local mostTick = 0
	for _, b in booms do
		local n = 0
		for _, o in booms do
			if o.tick >= b.tick and o.tick < b.tick + 6 then
				n += 1
			end
		end
		if n > most then
			most = n
			mostTick = b.tick
		end
	end
	local blastShock = math.max(0, most - 6) * 2
	local shockFull = BUILDING.shockFull or SHOCK_FULL
	local shock = math.min(100, peak / 0.25 / (mass * G) / shockFull * 100 + blastShock)

	-- did the middle go before the outside?
	local function when(list: { number }): number
		local s = 0
		for _, i in list do
			local t = 0
			while t < tick and bodies[i].pos[2] - poses[at(i, t) + 1] < 1 do
				t += 1
			end
			s += t
		end
		return s / #list
	end

	local roof: { number } = {}
	local roofOuter: { number } = {}
	local roofInner: { number } = {}
	local bayLong = if long == 1 then grid.z[2] - grid.z[1] else grid.x[2] - grid.x[1]
	local outerCut = half[long + 1] - 0.75 * bayLong
	for i, b in bodies do
		if b.kind == "slab" and b.storey == S - 1 then
			table.insert(roof, i)
			if math.abs(b.pos[long * 2 + 1]) > outerCut then
				table.insert(roofOuter, i)
			else
				table.insert(roofInner, i)
			end
		end
	end
	local lead = (when(roofOuter) - when(roofInner)) / 60

	local standing: { string } = {}
	for i, m in members do
		if load.gone[i] == 0 and still[m.body] == 1 then
			table.insert(standing, m.id)
		end
	end
	local coreStands: { Building.Member } = {}
	for _, m in members do
		if m.kind == "core" and containsString(standing, m.id) then
			table.insert(coreStands, m)
		end
	end

	local away: string
	if math.abs(dx) > math.abs(dz) then
		away = if dx > 0 then "x+" else "x-"
	else
		away = if dz > 0 then "z+" else "z-"
	end
	local far = math.sqrt(dx * dx + dz * dz)
	local burst: LogEntry? = nil
	for _, l in log do
		if l.type == "burst" then
			burst = l
			break
		end
	end

	local slender = high > 6 * math.max(halfX, halfZ)
	local function lying(): TowerInfo
		local cutSet: { [number]: boolean } = {}
		local cut: { number } = {}
		for _, l in log do
			if l.type == "blast" then
				local st = members[l.member :: number].storey
				if not cutSet[st] then
					cutSet[st] = true
					table.insert(cut, st)
				end
			end
		end
		table.sort(cut)
		local upper = if #cut > 0 then cut[#cut] else 0

		local function tilt(list: { number }, t: number): { x: number, y: number, z: number, h: number }
			local x, z, y, h = 0, 0, 0, 0
			for _, i in list do
				local k = at(i, t)
				local qx = poses[k + 3]
				local qy = poses[k + 4]
				local qz = poses[k + 5]
				local qw = poses[k + 6]
				x += 2 * (qx * qy - qw * qz)
				z += 2 * (qy * qz + qw * qx)
				y += 1 - 2 * (qx * qx + qz * qz)
				h += poses[k + 1]
			end
			local n = #list
			return { x = x / n, y = y / n, z = z / n, h = h / n }
		end

		local function plates(s: number): { number }
			local out: { number } = {}
			for i, b in bodies do
				if b.kind == "slab" and b.storey == s then
					table.insert(out, i)
				end
			end
			return out
		end

		local roofPlates = plates(S - 1)
		local lowPlates = plates(math.max(0, upper - 1))
		local over = false
		local tSide: string? = nil
		local bend = 0
		local t = 0
		while t < tick do
			local a = tilt(roofPlates, t)
			local b = tilt(lowPlates, t)
			if a.h < 0.35 * high then
				break
			end
			if not over and a.y < 0.9 then
				over = true
				if math.abs(a.x) > math.abs(a.z) then
					tSide = if a.x > 0 then "x+" else "x-"
				else
					tSide = if a.z > 0 then "z+" else "z-"
				end
			end
			local dot = a.x * b.x + a.y * b.y + a.z * b.z
			local lenA = a.x * a.x + a.y * a.y + a.z * a.z
			local lenB = b.x * b.x + b.y * b.y + b.z * b.z
			bend = math.max(bend, 1 - dot / math.sqrt(lenA * lenB))
			t += 6
		end
		if not over and far > 0.08 * high then
			over = true
			tSide = away
		end
		local k = if tSide == nil or string.sub(tSide :: string, 1, 1) == "x" then 0 else 2
		local sign = if tSide ~= nil and string.sub(tSide :: string, 2, 2) == "-" then -1 else 1

		type Spot = { v: number, m: number, order: number }
		local spots: { Spot } = {}
		for i, b in bodies do
			local v = sign * poses[at(i) + k] + b.size[2] / 2
			local m = if absent[i] ~= 0 then 0 else b.mass
			table.insert(spots, { v = v, m = m, order = i })
		end
		table.sort(spots, function(a: Spot, b: Spot): boolean
			if a.v ~= b.v then
				return a.v > b.v
			end
			return a.order < b.order
		end)
		local rest = all * 0.03
		local reach = 0
		for _, sp in spots do
			rest -= sp.m
			if rest < 0 then
				reach = sp.v
				break
			end
		end
		local sections = if upper > 0 and #cut > 1 and cut[1] < upper - 1 and bend > 0.06 then 2 else 1
		return {
			over = over,
			side = tSide,
			upper = upper,
			cut = cut,
			sections = sections,
			reach = reach - half[k // 2 + 1],
			k = k,
			sign = sign,
		}
	end

	local tower: TowerInfo? = if slender then lying() else nil
	local stump = tower ~= nil and tower.over and fallenPct >= 10 and fallenPct < 80

	-- lying down means that the weight left the old outline on that side
	local awayAxis = if string.sub(away, 1, 1) == "x" then 0 else 2
	local awaySign = if string.sub(away, 2, 2) == "+" then 1 else -1
	local outsideMass = 0
	for i, b in bodies do
		if absent[i] == 0 and awaySign * poses[at(i) + awayAxis] > half[awayAxis // 2 + 1] then
			outsideMass += b.mass
		end
	end
	local outside = outsideMass / all
	local lies = far > 0.17 * high and outside >= 0.2

	-- how many whole floors still stand, from the ground up
	local base = 0
	local function holds(s: number): boolean
		local totalS = 0
		local standingS = 0
		for _, m in members do
			if m.storey == s and bears(m) then
				totalS += 1
				if containsString(standing, m.id) then
					standingS += 1
				end
			end
		end
		return standingS >= 0.8 * totalS
	end
	while base < S and holds(base) do
		base += 1
	end

	local release: { LogEntry } = {}
	local outLog: { LogEntry } = {}
	for _, l in log do
		if l.type == "release" then
			table.insert(release, l)
		end
		if l.type == "blast" or l.type == "fail" or l.type == "crushed" or l.type == "toppled" then
			local m = what(l)
			if m.kind ~= "partition" and m.kind ~= "stair" then
				table.insert(outLog, l)
			end
		end
	end

	local supports = 0
	for _, m in members do
		if m.storey == 0 and bears(m) then
			supports += 1
		end
	end

	local function side4(pts: { Building.Vec3 }): string
		local x = 0
		local z = 0
		for _, p in pts do
			x += p[1]
			z += p[3]
		end
		x /= #pts
		z /= #pts
		if math.abs(x) < halfX * 0.27 and math.abs(z) < halfZ * 0.32 then
			return "middle"
		end
		if math.abs(x) / halfX > math.abs(z) / halfZ then
			return if x < 0 then "x-" else "x+"
		end
		return if z > 0 then "z+" else "z-"
	end

	local function memberIds(ms: { Building.Member }): { string }
		local ids: { string } = {}
		for _, m in ms do
			table.insert(ids, m.id)
		end
		return ids
	end

	local function memberPositions(ms: { Building.Member }): { Building.Vec3 }
		local pts: { Building.Vec3 } = {}
		for _, m in ms do
			table.insert(pts, m.pos)
		end
		return pts
	end

	local floorOut: { LogEntry } = {}
	local before: { LogEntry } = {}
	if #release > 0 then
		local rs = release[1].storey :: number
		for _, l in outLog do
			if what(l).storey == rs then
				table.insert(floorOut, l)
			end
		end
		for _, l in floorOut do
			if l.tick <= release[1].tick then
				table.insert(before, l)
			end
		end
	end
	local quick: { LogEntry } = {}
	if #floorOut > 0 then
		local limit = fired(floorOut[1].tick) + 15
		for _, l in floorOut do
			if l.tick <= limit then
				table.insert(quick, l)
			end
		end
	end
	local group = if not early and #before > 0 and #before <= 0.65 * supports then before else quick
	local first: string? = nil
	if #group > 0 then
		if #group > 0.65 * supports then
			first = "all"
		else
			local gMembers: { Building.Member } = {}
			for _, l in group do
				table.insert(gMembers, what(l))
			end
			first = side4(memberPositions(gMembers))
		end
	end
	local inwards = lead > 0.12
		or (first == "middle" and #floorOut > 0 and floorOut[#floorOut].tick - floorOut[1].tick >= 30)

	local props: { Building.Member } = {}
	if #release > 0 then
		local rs = release[1].storey :: number
		for _, m in members do
			if m.storey == rs and bears(m) and containsString(standing, m.id) then
				table.insert(props, m)
			end
		end
	end

	local coreStandsUpperOrBase = false
	for _, m in coreStands do
		if m.storey > 0 and m.storey >= base then
			coreStandsUpperOrBase = true
			break
		end
	end

	local block = fallenPct >= 80 and top > 0.8 * high and not lies
	local how: string
	if stump then
		how = "partly"
	elseif tower ~= nil and tower.over and fallenPct >= 80 and top <= 0.8 * high then
		how = "laid"
	elseif tower ~= nil and #booms > 0 and booms[#booms].tick - booms[1].tick > 15 and fallenPct >= 80 and far <= 0.17 * high and burst == nil then
		how = "folded"
	elseif fallenPct < 10 then
		how = "stands"
	elseif fallenPct < 80 and coreStandsUpperOrBase then
		how = "turned"
	elseif base > 0 or fallenPct < 80 or (block and #props > 0) then
		how = "partly"
	elseif block then
		how = "tall"
	elseif lies then
		how = "laid"
	elseif inwards and burst == nil then
		how = "folded"
	else
		how = "dropped"
	end

	local side: string? = if tower ~= nil and tower.side ~= nil then tower.side elseif far > 1 then away else nil

	-- --- words --------------------------------------------------------------------------------
	local causesWithOrder: { { tick: number, text: string, members: { string }, order: number } } = {}
	local function say(t: number, text: string, ids: { string }?)
		table.insert(causesWithOrder, {
			tick = t,
			text = text,
			members = dedupeStrings(ids or {}),
			order = #causesWithOrder + 1,
		})
	end

	local function crossing(m: Building.Member): string
		return m.short
	end

	local function listText(ms: { Building.Member }): string
		local raw: { string } = {}
		for _, m in ms do
			table.insert(raw, crossing(m))
		end
		local n = dedupeStrings(raw)
		if #n > 4 then
			return string.format("%s and %d more", table.concat(n, ", ", 1, 3), #n - 3)
		elseif #n > 1 then
			return string.format("%s and %s", table.concat(n, ", ", 1, #n - 1), n[#n])
		end
		return n[1]
	end

	local PLACE_WORDS: { [string]: string } = {
		middle = "in the middle",
		["x-"] = "on the left",
		["x+"] = "on the right",
		["z+"] = "at the front",
		["z-"] = "at the back",
	}
	local function place(pts: { Building.Vec3 }): string
		return PLACE_WORDS[side4(pts)]
	end

	local function floorsBelow(n: number): string
		if n == 1 then
			return "The " .. grid.names[1]
		elseif n == 2 then
			return string.format("The %s and the %s", grid.names[1], grid.names[2])
		end
		return string.format("The lowest %d floors", n)
	end

	local hasColumn = false
	for _, m in members do
		if m.kind == "column" then
			hasColumn = true
			break
		end
	end
	local noun = if hasColumn then "columns" else "walls"

	local idle: { LogEntry } = {}
	local idleMembers: { Building.Member } = {}
	local idleMemberIdx: { number } = {}
	for _, l in log do
		if l.type == "boom" and what(l).kind == "partition" then
			table.insert(idle, l)
			table.insert(idleMembers, what(l))
			table.insert(idleMemberIdx, l.member :: number)
		end
	end
	local idleDistinct = countDistinctNumbers(idleMemberIdx)
	local idleText = if #idle > 0
		then string.format("%s only divide%s rooms", listText(idleMembers), if idleDistinct > 1 then "" else "s")
		else ""

	if early then
		local atTick = if #release > 0 then release[1].tick else 0
		local over: { LogEntry } = {}
		for _, l in log do
			if l.type == "over" and l.tick <= atTick then
				table.insert(over, l)
			end
		end
		local extra = ""
		if #over > 0 then
			local u = over[1].use or 0
			local amountText = if u > 2 then "far more than it can" else string.format("%d %%", jsRound(u * 100))
			extra = string.format("%s had to carry %s.", what(over[1]).name, amountText)
		end
		local ids: { string } = {}
		for _, l in over do
			table.insert(ids, what(l).id)
		end
		local verb = if #release > 0 then "The building moved" else "Supports broke"
		say(atTick, string.format("The preparation took too much away. %s %s before you fired.", extra, verb), ids)
	end

	for _, l in log do
		if l.type == "held" and l.member ~= nil and load.gone[l.member] == 0 then
			local wm = what(l)
			say(
				l.tick,
				string.format("One charge was not enough for the %s on the %s. Weaken it first, or use two.", string.lower(crossing(wm)), grid.names[wm.storey + 1]),
				{ wm.id }
			)
		end
	end

	if base > 0 and #release > 0 then
		local chargedBelow = false
		for _, l in log do
			if l.type == "boom" and what(l).storey < base then
				chargedBelow = true
				break
			end
		end
		local baseIds: { string } = {}
		for _, m in members do
			if m.storey < base and bears(m) then
				table.insert(baseIds, m.id)
			end
		end
		say(
			tick,
			string.format(
				"%s still %s%s.",
				floorsBelow(base),
				if base > 1 then "stand" else "stands",
				if chargedBelow then "" else ": nothing was charged there"
			),
			baseIds
		)
	end

	if #idle > 0 then
		say(
			idle[1].tick,
			string.format(
				"%s. No weight stood on %s, so %s changed nothing.",
				idleText,
				if idleDistinct > 1 then "them" else "it",
				if #idle > 1 then "these charges" else "this charge"
			),
			memberIds(idleMembers)
		)
	end

	if #release == 0 then
		local blown: { Building.Member } = {}
		for _, l in log do
			if l.type == "blast" then
				table.insert(blown, what(l))
			end
		end
		if #blown > 0 then
			local busy: { { m: Building.Member, u: number, idx: number } } = {}
			local allCandidates: { { m: Building.Member, u: number, idx: number } } = {}
			for i, m in members do
				if m.kind ~= "stair" and m.kind ~= "partition" then
					local entry: { m: Building.Member, u: number, idx: number } = { m = m, u = load.use[i], idx = i }
					table.insert(allCandidates, entry)
					if load.use[i] > 0.6 then
						table.insert(busy, entry)
					end
				end
			end
			local function sortDesc(a: { m: Building.Member, u: number, idx: number }, b: { m: Building.Member, u: number, idx: number }): boolean
				if a.u ~= b.u then
					return a.u > b.u
				end
				return a.idx < b.idx
			end
			table.sort(busy, sortDesc)
			table.sort(allCandidates, sortDesc)
			local best = allCandidates[1]
			local ids1: { string } = memberIds(blown)
			local pickSource = if #busy > 0 then busy else { best }
			for _, entry in slice(pickSource, 1, 5) do
				table.insert(ids1, entry.m.id)
			end
			say(
				tick,
				string.format("%s went, but the neighbours took the load. %s works hardest now: %d %%. Nothing went over 100 %%.", listText(blown), best.m.name, jsRound(best.u * 100)),
				ids1
			)
			local ids2: { string } = {}
			for _, entry in slice(busy, 1, 5) do
				table.insert(ids2, entry.m.id)
			end
			say(tick, "Take more supports next to each other, so that the load has nowhere to go.", ids2)
		elseif #(plan.charges or {}) == 0 then
			say(
				tick,
				if early
					then "The supports beside them took over the load, so the rest still stands. But nobody may go in there again."
					else "Nothing was fired, so it stands."
			)
		end
	else
		-- 1. what started it
		local r = release[1]
		local s = r.storey :: number
		-- the first charges may lie on another floor than the one that gave way: then they started it
		local blasts: { LogEntry } = {}
		local blastBefore = false
		for _, l in before do
			blastBefore = blastBefore or l.type == "blast"
		end
		if not blastBefore then
			for _, l in log do
				if l.type == "blast" and l.tick <= r.tick then
					table.insert(blasts, l)
				end
			end
		end
		local s1 = if #blasts > 0 then what(blasts[1]).storey else s
		local starters: { LogEntry } = group
		if #blasts > 0 then
			starters = {}
			for _, l in blasts do
				if what(l).storey == s1 then
					table.insert(starters, l)
				end
			end
		end
		local started: { [number]: boolean } = {}
		for _, l in starters do
			started[l.member :: number] = true
		end
		local over: { { l: LogEntry, order: number } } = {}
		for idx, l in log do
			if l.type == "over" and what(l).kind ~= "partition" and l.tick <= r.tick + 2 and what(l).storey == s1 and not started[l.member :: number] then
				table.insert(over, { l = l, order = idx })
			end
		end
		table.sort(over, function(a: { l: LogEntry, order: number }, b: { l: LogEntry, order: number }): boolean
			local au = a.l.use or 0
			local bu = b.l.use or 0
			if au ~= bu then
				return au > bu
			end
			return a.order < b.order
		end)

		if not early and #before > 0 then
			local firstMs: { Building.Member } = {}
			local startMs: { Building.Member } = {}
			local laterMs: { Building.Member } = {}
			local t0 = fired(starters[1].tick)
			local tLast = t0
			for _, l in starters do
				table.insert(firstMs, what(l))
				if fired(l.tick) <= t0 + 3 then -- a twentieth of a second counts as together
					table.insert(startMs, what(l))
				else
					table.insert(laterMs, what(l))
					tLast = fired(l.tick)
				end
			end
			local wo = if #firstMs > 0.65 * supports then "almost all supports" else place(memberPositions(firstMs))
			local tail: string
			local ids: { string } = memberIds(firstMs)
			if #over > 0 then
				local top3Entries = slice(over, 1, 3)
				local top3: { Building.Member } = {}
				local shortSeen: { [string]: boolean } = {}
				local shortCount = 0
				for _, entry in top3Entries do
					local wm = what(entry.l)
					table.insert(top3, wm)
					if not shortSeen[wm.short] then
						shortSeen[wm.short] = true
						shortCount += 1
					end
				end
				local u0 = over[1].l.use or 0
				local reason = if u0 > 2
					then string.format("far more than %s can carry", if shortCount > 1 then "they" else "it")
					else string.format("up to %d %%. That was too much", jsRound(u0 * 100))
				tail = string.format(" Their load went to %s: %s, so the building began to move.", listText(top3), reason)
				for _, entry in slice(over, 1, 5) do
					table.insert(ids, what(entry.l).id)
				end
			else
				tail = " Nothing was left near them to take the load, so the floors above came down."
			end
			local after = ""
			if #laterMs > 0 then
				wo = place(memberPositions(startMs))
				after = string.format(", then %s within %s s", listText(laterMs), fmtFixed(math.max(0.1, (tLast - t0) / 60), 1))
			end
			say(starters[1].tick, string.format("%s went first, %s, on the %s%s.%s", listText(startMs), wo, grid.names[s1 + 1], after, tail), ids)
		end

		-- 2. where it bent
		local hinge: { LogEntry } = {}
		for _, l in log do
			if l.type == "hinge" and l.joint ~= nil and l.joint.node >= 0 then
				table.insert(hinge, l)
				if #hinge >= 6 then
					break
				end
			end
		end
		if #hinge > 0 then
			local n = (hinge[1].joint :: JointRef).node % NODES
			local ix = (n - n % NZ) / NZ
			local iz = n % NZ
			local ids: { string } = {}
			for _, m in members do
				if m.storey == s then
					for _, mn in m.nodes do
						if mn == n then
							table.insert(ids, m.id)
							break
						end
					end
				end
			end
			say(
				hinge[1].tick,
				string.format("The floors bent near %s%s, where the sinking part hung on the part that still stood. It pulled that part along.", grid.letters[ix + 1], grid.numbers[iz + 1]),
				ids
			)
		end

		-- 3. which side lost its support last: that is what turns a building
		local left: { Building.Member } = {}
		for _, m in members do
			if m.storey == s and containsString(standing, m.id) and bears(m) then
				table.insert(left, m)
			end
		end
		if #left > 0 and how ~= "stands" then
			local cores: { Building.Member } = {}
			for _, m in left do
				if m.kind == "core" then
					table.insert(cores, m)
				end
			end
			local show = if #cores > 0 then cores else left
			local alone = if #show > 1 then "still stood" else "still stood alone"
			local held = false
			for i, b in bodies do
				if b.kind == "slab" and b.storey == s and still[i] == 1 then
					held = true
					break
				end
			end
			local text: string
			if held and (how == "turned" or how == "partly") then
				text = string.format(
					"%s on the %s %s. The part %s stayed up on %s, and the rest hangs on it or tore off.",
					listText(show),
					grid.names[s + 1],
					alone,
					place(memberPositions(show)),
					if #show > 1 then "them" else "it"
				)
			else
				text = string.format(
					"%s on the %s %s at the end, but no floor rests on %s any more.",
					listText(show),
					grid.names[s + 1],
					alone,
					if #show > 1 then "them" else "it"
				)
			end
			say(tick, text, memberIds(show))
		end

		if #floorOut > 3 and fallenPct >= 80 then
			local k = math.max(1, math.floor(#floorOut / 4))
			local a: { Building.Member } = {}
			for _, l in slice(floorOut, 1, k) do
				table.insert(a, what(l))
			end
			local z: { Building.Member } = {}
			for _, l in slice(floorOut, #floorOut - k + 1, #floorOut) do
				table.insert(z, what(l))
			end
			local gap = (fired(floorOut[#floorOut].tick) - fired(floorOut[1].tick)) / 60
			local late = floorOut[#floorOut]
			local lateM = what(late)
			local wa = place(memberPositions(a))
			local wz = place(memberPositions(z))
			local allOutIds: { string } = {}
			for _, l in floorOut do
				table.insert(allOutIds, what(l).id)
			end
			if burst ~= nil and burst.storey == s then
				say(
					floorOut[1].tick,
					string.format("%d %% of the supports on the %s went at the same moment. No part fell first, so nothing pulled the rest inwards.", jsRound(math.min(1, burst.share or 0) * 100), grid.names[s + 1]),
					allOutIds
				)
			elseif gap < 0.25 then
				say(
					floorOut[1].tick,
					string.format("All supports on the %s went within %s s. No part fell first, so nothing pulled the rest inwards.", grid.names[s + 1], fmtFixed(gap, 1)),
					allOutIds
				)
			elseif how == "laid" then
				local sideText = if side ~= nil then SIDE[side] else ""
				local detail = if side4(memberPositions(a)) == side
					then string.format("The supports %s were already gone, so the building turned over the last ones %s and went %s.", wa, wz, sideText)
					else string.format("The first supports went %s, but the weight slid %s.", wa, sideText)
				say(
					late.tick,
					string.format("%s held longest: %s s after the first one. %s", lateM.name, fmtFixed(gap, 1), detail),
					memberIds(z)
				)
			else
				local tail = if inwards
					then "By then the middle was already falling, so the outer walls were pulled inwards."
					else "The rest was already on its way down."
				say(late.tick, string.format("%s %s last, %s s after the first one. %s", lateM.name, if late.type == "blast" then "went" else "gave way", fmtFixed(gap, 1), tail), memberIds(z))
			end
		end

		-- 4. the upper floors
		local crushed: { LogEntry } = {}
		local floorSet: { [number]: boolean } = {}
		local floorCount = 0
		for _, l in log do
			if l.type == "crushed" and what(l).kind ~= "partition" then
				table.insert(crushed, l)
				local fs = what(l).storey
				if not floorSet[fs] then
					floorSet[fs] = true
					floorCount += 1
				end
			end
		end
		if #crushed > 5 then
			local ids: { string } = {}
			for _, l in slice(crushed, 1, 12) do
				table.insert(ids, what(l).id)
			end
			say(
				crushed[1].tick,
				string.format("As the falling part came down, its %s broke floor by floor, on %d %s.", noun, floorCount, if floorCount > 1 then "floors" else "floor"),
				ids
			)
		end

		if how ~= "stands" and how ~= "turned" and how ~= "laid" and base == 0 and top > G0.block * high then
			say(tick, string.format("The upper floors stayed in one piece, %s m high. Charges on an upper floor would break them up.", fmtFixed(top, 0)))
		end
		if blastShock > 20 then
			say(mostTick, string.format("%d charges fired at the same moment. That shook the ground hard. Delays make it softer.", most))
		elseif shock > 55 then
			local tail = if how == "laid" then "" else "Longer delays make it softer."
			say(peakTick, string.format("A lot of weight landed at the same moment, %s s after the start. That shook the ground hard. %s", sec(peakTick), tail))
		end

		-- 5. what the falling pieces did
		for _, b in log do
			if b.type == "burst" and b.storey ~= nil then
				say(b.tick, string.format("The %s landed flat, all at once. Both ends of the building tore off and were thrown outwards.", grid.names[b.storey + 1]))
			end
		end

		local whole: { Building.Member } = {}
		local wholeStoreys: { number } = {}
		for _, m in members do
			if m.kind == "core" and smashed[m.body] == 0 and still[m.body] == 0 then
				table.insert(whole, m)
				table.insert(wholeStoreys, m.storey)
			end
		end
		local parts = countDistinctNumbers(wholeStoreys)
		if #whole > 0 and fallenPct >= 80 and how ~= "laid" then
			local p = at(whole[1].body)
			local qx = poses[p + 3]
			local qy = poses[p + 4]
			local qz = poses[p + 5]
			local qw = poses[p + 6]
			local up = 1 - 2 * (qx * qx + qz * qz)
			local lx = 2 * (qx * qy - qw * qz)
			local lz = 2 * (qy * qz + qw * qx)
			local dirKey: string
			if math.abs(lx) > math.abs(lz) then
				dirKey = if lx > 0 then "x+" else "x-"
			else
				dirKey = if lz > 0 then "z+" else "z-"
			end
			local untouched = 0
			for _, m in whole do
				local mi = BUILDING.index[m.id]
				if load.weak[mi] == 1 then
					untouched += 1
				end
			end
			local hang = 0
			for _, j in joints do
				if j.alive then
					local ba, bb = bodies[j.a], bodies[j.b]
					local ca = ba.kind == "core" and smashed[j.a] == 0 and bb.kind == "slab" and poses[at(j.b) + 1] > grid.levels[3]
					local cb = bb.kind == "core" and smashed[j.b] == 0 and ba.kind == "slab" and poses[at(j.a) + 1] > grid.levels[3]
					if ca or cb then
						hang += 1
					end
				end
			end
			local one = parts >= S * 0.8
			if one or hang > 1 then
				local leadPart = if one
					then string.format("The core came down in one piece%s.", if up < 0.94 then " and tipped " .. TURN[dirKey] else "")
					else string.format("The core of %s did not break.", if parts > 1 then string.format("%d upper floors", parts) else "one upper floor")
				local weakText = if untouched > #whole / 2
					then (if one then " It was never weakened on the upper floors, so it did not break." else " It was never weakened there.")
					else ""
				local hangText = if hang > 1 then " Floors around it still hang on it." else ""
				say(tick, leadPart .. weakText .. hangText, memberIds(whole))
			end
		end

		local roofYawSum = 0
		for _, i in roof do
			local p = at(i)
			roofYawSum += 2 * poses[p + 4] * poses[p + 6]
		end
		local roofYaw = roofYawSum / #roof
		if math.abs(roofYaw) > 0.12 and #floorOut > 0 then
			local lastOut = what(floorOut[#floorOut])
			say(
				tick,
				string.format("The top turned %s while it fell. %s held on longest and the rest swung around it.", if roofYaw > 0 then "to the left" else "to the right", lastOut.name),
				{ lastOut.id }
			)
		end

		-- 6. charges that came too late
		local wasted: { LogEntry } = {}
		for _, l in log do
			if l.type == "wasted" then
				table.insert(wasted, l)
			end
		end
		if #wasted > 2 then
			local wMembers: { Building.Member } = {}
			for _, l in wasted do
				table.insert(wMembers, what(l))
			end
			say(
				wasted[1].tick,
				string.format("%d charges went off after their support had already given way: %s. You can save them.", #wasted, listText(wMembers)),
				memberIds(wMembers)
			)
		end
	end

	for _, n in hits do
		if n.hit > 0.01 then
			local b = bodies[n.first]
			local name: string
			if b.kind == "slab" then
				local floorLabel = if b.storey + 1 < S then grid.names[b.storey + 2] else "roof"
				name = string.format("A floor from the %s %s", floorLabel, place({ b.pos }))
			elseif b.member ~= nil then
				local found = members[BUILDING.index[b.member]]
				name = (if b.kind == "column" then "Column " else "") .. found.name .. ","
			else
				name = "A piece"
			end

			local tore: LogEntry? = nil
			for _, l in log do
				if l.type == "tear" and l.tick <= n.tick and l.joint ~= nil and (l.joint.a == n.first or l.joint.b == n.first) then
					tore = l
				end
			end
			local hasBurstBefore = false
			for _, l in log do
				if l.type == "burst" and l.tick < n.tick then
					hasBurstBefore = true
					break
				end
			end
			local thrown = hasBurstBefore and math.abs(b.pos[long * 2 + 1]) > half[long + 1] * 0.7
			local why: string
			if thrown then
				why = " It was thrown out when the storey landed all at once."
			elseif tore ~= nil then
				why = string.format(" It tore off its support at %s s and slid outwards.", sec(tore.tick))
			elseif smashed[n.first] ~= 0 then
				why = " It broke off when the floor above landed on it."
			elseif how == "laid" then
				why = " The whole building came this way."
			else
				why = " It hung on the outside of the falling part and swung out."
			end
			local txt = string.format("%s hit the %s%s.%s", name, string.lower(n.name), if n.hit < 0.1 then ", only lightly" else "", why)
			n.text = txt
			local ids: { string } = if b.member ~= nil then { b.member } else {}
			say(n.tick, txt, ids)
		end
	end

	if far > 1 and fallenPct >= 80 and how ~= "laid" and inZonePct < 85 then
		local sideText = if side ~= nil then SIDE[side] else ""
		say(tick, string.format("The rubble slid %s m %s.", fmtFixed(far, 0), sideText))
	end

	local worst = 0
	for _, n in hits do
		if n.hit > worst then
			worst = n.hit
		end
	end

	local stars = 0
	if fallenPct >= 80 and worst < 0.3 and top <= 0.8 * high then
		stars = 1
		if inZonePct >= G0.two and top <= G0.block * high and worst < 0.15 then
			stars = 2
		end
		if stars == 2 and inZonePct >= G0.three and top <= G0.pile * high and worst < 0.1 and shock < G0.shock then
			stars = 3
		end
	end

	-- a tower that went over: where the hinge was and how far it reached
	local endDist = 0
	if tower ~= nil and tower.over then
		local axisKey = if tower.k == 0 then "x" else "z"
		local edgeVal: number
		if tower.sign > 0 then
			edgeVal = if axisKey == "x" then zone.x1 else zone.z1
		else
			edgeVal = if axisKey == "x" then zone.x0 else zone.z0
		end
		endDist = tower.sign * edgeVal - half[tower.k // 2 + 1]
	end
	local tooFar = how == "laid" and tower ~= nil and tower.over and tower.reach > endDist
	if how == "laid" and tower ~= nil and tower.over then
		local function firstBlast(st: number): LogEntry?
			for _, l in log do
				if l.type == "blast" and what(l).storey == st then
					return l
				end
			end
			return nil
		end
		local ba = firstBlast(tower.upper)
		local bb = firstBlast(tower.cut[1])
		local upperIds: { string } = {}
		for _, m in members do
			if m.storey == tower.upper and m.kind ~= "stair" then
				table.insert(upperIds, m.id)
			end
		end
		if tower.sections > 1 and ba ~= nil and bb ~= nil then
			say(
				ba.tick,
				string.format(
					"It bent on the %s and went %s. The %s %s, so the tower folded in two sections and lies shorter than it stood.",
					grid.names[tower.upper + 1],
					if side ~= nil then SIDE[side] else "",
					grid.names[tower.cut[1] + 1],
					if bb.tick - ba.tick < 6 then "went at the same moment" else string.format("followed %s s later", fmtFixed((bb.tick - ba.tick) / 60, 1))
				),
				upperIds
			)
		elseif ba ~= nil then
			say(
				ba.tick,
				string.format(
					"The hinge was on the %s. The %s m above it went over in one length, like a tree.",
					grid.names[tower.upper + 1],
					fmtFixed(high - grid.levels[tower.upper + 1], 0)
				),
				upperIds
			)
		end
		local tail = if tooFar and inZonePct < G0.three
			then string.format(" The landing zone ends at %s m.", fmtFixed(endDist, 0))
			else ""
		say(tick, string.format("The rubble reaches %s m %s.%s", fmtFixed(tower.reach, 0), if side ~= nil then TURN[side] else "", tail))
	end

	local noHinge = false
	if tower ~= nil then
		noHinge = true
		for _, m in members do
			if m.storey == tower.cut[1] and m.charges > 0 then
				local hitIt = false
				for _, l in log do
					if l.type == "boom" and what(l) == m then
						hitIt = true
						break
					end
				end
				if not hitIt then
					noHinge = false
					break
				end
			end
		end
	end

	-- the zone lies to one side, but the building did not go there
	local midX = (zone.x0 + zone.x1) / 2
	local midZ = (zone.z0 + zone.z1) / 2
	local zk = if math.abs(midX) > math.abs(midZ) then 0 else 1
	local midK = if zk == 0 then midX else midZ
	local want: string? = nil
	if math.abs(midK) > 5 then
		want = (if zk == 0 then "x" else "z") .. (if midK > 0 then "+" else "-")
	end
	local missed = want ~= nil and inZonePct < G0.two and not (how == "laid" and side == want)
	if missed and fallenPct >= 80 then
		say(
			tick,
			string.format(
				"The zone lies %s, but the building %s: nothing made it lean %s.",
				TURN[want :: string],
				if how == "laid" and side ~= nil then "went " .. TURN[side] else "came down on its own ground",
				TURN[want :: string]
			)
		)
	end

	for _, c in causesWithOrder do
		c.tick = fired(c.tick)
	end
	table.sort(causesWithOrder, function(a: { tick: number, text: string, members: { string }, order: number }, b: { tick: number, text: string, members: { string }, order: number }): boolean
		if a.tick ~= b.tick then
			return a.tick < b.tick
		end
		return a.order < b.order
	end)
	local causes: { Cause } = {}
	for _, c in causesWithOrder do
		table.insert(causes, {
			tick = c.tick,
			text = c.text,
			members = c.members,
		})
	end

	local advice: string
	if stump and tower ~= nil then
		if tower.cut[1] < tower.upper then
			advice = string.format("The top went over, but the lower part still stands. Take more supports on the %s, or fire them earlier, while the top still presses on them.", grid.names[tower.cut[1] + 1])
		else
			advice = "The hinge was too high: the floors below it still stand. Cut on a lower floor, or cut the ground floor as well."
		end
	elseif fallenPct < 10 and #idle > 0 then
		advice = idleText .. ". Switch on the load view and charge the supports that carry weight."
	elseif fallenPct < 10 then
		advice = "Take out more supports that stand next to each other."
	elseif how == "turned" then
		advice = "The core still holds a part up. Weaken it and charge it too."
	elseif base > 0 then
		advice = string.format("%s still %s. Charge the supports on the %s as well.", floorsBelow(base), if base > 1 then "stand" else "stands", grid.names[1])
	elseif how == "partly" and #props > 0 then
		advice = "A part still has supports. Charge those as well."
	elseif fallenPct < 80 or how == "tall" then
		advice = string.format("No support is left on the %s, but a block %s m high stayed in one piece. Weaken the core on the upper floors, or charge an upper floor as well.", grid.names[(release[1].storey :: number) + 1], fmtFixed(top, 0))
	elseif tooFar and (worst >= 0.1 or inZonePct < G0.three) and tower ~= nil then
		if tower.sections > 1 then
			advice = if noHinge
				then string.format("It reaches too far. Leave the last row on the %s without charges: without that hinge the lower part throws the top forward.", grid.names[tower.cut[1] + 1])
				else string.format("It reaches too far. Put the upper cut on another floor, or let the %s go later, or to the other side.", grid.names[tower.cut[1] + 1])
		else
			advice = "The tower is longer than the free ground. Cut it into two sections: a floor in the middle first, the ground floor two seconds later."
		end
	elseif worst >= 0.15 then
		advice = "Keep the rubble away from the neighbours: let the middle fall first, or lay the building the other way."
	elseif missed then
		advice = string.format("Make it lean %s: take the supports on that side first and leave the other side standing longest.", TURN[want :: string])
	elseif inZonePct < G0.two then
		advice = "Too much rubble is outside the zone."
	elseif stars == 3 then
		advice = ""
	elseif shock >= G0.shock then
		advice = "The knock on the ground was too hard. Fire fewer charges at the same moment."
	elseif top > G0.pile * high then
		advice = string.format("A block %s m high is left. Weaken the core on the upper floors, or charge an upper floor as well.", fmtFixed(top, 0))
	elseif worst >= 0.1 then
		advice = "A neighbour got a scratch."
	else
		advice = "Bring more of the rubble into the zone."
	end

	local title: string
	if stump then
		title = "The top went over, the lower floors still stand."
	elseif tower ~= nil and how == "laid" and tower.sections > 1 then
		title = string.format("It folded over in two sections, %s.", if side ~= nil then TURN[side] else "")
	elseif tower ~= nil and how == "laid" and far <= 0.17 * high then
		title = string.format("It leaned %s and broke up on the way.", if side ~= nil then TURN[side] else "")
	elseif tower ~= nil and how == "folded" then
		title = "It sank into its own ground."
	else
		local tKey = if (how == "folded" or how == "dropped") and far > 0.17 * high then "slid" else how
		if tKey == "stands" then
			title = if early then "Something broke, but it still stands." else "It still stands."
		elseif tKey == "slid" then
			title = string.format("It came down on its own ground and slid %s.", if side ~= nil then TURN[side] else "")
		elseif tKey == "partly" then
			title = if base > 0
				then string.format("%s still %s.", floorsBelow(base), if base > 1 then "stand" else "stands")
				else "Only a part came down."
		elseif tKey == "tall" then
			title = "It dropped, but a tall block is left."
		elseif tKey == "turned" then
			title = "It hangs on the core."
		elseif tKey == "folded" then
			title = "It folded inwards."
		elseif tKey == "dropped" then
			title = if burst ~= nil then "It dropped at once and burst apart." else "It dropped straight down."
		else
			title = "It lay down " .. (if side ~= nil then SIDE[side] else "") .. "."
		end
	end

	local neighboursOut: { NeighbourOut } = {}
	for _, n in hits do
		local nf: NeighbourFirst? = nil
		if n.text ~= nil then
			nf = {
				body = n.first,
				member = bodies[n.first].member,
				tick = n.tick,
				text = n.text,
			}
		end
		table.insert(neighboursOut, { id = n.id, name = n.name, hit = n.hit, first = nf })
	end

	return {
		how = how,
		title = title,
		side = side,
		inZonePct = inZonePct,
		fallenPct = fallenPct,
		heightLeftPct = top / high * 100,
		first = first,
		neighbours = neighboursOut,
		shock = shock,
		standing = standing,
		early = early,
		price = check.price,
		stars = stars,
		advice = advice,
		causes = causes,
		base = base,
		move = { dx, dz },
		middleLead = lead,
		blastShock = blastShock,
	}
end

return {
	explain = explain,
}

--!strict
-- Turns the facts of a run into a result and a chain of causes in game words. It only says what the log shows.
-- Ported from pro/src/sim/explain.js (commit 4a67d1f).
-- Note: Luau arrays are 1-based; member/body/first indices in inputs are 1-based, while tick, storey and node ids are 0-based.

local Building = require("./Building")
local Load = require("./Load")
local Plan = require("./Plan")

local G = Load.G
local SHOCK_FULL = 5 -- times its own weight on the ground, over a quarter second, counts as shock 100

local SIDE: { [string]: string } = {
	["z+"] = "to the front, into the car park",
	["z-"] = "to the back",
	["x+"] = "to the right",
	["x-"] = "to the left",
}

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
	neighbours: { { id: string, name: string, hit: number } },
	shock: number,
	standing: { string },
	early: boolean,
	price: number,
	stars: number,
	advice: string,
	causes: { Cause },
	move: { number },
	middleLead: number,
	blastShock: number,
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

local function splitFirst(s: string, sep: string): string
	local idx = string.find(s, sep, 1, true)
	if idx == nil then
		return s
	end
	return string.sub(s, 1, idx - 1)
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

	local bodies = BUILDING.bodies
	local members = BUILDING.members
	local grid = BUILDING.grid
	local S = grid.storeys
	local NZ = #grid.z
	local NODES = #grid.x * NZ
	local halfX = grid.x[#grid.x]
	local halfZ = grid.z[#grid.z]
	local long = if halfX >= halfZ then 0 else 1
	local longHalf = if long == 0 then halfX else halfZ
	local high = grid.levels[S + 1]
	local goal = plan.goal or "footprint"
	local zone = BUILDING.zones[goal]
	local G0 = BUILDING.goals[goal]

	local function at(i: number, t: number?): number
		local tt = if t ~= nil then t else tick
		return tt * stride + (i - 1) * 7 + 1
	end

	local function sec(t: number): string
		return fmtFixed(t / 60, 1)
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
	local shock = math.min(100, peak / 0.25 / (mass * G) / SHOCK_FULL * 100 + blastShock)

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
	for i, b in bodies do
		if b.kind == "slab" and b.storey == S - 1 then
			table.insert(roof, i)
			if math.abs(b.pos[long * 2 + 1]) > longHalf * 0.7 then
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
	local coreStandsUpper = false
	for _, m in coreStands do
		if m.storey > 0 then
			coreStandsUpper = true
			break
		end
	end

	local away: string
	if math.abs(dx) > math.abs(dz) then
		away = if dx > 0 then "x+" else "x-"
	else
		away = if dz > 0 then "z+" else "z-"
	end
	local far = math.sqrt(dx * dx + dz * dz)
	local side: string? = if far > 1 then away else nil

	local burst: LogEntry? = nil
	for _, l in log do
		if l.type == "burst" then
			burst = l
			break
		end
	end

	local how: string
	if fallenPct < 10 then
		how = "stands"
	elseif fallenPct >= 80 and far < 0.17 * high and top > 0.8 * high then
		how = "partly"
	elseif fallenPct < 80 then
		how = if coreStandsUpper then "turned" else "partly"
	elseif far > 0.17 * high then
		how = "laid"
	elseif lead > 0.12 and burst == nil then
		how = "folded"
	else
		how = "dropped"
	end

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
		if m.kind == "column" then
			return splitFirst(m.id, "-")
		end
		return splitFirst(m.name, ",")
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

	local function place(pts: { Building.Vec3 }): string
		local x = 0
		local z = 0
		for _, p in pts do
			x += p[1]
			z += p[3]
		end
		x /= #pts
		z /= #pts
		if math.abs(x) < halfX * 0.27 and math.abs(z) < halfZ * 0.32 then
			return "in the middle"
		end
		if math.abs(x) / halfX > math.abs(z) / halfZ then
			return if x < 0 then "on the left" else "on the right"
		end
		return if z > 0 then "at the front" else "at the back"
	end

	local function what(l: LogEntry): Building.Member
		return members[l.member :: number]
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

	local function slice<T>(arr: { T }, firstIdx: number, lastIdx: number): { T }
		local out: { T } = {}
		local lo = math.max(1, firstIdx)
		local hi = math.min(#arr, lastIdx)
		for i = lo, hi do
			table.insert(out, arr[i])
		end
		return out
	end

	local supports = 0
	for _, m in members do
		if m.storey == 0 and (m.kind == "column" or m.kind == "core" or m.kind == "wall") then
			supports += 1
		end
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

	if early and #release > 0 then
		local over: { LogEntry } = {}
		for _, l in log do
			if l.type == "over" and l.tick <= release[1].tick then
				table.insert(over, l)
			end
		end
		local extra = if #over > 0
			then string.format("%s had to carry %d %%.", what(over[1]).name, jsRound((over[1].use or 0) * 100))
			else ""
		local ids: { string } = {}
		for _, l in over do
			table.insert(ids, what(l).id)
		end
		say(release[1].tick, string.format("The preparation took too much away. %s The building moved before you fired.", extra), ids)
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
			say(tick, "Nothing was fired, so it stands.")
		end
	else
		-- 1. what started it
		local r = release[1]
		local s = r.storey :: number
		local before: { LogEntry } = {}
		for _, l in outLog do
			if l.tick <= r.tick and what(l).storey == s then
				table.insert(before, l)
			end
		end
		local over: { { l: LogEntry, order: number } } = {}
		for idx, l in log do
			if l.type == "over" and what(l).kind ~= "partition" and l.tick <= r.tick + 2 and what(l).storey == s then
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
			local first: { Building.Member } = {}
			for _, l in before do
				table.insert(first, what(l))
			end
			local wo = if #first > 0.65 * supports then "almost all supports" else place(memberPositions(first))
			local tail: string
			local ids: { string } = memberIds(first)
			if #over > 0 then
				local top3: { Building.Member } = {}
				for _, entry in slice(over, 1, 3) do
					table.insert(top3, what(entry.l))
				end
				tail = string.format(" Their load went to %s: up to %d %%. That was too much, so the building began to move.", listText(top3), jsRound((over[1].l.use or 0) * 100))
				for _, entry in slice(over, 1, 5) do
					table.insert(ids, what(entry.l).id)
				end
			else
				tail = " Nothing was left near them to take the load, so the floors above came down."
			end
			say(before[1].tick, string.format("%s went first, %s, on the %s.%s", listText(first), wo, grid.names[s + 1], tail), ids)
		end

		-- 2. where it bent first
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
				string.format("The floors bent first near %s%s, where the sinking part hung on the part that still stood. It pulled that part along.", grid.letters[ix + 1], grid.numbers[iz + 1]),
				ids
			)
		end

		-- 3. which side lost its support last: that is what turns a building
		local floorOut: { LogEntry } = {}
		for _, l in outLog do
			if what(l).storey == s then
				table.insert(floorOut, l)
			end
		end
		local left: { Building.Member } = {}
		for _, m in members do
			if m.storey == s and containsString(standing, m.id) and (m.kind == "column" or m.kind == "core" or m.kind == "wall") then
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
			local text: string
			if how == "turned" or how == "partly" then
				text = string.format(
					"%s on the %s %s. The part %s stayed up on %s, and the rest hangs on it or tore off.",
					listText(show),
					grid.names[s + 1],
					alone,
					place(memberPositions(show)),
					if #show > 1 then "them" else "it"
				)
			else
				text = string.format("%s on the %s %s at the end, although everything above came down.", listText(show), grid.names[s + 1], alone)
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
			local gap = (floorOut[#floorOut].tick - floorOut[1].tick) / 60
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
				say(
					late.tick,
					string.format("%s held longest: %s s after the first one. The supports %s were already gone, so the building turned over the last ones %s and went %s.", lateM.name, fmtFixed(gap, 1), wa, wz, sideText),
					memberIds(z)
				)
			else
				local tail = if lead > 0.12
					then "By then the middle was already falling, so the outer walls were pulled inwards."
					else "The rest was already on its way down."
				say(late.tick, string.format("%s went last, %s s after the first one. %s", lateM.name, fmtFixed(gap, 1), tail), memberIds(z))
			end
		end

		-- 4. the upper floors
		local crushed: { LogEntry } = {}
		local floorSet: { [number]: boolean } = {}
		local floorCount = 0
		for _, l in log do
			if l.type == "crushed" then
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
				string.format("When the falling part landed, its columns broke floor by floor, on %d %s.", floorCount, if floorCount > 1 then "floors" else "floor"),
				ids
			)
		end

		if how ~= "stands" and how ~= "turned" and how ~= "laid" and top > G0.block * high then
			say(tick, string.format("The upper floors stayed in one piece, %s m high. Charges on an upper floor would break them up.", fmtFixed(top, 0)))
		end
		if blastShock > 20 then
			say(mostTick, string.format("%d charges fired at the same moment. That shook the ground hard. Delays make it softer.", most))
		elseif shock > 55 then
			local tail = if how == "laid" then "" else "Longer delays make it softer."
			say(peakTick, string.format("A lot of weight landed at the same moment, %s s after the start. That shook the ground hard. %s", sec(peakTick - LEAD), tail))
		end

		-- 5. what the falling pieces did
		for _, b in log do
			if b.type == "burst" and b.storey ~= nil then
				say(b.tick, string.format("The %s landed flat, all at once. Both ends of the building tore off and were thrown outwards.", grid.names[b.storey + 1]))
			end
		end

		local whole: { Building.Member } = {}
		for _, m in members do
			if m.kind == "core" and smashed[m.body] == 0 and still[m.body] == 0 then
				table.insert(whole, m)
			end
		end
		if #whole >= S * 0.66 and fallenPct >= 80 and how ~= "laid" then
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
			local tippedText = if up < 0.94 then " and tipped " .. TURN[dirKey] else ""
			local weakText = if untouched > #whole / 2 then " It was never weakened on the upper floors, so it did not break." else ""
			say(tick, string.format("The core came down in one piece%s.%s The floors around it still hang on it.", tippedText, weakText), memberIds(whole))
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
			local thrown = hasBurstBefore and math.abs(b.pos[long * 2 + 1]) > longHalf * 0.7
			local why: string
			if thrown then
				why = " It was thrown out when the storey landed all at once."
			elseif tore ~= nil then
				why = string.format(" It tore off its support at %s s and slid outwards.", sec(tore.tick - LEAD))
			elseif smashed[n.first] ~= 0 then
				why = " It broke off when the floor above landed on it."
			elseif how == "laid" then
				why = " The whole building came this way."
			else
				why = " It hung on the outside of the falling part and swung out."
			end
			local ids: { string } = if b.member ~= nil then { b.member } else {}
			say(n.tick, string.format("%s hit the %s%s.%s", name, string.lower(n.name), if n.hit < 0.1 then ", only lightly" else "", why), ids)
		end
	end

	if far > 1 and fallenPct >= 80 and how ~= "laid" and inZonePct < 85 then
		local sideText = if side ~= nil then SIDE[side] else ""
		say(tick, string.format("The rubble slid %s m %s.", fmtFixed(far, 0), sideText))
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

	local advice: string
	if fallenPct < 10 then
		advice = "Take out more supports that stand next to each other."
	elseif fallenPct < 80 then
		advice = if #coreStands > 0
			then "The core still holds a part up. Weaken it and charge it too."
			else "A part still has supports. Charge those as well."
	elseif worst >= 0.15 then
		advice = "Keep the rubble away from the neighbours: let the middle fall first, or lay the building the other way."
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
	if how == "stands" then
		title = "It still stands."
	elseif how == "partly" then
		title = if fallenPct < 80 then "Only a part came down." else "It dropped a floor and stands on."
	elseif how == "turned" then
		title = "It hangs on the core."
	elseif how == "folded" then
		title = "It folded inwards."
	elseif how == "dropped" then
		title = if burst ~= nil then "It dropped at once and burst apart." else "It dropped straight down."
	else
		title = "It lay down " .. (if side ~= nil then SIDE[side] else "") .. "."
	end

	local neighboursOut: { { id: string, name: string, hit: number } } = {}
	for _, n in hits do
		table.insert(neighboursOut, { id = n.id, name = n.name, hit = n.hit })
	end

	return {
		how = how,
		title = title,
		side = side,
		inZonePct = inZonePct,
		fallenPct = fallenPct,
		heightLeftPct = top / high * 100,
		neighbours = neighboursOut,
		shock = shock,
		standing = standing,
		early = early,
		price = check.price,
		stars = stars,
		advice = advice,
		causes = causes,
		move = { dx, dz },
		middleLead = lead,
		blastShock = blastShock,
	}
end

return {
	explain = explain,
}

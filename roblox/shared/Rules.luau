--!strict
-- What a fall is worth. Small rules that fit on a card, and each protection does exactly one thing.
-- Ported from pro/src/game/rules.js (commit 15f5a85).

local Building = require("./Building")
local Examples = require("./Examples")
local Jobs = require("./Jobs")
local Wave = require("./Wave")

export type Protect = {
	wrap: boolean?,
	screen: boolean?,
	water: boolean?,
}

export type WindowCauses = {
	bits: number,
	bang: number,
	total: number,
	maxTogether: number,
}

export type ScoreFacts = {
	inZonePct: number,
	fallenPct: number,
	top: number?,
	heightLeftPct: number?,
	early: boolean?,
	neighbours: number,
	betPct: number,
	betPays: boolean,
	price: number,
	surcharge: number?,
}

export type ScoreLine = {
	label: string,
	amount: number,
}

export type ScoreResult = {
	goal: boolean,
	clean: boolean,
	wish: boolean,
	wishRaw: boolean,
	down: boolean,
	pileOk: boolean,
	windows: number,
	spent: number,
	betPaid: number,
	stars: number,
	lines: { ScoreLine },
	pay: number,
}

export type Rect = {
	x0: number,
	x1: number,
	z0: number,
	z1: number,
}

local function jsRound(x: number): number
	return math.floor(x + 0.5)
end

-- Neighbours that exist in this job's goal (a neighbour without `goals` is always there).
local function activeNeighbours(building: Building.Building, goal: string?): { Building.Neighbour }
	local out: { Building.Neighbour } = {}
	for _, n in building.neighbours do
		local active = false
		if n.goals == nil or goal == nil or goal == "" then
			active = true
		else
			for _, g in n.goals do
				if g == goal then
					active = true
					break
				end
			end
		end
		if active then
			table.insert(out, n)
		end
	end
	return out
end

-- The plan as the simulation wants it: final delays.
local function simPlan(plan: Jobs.GamePlan, building: Building.Building): Examples.SimPlan
	local charges: { Examples.ChargeStep } = {}
	for _, c in plan.charges do
		local idx = building.index[c.id]
		local storey: number? = if idx ~= nil then building.members[idx].storey else nil
		table.insert(charges, {
			id = c.id,
			type = c.type,
			delay = Wave.delayOf(c, plan.floorExtra, storey),
		})
	end
	return {
		building = building.id,
		goal = plan.goal,
		prep = plan.prep,
		charges = charges,
	}
end

-- The members that get a wrap: every charged one, once.
local function wrapped(plan: Jobs.GamePlan, protect: Protect): { [string]: boolean }
	local out: { [string]: boolean } = {}
	if protect.wrap then
		for _, c in plan.charges do
			out[c.id] = true
		end
	end
	return out
end

local function wrappedCount(plan: Jobs.GamePlan, protect: Protect): number
	if not protect.wrap then
		return 0
	end
	local seen: { [string]: boolean } = {}
	local n = 0
	for _, c in plan.charges do
		if not seen[c.id] then
			seen[c.id] = true
			n += 1
		end
	end
	return n
end

local function protectPrice(plan: Jobs.GamePlan, protect: Protect, prices: Jobs.LevelPrices): number
	local w = wrappedCount(plan, protect) * prices.wrap
	local s = if protect.screen then prices.screen else 0
	local wt = if protect.water then prices.water else 0
	return w + s + wt
end

-- Breakdown of how many windows broke from flying bits vs simultaneous bang.
local function windowCauses(fired: { Examples.ChargeStep }, protect: Protect): WindowCauses
	local together: { [number]: number } = {}
	local bits = 0
	local maxTogether = 0
	for _, c in fired do
		bits += if c.type == "push" then 2 else 1
		local slot = jsRound(c.delay * 10)
		local count = (together[slot] or 0) + 1
		together[slot] = count
		if count > maxTogether then
			maxTogether = count
		end
	end
	local bang = maxTogether - 6
	local fromBits = if protect.wrap then 0 else math.floor(bits / 4)
	local fromBang = if protect.screen or bang <= 0 then 0 else math.ceil(bang / 4)
	return {
		bits = fromBits,
		bang = fromBang,
		total = fromBits + fromBang,
		maxTogether = maxTogether,
	}
end

-- fired: the charges with their final delays.
local function brokenWindows(fired: { Examples.ChargeStep }, protect: Protect): number
	return windowCauses(fired, protect).total
end

-- Where the rubble lies, as a rectangle on the ground. The outermost 3 % of the weight do not count.
local function rubbleBox(building: Building.Building, pose: { number }): Rect
	type Spot = { x0: number, x1: number, z0: number, z1: number, mass: number, order: number }
	local spots: { Spot } = {}
	local total = 0
	for i, b in building.bodies do
		local k = (i - 1) * 7 + 1
		local x = pose[k]
		local y = pose[k + 1]
		local z = pose[k + 2]
		if y >= -20 then
			local qx = pose[k + 3]
			local qy = pose[k + 4]
			local qz = pose[k + 5]
			local qw = pose[k + 6]
			local sx = b.size[1]
			local sy = b.size[2]
			local sz = b.size[3]
			local ex = (
				math.abs(1 - 2 * (qy * qy + qz * qz)) * sx
				+ math.abs(2 * (qx * qy - qz * qw)) * sy
				+ math.abs(2 * (qx * qz + qy * qw)) * sz
			) / 2
			local ez = (
				math.abs(2 * (qx * qz - qy * qw)) * sx
				+ math.abs(2 * (qy * qz + qx * qw)) * sy
				+ math.abs(1 - 2 * (qx * qx + qy * qy)) * sz
			) / 2
			total += b.mass
			table.insert(spots, {
				x0 = x - ex,
				x1 = x + ex,
				z0 = z - ez,
				z1 = z + ez,
				mass = b.mass,
				order = #spots + 1,
			})
		end
	end

	local function getVal(s: Spot, key: string): number
		if key == "x0" then
			return s.x0
		elseif key == "x1" then
			return s.x1
		elseif key == "z0" then
			return s.z0
		else
			return s.z1
		end
	end

	local function edge(key: string, dir: number): number
		local rest = total * 0.03
		local list: { Spot } = table.clone(spots)
		table.sort(list, function(a: Spot, b: Spot): boolean
			local av = getVal(a, key)
			local bv = getVal(b, key)
			local diff = (av - bv) * dir
			if diff ~= 0 then
				return diff < 0
			end
			return a.order < b.order
		end)
		for _, o in list do
			rest -= o.mass
			if rest < 0 then
				return getVal(o, key)
			end
		end
		return getVal(list[#list], key)
	end

	return {
		x0 = edge("x0", 1),
		x1 = edge("x1", -1),
		z0 = edge("z0", 1),
		z1 = edge("z1", -1),
	}
end

-- How well two rectangles fit: shared area / area covered by either, in percent.
local function fitPct(a: Rect, b: Rect): number
	local function area(r: Rect): number
		return math.max(0, r.x1 - r.x0) * math.max(0, r.z1 - r.z0)
	end
	local both = area({
		x0 = math.max(a.x0, b.x0),
		x1 = math.min(a.x1, b.x1),
		z0 = math.max(a.z0, b.z0),
		z1 = math.min(a.z1, b.z1),
	})
	local either = area(a) + area(b) - both
	if either == 0 then
		return 0
	end
	return jsRound((both / either) * 100)
end

local function score(
	job: Jobs.Job,
	plan: Jobs.GamePlan,
	fired: { Examples.ChargeStep },
	protect: Protect,
	m: ScoreFacts,
	prices: Jobs.LevelPrices
): ScoreResult
	local windows = brokenWindows(fired, protect)
	local dust = if protect.water then 0 else jsRound((prices.dust * m.fallenPct) / 100 / 100) * 100
	local down = m.fallenPct >= 75
	local pileOk = job.maxHeightPct == nil or (m.heightLeftPct or 0) <= job.maxHeightPct
	local early = m.early == true
	local goal = down and not early and m.inZonePct >= job.need and pileOk -- fell during the preparation: the contract is lost
	local clean = down and not early and windows == 0 and m.neighbours == 0
	local protCost = protectPrice(plan, protect, prices)
	local surcharge = m.surcharge or 0
	local spent = m.price + protCost + surcharge
	local wishRaw = job.wishMet({ spent = spent, charges = #plan.charges }) == true
	local wish = goal and wishRaw
	local betPaid = if goal and m.betPays then m.betPct * prices.bet else 0

	local rawLines: { ScoreLine } = {
		{ label = "Budget", amount = job.budget },
		{ label = "Charges and preparation", amount = -m.price },
		{ label = "Protection", amount = -protCost },
		{ label = "Extra round", amount = -surcharge },
		{ label = "Fee for the job", amount = if goal then job.fee else 0 },
		{ label = "Your bet", amount = betPaid },
		{ label = "Unused budget goes back", amount = if goal then 0 else -math.max(0, job.budget - spent) },
		{ label = "Broken windows", amount = -windows * prices.window },
		{ label = "Dust cleaning", amount = -dust },
		{ label = "Damage next door", amount = -m.neighbours * prices.damage },
	}
	local lines: { ScoreLine } = {}
	local pay = 0
	for i, line in rawLines do
		if i == 1 or line.amount ~= 0 then
			table.insert(lines, line)
			pay += line.amount
		end
	end

	local stars = (if goal then 1 else 0) + (if goal and clean then 1 else 0) + (if wish then 1 else 0)

	return {
		goal = goal,
		clean = clean,
		wish = wish,
		wishRaw = wishRaw,
		down = down,
		pileOk = pileOk,
		windows = windows,
		spent = spent,
		betPaid = betPaid,
		stars = stars,
		lines = lines,
		pay = pay,
	}
end

local function money(n: number): string
	local rounded = math.abs(jsRound(n))
	local digits = string.format("%.0f", rounded)
	local out = ""
	local len = #digits
	for i = 1, len do
		local ch = string.sub(digits, i, i)
		out ..= ch
		local rem = len - i
		if rem > 0 and rem % 3 == 0 then
			out ..= ","
		end
	end
	if n < 0 then
		return "\u{2212}" .. out
	end
	return out
end

return {
	activeNeighbours = activeNeighbours,
	simPlan = simPlan,
	wrapped = wrapped,
	protectPrice = protectPrice,
	windowCauses = windowCauses,
	brokenWindows = brokenWindows,
	rubbleBox = rubbleBox,
	fitPct = fitPct,
	score = score,
	money = money,
}

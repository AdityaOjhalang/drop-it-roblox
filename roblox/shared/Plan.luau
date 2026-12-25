--!strict
-- Plan checking, pricing, and static load preview.
-- Ported from pro/src/sim/plan.js (commit 15f5a85).

local Building = require("./Building")
local Contract = require("./Contract")
local Examples = require("./Examples")
local Load = require("./Load")
local Tune = require("./Tune")

local DELAY_STEP = Contract.DELAY_STEP
local MAX_DELAY = Contract.MAX_DELAY
local LOAD = Tune.LOAD

export type PrepStep = Examples.PrepStep
export type ChargeStep = Examples.ChargeStep
export type SimPlan = Examples.SimPlan

export type LiveUseResult = {
	use: { [string]: number },
	moved: { [string]: number },
	loose: { number },
}

export type WarnResult = {
	warning: string,
	warningText: string,
	tight: { string },
}

export type PreviewResult = {
	use: { [string]: number },
	moved: { [string]: number },
	warning: string,
	warningText: string,
	tight: { string },
}

export type CheckResult = {
	ok: boolean,
	errors: { string },
	price: number,
	warning: string,
	warningText: string,
	use: { [string]: number },
	tight: { string },
}

local function jsRound(x: number): number
	return math.floor(x + 0.5)
end

local function contains(list: { string }, value: string): boolean
	for _, v in list do
		if v == value then
			return true
		end
	end
	return false
end

local function prepared(plan: SimPlan?): Load.Load
	local p: SimPlan = plan or { prep = {}, charges = {} }
	local building = Building.getBuilding(p.building)
	local load = Load.createLoad(building)
	local prep = p.prep or {}
	for _, step in prep do
		local i = building.index[step.id]
		if i == nil then
			continue -- checkPlan reports it
		end
		if step.action == "remove" then
			load.gone[i] = 1
		else
			load.weak[i] = LOAD.weaken
		end
	end
	return load.flow()
end

local function useTable(building: Building.Building, load: Load.Load): { [string]: number }
	local out: { [string]: number } = {}
	for i, m in building.members do
		out[m.id] = load.use[i]
	end
	return out
end

local function changeTable(
	building: Building.Building,
	now: { [string]: number },
	thenUse: { [string]: number }
): { [string]: number }
	local out: { [string]: number } = {}
	for _, m in building.members do
		local id = m.id
		local tv = thenUse[id]
		out[id] = if tv < 0 then 0 else tv - now[id]
	end
	return out
end

local function liveUse(plan: SimPlan?): LiveUseResult
	local p: SimPlan = plan or { prep = {}, charges = {} }
	local building = Building.getBuilding(p.building)
	local load = prepared(p)
	local use = useTable(building, load)
	local S = building.grid.storeys
	local nodes = #load.loose / S
	local loose: { number } = {}
	for s = 0, S - 1 do
		local hasLoose = false
		for n = 0, nodes - 1 do
			if load.loose[s * nodes + n + 1] ~= 0 then
				hasLoose = true
				break
			end
		end
		if hasLoose then
			table.insert(loose, s)
		end
	end
	local base = useTable(building, prepared({ building = p.building, prep = {}, charges = {} }))
	return {
		use = use,
		moved = changeTable(building, base, use),
		loose = loose,
	}
end

local function warn(building: Building.Building, use: { [string]: number }): WarnResult
	local list: { { id: string, u: number, idx: number, name: string } } = {}
	for i, m in building.members do
		local u = use[m.id]
		if u > 0.7 and m.kind ~= "stair" then
			table.insert(list, { id = m.id, u = u, idx = i, name = m.name })
		end
	end
	-- Stable sort matching JS Array.prototype.sort
	table.sort(list, function(a: { id: string, u: number, idx: number, name: string }, b: { id: string, u: number, idx: number, name: string }): boolean
		if a.u ~= b.u then
			return a.u > b.u
		end
		return a.idx < b.idx
	end)

	local top = if #list > 0 then list[1].u else 0
	local mname = if #list > 0 then list[1].name else ""
	local warning: string
	if top > 1 then
		warning = "falls"
	elseif top > 0.9 then
		warning = "danger"
	elseif top > 0.7 then
		warning = "careful"
	else
		warning = "safe"
	end

	local pct = jsRound(top * 100)
	local warningText: string
	if warning == "safe" then
		warningText = "The prepared building stands safely."
	elseif warning == "careful" then
		warningText = string.format("%s works hard now: %d %%.", mname, pct)
	elseif warning == "danger" then
		warningText = string.format("%s is close to its limit: %d %%. Do not take more away.", mname, pct)
	else
		local msg = if top > 2 then "would have to carry far more than it can" else string.format("cannot carry this: %d %%", pct)
		warningText = string.format("%s %s. It breaks before you fire.", mname, msg)
	end

	local tight: { string } = {}
	for _, entry in list do
		table.insert(tight, entry.id)
	end
	return {
		warning = warning,
		warningText = warningText,
		tight = tight,
	}
end

local function previewPrep(plan: SimPlan, step: PrepStep): PreviewResult
	local nextPrep: { PrepStep } = {}
	for _, p in (plan.prep or {}) do
		if p.id ~= step.id then
			table.insert(nextPrep, p)
		end
	end
	table.insert(nextPrep, step)
	local nextPlan: SimPlan = {
		building = plan.building,
		goal = plan.goal,
		prep = nextPrep,
		charges = plan.charges or {},
	}
	local next = liveUse(nextPlan)
	local building = Building.getBuilding(plan.building)
	local w = warn(building, next.use)
	return {
		use = next.use,
		moved = changeTable(building, liveUse(plan).use, next.use),
		warning = w.warning,
		warningText = w.warningText,
		tight = w.tight,
	}
end

local function checkPlan(plan: SimPlan): CheckResult
	local building = Building.getBuilding(plan.building)
	local prices = building.prices
	local errors: { string } = {}
	local seen: { [string]: boolean } = {}
	local count: { [string]: number } = {}
	local price = 0
	local prep = plan.prep or {}
	local charges = plan.charges or {}

	local function member(id: string): Building.Member?
		local idx = building.index[id]
		if idx == nil then
			return nil
		end
		return building.members[idx]
	end

	for _, p in prep do
		local m = member(p.id)
		if not m then
			table.insert(errors, string.format("There is no part called %s.", p.id))
			continue
		end
		if not contains(m.prep, p.action) then
			table.insert(errors, string.format("%s: this cannot be done here.", m.name))
		else
			local tableForAction = if p.action == "remove" then prices.remove else prices.weaken
			price += tableForAction[m.kind]
		end
		if seen[p.id] then
			table.insert(errors, string.format("%s is prepared twice.", m.name))
		end
		seen[p.id] = true
	end

	local removed: { [string]: boolean } = {}
	for _, p in prep do
		if p.action == "remove" then
			local m = member(p.id)
			if m and contains(m.prep, "remove") then
				removed[p.id] = true
			end
		end
	end

	for _, c in charges do
		local m = member(c.id)
		if not m then
			table.insert(errors, string.format("There is no part called %s.", c.id))
			continue
		end
		if m.charges == 0 or removed[c.id] then
			table.insert(errors, string.format("%s takes no charge.", m.name))
		end
		if c.type ~= "cut" and c.type ~= "push" then
			table.insert(errors, string.format("%s: unknown charge.", m.name))
		else
			price += if c.type == "cut" then prices.cut else prices.push
		end
		local steps = c.delay / DELAY_STEP
		if not (c.delay >= 0 and c.delay <= MAX_DELAY) or math.abs(steps - jsRound(steps)) > 1e-6 then
			table.insert(errors, string.format("%s: the delay must be 0 to %d s in steps of %s.", m.name, MAX_DELAY, tostring(DELAY_STEP)))
		end
		local nextCount = (count[c.id] or 0) + 1
		count[c.id] = nextCount
		if nextCount == m.charges + 1 then
			table.insert(errors, string.format("%s has too many charges.", m.name))
		end
	end

	if plan.goal ~= nil and building.goals[plan.goal] == nil then
		table.insert(errors, "Unknown goal.")
	end

	local live = liveUse(if #errors > 0 then { building = plan.building, prep = {}, charges = {} } else plan)
	local w = warn(building, live.use)
	return {
		ok = #errors == 0,
		errors = errors,
		price = price,
		use = live.use,
		warning = w.warning,
		warningText = w.warningText,
		tight = w.tight,
	}
end

return {
	prepared = prepared,
	liveUse = liveUse,
	previewPrep = previewPrep,
	checkPlan = checkPlan,
}

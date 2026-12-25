--!strict
-- Pure failure order & timing stepper (no physics engine, no Rapier).
-- Mirrors pro/src/sim/run.js up to the moment support is lost ("release") or all charges/wear settle.
-- Produces the ordered list of failures/events: blast, held, wasted, creak, crack, fail, release.

local Building = require("./Building")
local Contract = require("./Contract")
local Plan = require("./Plan")
local Tune = require("./Tune")

local TICK_HZ = Contract.TICK_HZ
local DT = 1 / TICK_HZ
local LEAD = 30
local LOAD = Tune.LOAD

export type FailureEvent = {
	tick: number,
	type: string,
	member: string?,
	storey: number,
	use: number?,
}

export type FailureResult = {
	early: boolean,
	released: number,
	releaseTick: number?,
	ticks: number,
	events: { FailureEvent },
	failed: { { tick: number, member: string, how: string, storey: number } },
	use: { [string]: number },
}

local function jsRound(x: number): number
	return math.floor(x + 0.5)
end

local function traceFailures(plan: Plan.SimPlan): FailureResult
	local check = Plan.checkPlan(plan)
	if not check.ok then
		error(table.concat(check.errors, " "))
	end

	local building = Building.getBuilding(plan.building)
	local members = building.members
	local grid = building.grid
	local M = #members
	local S = grid.storeys
	local NZ = #grid.z
	local NODES = #grid.x * NZ
	local maxTicks = (18 + math.floor(grid.levels[S + 1] / 6)) * TICK_HZ
	local wideX = grid.x[#grid.x] - grid.x[1]
	local wideZ = grid.z[#grid.z] - grid.z[1]
	local bayX = wideX / (#grid.x - 1)
	local bayZ = wideZ / (NZ - 1)

	local load = Plan.prepared(plan)

	local charges: { { m: number, type: string, tick: number } } = {}
	for _, c in (plan.charges or {}) do
		local mIdx = building.index[c.id]
		if mIdx ~= nil then
			table.insert(charges, {
				m = mIdx,
				type = c.type,
				tick = LEAD + jsRound(c.delay * 10) * 6,
			})
		end
	end
	table.sort(charges, function(a: { m: number, type: string, tick: number }, b: { m: number, type: string, tick: number }): boolean
		if a.tick ~= b.tick then
			return a.tick < b.tick
		end
		if a.m ~= b.m then
			return a.m < b.m
		end
		return a.type < b.type
	end)
	local lastCharge = if #charges > 0 then charges[#charges].tick else LEAD

	local tick = 0
	local released = S
	local releaseTick: number? = nil
	local events: { FailureEvent } = {}
	local failed: { { tick: number, member: string, how: string, storey: number } } = {}
	local hurt: { number } = table.create(M, 0)
	local told: { number } = table.create(M, 0)

	local function pushEvent(typ: string, mId: string?, storey: number, useVal: number?)
		table.insert(events, {
			tick = tick,
			type = typ,
			member = mId,
			storey = storey,
			use = useVal,
		})
	end

	local function smash(mIdx: number, how: string)
		if load.gone[mIdx] ~= 0 then
			return
		end
		load.gone[mIdx] = 1
		local m = members[mIdx]
		table.insert(failed, {
			tick = tick,
			member = m.id,
			how = how,
			storey = m.storey,
		})
	end

	local function fire(c: { m: number, type: string, tick: number })
		local m = members[c.m]
		pushEvent("blast", m.id, m.storey, nil)
		if load.gone[c.m] ~= 0 then
			pushEvent("wasted", m.id, m.storey, nil)
			return
		end
		hurt[c.m] += 1
		local need = if load.weak[c.m] < 1 then 1 else m.charges
		if hurt[c.m] >= need then
			smash(c.m, "blast")
		else
			load.weak[c.m] *= 0.75
			pushEvent("held", m.id, m.storey, nil)
		end
		if c.type ~= "push" then
			return
		end
		local x = m.pos[1]
		local z = m.pos[3]
		for k, o in members do
			local dx = (o.pos[1] - x) / bayX
			local dz = (o.pos[3] - z) / bayZ
			local d = dx * dx + dz * dz
			if o.storey == m.storey and k ~= c.m and d < 2.2 then
				load.weak[k] *= 1 - LOAD.shake
			end
		end
	end

	local function loads()
		load.flow()
		for mIdx = 1, M do
			local u = load.use[mIdx]
			local m = members[mIdx]
			if u > 0.7 and told[mIdx] < 1 then
				told[mIdx] = 1
				pushEvent("creak", m.id, m.storey, u)
			end
			if u > 1 and told[mIdx] < 2 then
				told[mIdx] = 2
				pushEvent("crack", m.id, m.storey, u)
			end
		end
		for _, mIdx in load.wear(DT) do
			local m = members[mIdx]
			pushEvent("fail", m.id, m.storey, load.use[mIdx])
			smash(mIdx, "fail")
		end
		for s = 0, released - 1 do
			for n = 0, NODES - 1 do
				if load.loose[s * NODES + n + 1] ~= 0 then
					released = s
					releaseTick = tick
					pushEvent("release", nil, s, nil)
					return
				end
			end
		end
	end

	loads()
	local early = false
	for mIdx = 1, M do
		if load.use[mIdx] > 1 then
			early = true
			load.harm[mIdx] = 1
		end
	end

	local nextIdx = 1
	local done = false
	while not done do
		while nextIdx <= #charges and charges[nextIdx].tick <= tick do
			fire(charges[nextIdx])
			nextIdx += 1
		end
		loads()
		tick += 1
		local over = false
		for mIdx = 1, M do
			if load.use[mIdx] > 1 then
				over = true
				break
			end
		end
		if released < S then
			done = true
		elseif nextIdx > #charges and not over and tick > lastCharge + 1 then
			done = true
		elseif tick >= maxTicks then
			done = true
		end
	end

	local useOut: { [string]: number } = {}
	for i, m in members do
		useOut[m.id] = load.use[i]
	end

	return {
		early = early,
		released = released,
		releaseTick = releaseTick,
		ticks = tick,
		events = events,
		failed = failed,
		use = useOut,
	}
end

return {
	LEAD = LEAD,
	DT = DT,
	traceFailures = traceFailures,
}

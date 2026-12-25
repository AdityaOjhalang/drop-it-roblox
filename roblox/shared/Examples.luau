--!strict
-- Plans built from an idea. Delays in seconds, rounded to 0.1.
-- Ported from pro/src/sim/examples.js (commit 4a67d1f) and examples-brick.js (commit 6a63886).

export type PrepStep = {
	id: string,
	action: string,
}

export type ChargeStep = {
	id: string,
	type: string,
	delay: number,
}

export type SimPlan = {
	building: string?,
	goal: string?,
	prep: { PrepStep },
	charges: { ChargeStep },
}

local L = { "A", "B", "C", "D", "E", "F" }

local function r(t: number): number
	return math.floor(t * 10 + 0.5) / 10
end

local function col(x: string, z: number, s: number, t: number, typ: string?): ChargeStep
	return {
		id = string.format("%s%d-%d", x, z, s),
		type = typ or "cut",
		delay = r(t),
	}
end

local function isCore(x: string, z: number): boolean
	return (x == "D" or x == "E") and (z == 2 or z == 3)
end

local function each(f: (x: string, z: number, i: number) -> ChargeStep?): { ChargeStep }
	local out: { ChargeStep } = {}
	for i0 = 0, #L - 1 do
		local x = L[i0 + 1]
		for z = 1, 4 do
			if not isCore(x, z) then
				local step = f(x, z, i0)
				if step then
					table.insert(out, step)
				end
			end
		end
	end
	return out
end

local function cores(s: number, t1: number, t2: number): { ChargeStep }
	return {
		{ id = string.format("K1-%d", s), type = "cut", delay = r(t1) },
		{ id = string.format("K2-%d", s), type = "cut", delay = r(t2) },
	}
end

local function appendAll<T>(dst: { T }, src: { T })
	for _, v in src do
		table.insert(dst, v)
	end
end

local function corePrep(s: number): { PrepStep }
	return {
		{ id = string.format("S-%d", s), action = "remove" },
		{ id = string.format("K1-%d", s), action = "weaken" },
		{ id = string.format("K2-%d", s), action = "weaken" },
	}
end

local function fold(opts: { up: number?, step: number?, lag: number?, out: number?, core: { number }? }?): SimPlan
	local up: number = if opts and opts.up ~= nil then opts.up else 2
	local step: number = if opts and opts.step ~= nil then opts.step else 0.5
	local lag: number = if opts and opts.lag ~= nil then opts.lag else 0.3
	local out: number = if opts and opts.out ~= nil then opts.out else 0.3
	local coreList: { number } = if opts and opts.core ~= nil then opts.core else { 0, 1, 2, 3, 4, 5 }

	local function at(i: number, z: number): number
		return (math.abs(i - 2.5) - 0.5) * step + (math.abs(z - 2.5) - 0.5) * out
	end

	local prep: { PrepStep } = {}
	for _, s in coreList do
		appendAll(prep, corePrep(s))
	end

	local charges: { ChargeStep } = {}
	appendAll(charges, each(function(x, z, i)
		return col(x, z, 0, at(i, z))
	end))
	appendAll(charges, cores(0, 0, 0))
	appendAll(charges, each(function(x, z, i)
		if z == 2 or z == 3 then
			return col(x, z, up, at(i, z) + lag)
		end
		return nil
	end))
	appendAll(charges, cores(up, lag, lag))

	return {
		goal = "footprint",
		prep = prep,
		charges = charges,
	}
end

-- Middle first on the ground floor only: cheaper, so that all protections fit into the budget
local function foldGround(): SimPlan
	local p = fold({ core = { 0, 2, 4, 5 } })
	local charges: { ChargeStep } = {}
	for _, c in p.charges do
		if string.sub(c.id, -2) == "-0" then
			table.insert(charges, c)
		end
	end
	return { goal = p.goal, prep = p.prep, charges = charges }
end

local function lay(opts: { step: number?, back: boolean? }?): SimPlan
	local step: number = if opts and opts.step ~= nil then opts.step else 0.8
	local back: boolean = if opts and opts.back ~= nil then opts.back else false

	local charges: { ChargeStep } = {}
	appendAll(charges, each(function(x, z)
		if z > 1 or back then
			return col(x, z, 0, (4 - z) * step)
		end
		return nil
	end))
	appendAll(charges, cores(0, 2 * step, step))

	return {
		goal = "carpark",
		prep = corePrep(0),
		charges = charges,
	}
end

local function wedge(opts: { step: number?, back: boolean? }?): SimPlan
	local step: number = if opts and opts.step ~= nil then opts.step else 0.6
	local p = lay(opts)
	for _, s in { 1, 2 } do
		for _, x in L do
			local zs = if s == 1 then { 4, 3 } else { 4 }
			for _, z in zs do
				if not isCore(x, z) then
					table.insert(p.charges, col(x, z, s, (4 - z) * step))
				end
			end
		end
	end
	appendAll(p.prep, corePrep(1))
	table.insert(p.charges, { id = "K2-1", type = "cut", delay = r(step) })
	return p
end

local function few(list: { string }?): SimPlan
	local items = list or { "B4", "C4", "B3" }
	local charges: { ChargeStep } = {}
	for k = 0, #items - 1 do
		local c = items[k + 1]
		local x = string.sub(c, 1, 1)
		local z = tonumber(string.sub(c, 2, 2)) :: number
		table.insert(charges, col(x, z, 0, k * 0.3))
	end
	return {
		goal = "footprint",
		prep = {},
		charges = charges,
	}
end

local function noCore(opts: { step: number? }?): SimPlan
	local step: number = if opts and opts.step ~= nil then opts.step else 0.4
	return {
		goal = "footprint",
		prep = {},
		charges = each(function(x, z, i)
			return col(x, z, 0, math.max(math.abs(i - 2.5) - 0.5, math.abs(z - 2.5) - 0.5) * step)
		end),
	}
end

local function rough(opts: { step: number? }?): SimPlan
	local p = noCore(opts)
	appendAll(p.charges, cores(0, 0, 0))
	appendAll(p.charges, cores(0, 0, 0))
	return p
end

local function atOnce(plan: SimPlan): SimPlan
	local charges: { ChargeStep } = {}
	for _, c in plan.charges do
		table.insert(charges, { id = c.id, type = c.type, delay = 0 })
	end
	return {
		building = plan.building,
		goal = plan.goal,
		prep = plan.prep,
		charges = charges,
	}
end

-- Brick House ---------------------------------------------------------------------------------
local WALLS = {
	{ "WA1", 0 }, { "WA2", 0 }, { "WB1", 1 }, { "WB2", 1 }, { "WC2", 2 }, { "WD2", 3 }, { "WE1", 4 }, { "WE2", 4 }, { "WF1", 5 }, { "WF2", 5 },
} :: { { any } }

local function cut(id: string, s: number, t: number): ChargeStep
	return { id = string.format("%s-%d", id, s), type = "cut", delay = r(math.max(0, t)) }
end

-- All carrying walls of one floor. when(i): delay of axis i (0 = A, left). core: delay of the core, nil: no charges on it
local function storey(s: number, when: (i: number) -> number, core: number?): { ChargeStep }
	local out: { ChargeStep } = {}
	for _, w in WALLS do
		table.insert(out, cut(w[1], s, when(w[2])))
	end
	if core then
		table.insert(out, cut("K1", s, core))
		table.insert(out, cut("K2", s, core))
	end
	return out
end

local function brick(goal: string, weak: { number }, charges: { ChargeStep }): SimPlan
	local prep: { PrepStep } = {}
	for _, s in weak do
		appendAll(prep, corePrep(s))
	end
	return { building = "brick-house", goal = goal, prep = prep, charges = charges }
end

-- Middle first on the ground floor. The core is weakened there and from the 6th floor up: the floors between get crushed anyway.
local function brickMiddle(goal: string?): SimPlan
	return brick(goal or "footprint", { 0, 6, 7, 8, 9, 10, 11 }, storey(0, function(i)
		return (math.abs(i - 2.5) - 0.5) * 0.7
	end, 0))
end

-- Without a look at the loads: the long walls in the middle look like the ones that carry.
local function brickLong(): SimPlan
	return brick("footprint", { 0 }, {
		cut("L1", 0, 0.4), cut("L2", 0, 0), cut("L3", 0, 0), cut("L4", 0, 0.4), cut("K1", 0, 0), cut("K2", 0, 0),
	})
end

-- Every carrying wall of the ground floor, middle first. Nobody touched the core.
local function brickNoCore(): SimPlan
	return brick("footprint", {}, storey(0, function(i)
		return (math.abs(i - 2.5) - 0.5) * 0.5
	end))
end

-- Right end first, then wall by wall towards the left. The left end wall stays as the hinge.
local function brickRight(): SimPlan
	local charges: { ChargeStep } = {}
	for _, c in storey(0, function(i)
		return (5 - i) * 0.4
	end, 0.6) do
		if string.sub(c.id, 2, 2) ~= "A" then
			table.insert(charges, c)
		end
	end
	return brick("away", { 0 }, charges)
end

local examples = {
	allAtOnce = atOnce(rough()),
	middleFirst = rough(),
	foldWell = fold(),
	carpark = lay(),
}

return {
	corePrep = corePrep,
	fold = fold,
	foldGround = foldGround,
	lay = lay,
	wedge = wedge,
	few = few,
	noCore = noCore,
	rough = rough,
	atOnce = atOnce,
	brickMiddle = brickMiddle,
	brickLong = brickLong,
	brickNoCore = brickNoCore,
	brickRight = brickRight,
	examples = examples,
}

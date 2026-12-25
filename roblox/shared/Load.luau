--!strict
-- The load rules. Plain arithmetic: no physics engine, no time, no random numbers.
-- Ported from pro/src/sim/load.js (commit 15f5a85).
-- Storey by storey from the top: every crossing of two axes (a node) receives the weight from above and hands it down.
-- Arrays are 1-based; node ids n (0..N-1), storey s (0..S-1) and l = s * N + n stay 0-based to match JavaScript.

local Building = require("./Building")
local Tune = require("./Tune")

local LOAD = Tune.LOAD
local G = 9.81

export type Load = {
	gone: { number },
	weak: { number },
	harm: { number },
	press: { number },
	sink: { number },
	carries: { number },
	use: { number },
	loose: { number },
	given: { [number]: { number } },
	strength: (i: number) -> number,
	flow: () -> Load,
	wear: (dt: number) -> { number },
	oneLine: (s: number) -> boolean,
}

local function fill(count: number, value: number): { number }
	local out: { number } = table.create(count, value)
	return out
end

local function createLoad(building: Building.Building): Load
	local members = building.members
	local bodies = building.bodies
	local grid = building.grid
	local M = #members
	local S = grid.storeys
	local nz = #grid.z
	local N = #grid.x * nz

	local index: { [string]: number } = {}
	for i, m in members do
		index[m.id] = i
	end

	local stair: { number } = table.create(M, 0)
	for i, m in members do
		if m.kind == "core" and m.stair ~= nil then
			local si = index[m.stair]
			stair[i] = if si ~= nil then si else 0
		end
	end

	local own: { { number } } = {}
	for l = 1, S * N do
		own[l] = {}
	end
	local floorList: { { number } } = {}
	local floorsOf: { { number } } = {}
	for s = 1, S do
		floorList[s] = {}
		floorsOf[s] = {}
	end

	for i, m in members do
		for _, n in m.nodes do
			table.insert(own[m.storey * N + n + 1], i)
		end
		if #m.nodes > 0 then
			table.insert(floorList[m.storey + 1], i)
		end
	end

	for i, b in bodies do
		if b.kind == "slab" then
			table.insert(floorsOf[b.storey + 1], i)
		end
	end

	local function floorDiv(n: number): number
		return (n - n % nz) / nz
	end

	local function near(a: number, b: number): number
		local dx = floorDiv(a) - floorDiv(b)
		local dz = a % nz - b % nz
		return dx * dx + dz * dz
	end

	local gone = fill(M, 0)
	local weak = fill(M, 1)
	local harm = fill(M, 0)
	local press = fill(#bodies, 1)
	local sink = fill(S * N, 0)
	local carries = fill(M, 0)
	local use = fill(M, 0)
	local loose = fill(S * N, 0)
	local given: { [number]: { number } } = {}

	local load: Load

	local function strength(i: number): number
		local m = members[i]
		if gone[i] ~= 0 then
			return 0
		end
		local si = stair[i]
		local help = if si > 0 and gone[si] == 0 then 1 + LOAD.stairHelp else 1
		return m.strength * weak[i] * help
	end

	local function flow(): Load
		for i = 1, M do
			carries[i] = 0
		end
		for l = 1, S * N do
			loose[l] = 0
		end
		table.clear(given)

		local arrive: { number } = fill(N, 0)
		for s = S - 1, 0, -1 do
			for _, b in floorsOf[s + 1] do
				local bd = bodies[b]
				local q = bd.mass * press[b] / 4
				for _, n in bd.nodes do
					arrive[n + 1] += q
				end
			end

			local lost: { { l: number, help: { { m: number, w: number } } } } = {}
			for n = 0, N - 1 do
				local l = s * N + n
				-- 1. straight down, shared by strength
				local sum = 0
				for _, m in own[l + 1] do
					if gone[m] == 0 and members[m].kind ~= "partition" then
						sum += strength(m) / #members[m].nodes
					end
				end
				if sum > 0 then
					for _, m in own[l + 1] do
						if gone[m] == 0 and members[m].kind ~= "partition" then
							carries[m] += arrive[n + 1] * strength(m) / #members[m].nodes / sum
						end
					end
				else
					-- 2. the support is gone: over to the neighbours, strong ones take more, far ones much less
					local help: { { m: number, w: number } } = {}
					for _, m in floorList[s + 1] do
						if gone[m] == 0 and members[m].kind ~= "partition" then
							local d = 99
							local at = 0
							for _, o in members[m].nodes do
								local nd = near(n, o)
								if nd < d then
									d = nd
									at = o
								end
							end
							if d <= LOAD.reach * LOAD.reach and math.abs(sink[l + 1] - sink[s * N + at + 1]) <= LOAD.fallApart then
								local md = math.max(d, 0.5)
								local w = strength(m) / (md * md)
								table.insert(help, { m = m, w = w })
								sum += w
							end
						end
					end
					table.insert(lost, { l = l, help = help })
					if #help == 0 then
						loose[l + 1] = 1
					else
						local ids: { number } = {}
						for _, h in help do
							carries[h.m] += arrive[n + 1] * h.w / sum
							table.insert(ids, h.m)
						end
						given[l] = ids
					end
				end
			end

			-- 3. what a member carries, and its own weight, goes on to the storey below
			arrive = fill(N, 0)
			for _, m in floorList[s + 1] do
				if gone[m] ~= 0 then
					use[m] = -1
				else
					local b = members[m].body
					local all = carries[m] + bodies[b].mass * press[b]
					use[m] = carries[m] / strength(m)
					local share = all / #members[m].nodes
					for _, n in members[m].nodes do
						arrive[n + 1] += share
					end
				end
			end

			-- a gap next to an overloaded support is not safe either
			for _, entry in lost do
				for _, h in entry.help do
					if use[h.m] > 1 then
						loose[entry.l + 1] = 1
						break
					end
				end
			end
		end

		for i = 1, M do
			local si = stair[i]
			if si > 0 then
				use[si] = if gone[si] ~= 0 then -1 else math.min(1, math.max(0, use[i]) * 0.5)
			end
		end
		return load
	end

	-- Do all supports that are left in a storey stand in one row? Then the building turns on them like a door on its hinge.
	local function oneLine(s: number): boolean
		local x = -1
		local z = -1
		local sameX = true
		local sameZ = true
		local count = 0
		for _, m in floorList[s + 1] do
			if gone[m] == 0 and members[m].kind ~= "partition" then
				for _, n in members[m].nodes do
					if count == 0 then
						x = floorDiv(n)
						z = n % nz
					end
					count += 1
					if floorDiv(n) ~= x then
						sameX = false
					end
					if n % nz ~= z then
						sameZ = false
					end
				end
			end
		end
		return count > 1 and (sameX or sameZ)
	end

	-- Over 100 % a member wears out. Returns the ones that give way in this step.
	local function wear(dt: number): { number }
		local out: { number } = {}
		local line: { boolean } = table.create(S, false)
		for s = 0, S - 1 do
			line[s + 1] = oneLine(s)
		end
		for i = 1, M do
			if gone[i] == 0 and use[i] > 1 then
				local div = if line[members[i].storey + 1] then LOAD.hinge else 1
				harm[i] += dt * math.min((use[i] - 1) / LOAD.crush, 1 / LOAD.quickest) / div
				if harm[i] >= 1 then
					table.insert(out, i)
				end
			end
		end
		return out
	end

	load = {
		gone = gone,
		weak = weak,
		harm = harm,
		press = press,
		sink = sink,
		carries = carries,
		use = use,
		loose = loose,
		given = given,
		strength = strength,
		flow = flow,
		wear = wear,
		oneLine = oneLine,
	}
	return load
end

return {
	G = G,
	createLoad = createLoad,
}

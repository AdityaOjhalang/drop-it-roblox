--!strict
-- Painting the wave: a brush stroke over the floor plan becomes delays. Plain arithmetic.
-- Ported from pro/src/game/wave.js.

local Contract = require("./Contract")

local DELAY_STEP = Contract.DELAY_STEP
local MAX_DELAY = Contract.MAX_DELAY

export type Point2 = { number }
export type Point3 = { number }

export type WaveCharge = {
	id: string,
	type: string,
	base: number,
}

local function jsRound(x: number): number
	return math.floor(x + 0.5)
end

local function hypot(dx: number, dz: number): number
	return math.sqrt(dx * dx + dz * dz)
end

local function snapDelay(s: number): number
	local clamped = math.min(MAX_DELAY, math.max(0, s))
	return jsRound(clamped / DELAY_STEP) / jsRound(1 / DELAY_STEP)
end

-- Distance along the polyline to the point of it that is closest to p.
local function along(stroke: { Point2 }, p: Point2): number
	local best = math.huge
	local at = 0
	local run = 0
	for i = 1, #stroke - 1 do
		local ax = stroke[i][1]
		local az = stroke[i][2]
		local bx = stroke[i + 1][1]
		local bz = stroke[i + 1][2]
		local dx = bx - ax
		local dz = bz - az
		local len = hypot(dx, dz)
		if len == 0 then
			continue
		end
		local t = math.min(1, math.max(0, ((p[1] - ax) * dx + (p[2] - az) * dz) / (len * len)))
		local d = hypot(p[1] - ax - dx * t, p[2] - az - dz * t)
		if d < best - 1e-9 then
			best = d
			at = run + t * len
		end
		run += len
	end
	return at
end

-- mode: 'start' runs in circles from the first point; 'along' follows the stroke.
local function wave(stroke: { Point2 }, mode: string?, perMetre: number?): (x: number, z: number) -> number
	local m = mode or "start"
	local pm = if perMetre ~= nil then perMetre else 0.1
	local sx = stroke[1][1]
	local sz = stroke[1][2]
	if m == "start" or #stroke < 2 then
		return function(x: number, z: number): number
			return hypot(x - sx, z - sz) * pm
		end
	end
	return function(x: number, z: number): number
		return along(stroke, { x, z }) * pm
	end
end

-- Sets the base time of every charge from the stroke. The first charge the wave reaches is 0.
local function paint(
	charges: { WaveCharge },
	posOf: (id: string) -> Point3,
	stroke: { Point2 },
	mode: string?,
	perMetre: number?
): { WaveCharge }
	local f = wave(stroke, mode, perMetre)
	local times: { number } = {}
	local first = math.huge
	for i, c in charges do
		local p = posOf(c.id)
		local t = f(p[1], p[3])
		times[i] = t
		if t < first then
			first = t
		end
	end
	if #times == 0 then
		first = 0
	end
	local out: { WaveCharge } = {}
	for i, c in charges do
		table.insert(out, {
			id = c.id,
			type = c.type,
			base = snapDelay(times[i] - first),
		})
	end
	return out
end

-- The delay that is fired: base time plus the extra time of the floor (storey is 0-based).
local function delayOf(charge: WaveCharge, floorExtra: { number }, storey: number?): number
	local extra = 0
	if storey ~= nil then
		local v = floorExtra[storey + 1]
		if v ~= nil then
			extra = v
		end
	end
	return snapDelay(charge.base + extra)
end

return {
	snapDelay = snapDelay,
	wave = wave,
	paint = paint,
	delayOf = delayOf,
}

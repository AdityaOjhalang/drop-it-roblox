--!strict
-- The level table and job definitions.
-- Data comes from generated JobsData.luau (from pro/src/game/levels.js).

local Building = require("./Building")
local Examples = require("./Examples")
local JobsData = require("./JobsData")
local Wave = require("./Wave")

export type GamePlan = {
	goal: string?,
	prep: { Examples.PrepStep },
	charges: { Wave.WaveCharge },
	floorExtra: { number },
}

export type LevelPrices = {
	wrap: number,
	screen: number,
	water: number,
	window: number,
	dust: number,
	damage: number,
	bet: number,
	extraRound: number,
	ball: number,
}

export type WishStats = {
	spent: number,
	charges: number,
}

export type TaughtSpec = {
	plan: () -> GamePlan,
	ownCharges: number,
}

export type Job = {
	id: string,
	goal: string,
	title: string,
	client: string,
	place: string,
	brief: string,
	wish: string,
	wishMet: (m: WishStats) -> boolean,
	budget: number,
	fee: number,
	need: number,
	taught: TaughtSpec?,
	hints: { [string]: string }?,
}

export type Level = {
	id: string,
	name: string,
	blurb: string,
	building: () -> Building.Building,
	floors: { string },
	neighbour: string,
	front: string,
	mentor: string,
	prices: LevelPrices,
	jobs: { Job },
}

-- A plan of the simulation (delays) as the game keeps it (a time from the brush plus a time per floor).
local function fromSim(p: Examples.SimPlan, storeys: number): GamePlan
	local prep: { Examples.PrepStep } = {}
	for _, o in p.prep do
		table.insert(prep, { id = o.id, action = o.action })
	end
	local charges: { Wave.WaveCharge } = {}
	for _, c in p.charges do
		table.insert(charges, { id = c.id, type = c.type, base = c.delay })
	end
	local floorExtra: { number } = table.create(storeys, 0)
	return {
		goal = p.goal,
		prep = prep,
		charges = charges,
		floorExtra = floorExtra,
	}
end

local function emptyPlan(goal: string, storeys: number): GamePlan
	return {
		goal = goal,
		prep = {},
		charges = {},
		floorExtra = table.create(storeys, 0),
	}
end

local function makeWishFn(rule: { kind: string, max: number }): (m: WishStats) -> boolean
	if rule.kind == "spent" then
		return function(m: WishStats): boolean
			return m.spent <= rule.max
		end
	elseif rule.kind == "charges" then
		return function(m: WishStats): boolean
			return m.charges <= rule.max
		end
	end
	error("Unknown wish rule kind: " .. rule.kind)
end

local LEVELS: { Level } = {}
local rawLevels: { any } = JobsData.LEVELS
local wishRules: { [string]: { kind: string, max: number } } = JobsData.wishRules :: any

for _, raw in rawLevels do
	local buildingId: string = raw.buildingId
	local function getB(): Building.Building
		return Building.getBuilding(buildingId)
	end
	local jobs: { Job } = {}
	for _, rj in raw.jobs do
		local rule = wishRules[rj.id]
		if not rule then
			error("Missing wish rule for job " .. tostring(rj.id))
		end
		local taught: TaughtSpec? = nil
		if rj.taught ~= nil then
			local planKey: string = rj.taught.planKey
			local ownCharges: number = rj.taught.ownCharges
			local examplesMap: { [string]: Examples.SimPlan } = Examples.examples :: any
			local srcPlan = examplesMap[planKey]
			taught = {
				plan = function(): GamePlan
					return fromSim(srcPlan, getB().grid.storeys)
				end,
				ownCharges = ownCharges,
			}
		end
		table.insert(jobs, {
			id = rj.id,
			goal = rj.goal,
			title = rj.title,
			client = rj.client,
			place = rj.place,
			brief = rj.brief,
			wish = rj.wish,
			wishMet = makeWishFn(rule),
			budget = rj.budget,
			fee = rj.fee,
			need = rj.need,
			taught = taught,
			hints = rj.hints,
		})
	end
	table.insert(LEVELS, {
		id = raw.id,
		name = raw.name,
		blurb = raw.blurb,
		building = getB,
		floors = raw.floors,
		neighbour = raw.neighbour,
		front = raw.front,
		mentor = raw.mentor,
		prices = raw.prices,
		jobs = jobs,
	})
end

local function findLevel(id: string?): Level
	if id ~= nil then
		for _, lvl in LEVELS do
			if lvl.id == id then
				return lvl
			end
		end
	end
	return LEVELS[1]
end

return {
	LEVELS = LEVELS,
	findLevel = findLevel,
	fromSim = fromSim,
	emptyPlan = emptyPlan,
}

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

export type UnlockSpec = {
	key: string,
	minStars: number,
	text: string,
}

export type Job = {
	id: string,
	goal: string,
	title: string,
	client: string,
	place: string,
	brief: string,
	wish: string,
	wishMaxSpent: number?,
	wishMaxCharges: number?,
	wishMet: (m: WishStats) -> boolean,
	budget: number,
	fee: number,
	need: number,
	maxHeightPct: number?,
	taught: TaughtSpec?,
	start: (() -> GamePlan)?,
	startNote: string?,
	intro: string?,
	hintNotes: { string }?,
	waveMode: string?,
	rowStep: number?,
	cuts: { number }?,
	wait: number?,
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
	unlock: UnlockSpec?,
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

local function clonePlan(src: any): GamePlan
	local prep: { Examples.PrepStep } = {}
	for _, o in src.prep do
		table.insert(prep, { id = o.id, action = o.action })
	end
	local charges: { Wave.WaveCharge } = {}
	for _, c in src.charges do
		table.insert(charges, { id = c.id, type = c.type, base = c.base })
	end
	local floorExtra: { number } = table.clone(src.floorExtra)
	return {
		goal = src.goal,
		prep = prep,
		charges = charges,
		floorExtra = floorExtra,
	}
end

for _, raw in rawLevels do
	local buildingId: string = raw.buildingId
	local function getB(): Building.Building
		return Building.getBuilding(buildingId)
	end
	local jobs: { Job } = {}
	for _, rj in raw.jobs do
		local ruleKey = raw.id .. ":" .. rj.id
		local rule = wishRules[ruleKey]
		if not rule then
			error("Missing wish rule for job " .. ruleKey)
		end
		local taught: TaughtSpec? = nil
		if rj.taught ~= nil then
			local srcPlan = rj.taught.plan
			local ownCharges: number = rj.taught.ownCharges
			taught = {
				plan = function(): GamePlan
					return clonePlan(srcPlan)
				end,
				ownCharges = ownCharges,
			}
		end
		local startFn: (() -> GamePlan)? = nil
		if rj.start ~= nil then
			local srcPlan = rj.start
			startFn = function(): GamePlan
				return clonePlan(srcPlan)
			end
		end
		table.insert(jobs, {
			id = rj.id,
			goal = rj.goal,
			title = rj.title,
			client = rj.client,
			place = rj.place,
			brief = rj.brief,
			wish = rj.wish,
			wishMaxSpent = rj.wishMaxSpent,
			wishMaxCharges = rj.wishMaxCharges,
			wishMet = makeWishFn(rule),
			budget = rj.budget,
			fee = rj.fee,
			need = rj.need,
			maxHeightPct = rj.maxHeightPct,
			taught = taught,
			start = startFn,
			startNote = rj.startNote,
			intro = rj.intro,
			hintNotes = rj.hintNotes,
			waveMode = rj.waveMode,
			rowStep = rj.rowStep,
			cuts = rj.cuts,
			wait = rj.wait,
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
		unlock = raw.unlock,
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

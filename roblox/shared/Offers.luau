--!strict
-- What the players can choose here: houses and jobs, and the plans for each of them. Server and clients use the same list,
-- so a request needs only two small numbers: which entry, which plan.
local Examples = require("./Examples")

export type Offer = {
	name: string, -- of the plan
	about: string,
	plan: () -> Examples.SimPlan,
}
export type Entry = {
	level: string, -- id in Jobs.LEVELS
	job: string,
	number: number, -- job 1 or 2 of this house
	plans: { Offer },
}

local OFFERS: { Entry } = {
	{
		level = "harbour",
		job = "footprint",
		number = 1,
		plans = {
			{ name = "Middle first", about = "The middle goes first and pulls the sides in.", plan = function()
				return Examples.fold({ core = { 0, 2, 4, 5 } }) -- weak on every floor costs more than the budget
			end },
			{ name = "Too few", about = "Three columns at the front. Is that enough?", plan = function()
				return Examples.few()
			end },
		},
	},
	{
		level = "harbour",
		job = "carpark",
		number = 2,
		plans = {
			{ name = "Front first", about = "It leans over the front and lies down in the car park.", plan = function()
				return Examples.lay({ step = 0.5 }) -- with 12 charges (the wish) it did not lie down reliably: HIDDEN.md
			end },
		},
	},
	{
		level = "brick",
		job = "footprint",
		number = 1,
		plans = {
			{ name = "Long walls", about = "The plan on the desk. Do these walls carry anything?", plan = Examples.brickLong },
			{ name = "Middle first", about = "The walls across the house, middle first. Core made weak.", plan = function()
				return Examples.brickMiddle()
			end },
			{ name = "Core forgotten", about = "All walls of one floor, but nobody touched the core.", plan = Examples.brickNoCore },
		},
	},
	{
		level = "brick",
		job = "away",
		number = 2,
		plans = {
			{ name = "Right end first", about = "Wall by wall to the left. The left end wall is the hinge.", plan = Examples.brickRight },
			{ name = "Middle again", about = "The good plan of job 1. Does it help here?", plan = function()
				return Examples.brickMiddle("away")
			end },
		},
	},
}

return OFFERS

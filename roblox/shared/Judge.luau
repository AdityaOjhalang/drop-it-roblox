--!strict
-- The stars of a fall in Roblox. The rules are those of the web version (Rules.score), but with limits of our own: the
-- physics of Roblox differs from the web and a little from run to run, and that must not decide about a star. Each limit
-- lies in the gap between the good and the bad plans, measured in the setup of the game (HIDDEN.md).
local Building = require("./Building")
local Examples = require("./Examples")
local Jobs = require("./Jobs")
local Rules = require("./Rules")

export type Limit = {
	need: number, -- % of the rubble in the zone, at least
	maxHeightPct: number?, -- the pile in % of the height of the house, at most (nil: does not count)
}
export type Fall = {
	inZonePct: number,
	fallenPct: number,
	heightLeftPct: number,
	early: boolean,
	neighbours: { { hit: number } }, -- how hard each neighbour was hit
	price: number,
	advice: string,
}

-- Every plan is fired with all protections, paid from the budget by the rules of the web. (Closing the street is free there.)
local PROTECT: Rules.Protect = { wrap = true, screen = true, water = true }
local HIT = 0.5 -- a softer touch is not a damage (web: 0.1). Harmless falls here come to 0.3, real hits to 1
local LIMITS: { [string]: Limit } = {
	["harbour footprint"] = { need = 80 },
	["harbour carpark"] = { need = 50 },
	["brick footprint"] = { need = 80, maxHeightPct = 32 },
	["brick away"] = { need = 66 },
}

local function whole(x: number): string
	return string.format("%d", math.floor(x + 0.5))
end

--- goal, wish and clean street, and for each of them one sentence with the limit that counts here
local function judge(level: Jobs.Level, job: Jobs.Job, plan: Examples.SimPlan, building: Building.Building, fall: Fall)
	local limit = LIMITS[`{level.id} {job.id}`]
	local here = table.clone(job)
	here.need, here.maxHeightPct = limit.need, limit.maxHeightPct
	local hits = 0
	for _, n in fall.neighbours do
		hits += if n.hit > HIT then 1 else 0
	end
	local score = Rules.score(here, Jobs.fromSim(plan, building.grid.storeys), plan.charges, PROTECT, {
		inZonePct = fall.inZonePct,
		fallenPct = fall.fallenPct,
		heightLeftPct = fall.heightLeftPct,
		early = fall.early,
		neighbours = hits,
		betPct = 0,
		betPays = false,
		price = fall.price,
	}, level.prices)
	local inZone = fall.inZonePct >= limit.need
	-- never "80 %, 80 % needed" without the star
	local share = if inZone then whole(fall.inZonePct) else string.format("%d", math.min(math.floor(fall.inZonePct + 0.5), limit.need - 1))
	local goal: string
	if not score.down then
		goal = "Goal: no. Most of the house still stands."
	else
		goal = `Goal: {if score.goal then "yes" else "no"}. {share} % lies in the zone, {limit.need} % needed.`
		if limit.maxHeightPct then
			local pile = if score.pileOk then whole(math.min(fall.heightLeftPct, limit.maxHeightPct)) else string.format("%d", math.max(math.floor(fall.heightLeftPct + 0.5), limit.maxHeightPct + 1))
			goal ..= ` The pile is {pile} % as high as the house, {limit.maxHeightPct} % allowed.`
		end
	end
	local street = if score.windows > 0 or hits > 0
		then `Clean street: no. {score.windows} window{if score.windows == 1 then "" else "s"} broke{if hits > 0 then ", and rubble hit a neighbour" else ""}.`
		elseif not score.goal then "Clean street: only counts with the goal."
		else "Clean street: yes."
	local wish = `Wish: {if score.wish then "yes" elseif score.wishRaw then "only counts with the goal" else "no"}. {job.wish}`
	-- the advice comes from the web's explanation and knows only the web's limits
	local advice = fall.advice
	if score.goal and (advice == "Too much rubble is outside the zone." or advice == "Bring more of the rubble into the zone.") then
		advice = ""
	elseif hits == 0 and string.find(advice, "eighbour") then
		advice = ""
	elseif score.down and not inZone and advice == "" then
		advice = "Bring more of the rubble into the zone."
	end
	return { score = score, goal = goal, street = street, wish = wish, advice = advice }
end

return { LIMITS = LIMITS, PROTECT = PROTECT, judge = judge }

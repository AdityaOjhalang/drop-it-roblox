-- Judge: what the sheet says must fit the stars, exactly at each limit and just under it. Rules.luau keeps the web's limits.
local Jobs = require("../shared/Jobs")
local Judge = require("../shared/Judge")
local Offers = require("../shared/Offers")
local count = 0
for _, e in Offers do
	local level = Jobs.findLevel(e.level)
	local job, limit = level.jobs[e.number], Judge.LIMITS[`{e.level} {e.job}`]
	assert(limit, "no limits for " .. e.level .. " " .. e.job)
	local need = job.need
	local plan = e.plans[1].plan()
	for _, off in { 0, -0.01, -0.4, -5 } do
		local j = Judge.judge(level, job, plan, level.building(), {
			inZonePct = limit.need + off, fallenPct = 100, heightLeftPct = 10, early = false, neighbours = { { hit = 0.3 } }, price = 1000,
			advice = "Too much rubble is outside the zone.",
		})
		assert(j.score.goal == (off == 0), `{e.level} {e.job} at {off}: goal {j.score.goal}`)
		local said = tonumber(string.match(j.goal, "(%d+) %% lies")) :: number
		assert((said >= limit.need) == j.score.goal, j.goal)
		assert((j.advice == "") == j.score.goal, j.advice)
		assert(not string.find(j.street, "neighbour"), j.street)
		count += 1
	end
	assert(job.need == need, "the limits of the web were changed")
	for _, o in e.plans do
		assert(o.plan().goal == job.goal)
	end
end
-- the pile: "32 %, 32 % allowed" only with the star
local level = Jobs.findLevel("brick")
local plan = Offers[3].plans[2].plan()
local max = Judge.LIMITS["brick footprint"].maxHeightPct :: number
for _, h in { max - 0.4, max, max + 0.4 } do
	local j = Judge.judge(level, level.jobs[1], plan, level.building(), { inZonePct = 95, fallenPct = 100, heightLeftPct = h, early = false, neighbours = {}, price = 1000, advice = "" })
	local said = tonumber(string.match(j.goal, "pile is (%d+) %%")) :: number
	assert((said <= max) == j.score.goal, j.goal)
end
print(`judge ok: {count} cases`)

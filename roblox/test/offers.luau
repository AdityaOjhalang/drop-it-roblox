-- Every plan the players can choose is a plan the rules accept, for the right house and goal, and inside the budget. Two
-- plans of Brick House are also in the comparison with the web version: they must be the same there.
local Jobs = require("../shared/Jobs")
local Judge = require("../shared/Judge")
local Offers = require("../shared/Offers")
local Plan = require("../shared/Plan")
local Rules = require("../shared/Rules")
local data = require("./plans")

local function key(plan: any): string
	local list = {}
	for _, o in plan.prep do
		table.insert(list, `{o.id} {o.action}`)
	end
	for _, c in plan.charges do
		table.insert(list, `{c.id} {c.type} {math.round(c.delay * 10)}`)
	end
	table.sort(list)
	return `{plan.building} {plan.goal} {table.concat(list, ",")}`
end
local web = {}
for _, p in (data :: any).plans do
	web[key(p.plan)] = p.label
end
local count, same = 0, {}
for _, e in Offers do
	local level = Jobs.findLevel(e.level)
	assert(level.id == e.level, e.level)
	local job = level.jobs[e.number]
	assert(job.id == e.job, e.job)
	assert(#e.plans >= 1 and #e.plans <= 3, "the screen has room for three plans")
	for _, o in e.plans do
		local plan = o.plan()
		plan.building = level.building().id
		local check = Plan.checkPlan(plan)
		assert(check.ok, table.concat(check.errors, " "))
		assert(plan.goal == job.goal, `{o.name}: wrong goal`)
		assert(check.warning ~= "falls", `{o.name}: falls too early`)
		local price = check.price + Rules.protectPrice(Jobs.fromSim(plan, level.building().grid.storeys), Judge.PROTECT, level.prices)
		assert(price <= job.budget, `{o.name} costs {price} with all protections, the budget is {job.budget}`)
		count += 1
		local label = web[key(plan)]
		if label then
			table.insert(same, label)
		end
		print(`{level.name}, job {e.number}, {o.name}: {price} of {job.budget}, protections {price - check.price}`)
	end
end
assert(table.find(same, "brick-long-walls") and table.find(same, "brick-away-good"), "Brick House plans differ from the web version")
print(`offers ok: {count} plans, also in the web comparison: {table.concat(same, ", ")}`)

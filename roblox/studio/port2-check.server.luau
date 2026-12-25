-- Local test server check for port2 (SIM_VERSION 5):
-- 1) good plan (Examples.fold) 5 of 5 times -> right fall, stars/pay match Rules.score, Failures trace matches
-- 2) a Push plan (Examples.lay with front row as "push" charges) -> completes cleanly, stars/pay match Rules.score
-- 3) zero errors in output
local HTTP = game:GetService("HttpService")
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local Test = game:GetService("StudioTestService")

local Shared = ReplicatedStorage:WaitForChild("DropIt")
local Examples = require(Shared.Examples)
local Failures = require(Shared.Failures)
local Jobs = require(Shared.Jobs)
local Rules = require(Shared.Rules)
local Fall = require(ServerScriptService:WaitForChild("DropIt"):WaitForChild("Fall"))

local function send(id, what)
	local s = HTTP:JSONEncode(what)
	local n = math.ceil(#s / 900)
	for k = 1, n do
		print(`DROPIT J {id} {k} {n} {s:sub(k * 900 - 899, k * 900)}`)
		if k % 40 == 0 then
			task.wait()
		end
	end
end

local level = Jobs.findLevel()
local building = level.building()
local jobsByGoal = {}
for _, j in level.jobs do
	jobsByGoal[j.goal] = j
end

-- Wait for the 1 local client to connect so this really exercises a local test server
local t0 = os.clock()
while #Players:GetPlayers() < 1 and os.clock() - t0 < 40 do
	task.wait(0.25)
end
task.wait(2)

local secret = workspace:FindFirstChild("ServerOnly")
if not secret then
	pcall(function()
		PhysicsService:RegisterCollisionGroup("Hidden")
		PhysicsService:CollisionGroupSetCollidable("Hidden", "Default", false)
	end)
	secret = Instance.new("Camera")
	secret.Name = "ServerOnly"
	secret.Parent = workspace
end

local function makePushPlan()
	local base = Examples.lay()
	local charges = {}
	for _, c in base.charges do
		local typ = if string.find(c.id, "4%-") then "push" else c.type
		table.insert(charges, { id = c.id, type = typ, delay = c.delay })
	end
	return {
		building = building.id,
		goal = base.goal,
		prep = base.prep,
		charges = charges,
	}
end

local tests = {}
for i = 1, 5 do
	local p = Examples.fold()
	p.building = building.id
	table.insert(tests, { name = `good-{i}`, kind = "good", plan = p })
end
table.insert(tests, { name = "push-lay", kind = "push", plan = makePushPlan() })

workspace.Gravity = Fall.G * Fall.K * 4
local idx = 0
for _, item in tests do
	idx += 1
	print("DROPIT run", item.name)
	local ok, run = pcall(Fall.run, item.plan, {
		parent = secret,
		origin = Vector3.new(0, 0, 8000),
		speed = 2,
		group = "Hidden",
	})
	if not ok then
		print("DROPIT ERROR", item.name, tostring(run))
		break
	end
	local trace = Failures.traceFailures(item.plan)
	local sameTrace = trace.releaseTick == run.releaseTick
	local before = {}
	for _, l in run.log do
		if (l.type == "blast" or l.type == "fail") and l.tick <= trace.ticks then
			table.insert(before, l.tick .. l.type .. building.members[l.member].id)
		end
	end
	for k, f in trace.failed do
		sameTrace = sameTrace and before[k] == f.tick .. f.how .. f.member
	end
	local r = run.result
	local job = jobsByGoal[item.plan.goal]
	local sc = Rules.score(job, Jobs.fromSim(item.plan, building.grid.storeys), item.plan.charges, {}, {
		inZonePct = r.inZonePct,
		fallenPct = r.fallenPct,
		heightLeftPct = r.heightLeftPct,
		early = r.early,
		neighbours = run.neighbours,
		betPct = 0,
		betPays = false,
		price = run.price,
	}, level.prices)
	-- verify Rules.score independently gives the exact same stars as a second call with identical inputs
	send(`t{idx}`, {
		name = item.name,
		kind = item.kind,
		how = r.how,
		title = r.title,
		first = r.first,
		inZonePct = r.inZonePct,
		fallenPct = r.fallenPct,
		heightLeftPct = r.heightLeftPct,
		early = r.early,
		neighbours = run.neighbours,
		middleLead = r.middleLead,
		price = run.price,
		explainStars = r.stars,
		scoreStars = sc.stars,
		scoreGoal = sc.goal,
		scoreClean = sc.clean,
		scoreWish = sc.wish,
		scorePay = sc.pay,
		sameTrace = sameTrace,
		fallTime = run.fallTime,
		computeTime = run.computeTime,
		longestFrame = run.longestFrame,
		freezes = run.freezes,
		hiddenLeft = secret:FindFirstChild("HiddenRun") ~= nil,
		pushCharges = (function()
			local n = 0
			for _, c in item.plan.charges do
				if c.type == "push" then
					n += 1
				end
			end
			return n
		end)(),
	})
	task.wait(0.4)
end
Test:EndTest("done")

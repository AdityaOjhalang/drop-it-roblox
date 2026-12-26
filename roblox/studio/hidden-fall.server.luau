-- Test: runs falls with server/Fall.luau and sends the numbers and poses to tools/hidden-run.mjs through the log.
local HTTP = game:GetService("HttpService") -- only JSON, no requests
local Test = game:GetService("StudioTestService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Fall = require(game:GetService("ServerScriptService"):WaitForChild("DropIt"):WaitForChild("Fall"))
local Offers = require(Shared.Offers)
local Failures = require(Shared.Failures)
local Jobs = require(Shared.Jobs)
local Judge = require(Shared.Judge)
local Building = require(Shared.Building)
local Party = game:GetService("ReplicatedStorage"):FindFirstChild("Party")
local Plans = Party and require(Party:WaitForChild("Plans")) -- only in party-falls
local PLANS = {} -- the plans of the game, by the names in tools/brick-web.mjs
for k, name in { "middle few", "side", "brick-long brick-middle brick-nocore", "brick-right brick-again" } do
	for n, short in name:split(" ") do
		PLANS[short] = Offers[k].plans[n].plan
	end
end
local AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
local C2 = {}
for i = 0, 4095 do
	C2[i] = AZ:sub(i // 64 + 1, i // 64 + 1) .. AZ:sub(i % 64 + 1, i % 64 + 1)
end
local function cm(v)
	v = math.clamp(math.round(v * 100) + 131072, 0, 262143)
	return AZ:sub(v // 4096 + 1, v // 4096 + 1) .. C2[v % 4096]
end
local function unit(v)
	return C2[math.clamp(math.round((v + 1) * 2047), 0, 4095)]
end
local sent = 0
local function send(what)
	sent += 1
	local s = HTTP:JSONEncode(what)
	local n = math.ceil(#s / 900)
	for k = 1, n do
		print(`DROPIT J s{sent} {k} {n} {s:sub(k * 900 - 899, k * 900)}`)
		if k % 40 == 0 then
			task.wait()
		end
	end
end
-- as in server/Main.server.luau: the same place, group and hidden camera, else the test tells nothing about the game
local Groups = game:GetService("PhysicsService")
Groups:RegisterCollisionGroup("Hidden")
Groups:CollisionGroupSetCollidable("Hidden", "Default", false)
local secret = Instance.new("Camera")
secret.Parent = workspace
task.wait(1)
for n, job in HTTP:JSONDecode(Test:GetTestArgs()) do
	print("DROPIT start", n, job.name, job.plan)
	workspace.Gravity = Fall.G * Fall.K * (job.speed or 2) ^ 2
	local plan = job.own_plan or PLANS[job.plan]() -- own_plan: a whole plan, to try one that the game does not have
	local house = Building.getBuilding(plan.building)
	local frames, bodies = {}, house.bodies
	local settle = Plans and Plans.settle(house)
	local calm, before, at = {}, nil, 0 -- every 0.1 s: time, % of the mass faster than 0.6, 1.2, 2.4 m/s, tonnes above 45 % of the height faster than 0.6, 1.2
	local far = { 0, 0, 0, 0 } -- how far pieces get, in metres: x-, x+, z-, z+
	local ok, run = pcall(Fall.run, plan, {
		limit = job.limit, still = job.still,
		parent = secret, group = "Hidden", origin = Vector3.new(0, 0, job.far or 8000), speed = job.speed, batch = job.batch, pull = job.pull, soft = job.soft, own = job.own,
		onShot = function(t, poses)
			if settle then
				settle.see(t, poses)
				if t - at > 0.095 then
					local row, all = { 0, 0, 0, 0, 0 }, 0
					for i, b in before and bodies or {} do
						local v = (poses[i].Position - before[i].Position).Magnitude / (t - at)
						all += b.mass
						for k, limit in { 0.6, 1.2, 2.4 } do
							row[k] += if v > limit then b.mass else 0
						end
						if poses[i].Y > house.grid.levels[house.grid.storeys + 1] * 0.45 then
							row[4] += if v > 0.6 then b.mass else 0
							row[5] += if v > 1.2 then b.mass else 0
						end
					end
					for k = 1, 3 do
						row[k] = math.round(row[k] / math.max(1, all) * 1000) / 10
					end
					table.insert(row, 1, math.round(t * 10) / 10)
					table.insert(calm, row)
					before, at = poses, t
				end
			end
			local s = table.create(#bodies)
			for i, b in bodies do
				local cf = poses[i]
				far[1], far[2] = math.min(far[1], cf.X), math.max(far[2], cf.X)
				far[3], far[4] = math.min(far[3], cf.Z), math.max(far[4], cf.Z)
				local p, axis, angle = cf.Position, cf:ToAxisAngle()
				local q = axis * math.sin(angle / 2)
				s[i] = cm(p.X) .. cm(p.Y) .. cm(p.Z) .. unit(q.X) .. unit(q.Y) .. unit(q.Z) .. unit(math.cos(angle / 2))
			end
			table.insert(frames, { t = t, p = table.concat(s) })
		end,
	})
	if not ok then
		print("DROPIT ERROR", run)
		break
	end
	local trace = Failures.traceFailures(plan)
	local r, same, before = run.result, trace.releaseTick == run.releaseTick, {}
	for _, l in run.log do
		if (l.type == "blast" or l.type == "fail") and l.tick <= trace.ticks then
			table.insert(before, l.tick .. l.type .. house.members[l.member].id)
		end
	end
	for k, f in trace.failed do
		same = same and before[k] == f.tick .. f.how .. f.member
	end
	local smashed, counts = {}, {}
	for _, l in run.log do
		counts[l.type] = (counts[l.type] or 0) + 1
		if l.type == "blast" or l.type == "fail" or l.type == "crushed" then
			table.insert(smashed, { house.members[l.member].body, l.tick / 60 })
		end
	end
	local causes = {}
	for _, c in r.causes do
		table.insert(causes, string.format("%.1f %s", c.tick / 60, c.text))
	end
	-- the stars as the game gives them (r.stars are those of the simulation: other rules, nobody sees them)
	local game_ = nil
	local level = Jobs.findLevel(if plan.building == "brick-house" then "brick" else "harbour")
	for _, o in level.jobs do
		if o.goal == plan.goal then
			local j = Judge.judge(level, o, plan, house, { inZonePct = r.inZonePct, fallenPct = r.fallenPct, heightLeftPct = r.heightLeftPct, early = r.early, neighbours = r.neighbours, price = run.price, advice = r.advice })
			game_ = { stars = j.score.stars, goal = j.goal, street = j.street, wish = j.wish }
		end
	end
	run.log, run.smashed, run.absent, run.result = nil, nil, nil, nil
	send({ job = job, far = far, settled = settle and settle.last, calm = calm, how = r.how, title = r.title, zone = r.inZonePct, fallen = r.fallenPct, height = r.heightLeftPct, lead = r.middleLead, move = r.move, shock = r.shock, simStars = r.stars, game = game_, neighbourList = r.neighbours, causes = causes, sameAsTrace = same,
		numbers = run, counts = counts, smashed = smashed, frames = if job.quiet then { frames[#frames] } else frames })
	task.wait(0.5)
end
Test:EndTest("done")

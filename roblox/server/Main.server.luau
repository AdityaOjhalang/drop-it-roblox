-- The server: checks every request, computes the fall out of sight (Fall), sends the recording, decides stars and money.
-- Requests from a client (RemoteEvent "Ask"): "hello" | "fire", number of the plan | "again". Nothing else is accepted.
-- Messages to the clients (RemoteEvent "Tell"): see tellAll below.
local EncodingService = game:GetService("EncodingService")
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("DropIt")
local Examples = require(Shared.Examples)
local Jobs = require(Shared.Jobs)
local Recording = require(Shared.Recording)
local Rules = require(Shared.Rules)
local Fall = require(script.Parent:WaitForChild("Fall"))

local PLANS = { Examples.fold, Examples.lay, Examples.noCore }
local SPEED = 2
local FAR = Vector3.new(0, 0, 8000)
local COUNTDOWN = 4 -- seconds, at least

workspace.Gravity = Fall.G * Fall.K * SPEED * SPEED -- players feel this too; default.project.json fixes their jump height
PhysicsService:RegisterCollisionGroup("Hidden")
PhysicsService:CollisionGroupSetCollidable("Hidden", "Default", false)
local secret = Instance.new("Camera") -- a camera made by the server is not sent to clients, nor what is in it (HIDDEN.md)
secret.Name = "ServerOnly"
secret.Parent = workspace

local net = Instance.new("Folder")
local ask, tell = Instance.new("RemoteEvent"), Instance.new("RemoteEvent")
net.Name, ask.Name, tell.Name = "DropItNet", "Ask", "Tell"
ask.Parent, tell.Parent = net, net
net.Parent = ReplicatedStorage

local level = Jobs.findLevel()
local building = level.building()
local restPoses = {}
for _, b in building.bodies do
	for _, v in { b.pos[1], b.pos[2], b.pos[3], 0, 0, 0, 1 } do
		table.insert(restPoses, v)
	end
end
local function flat(cframes)
	local out = table.create(#cframes * 7)
	for _, cf in cframes do
		local p, axis, angle = cf.Position, cf:ToAxisAngle()
		local q = axis * math.sin(angle / 2)
		for _, v in { p.X, p.Y, p.Z, q.X, q.Y, q.Z, math.cos(angle / 2) } do
			table.insert(out, v)
		end
	end
	return out
end

local state = "ready" -- "ready" | "computing" | "playing"
local last = nil -- the last recording: { id, plan, chunks, complete, starts, result }
local greeted = {}

local function tellAll(...)
	for player in greeted do
		tell:FireClient(player, ...)
	end
end

local function judge(number, plan, run)
	local job
	for _, j in level.jobs do
		job = if j.goal == plan.goal then j else job
	end
	local r = run.result
	local score = Rules.score(job, Jobs.fromSim(plan, building.grid.storeys), plan.charges, {}, {
		inZonePct = r.inZonePct, fallenPct = r.fallenPct, heightLeftPct = r.heightLeftPct, early = r.early,
		neighbours = run.neighbours, betPct = 0, betPays = false, price = run.price,
	}, level.prices)
	return {
		plan = number, how = r.how, title = r.title, advice = r.advice, cause = if r.causes[1] then r.causes[1].text else "",
		inZone = r.inZonePct, fallen = r.fallenPct, stars = score.stars, pay = Rules.money(score.pay), goal = score.goal,
	}
end

local function fire(number, by)
	state = "computing"
	local id = (if last then last.id else 0) + 1
	local pressed = workspace:GetServerTimeNow()
	local take = { id = id, plan = number, chunks = {}, complete = false, bytes = 0 }
	last = take
	tellAll("prepare", id, number, by)
	local plan = PLANS[number]()
	plan.building = building.id
	local writer = Recording.writer(restPoses)
	local clock, pictures = os.clock(), 0
	local function push(done)
		local b = writer.flush()
		if b then
			b = EncodingService:CompressBuffer(b, Enum.CompressionAlgorithm.Zstd, 9)
			take.bytes += buffer.len(b)
			table.insert(take.chunks, b)
			tellAll("data", id, #take.chunks, b)
		end
		if done then
			take.complete = true
			tellAll("complete", id, #take.chunks)
		end
	end
	local need = 0 -- how many seconds the computation was behind the fall at most
	local built = nil -- seconds it took until the first picture: building the hidden house is not part of the speed
	local run = Fall.run(plan, {
		parent = secret, origin = FAR, speed = SPEED, group = "Hidden",
		onEvent = writer.event,
		onShot = function(t, cframes)
			writer.picture(t, flat(cframes))
			pictures += 1
			if pictures % 5 == 0 then
				push(false)
			end
			-- When may the fall begin on the screens? The rest (at most 17 s) must be ready before anybody gets there.
			local wall = os.clock() - clock
			need = math.max(need, wall - t)
			built = built or wall
			if not take.starts and wall > 1.5 and t >= 0.5 then
				local perSecond = (wall - built) / t
				local wait = math.clamp(math.max(need, built + (perSecond - 1) * 12) + 1 - wall, COUNTDOWN, 40)
				take.starts = workspace:GetServerTimeNow() + wait
				tellAll("start", id, take.starts, number)
			end
		end,
	})
	push(true)
	if not take.starts then
		take.starts = workspace:GetServerTimeNow() + COUNTDOWN
		tellAll("start", id, take.starts, number)
	end
	take.length = run.fallTime
	take.result = judge(number, plan, run)
	take.result.numbers = {
		computing = run.computeTime, wait = take.starts - pressed, freeze = run.longestFrame, freezes = run.freezes,
		behind = need, bytes = take.bytes, pieces = run.pieces, length = run.fallTime,
	}
	state = "playing"
	task.wait(math.max(0, take.starts + take.length + 0.5 - workspace:GetServerTimeNow()))
	tellAll("result", id, take.result)
	state = "ready"
	tellAll("ready")
end

local function again()
	state = "playing"
	last.starts = workspace:GetServerTimeNow() + 1.5
	tellAll("start", last.id, last.starts, last.plan)
	task.wait(1.5 + last.length + 0.5)
	tellAll("result", last.id, last.result)
	state = "ready"
	tellAll("ready")
end

local function act(what, ...)
	local ok, problem = pcall(what, ...)
	if not ok then
		warn("The computation failed: " .. tostring(problem))
		last, state = nil, "ready"
		tellAll("failed")
		tellAll("ready")
	end
end

-- one request per half second and player, everything above that is dropped without an answer
local nextAllowed = {}
local function allowed(player)
	local now = os.clock()
	if now < (nextAllowed[player] or 0) then
		return false
	end
	nextAllowed[player] = now + 0.5
	return true
end

ask.OnServerEvent:Connect(function(player, what, number, ...)
	if type(what) ~= "string" or #what > 8 or select("#", ...) > 0 then
		return
	end
	if what == "hello" then -- once per visit: a late player gets the last recording
		if greeted[player] then
			return
		end
		greeted[player] = true
		if last then
			tell:FireClient(player, "prepare", last.id, last.plan, "")
			for k, b in last.chunks do
				tell:FireClient(player, "data", last.id, k, b)
			end
			if last.complete then
				tell:FireClient(player, "complete", last.id, #last.chunks)
			end
			if last.starts then
				tell:FireClient(player, "start", last.id, last.starts, last.plan, true) -- true: came late
			end
		end
		if state == "ready" then
			tell:FireClient(player, "ready")
		end
		return
	end
	if not greeted[player] or not allowed(player) or state ~= "ready" then
		return
	end
	if what == "fire" then
		if type(number) ~= "number" or not PLANS[number] then
			return
		end
		act(fire, number, player.DisplayName)
	elseif what == "again" and number == nil and last and last.complete then
		act(again)
	end
end)
Players.PlayerRemoving:Connect(function(player)
	greeted[player], nextAllowed[player] = nil, nil
end)

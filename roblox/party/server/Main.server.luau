-- The server of the party game: one round after the other. It alone decides who may throw what, when it falls and what
-- counts. The fall is computed out of sight (server/Fall, HIDDEN.md) while the countdown runs. Messages: Phases.luau.
local EncodingService = game:GetService("EncodingService")
local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")

local Phases = require(ReplicatedStorage:WaitForChild("Party"):WaitForChild("Phases"))
local Plans = require(ReplicatedStorage.Party:WaitForChild("Plans"))
local Story = require(ReplicatedStorage.Party:WaitForChild("Story"))
local Recording = require(ReplicatedStorage:WaitForChild("DropIt"):WaitForChild("Recording"))
local Fall = require(ServerScriptService:WaitForChild("DropIt"):WaitForChild("Fall"))
local Takes = require(ServerScriptService.DropIt:WaitForChild("Takes"))

local SPEED = 2
local FAR = Vector3.new(0, 0, 8000)
local LIMIT = 25 -- seconds of computing
local RESULT = 9 -- seconds
local V = Vector3.new

workspace.Gravity = Fall.G * Fall.K * SPEED * SPEED
PhysicsService:RegisterCollisionGroup("Hidden")
PhysicsService:CollisionGroupSetCollidable("Hidden", "Default", false)
local secret = Instance.new("Camera") -- not sent to clients, nor what is in it
secret.Name = "ServerOnly"
secret.Parent = workspace

local net = Instance.new("Folder")
local ask, tell = Instance.new("RemoteEvent"), Instance.new("RemoteEvent")
net.Name, ask.Name, tell.Name = "PartyNet", "Ask", "Tell"
ask.Parent, tell.Parent = net, net

local people = {} -- [player] = { color, left, most, counted, best, nextThrow, carried }. Only who said "hello"
local round, houseNo, more, lap = 0, 1, 0, 0
local roundTotal = 0 -- bombs of all in this round
local building, supports, site -- of the house that stands there
local bombs = {} -- in the order of the bangs: { slot, id, player, userId, color, position, normal }
local slots = 0
local phase = { name = "next", data = {} }
local take = nil -- the recording of this round: { number, chunks, complete, at }. Nil until the plunger goes down
local job = nil -- the computation for the bombs that hang now. It begins when the plunger lights up, long before somebody pushes
local takes = 0
local pushedBy = nil

local function now()
	return workspace:GetServerTimeNow()
end
local function tellAll(...)
	for player in people do
		tell:FireClient(player, ...)
	end
end
local function count()
	local n = 0
	for _ in people do
		n += 1
	end
	return n
end
local function setPhase(name, data)
	phase = { name = name, data = data }
	script:SetAttribute("house", houseNo)
	script:SetAttribute("phase", name) -- for the tests
	tellAll("phase", name, data)
end

-- players -------------------------------------------------------------------------------------
local function rows()
	local out = {}
	for player, p in people do
		table.insert(out, { userId = player.UserId, name = player.DisplayName, color = p.color, left = p.left, counted = p.counted, best = p.best })
	end
	table.sort(out, function(a, b)
		if a.best ~= b.best then
			return a.best > b.best
		elseif a.counted ~= b.counted then
			return a.counted > b.counted
		end
		return a.userId < b.userId
	end)
	return out
end
local function bag(player)
	tell:FireClient(player, "bag", people[player].left, people[player].most)
end
local function total() -- bombs of all, thrown or not
	local n = #bombs
	for _, p in people do
		n += p.left
	end
	return n
end
local function totals()
	tellAll("total", total())
end
local function freeColor()
	local used = {}
	for _, p in people do
		used[p.color] = (used[p.color] or 0) + 1
	end
	local best = 1
	for k = 1, #Phases.COLORS do
		if (used[k] or 0) < (used[best] or 0) then
			best = k
		end
	end
	return best
end
local function rootOf(player)
	local character = player.Character
	local hum = character and character:FindFirstChildOfClass("Humanoid")
	return if hum and hum.Health > 0 then character:FindFirstChild("HumanoidRootPart") else nil
end

-- Takes a player gently to the street behind the line. The player's own device does the flight; if it does not, we do.
local function carry(player, root)
	local p = people[player]
	if not p or (p.carried or 0) > os.clock() then
		return
	end
	p.carried = os.clock() + 2.4
	local place = V(math.clamp(root.Position.X, -50, 50), 3.2, site.line.z1 + 7 + player.UserId % 3 * 4)
	if math.abs(place.X) < 10 then -- not onto the plunger
		place = V(if place.X < 0 then -12 else 12, place.Y, place.Z)
	end
	tellAll("carry", player.UserId, place)
	task.delay(1.9, function()
		local again = rootOf(player)
		if again and (again.Position - place).Magnitude > 25 and player.Character then
			player.Character:PivotTo(CFrame.new(place))
		end
	end)
end
local function clear(line, room)
	for player in people do
		local root = rootOf(player)
		if root and Plans.inside(line, root.Position, room) then
			carry(player, root)
		end
	end
end
local function houseBox()
	local grid = building.grid
	local x, z = grid.x[#grid.x] * Phases.K, grid.z[#grid.z] * Phases.K
	return { x0 = -x, x1 = x, z0 = -z, z1 = z }
end

-- bombs ---------------------------------------------------------------------------------------
local function canThrow()
	return phase.name == "place" or phase.name == "plunger"
end
local function hangs(id)
	for k, b in bombs do
		if b.id == id then
			return k, b
		end
	end
	return nil, nil
end
local function throw(player, id)
	local p, s, root = people[player], supports[id], rootOf(player)
	if not canThrow() or not s or not root or p.left < 1 or os.clock() < p.nextThrow or hangs(id) then
		return
	end
	if (root.Position - s.position).Magnitude > Phases.REACH + 6 then -- a little more than on the client: it is late
		return
	end
	p.nextThrow = os.clock() + Phases.RATE * 0.8
	p.left -= 1
	slots += 1
	local from = root.Position + V(0, 2, 0)
	local position, normal = Plans.stick(s, from)
	table.insert(bombs, { slot = slots, id = id, player = player, userId = player.UserId, color = p.color, position = position, normal = normal })
	tellAll("bomb", slots, id, player.UserId, p.color, #bombs, position, normal, from)
	bag(player)
end
local function takeBack(player, id)
	local k, b = hangs(id)
	if canThrow() and b and b.player == player then
		table.remove(bombs, k)
		people[player].left += 1
		tellAll("unbomb", b.slot)
		bag(player)
	end
end

-- the fall --------------------------------------------------------------------------------------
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
-- When can the screens begin? The rest of the recording must be there before anybody gets there. Later than planned: say so
local function schedule(mine)
	if mine.at and mine.soonest and mine.soonest > mine.at + 0.2 and now() < mine.at - 1 then
		mine.at = math.min(mine.soonest, mine.pressed + 30)
		tellAll("start", mine.number, mine.at)
	end
end
local function compute(plan, mine) -- fills mine.run or mine.problem
	local rest = {}
	for _, b in building.bodies do
		for _, v in { b.pos[1], b.pos[2], b.pos[3], 0, 0, 0, 1 } do
			table.insert(rest, v)
		end
	end
	local house = building
	local writer, clock, pictures, need, built = Recording.writer(rest), os.clock(), 0, 0, nil
	local began, lastPoses = now(), nil
	local settle = Plans.settle(house)
	local function push()
		local b = writer.flush()
		if b then
			b = EncodingService:CompressBuffer(b, Enum.CompressionAlgorithm.Zstd, 9)
			mine.bytes += buffer.len(b)
			table.insert(mine.chunks, b)
			if mine.number then
				tellAll("data", mine.number, #mine.chunks, b)
			end
		end
	end
	local ok, run = pcall(Fall.run, plan, {
		parent = secret, origin = FAR, speed = SPEED, group = "Hidden", limit = LIMIT, still = 2,
		onEvent = writer.event,
		onShot = function(t, cframes)
			if mine.stop then
				error("stopped")
			end
			writer.picture(t, flat(cframes))
			lastPoses = cframes
			settle.see(t, cframes)
			pictures += 1
			if pictures % 5 == 0 then
				push()
			end
			local wall = os.clock() - clock
			need, built = math.max(need, wall - t), built or wall
			if t >= 0.5 then
				mine.soonest = began + math.max(need, built + ((wall - built) / t - 1) * 12) + 0.5
				schedule(mine)
			end
		end,
	})
	if not ok then
		mine.problem = run
		return
	end
	push()
	mine.complete = true
	if mine.number then
		tellAll("complete", mine.number, #mine.chunks)
	end
	local heights, last, wasted = {}, {}, {}
	for i, cf in lastPoses do
		heights[i] = cf.Y
		last[i] = { cf.Y, cf.UpVector.Y }
	end
	for _, e in run.log do
		if e.type == "wasted" then
			wasted[house.members[e.member].id] = true
		end
	end
	local down, best, sentence = Plans.down(house, heights, run.smashed), nil, ""
	local fine, problem = pcall(function() -- a fall without a sentence is better than none
		local stands = false
		if Plans.stars(down, run.result.neighbours) > 0 then
			best, stands = Story.best(plan, wasted, task.wait)
		end
		sentence = Story.sentence(house, plan, down, best, stands, last, run.smashed)
	end)
	if not fine then
		warn("Party: no sentence: " .. tostring(problem))
	end
	mine.length, mine.settled = run.fallTime, math.min(run.fallTime, math.max(settle.last, Phases.LEAD + #plan.charges * Phases.STEP) + 1)
	mine.run = { best = best and plan.charges[best].id, wasted = wasted, sentence = sentence, down = down, neighbours = run.result.neighbours, how = run.result.how, compute = run.computeTime, freeze = run.longestFrame, freezes = run.freezes, cut = run.cut }
end
-- Computes the fall for the bombs that hang, if that is not going on already. The same plan as before: the same fall
local function prepare(again) -- again: also if this very plan has failed before
	local ids = {}
	for k, b in bombs do
		ids[k] = b.id
	end
	local plan = Plans.plan(building, ids)
	local key = Takes.key("party", building.id, plan)
	if job and job.key == key and not (again and job.problem) then
		return
	end
	local before = job
	if before then
		before.stop = true
	end
	local mine = { key = key, chunks = {}, bytes = 0, complete = false }
	job = mine
	local old = Takes.find(key)
	if old then
		mine.chunks, mine.bytes, mine.length, mine.settled, mine.run, mine.complete, mine.again = old.chunks, old.bytes, old.length, old.settled, old.run, true, true
		mine.thread = before and before.thread
		return
	end
	mine.thread = task.spawn(function()
		while before and before.thread and coroutine.status(before.thread) ~= "dead" do -- never two hidden houses at once
			task.wait()
		end
		if not mine.stop then
			local ok, problem = pcall(compute, plan, mine)
			if not ok then
				mine.problem = problem
			end
		end
	end)
end
local function begin() -- the plunger goes down: from now on the clients get the recording
	prepare(true)
	takes += 1
	take = job
	take.number, take.pressed = takes, now()
	take.at = take.pressed + Phases.RUN - Phases.LEAD
	tellAll("take", take.number)
	tellAll("start", take.number, take.at)
	for k, b in take.chunks do
		tellAll("data", take.number, k, b)
	end
	if take.complete then
		tellAll("complete", take.number, #take.chunks)
	end
	schedule(take)
	return take
end

-- a round ---------------------------------------------------------------------------------------
local function setHouse(k)
	houseNo, building, site = k, Plans.building(k), Plans.site(k)
	supports = {}
	for _, s in Plans.supports(building) do
		supports[s.id] = s
	end
end
local function shareOut()
	local list = {}
	for player in people do
		table.insert(list, player)
	end
	table.sort(list, function(a, b)
		return a.UserId < b.UserId
	end)
	roundTotal = Plans.total(houseNo, #list, more, lap)
	for i, player in list do
		local p = people[player]
		p.most = Plans.share(roundTotal, #list, i, round)
		p.left = p.most
		bag(player)
	end
	totals()
end
local function place() -- until somebody pushes the plunger with a bomb on the house
	local started = now()
	local function anyLeft()
		for _, p in people do
			if p.left > 0 then
				return true
			end
		end
		return false
	end
	while true do
		setPhase("place", { house = building.name, houseNo = houseNo, round = round, ends = now() + Phases.PLACE })
		while #bombs == 0 or anyLeft() and now() < phase.data.ends do
			task.wait(0.1)
			if #bombs == 0 and now() > phase.data.ends then -- nobody did anything: all begins again
				started = now()
				setPhase("place", { house = building.name, houseNo = houseNo, round = round, ends = started + Phases.PLACE })
			end
		end
		pushedBy = nil
		setPhase("plunger", { house = building.name, houseNo = houseNo, round = round, ends = math.max(started + Phases.ALONE, now() + 20) })
		local hung, since = "", 0
		while now() < phase.data.ends and not pushedBy do
			local list = {}
			for k, b in bombs do
				list[k] = b.slot
			end
			local text = table.concat(list, " ")
			if text ~= hung then -- another bomb: wait a moment, more may come
				hung, since = text, os.clock()
			elseif #bombs > 0 and os.clock() - since > 0.3 then
				prepare()
			end
			task.wait(0.05)
		end
		if #bombs > 0 then
			return
		end
		started = now()
	end
end
local function fall() -- true if it worked
	local mine
	local ok, problem = pcall(function()
		mine = begin()
	end)
	if not ok then
		mine = take or {}
		mine.problem = problem
	end
	setPhase("run", { at = mine.at, by = pushedBy or "" })
	while not mine.problem and now() < mine.at do
		if mine.at - now() < 1.8 then -- the flight takes 1.4 s
			clear(site.line, 0)
		end
		task.wait(0.05)
	end
	if not mine.problem then
		setPhase("fall", { at = mine.at })
	end
	while not mine.problem and not (mine.run and now() > mine.at + mine.settled + 0.5) do
		clear(site.line, -3)
		task.wait(0.1)
	end
	if mine.problem then
		warn("Party: the computation failed: " .. tostring(mine.problem))
		take, job = nil, nil
		setPhase("result", { failed = true, percent = 0, stars = 0, sentence = "" })
		task.wait(3)
		return false
	end
	Takes.keep(mine.key, mine)
	return true
end

local function game_()
	while count() == 0 do
		task.wait(0.2)
	end
	round += 1
	bombs, take, job = {}, nil, nil
	shareOut()
	tellAll("list", rows())
	repeat
		place()
	until fall()
	local run = take.run
	local stars = Plans.stars(run.down, run.neighbours)
	local best = nil
	for _, b in bombs do
		local p = people[b.player] -- nil: gone
		if p and not run.wasted[b.id] then
			p.counted += 1
		end
		if b.id == run.best then
			best = { name = b.player.DisplayName, userId = b.userId, color = Phases.COLORS[b.color], id = b.id }
			if p then
				p.best += 1
			end
		end
	end
	setPhase("result", { percent = math.floor(run.down + 0.5), stars = stars, best = best, sentence = run.sentence, failed = false })
	print(`Party round {round}: {building.id}, {#bombs} bombs, {run.how}, {math.floor(run.down + 0.5)} % down, {stars} stars, computed in {string.format("%.1f", run.compute)} s, longest stop {string.format("%.2f", run.freeze)} s, {take.bytes // 1024} KB, first bang {string.format("%.1f", take.at + Phases.LEAD - take.pressed)} s after the plunger, fall {string.format("%.1f", take.length)} s, result after {string.format("%.1f", take.settled)} s{if take.again then ", used again" else ""}, best {if best then `{best.id} of {best.name}` else "nobody"}: {run.sentence}`)
	tellAll("list", rows())
	task.wait(RESULT)

	local same, had = stars == 0, more
	if same then
		more += if count() <= 1 then 2 else 1
	else
		more = 0
		if houseNo == #Plans.HOUSES then
			lap += 1
		end
		setHouse(houseNo % #Plans.HOUSES + 1)
	end
	bombs, take, job = {}, nil, nil
	setPhase("next", { house = building.name, houseNo = houseNo, same = same, more = if same then more - had else 0 })
	local ends = now() + Phases.NEXT
	while now() < ends do
		clear(houseBox(), 4) -- nobody may stand where it lands
		task.wait(0.2)
	end
end

-- requests ----------------------------------------------------------------------------------------
local function hello(player)
	people[player] = { color = freeColor(), left = 0, most = 0, counted = 0, best = 0, nextThrow = 0 }
	local p = people[player]
	if canThrow() then -- comes while bombs are thrown: a fair part of what is not thrown yet, never more bombs in all
		local free, fair = roundTotal - total(), math.max(1, roundTotal // count())
		p.left = if count() == 1 then math.max(0, free) else math.clamp(free, 0, fair)
		while p.left < fair do
			local richest, whose = nil, nil
			for other, o in people do
				if o ~= p and o.left > p.left and (not richest or o.left > richest.left) then
					richest, whose = o, other
				end
			end
			if not richest then
				break
			end
			richest.left -= 1
			richest.most -= 1
			p.left += 1
			bag(whose)
		end
		p.most = p.left
	end
	local list = {}
	for k, b in bombs do
		list[k] = { slot = b.slot, id = b.id, userId = b.userId, color = b.color, order = k, position = b.position, normal = b.normal }
	end
	tell:FireClient(player, "state", {
		round = round, phase = phase.name, data = phase.data, houseNo = houseNo, bombs = list,
		take = take and take.number, at = take and take.at,
	})
	if take then
		for k, b in take.chunks do
			tell:FireClient(player, "data", take.number, k, b)
		end
		if take.complete then
			tell:FireClient(player, "complete", take.number, #take.chunks)
		end
	end
	bag(player)
	totals()
	tellAll("list", rows())
end

ask.OnServerEvent:Connect(function(player, what, id, ...)
	if type(what) ~= "string" or select("#", ...) > 0 then
		return
	end
	if what == "hello" and id == nil then
		if not people[player] and player.Parent then
			hello(player)
		end
	elseif not people[player] then
		return
	elseif what == "throw" and type(id) == "string" then
		throw(player, id)
	elseif what == "take" and type(id) == "string" then
		takeBack(player, id)
	elseif what == "push" and id == nil then
		local root = rootOf(player)
		if phase.name == "plunger" and #bombs > 0 and root and (root.Position - site.plunger.Position).Magnitude <= Phases.PLUNGER + 4 then
			pushedBy = pushedBy or player.DisplayName
		end
	end
end)
Players.PlayerRemoving:Connect(function(player)
	local p = people[player]
	people[player] = nil
	if not p then
		return
	end
	if canThrow() and p.left > 0 and next(people) then -- the others get what was not thrown
		while p.left > 0 do
			for other, o in people do
				if p.left > 0 then
					p.left -= 1
					o.left += 1
					o.most += 1
					bag(other)
				end
			end
		end
	end
	totals()
	tellAll("list", rows())
end)
local function arrived(player)
	player.CharacterAdded:Connect(function(character) -- who comes during a fall starts behind the line
		if phase.name == "run" or phase.name == "fall" then
			character:WaitForChild("HumanoidRootPart", 5)
			task.wait()
			character:PivotTo(CFrame.new(player.UserId % 5 * 6 - 34, 3.2, site.line.z1 + 9))
		end
	end)
end
Players.PlayerAdded:Connect(arrived)
for _, player in Players:GetPlayers() do
	arrived(player)
end

setHouse(1)
net.Parent = ReplicatedStorage
while true do
	local ok, problem = pcall(game_)
	if not ok then -- must not happen; but the evening goes on
		warn("Party: a round broke: " .. tostring(problem))
		if job then
			job.stop = true
		end
		bombs, take, job = {}, nil, nil
		setPhase("next", { house = building.name, houseNo = houseNo, same = true, more = 0 })
		task.wait(Phases.NEXT)
	end
end

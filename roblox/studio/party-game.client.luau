-- A scripted player for tools/party-game.mjs: plays through Hands like a real one, and tells what this client shows.
local HTTP, Players, RepS = game:GetService("HttpService"), game:GetService("Players"), game:GetService("ReplicatedStorage")
local me = Players.LocalPlayer
local test = RepS:WaitForChild("PartyTest")
local net = RepS:WaitForChild("PartyNet")
local Hands = require(script.Parent:WaitForChild("Party"):WaitForChild("Hands"))
local Playback = require(script.Parent.Party:WaitForChild("Playback"))
local Plans = require(RepS:WaitForChild("Party"):WaitForChild("Plans"))
local V = Vector3.new
while not Hands.current do task.wait() end
local hands = Hands.current
local phase, houseNo, round, began = nil, 1, 0, os.clock()
local slow = tonumber(me.Name:match("%d+")) == test:GetAttribute("slow")
local first = me.Name == "Player1"
local sent = 0
local function send(what)
	sent += 1
	what.player = me.Name
	local s = HTTP:JSONEncode(what)
	local n = math.ceil(#s / 900)
	for k = 1, n do
		print(`DROPIT J {me.Name}-{sent} {k} {n} {s:sub(k * 900 - 899, k * 900)}`)
		if k % 40 == 0 then task.wait() end
	end
end
local function rubble()
	local s = {}
	for i, piece in Playback.current.house.pieces do
		local e = piece.list[1]
		local p = e.part.CFrame * e.offset:Inverse() * V(3.5, 3.5, 3.5) / 3.5
		s[i] = { math.round(p.X * 100), math.round(p.Y * 100), math.round(p.Z * 100) }
	end
	return s
end
local function root()
	return me.Character and me.Character:FindFirstChild("HumanoidRootPart")
end
local function hum()
	return me.Character and me.Character:FindFirstChildOfClass("Humanoid")
end
local function walk(to, seconds, ok) -- true: got there
	local t, last, since = os.clock(), nil, os.clock()
	while os.clock() - t < seconds and (not ok or ok()) do
		local r, h = root(), hum()
		if r and h then
			if not last or (r.Position - last).Magnitude > 1.5 then last, since = r.Position, os.clock() end
			if os.clock() - since > 0.6 then -- a column in the way: around it, as anybody would
				local way = ((to - r.Position) * V(1, 0, 1)).Unit
				local side = V(way.Z, 0, -way.X) * (if (os.clock() - t) % 4 < 2 then 7 else -7)
				h:MoveTo(r.Position + side - way * 2)
				task.wait(0.45)
				last, since = nil, os.clock()
			end
			h:MoveTo(to)
			if ((r.Position - to) * V(1, 0, 1)).Magnitude < 3 then return true end
		end
		task.wait(0.1)
	end
	return false
end
-- what B added: the helper of the first round, the crane; and the peaks of this client
local Blast = require(script.Parent.Party:WaitForChild("Blast"))
local Helper = script.Parent.Party:FindFirstChild("Helper") -- not in every version of the file
Helper = Helper and require(Helper)
local mostParts, told = 0, {}
local frames, spent = 0, 0 -- during falls
game:GetService("RunService").Heartbeat:Connect(function(dt)
	if phase == "fall" then frames, spent = frames + 1, spent + dt end
end)
local function check(name, yes)
	if not told[name] then
		told[name] = true
		print(`DROPIT check {me.Name} {name}: {if yes then "yes" else "no"}`)
	end
end
local function seen(name, child)
	local folder = workspace:FindFirstChild("Party")
	folder = folder and folder:FindFirstChild(name)
	return folder ~= nil and (child == nil or folder:FindFirstChild(child) ~= nil)
end
task.spawn(function()
	while true do
		local n = 0
		for _, d in workspace:GetDescendants() do if d:IsA("BasePart") then n += 1 end end
		mostParts = math.max(mostParts, n)
		if Helper and phase == "place" and Helper.teaching() then task.wait(0.2) if Helper.teaching() then check("helper throws before the first own bomb", seen("Helper", "Helper")) end end -- (the figure comes a frame after the phase)
		if Helper and phase == "plunger" and not Helper.over then task.wait(0.2) if phase == "plunger" then check("arrows lead to the plunger", seen("Helper", "Way")) end end
		if Helper and phase == "next" and round > 0 then task.wait(1.6) check("crane brings the next house", seen("Crane")) end
		task.wait(0.3)
	end
end)
local hung = {} -- support id -> true: somebody's bomb is there
local bombs, mine, slotOf = 0, {}, {} -- mine: [slot] = support id, slotOf: the other way
net.Tell.OnClientEvent:Connect(function(what, a, b, userId)
	if what == "carry" and not told["the gust is seen"] then -- every client, for whoever is carried
		task.delay(0.15, function()
			check("the gust is seen", seen("Gust"))
			local t = os.clock()
			local stars = false
			while os.clock() - t < 4 and not stars do
				local folder = workspace:FindFirstChild("Party")
				for _, o in if folder then folder:GetDescendants() else {} do stars = stars or o.Name == "Star" end
				task.wait(0.05)
			end
			check("the carried one lands with stars", stars)
			task.wait(3)
			check("the gust is gone again", not seen("Gust"))
		end)
	end
	if what == "bomb" and userId == me.UserId then
		if Helper then task.delay(0.3, function() check("helper gone after the first own bomb", not seen("Helper", "Helper")) end) end
	elseif what == "phase" and a == "result" then
		print(`DROPIT peak {me.Name} round {round}: {Blast.peak or 0} puffs (budget {Blast.budget}), {mostParts} parts, {math.round(spent / math.max(frames, 1) * 1000)} ms a frame in the falls`)
	end
	if what == "bomb" then hung[b] = true elseif what == "phase" and a == "next" then table.clear(hung) end
	if what == "bomb" and userId == me.UserId then mine[a], slotOf[b] = b, a elseif what == "unbomb" and mine[a] then slotOf[mine[a]], mine[a] = nil, nil elseif what == "phase" and a == "next" then table.clear(mine) table.clear(slotOf) end
	if what == "state" then
		phase, houseNo, round = a.phase, a.houseNo, a.round
	elseif what == "bomb" then
		bombs += 1
	elseif what == "phase" then
		if first then print(`DROPIT phase {phase} took {string.format("%.1f", os.clock() - began)} s, now {a}`) end
		phase, began = a, os.clock()
		houseNo, round = b.houseNo or houseNo, b.round or round
		if a == "fall" then
			local n = 0
			for _, d in workspace:GetDescendants() do if d.Name == "HiddenRun" then n += #d:GetDescendants() end end
			if n > 0 then print(`DROPIT check {me.Name} has no hidden parts: no, {n}`) end
			local seen, film, late = 0, Playback.current, -1 -- late: from zero to the first bang on this screen
			while phase == "fall" do
				if film.playing then seen += 1 end
				if late < 0 and film.playing and film.fired > 0 then late = workspace:GetServerTimeNow() - b.at - 0.5 end
				task.wait()
			end
			send({ kind = "fall", round = round, late = late, frames = seen, waited = film.waited, fired = film.fired, played = film.clock })
		elseif a == "result" and not b.failed then
			local t, film = os.clock(), Playback.current
			while os.clock() - t < 8 and (film.playing or os.clock() - t < 2) do task.wait() end -- some rubble may still roll
			print(`DROPIT memory {me.Name} round {round}: {math.round(game:GetService("Stats"):GetTotalMemoryUsageMb())} MB`)
			send({ kind = "rubble", rolling = film.playing, round = round, stars = b.stars, percent = b.percent, list = rubble() })
		end
	end
end)
-- can a player walk in from the street, to the middle and out at the other side?
local function visit()
	local grid = Plans.building(houseNo).grid
	local K, out = 3.5, {}
	local x0, x1 = grid.x[1] * K, grid.x[#grid.x] * K
	local z = grid.z[#grid.z] * K
	local inside = z - (grid.z[#grid.z] - grid.z[#grid.z - 1]) * K / 2
	for b = 1, #grid.x - 1 do -- into every bay from the street, and back
		local x = (grid.x[b] + grid.x[b + 1]) / 2 * K
		if phase ~= "place" then break end
		walk(V(x, 3, z + 12), 8)
		local a = walk(V(x, 3, inside), 3)
		walk(V(x, 3, z + 12), 3)
		table.insert(out, `{b}:{if a then "in" else "NOT IN"}`)
	end
	print(`DROPIT walked into house {houseNo}: {table.concat(out, " ")}`)
	return x0, x1
end
local random = Random.new(me.UserId * 7 + 3)
local number = tonumber(me.Name:match("%d+"))
-- every change of the quality, into the round log
local LogService = game:GetService("LogService")
local function quality(message)
	if message:sub(1, 14) == "Party quality:" then print(`DROPIT quality {me.Name}{message:sub(14)}`) end
end
for _, entry in LogService:GetLogHistory() do quality(entry.message) end
LogService.MessageOut:Connect(quality)
-- made slow on purpose (party-game.mjs ... lag): every frame of the first round's fall takes 45 ms longer
game:GetService("RunService").Heartbeat:Connect(function()
	if test:GetAttribute("lag") == number and phase == "fall" and round == 1 then
		local t = os.clock()
		while os.clock() - t < 0.045 do end
	end
end)
-- a finger on a phone of 844 x 390 (the real screen is 1 x 1 while the PC is locked): the same way as a tap, only the size is given
local PHONE = Vector2.new(844, 390)
local taps = { tapped = 0, exact = 0, near = 0, far = 0, ran = 0, threw = 0, back = 0, backOk = 0, way = 0 }
local function onPhone(at)
	local camera = workspace.CurrentCamera
	local q, up = camera.CFrame:PointToObjectSpace(at), math.tan(math.rad(camera.FieldOfView / 2))
	if q.Z > -2 then return nil end
	local x, y = (q.X / -q.Z / up / (PHONE.X / PHONE.Y) + 1) * PHONE.X / 2, (1 - q.Y / -q.Z / up) * PHONE.Y / 2
	return if x > 20 and x < PHONE.X - 20 and y > 20 and y < PHONE.Y - 20 then Vector2.new(x, y) else nil
end
local function tapOne() -- any free support that is on the screen, also far away and upstairs. Then I should run there and throw
	local list = {}
	for _, s in Plans.supports(Plans.building(houseNo)) do
		local at = onPhone(s.position)
		if at and s.storey <= 3 and not slotOf[s.id] then table.insert(list, { s = s, at = at }) end
	end
	if #list == 0 or not root() then return end
	local c = list[random:NextInteger(1, #list)]
	local left, from = hands.left, root().Position
	local got = hands.tap(c.at.X + random:NextNumber(-12, 12), c.at.Y + random:NextNumber(-12, 12), PHONE)
	taps.tapped += 1
	local far = taps.far
	if not got then taps.far += 1 return end
	if got.id == c.s.id then taps.exact += 1 elseif got.storey == c.s.storey and (got.position - c.s.position).Magnitude < 24 then taps.near += 1 else taps.far += 1 end
	if got.id ~= c.s.id then -- one in front of it on the screen is right too: it hides the other
		local eye, at = workspace.CurrentCamera.CFrame.Position, onPhone(got.position)
		local off = if at then (at - c.at).Magnitude else 999
		if (got.position - eye).Magnitude < (c.s.position - eye).Magnitude and off < 45 then taps.far, taps.near = taps.far - (if taps.far > far then 1 else 0), if taps.far > far then taps.near + 1 else taps.near end
		print(`DROPIT tapped {c.s.id}, meant {got.id}, {math.round(off)} pixels beside, eye {eye}`)
	end
	if (got.position - from).Magnitude <= 70 or left < 1 then return end
	taps.ran += 1
	local t = os.clock()
	while os.clock() - t < 9.5 and hands.left == left and hands.active do task.wait(0.05) end
	if hands.left >= left and (not hands.active or hung[got.id]) then taps.ran -= 1 return end -- the round went on, or somebody else was faster
	if hands.left < left then taps.threw += 1 taps.way += os.clock() - t end
end
local function tapBack() -- a tap on my own bomb
	for slot, id in table.clone(mine) do
		for _, s in Plans.supports(Plans.building(houseNo)) do
			local at = s.id == id and onPhone(s.position)
			if at then
				local got = hands.tap(at.X, at.Y, PHONE)
				if got and got.id == id then
					taps.back += 1
					local t = os.clock()
					while mine[slot] and os.clock() - t < 1.5 do task.wait() end
					if not mine[slot] then taps.backOk += 1 end
					return true
				end
			end
		end
	end
	return false
end
task.spawn(function() -- how soon does a newcomer see the house?
	local t = os.clock()
	while not (phase and Playback.current and Playback.current.house) do task.wait() end
	print(`DROPIT joined: {me.Name} in phase {phase}, sees the house {string.format("%.1f", os.clock() - t)} s after the script began, {hands.left} bombs`)
end)
-- rubbish from a broken or bad device
task.spawn(function()
	while test:GetAttribute("nonsense") == number do
		local all, other = Plans.supports(Plans.building(houseNo)), next(hung)
		local one = all[random:NextInteger(1, #all)].id
		local rubbish = { {}, { 5 }, { "hello" }, { "hello", 1 }, { "throw" }, { "throw", 0 / 0 }, { "throw", string.rep("x", 5000) }, { "throw", {} }, { "throw", me }, { "throw", "C2-99" }, { "throw", one, 1 }, { "take", other or one }, { "take", {} }, { "push" }, { "push", 1 }, { "list" }, { "phase", "result", {} } }
		local r = rubbish[random:NextInteger(1, #rubbish)]
		if not (r[1] == "push" and #r == 1 and phase == "plunger") then net.Ask:FireServer(table.unpack(r)) end
		for _ = 1, 5 do net.Ask:FireServer("throw", one) end -- faster than anybody can throw
		task.wait(2)
	end
end)
local visited, took, cornered = {}, 0, 0
local function throwing()
	local grid = Plans.building(houseNo).grid
	local z = grid.z[#grid.z] * 3.5
	if first and not visited[houseNo] then
		visited[houseNo] = true
		visit()
	end
	if hands.left > 0 and random:NextNumber() < 0.6 then
		tapOne()
		task.wait(random:NextNumber(0.3, 1))
	else
		local x = random:NextNumber(grid.x[1], grid.x[#grid.x]) * 3.5
		local target = V(x, 3, if random:NextNumber() < 0.5 then z + 14 else random:NextNumber(-z, z))
		local t = os.clock() + random:NextNumber(1, 2.5)
		walk(target, 2.5, function()
			if hands.aimed and random:NextNumber() < 0.35 then hands.throw() end
			return os.clock() < t and phase == "place"
		end)
	end
	if took < round and phase == "place" and tapBack() then took = round end -- once in every round
end
local function push()
	local p = Plans.site(houseNo).plunger.Position
	local function there() return phase == "plunger" end
	if not walk(p + V(0, 0, -12), 14, there) and there() then
		local r, ray = root(), RaycastParams.new()
		ray.FilterDescendantsInstances, ray.FilterType = { me.Character }, Enum.RaycastFilterType.Exclude
		local hit = workspace:Raycast(r.Position - V(0, 1.5, 0), (p - r.Position) * V(1, 0, 1), ray)
		print(`DROPIT walked NOT to the plunger: at {r.Position}, in the way {if hit then hit.Instance:GetFullName() else "nothing"}, speed {hum().WalkSpeed}, state {hum():GetState().Name}, anchored {r.Anchored}`)
	end
	if round % 2 == 1 then -- jump on it
		local t = os.clock()
		while there() and os.clock() - t < 6 do
			hum():MoveTo(p)
			if ((root().Position - p) * V(1, 0, 1)).Magnitude < 8 then hum().Jump = true end
			task.wait(0.1)
		end
		print(`DROPIT check round {round} a jump on the plunger pushes it: {if there() then "no" else "yes"}`)
		if not there() then return end
	end
	hands.push(true)
	task.wait(1)
	hands.push(false)
end
local function corner() -- out from the farthest corner inside: odd laps straight to the nearest line, even ones around the house to the street
	local grid, l = Plans.building(houseNo).grid, Plans.site(houseNo).line
	local x0, z0 = grid.x[1] * 3.5, grid.z[1] * 3.5
	me.Character:PivotTo(CFrame.new(x0 + 4, 3.2, z0 + 4))
	cornered += 1
	while phase == "plunger" do task.wait() end
	if phase ~= "run" then return end
	local t, ok = os.clock(), nil
	local street = (cornered - 1) // 2 % 2 == 1
	if street then
		ok = walk(V(x0 + 5, 3, z0 - 8), 11) and walk(V(x0 - 9, 3, z0 - 5), 11) and walk(V(x0 - 9, 3, l.z1 + 3), 11)
	else
		ok = walk(V(x0 + 4, 3, l.z0 - 3), 11)
	end
	local took, gust = os.clock() - t, ""
	if not ok or took > 8.2 then -- too slow is allowed: then the gust must have thrown me over the fence
		while phase == "run" do task.wait() end
		task.wait(0.4)
		ok, gust = not Plans.inside(l, root().Position, 0), ", thrown out by the gust"
	end
	print(`DROPIT check house {houseNo} from the farthest corner {if street then "around to the street" else "out at the back"} in {string.format("%.1f", took)} s{gust}: {if ok then "yes" else "no"}`)
end
-- (party-game.mjs ... tries) before the first bomb: jump on the plunger and tap far supports, again and again, with hands of my own that send nothing
local function tries()
	local current, pushes, thrown, began_ = Hands.current, 0, nil, os.clock()
	local try = Hands.new({ throw = function(id) thrown = id end, take = function() end, push = function() pushes += 1 end, house = function() return Playback.current.house.model end })
	Hands.current = current
	local site, supports = Plans.site(houseNo), Plans.supports(Plans.building(houseNo))
	try.show(Plans.building(houseNo), supports, site)
	local p, good, N = site.plunger.Position, 0, 16
	try.plungerReady = true
	for k = 1, N do -- from every side; the first half while walking on, the second half stops there. Both clients at once
		local a = (k - 1) / 8 * math.pi * 2 + number
		local from = V(math.sin(a), 0, math.cos(a)) * 18
		walk(p + from, 6)
		me.Character:PivotTo(CFrame.lookAt(p + from + V(0, 3.2, 0), p + V(0, 3.2, 0)))
		task.wait(0.5)
		pushes = 0
		local t = os.clock()
		while pushes == 0 and os.clock() - t < 5 do
			hum():MoveTo(if k <= 8 then p - from else p)
			if ((root().Position - p) * V(1, 0, 1)).Magnitude < 9 then hum().Jump = true end
			task.wait()
		end
		if pushes > 0 then good += 1 else print(`DROPIT walked NOT onto the plunger from {math.round(math.deg(a))} degrees, at {root().Position - p}`) end
		task.wait(1.1)
	end
	print(`DROPIT check {me.Name} jumps on the plunger {good} of {N}: {if good == N then "yes" else "no"}`)
	try.plungerReady, try.active, try.left, good = false, true, 99, 0
	local grid, camera = Plans.building(houseNo).grid, workspace.CurrentCamera
	local tapped, x1, z1, over = 0, grid.x[#grid.x] * 3.5, grid.z[#grid.z] * 3.5, os.clock()
	while tapped < N and os.clock() - over < 200 do
		local spots = { V(random:NextNumber(-60, 60), 3.2, site.line.z1 + random:NextNumber(4, 14)), V(random:NextNumber(-x1, x1), 3.2, -z1 - random:NextNumber(20, 60)), V(random:NextNumber(-x1, x1), 3.2, z1 + random:NextNumber(15, 60)) }
		me.Character:PivotTo(CFrame.lookAt(spots[tapped % 3 + 1], V(0, 3.2, 0)))
		task.wait(0.8)
		camera.CameraType = Enum.CameraType.Scriptable
		camera.CFrame = CFrame.lookAt(root().Position * 1.12 + V(0, 14, 0), V(0, 14, 0))
		task.wait(0.1)
		local list = {}
		for _, s in supports do
			local at = onPhone(s.position)
			if at and (s.position - root().Position).Magnitude > 76 then table.insert(list, { s = s, at = at }) end
		end
		if #list > 0 then
			local c = list[random:NextInteger(1, #list)]
			thrown = nil
			local from, t = root().Position, os.clock()
			local got = try.tap(c.at.X, c.at.Y, PHONE)
			tapped += 1
			while not thrown and os.clock() - t < 10 and (try.aimed or os.clock() - t < 0.2) do task.wait() end
			if thrown then good += 1 else print(`DROPIT walked NOT to {c.s.id}, meant {got and got.id}: from {from} to {root().Position} in {string.format("%.1f", os.clock() - t)} s, house {houseNo}`) end
		end
		camera.CameraType = Enum.CameraType.Custom
	end
	try.active = false
	while os.clock() - began_ < 210 do task.wait(0.1) end -- all clients begin to play together
	print(`DROPIT check {me.Name} taps on far supports, runs and throws {good} of {tapped}: {if tapped > 0 and good == tapped then "yes" else "no"}`)
end
local tried = {}
task.spawn(function()
	while true do
		task.wait(0.1)
		if test:GetAttribute("tries") and not tried[houseNo] and phase == "place" and round <= 2 and root() and Playback.current and Playback.current.house then
			tried[houseNo] = true
			tries()
		end
		if not root() or not hum() or test:GetAttribute("idle") == number then continue end
		if phase == "place" and hands.active and Playback.current and Playback.current.house then
			throwing()
		elseif phase == "plunger" and number == 2 then
			corner()
		elseif phase == "plunger" and test:GetAttribute("pusher") == me.Name then
			task.wait(1)
			push()
		elseif phase == "run" then
			if slow then
				walk(V(0, 3, 26), 9, function() return phase == "run" end) -- stays there on purpose
			elseif number ~= 2 then
				walk(V(math.clamp(root().Position.X, -40, 40), 3, Plans.site(houseNo).line.z1 + 12), 12, function() return phase == "run" end)
			end
		elseif phase == "result" and taps.tapped > 0 then
			print(`DROPIT taps {me.Name} round {round}: {HTTP:JSONEncode(taps)}`)
			for k in taps do taps[k] = 0 end
		end
	end
end)

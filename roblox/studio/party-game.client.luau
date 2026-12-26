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
	local t = os.clock()
	while os.clock() - t < seconds and (not ok or ok()) do
		local r, h = root(), hum()
		if r and h then
			h:MoveTo(to)
			if ((r.Position - to) * V(1, 0, 1)).Magnitude < 3 then return true end
		end
		task.wait(0.1)
	end
	return false
end
local bombs = 0
net.Tell.OnClientEvent:Connect(function(what, a, b)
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
			task.wait(3)
			send({ kind = "rubble", round = round, stars = b.stars, percent = b.percent, list = rubble() })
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
local visited = {}
task.spawn(function()
	local threw = 0
	while true do
		task.wait(0.1)
		if phase == "place" and hands.active and Playback.current and Playback.current.house then
			local grid = Plans.building(houseNo).grid
			local z = grid.z[#grid.z] * 3.5
			if first and not visited[houseNo] then
				visited[houseNo] = true
				visit()
			end
			local x = random:NextNumber(grid.x[1], grid.x[#grid.x]) * 3.5
			local target = V(x, 3, if random:NextNumber() < 0.5 then z + 14 else random:NextNumber(-z, z))
			local t = os.clock() + random:NextNumber(1, 2.5)
			walk(target, 2.5, function()
				if hands.aimed and random:NextNumber() < 0.35 and hands.throw() then threw += 1 end
				return os.clock() < t and phase == "place"
			end)
		elseif phase == "plunger" and test:GetAttribute("pusher") == me.Name then
			local p = Plans.site(houseNo).plunger.Position
			walk(p + V(0, 0, -7), 12, function() return phase == "plunger" end)
			hands.push(true)
			task.wait(1)
			hands.push(false)
		elseif phase == "run" then
			if slow then
				walk(V(0, 3, 26), 9, function() return phase == "run" end) -- stays there on purpose
			else
				walk(V(math.clamp(root() and root().Position.X or 0, -40, 40), 3, Plans.site(houseNo).line.z1 + 12), 12, function() return phase == "run" end)
			end
		end
	end
end)

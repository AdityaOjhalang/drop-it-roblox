-- The player's side: shows the house, asks the server, plays the recording, measures how well this device does it.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Stats = game:GetService("Stats")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("DropIt")
local Jobs = require(Shared:WaitForChild("Jobs"))
local House = require(script.Parent:WaitForChild("House"))
local Playback = require(script.Parent:WaitForChild("Playback"))
local Screen = require(script.Parent:WaitForChild("Screen"))
local net = ReplicatedStorage:WaitForChild("DropItNet")
local ask, tell = net:WaitForChild("Ask"), net:WaitForChild("Tell")

local level = Jobs.findLevel()
local PLANS = {
	{ name = "Middle first", about = "The middle goes first and pulls the sides in." },
	{ name = "Front first", about = `It leans over the front and lies down in the {level.front}.` },
	{ name = "Core forgotten", about = "All columns, but nobody touched the stair core." },
}
local site = House.site()
local house = House.build()
local effects = House.effects()
local film = Playback.new(house, effects)
local screen = Screen.new(PLANS, function(...)
	ask:FireServer(...)
end, `{level.name}: choose a plan`)

local id, starts, waiting = nil, nil, false -- waiting: a fall is coming, the siren is on
local measure = nil
local seq = 0 -- counts the falls and replays that were announced: an old result must not pop up over a new one
local free, late = false, false -- free: the server takes the next fire; late: this player came in during or after a fall
local hiddenSeen = 0 -- the most parts of the hidden run that were ever here during this fall

-- measuring -----------------------------------------------------------------------------------
local function begin()
	measure = { frames = 0, time = 0, longest = 0, worst = math.huge, window = {}, sum = 0 }
end
local function sample(dt)
	local m = measure
	m.frames += 1
	m.time += dt
	m.longest = math.max(m.longest, dt)
	table.insert(m.window, dt) -- the slowest second
	m.sum += dt
	while m.sum - m.window[1] >= 1 do
		m.sum -= table.remove(m.window, 1)
	end
	if m.sum >= 1 then
		m.worst = math.min(m.worst, #m.window / m.sum)
	end
end
local function hiddenParts()
	local n = 0
	for _, d in workspace:GetDescendants() do
		if d.Name == "HiddenRun" then
			n += #d:GetDescendants()
		end
	end
	return n
end
local traffic, trafficTime, lookedAt = 0, 0, 0

local function report(r)
	local n, m = r.numbers, measure
	local phone = UserInputService.TouchEnabled and not UserInputService.MouseEnabled
	local average = m.frames / math.max(m.time, 1e-3)
	local worst = if m.worst == math.huge then average else m.worst
	local memory = Stats:GetTotalMemoryUsageMb()
	local hidden = math.max(hiddenSeen, hiddenParts())
	local most, low, room = if phone then 30 else 50, if phone then 20 else 40, if phone then 1200 else 3000
	local function f(v, d)
		return string.format("%." .. d .. "f", v)
	end
	local lines = {
		{ "Waiting before the fall", f(n.wait, 1) .. " s", "good: 10 s or less", n.wait <= 10 },
		{ "Server computes the fall", f(n.computing, 1) .. " s", `good: 15 s or less, the fall is {f(n.length, 0)} s long`, n.computing <= 15 },
		{ "Longest stop of the server", f(n.freeze, 2) .. " s", `good: 0.5 s or less, it stopped {n.freezes} times`, n.freeze <= 0.5 },
		{ "Pictures per second here", f(average, 0), `good: {most} or more`, average >= most },
		{ "Slowest second here", f(worst, 0), `good: {low} or more`, worst >= low },
		{ "Longest stop of the picture", f(m.longest, 2) .. " s", "good: 0.1 s or less", m.longest <= 0.1 },
		{ "Playback had to slow down", f(film.waited, 1) .. " s", "good: 0.2 s or less", film.waited <= 0.2 },
		{ "Data for this fall", f(n.bytes / 1024, 0) .. " KB", "good: 300 KB or less", n.bytes <= 300 * 1024 },
		{ "Memory used here", f(memory, 0) .. " MB", `good: {room} MB or less`, memory <= room },
		{ "Pieces that moved", `{film.moved} of {n.pieces}`, `drawn as {house.parts} parts`, house.parts <= 600 },
		{ "Hidden parts that got here", tostring(hidden), "good: 0", hidden == 0 },
	}
	local copy = { `Drop It test, {if RunService:IsStudio() then "Studio" else "real server"}, {if phone then "phone" else "PC"}, {#Players:GetPlayers()} players, plan "{PLANS[r.plan].name}", result: {r.how}, {f(r.inZone, 0)} % in the zone, stars: {r.stars} of 3` }
	for _, l in lines do
		table.insert(copy, `{l[1]}: {l[2]} {if l[4] then "GOOD" else "BAD"} ({l[3]})`)
	end
	table.insert(copy, `Server was behind by at most {f(n.behind, 1)} s. All network traffic now: {f(traffic / math.max(trafficTime, 1e-3), 0)} KB/s. Screen {math.round(workspace.CurrentCamera.ViewportSize.X)} x {math.round(workspace.CurrentCamera.ViewportSize.Y)}`)
	screen.showSheet(r.title, { `Stars: {r.stars} of 3. Money left: {r.pay}. {f(r.inZone, 0)} % lies where it should.`, r.cause, r.advice }, lines, table.concat(copy, "\n"))
end

-- messages from the server ----------------------------------------------------------------------
local on = {}
function on.prepare(newId, plan, by)
	seq += 1
	id, starts, waiting = newId, nil, true
	free, late, hiddenSeen = false, false, 0
	film.load()
	house.reset()
	house.solid(true)
	screen.hideSheet()
	screen.recording(false)
end
function on.data(ofId, _, b)
	if ofId == id then
		film.add(game:GetService("EncodingService"):DecompressBuffer(b, Enum.CompressionAlgorithm.Zstd))
	end
end
function on.complete(ofId)
	if ofId == id then
		film.finish()
		screen.recording(true)
	end
end
function on.start(ofId, at, _, cameLate)
	if ofId == id then
		seq += 1
		starts, waiting, free, late = at, true, false, cameLate == true
		film.reset()
		screen.hideSheet()
	end
end
function on.result(ofId, r)
	if ofId == id then
		local mine = seq
		task.spawn(function()
			while seq == mine and (waiting or film.playing) do -- a slow device may still be busy, or not even have begun
				task.wait(0.1)
			end
			if seq == mine and measure then
				report(r)
			end
		end)
	end
end
function on.ready()
	free = true
end
function on.failed()
	seq += 1
	waiting, starts = false, nil
	film.reset()
	screen.countdown(nil)
	screen.recording(false)
end
tell.OnClientEvent:Connect(function(what, ...)
	if on[what] then
		on[what](...)
	end
end)

RunService.Heartbeat:Connect(function(dt)
	local now = workspace:GetServerTimeNow()
	site.siren(waiting, now)
	effects.step(dt)
	traffic, trafficTime = traffic * 0.99 + Stats.DataReceiveKbps * dt, trafficTime * 0.99 + dt
	screen.busy(not free or waiting or film.playing) -- no buttons while this device still shows a fall
	-- the server destroys the hidden run when it has computed, long before the sheet: so look during the fall
	if id and (waiting or film.playing) and now - lookedAt > 0.25 then
		lookedAt = now
		hiddenSeen = math.max(hiddenSeen, hiddenParts())
	end
	if waiting then
		local left = if starts then starts - now else math.huge
		if left <= 0 and film.ready() then
			waiting = false
			screen.countdown(nil)
			film.start()
			if late and left < -3 then -- came in late: show it as it is now. A slow device never skips the start
				film.seek(-left)
			end
			begin()
		elseif left < 60 then
			screen.countdown(tostring(math.max(1, math.ceil(left))), "Keep clear. Siren is on.", now * 2 % 1 < 0.5)
		else
			screen.countdown("Siren", "The street is being closed.", now * 2 % 1 < 0.5)
		end
	elseif film.playing then
		sample(dt)
		film.step(dt, now - starts - film.clock)
	end
end)
ask:FireServer("hello")

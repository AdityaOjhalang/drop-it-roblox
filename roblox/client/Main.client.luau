-- The player's side: shows the house, asks the server, plays the recording, measures how well this device does it.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Stats = game:GetService("Stats")
local UserInputService = game:GetService("UserInputService")

local Shared = ReplicatedStorage:WaitForChild("DropIt")
local Jobs = require(Shared:WaitForChild("Jobs"))
local Offers = require(Shared:WaitForChild("Offers"))
local Rules = require(Shared:WaitForChild("Rules"))
local House = require(script.Parent:WaitForChild("House"))
local Playback = require(script.Parent:WaitForChild("Playback"))
local Screen = require(script.Parent:WaitForChild("Screen"))
local net = ReplicatedStorage:WaitForChild("DropItNet")
local ask, tell = net:WaitForChild("Ask"), net:WaitForChild("Tell")

local entries = {}
for k, o in Offers do
	local level = Jobs.findLevel(o.level)
	local job = level.jobs[o.number]
	local columns = false
	for _, m in level.building().members do
		columns = columns or m.kind == "column"
	end
	entries[k] = {
		house = level.name, number = o.number, plans = o.plans, goal = job.goal, budget = Rules.money(job.budget), safe = `{if columns then "Columns" else "Walls"} wrapped, screen up, street closed`, building = level.building,
		line = `{job.title}. Budget {Rules.money(job.budget)}. Wish: {job.wish:sub(1, 1):lower()}{job.wish:sub(2)}`,
	}
end
local effects = House.effects()
local screen = Screen.new(entries, function(...)
	ask:FireServer(...)
end)
local here, site, house, film -- the chosen entry and what belongs to it
local function show(k)
	if site then
		site.destroy()
		house.destroy()
	end
	here = entries[k]
	local building = here.building()
	site = House.site(building, here.goal)
	house = House.build(building)
	film = Playback.new(house, effects, building)
	screen.pick(k)
end
show(1)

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
		{ "Pieces that moved", `{film.moved} of {n.pieces}`, `drawn as {house.parts + site.parts} parts, street included`, house.parts + site.parts <= 1200 },
		{ "Hidden parts that got here", tostring(hidden), "good: 0", hidden == 0 },
	}
	local kind = if r.reused == "fire" then "Recording used again: this plan was computed before. Same fall, same stars. The server numbers are from that time."
		elseif r.reused then "Again: the same recording. The server numbers are from its computation."
		else "New computation."
	local copy = { `Drop It test, {if RunService:IsStudio() then "Studio" else "real server"}, {if phone then "phone" else "PC"}, {#Players:GetPlayers()} players, {here.house} job {here.number}, plan "{here.plans[r.plan].name}", result: {r.how}, {f(r.inZone, 0)} % in the zone, stars: {r.stars} of 3`, kind, table.concat(r.lines, " ") }
	for _, l in lines do
		table.insert(copy, `{l[1]}: {l[2]} {if l[4] then "GOOD" else "BAD"} ({l[3]})`)
	end
	table.insert(copy, `Server was behind by at most {f(n.behind, 1)} s. All network traffic now: {f(traffic / math.max(trafficTime, 1e-3), 0)} KB/s. Screen {math.round(workspace.CurrentCamera.ViewportSize.X)} x {math.round(workspace.CurrentCamera.ViewportSize.Y)}`)
	screen.showSheet(r.title, { `Stars: {r.stars} of 3. {here.safe}: {r.spent} of {here.budget} spent. Money left: {r.pay}.`, r.lines[1], r.lines[2], r.lines[3], r.cause, r.advice, kind }, lines, table.concat(copy, "\n"))
end

-- The camera shows the whole house and the landing zone, also on a phone, unless the player wants to walk ------------
local overview = true
screen.onView = function()
	overview = not overview
	return overview
end
local lastView, frame = nil, nil
local function look()
	local camera = workspace.CurrentCamera
	if not overview then
		if camera.CameraType == Enum.CameraType.Scriptable then
			camera.CameraType, camera.FieldOfView = Enum.CameraType.Custom, 70
		end
		return
	end
	local size = camera.ViewportSize
	local wide = if size.Y > 100 then size.X / size.Y else 16 / 9
	camera.CameraType = Enum.CameraType.Scriptable
	camera.FieldOfView = 60
	local key = `{here.house} {here.number} {wide}`
	if key ~= lastView then
		lastView = key
		frame = House.camera(site, wide, 60)
	end
	camera.CFrame = frame -- every picture: Roblox moves the camera itself when a character appears
end

-- messages from the server ----------------------------------------------------------------------
local on = {}
function on.pick(k)
	if entries[k] ~= here then
		seq += 1
		id, starts, waiting, measure = nil, nil, false, nil
		screen.hideSheet()
		screen.countdown(nil)
		screen.recording(false)
		show(k)
	end
end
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
	look()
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
			screen.countdown(tostring(math.max(1, math.ceil(left))), here.safe .. ".", now * 2 % 1 < 0.5)
		else
			screen.countdown("Siren", here.safe .. ".", now * 2 % 1 < 0.5)
		end
	elseif film.playing then
		sample(dt)
		film.step(dt, now - starts - film.clock)
	end
end)
ask:FireServer("hello")

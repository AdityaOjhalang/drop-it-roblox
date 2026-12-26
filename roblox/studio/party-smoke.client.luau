-- Smoke test of the party version's look, sound and screen in a real client: everything is used once, all errors and
-- warnings are printed, and what can be measured with a locked screen is measured. tools/party-smoke.mjs starts it.
local ContentProvider = game:GetService("ContentProvider")
local Lighting = game:GetService("Lighting")
local LogService = game:GetService("LogService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local bad = 0
LogService.MessageOut:Connect(function(message, kind)
	if (kind == Enum.MessageType.MessageError or kind == Enum.MessageType.MessageWarning) and not string.find(message, "DROPIT") and not string.find(message, "CoreGui") and not string.find(message, "StarterScript") and not string.find(message, "CreatorType") then
		-- (Roblox's own screens complain about a local place file; that is not ours)
		bad += 1
		print("DROPIT LOG " .. string.sub((string.gsub(message, "\n", " ")), 1, 400))
	end
end)
local function say(...)
	print("DROPIT", ...)
end

local ok, err = xpcall(function()
	local Shared = ReplicatedStorage:WaitForChild("DropIt")
	local Building = require(Shared:WaitForChild("Building"))
	local Recording = require(Shared:WaitForChild("Recording"))
	local Look = require(script.Parent:WaitForChild("Look"))
	local Hud = require(script.Parent:WaitForChild("Hud"))
	local Sound = require(script.Parent:WaitForChild("Sound"))
	local Style = require(script.Parent:WaitForChild("Style"))
	local V, rgb, K = Vector3.new, Color3.fromRGB, 3.5

	task.wait(2)
	local look = Look.new()
	local hud = Hud.new({ throw = function() end, push = function() end })
	local site = { plunger = CFrame.new(30, 0, 108), line = { x0 = -96, x1 = 96, z0 = -52, z1 = 124 } }
	for round, house in { "harbour-house", "brick-house" } do
		local b = Building.getBuilding(house)
		local supports = {}
		for _, m in b.members do
			if m.kind == "column" or m.kind == "wall" or m.kind == "core" then
				table.insert(supports, { id = m.id, body = m.body, kind = m.kind, storey = m.storey, position = V(m.pos[1], m.pos[2], m.pos[3]) * K, size = V(1, 1, 1) })
			end
		end
		say("show", house)
		look.show(b, supports, true, site)
		task.wait(1.2)
		for k = 1, 8 do
			local s = supports[k]
			look.bomb(k, { id = s.id, position = s.position + V(0, 0, 1.2), normal = V(0, 0, 1), color = rgb(255, 74, 74), order = k, mine = true, from = V(20, 5, 90) })
		end
		look.number(2, 9)
		look.unbomb(8)
		look.aim(supports[10].id)
		task.wait(1)
		look.aim(nil)
		look.plunger("ready")
		task.wait(0.5)
		local count = look.parts()
		say("parts house", count.house, "street", count.street)
		local data = { house = b.name, round = 1, left = 2, most = 4, hanging = 7, total = 12, seconds = 20, canThrow = true, canTake = false, near = true, hold = 0.5 }
		for _, p in { "place", "plunger" } do
			hud.phase(p, data)
			Sound.phase(p, data)
		end
		hud.list({ { name = "Mia", color = rgb(255, 74, 74), left = 1, counted = 4, best = 1, me = true } })
		look.plunger("down")
		look.line(true)
		for n = 3, 1, -1 do
			hud.phase("run", { number = n, by = "Mia", inside = n > 1 })
			Sound.phase("run", { number = n, by = "Mia", inside = n > 1 })
			task.wait(0.4)
		end
		for _, name in { "throw", "splat", "take", "plunger", "gust" } do
			Sound.at(name, V(0, 5, 100))
		end
		look.carried(game:GetService("Players").LocalPlayer.Character)

		-- a made-up fall: every piece sinks to the ground within 3 seconds, with all three kinds of events
		local rest = {}
		for _, body in b.bodies do
			for _, v in { body.pos[1], body.pos[2], body.pos[3], 0, 0, 0, 1 } do
				table.insert(rest, v)
			end
		end
		look.load()
		local writer = Recording.writer(rest)
		for i = 0, 50 do
			local u = math.min(1, (i / 30) ^ 2)
			local poses = table.clone(rest)
			for k = 1, #b.bodies do
				poses[k * 7 - 5] = rest[k * 7 - 5] * (1 - u) + 0.2 * u
			end
			writer.picture(i / 10, poses)
			if i == 5 then
				for k = 1, 8 do
					writer.event(0.5, "blast", supports[k].body)
					writer.event(0.5, "smash", supports[k].body)
				end
			end
			if i > 15 and i <= 30 then
				for k = i, #b.bodies, 9 do
					writer.event(i / 10, "hit", k)
				end
			end
			if i % 8 == 0 or i == 50 then
				look.add(writer.flush())
			end
		end
		look.finish()
		hud.phase("fall", { number = 1 })
		Sound.phase("fall", { number = 1 })
		look.play(workspace:GetServerTimeNow() + 0.2)
		local peak, frames, time, slowest = 0, 0, 0, 0
		local heart = game:GetService("RunService").Heartbeat:Connect(function(dt)
			frames += 1
			time += dt
			slowest = math.max(slowest, dt)
			local _, alive = look.quality()
			peak = math.max(peak, alive)
		end)
		task.wait(7)
		heart:Disconnect()
		local lights = 0
		for _, d in workspace:GetDescendants() do
			if d:IsA("Light") then
				lights += 1
			end
		end
		say("fall done", not look.playing(), "quality", (look.quality()), "puffs at the peak", peak, "lights", lights, "average frame ms", math.round(time / math.max(frames, 1) * 10000) / 10, "slowest ms", math.round(slowest * 1000))
		local result = { percent = 87, stars = 3, best = { name = "Mia", color = rgb(255, 74, 74), id = supports[1].id, mine = true }, sentence = "It carried the middle.", failed = false, step = 2 }
		hud.phase("result", result)
		Sound.phase("result", result)
		look.spot(supports[1].id, rgb(255, 74, 74))
		task.wait(1.5)
		hud.phase("next", { house = b.name, same = round == 1, more = 1 })
		Sound.phase("next", {})
		look.clear()
		task.wait(1.2)
	end

	-- a fall that is cancelled, and the tuning keys
	local b = Building.getBuilding("harbour-house")
	local s = b.members[1]
	look.show(b, { { id = s.id, body = s.body, kind = s.kind, storey = 0, position = V(s.pos[1], s.pos[2], s.pos[3]) * K, size = V(1, 1, 1) } }, false, site)
	look.load()
	look.play(workspace:GetServerTimeNow() + 5)
	look.cancel()
	for _, key in { "One", "Two", "Three", "Four", "Five", "Six", "Six", "Zero", "Zero", "Zero" } do
		look.tune(key)
		task.wait(0.4)
	end
	task.wait(3)

	-- the files that must come with Studio
	local sounds = {}
	for name, layers in Style.sound do
		if type(layers) == "table" then
			for _, layer in layers do
				sounds[layer[1]] = true
			end
		end
	end
	for file in sounds do
		local sound = Instance.new("Sound")
		sound.SoundId = "rbxasset://sounds/" .. file
		sound.Parent = workspace
		local t = os.clock()
		while not sound.IsLoaded and os.clock() - t < 5 do
			task.wait(0.1)
		end
		say("sound", file, sound.IsLoaded, math.round(sound.TimeLength * 100) / 100)
	end
	say("lighting", tostring(Lighting.ClockTime), "shadows", Lighting.GlobalShadows)
end, debug.traceback)
if not ok then
	bad += 1
	say("LOG " .. string.gsub(tostring(err), "\n", " | "))
end
task.wait(1)
say("errors and warnings:", bad)
ReplicatedStorage:WaitForChild("SmokeDone"):FireServer()

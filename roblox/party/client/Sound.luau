-- Only sounds that come with Studio, layered and pitched (party/shared/Style.luau, "sound"). A file that is missing
-- is silent, nothing else happens. Contract: party/shared/Phases.luau; Blast calls Sound.at for the fall.
local SoundService = game:GetService("SoundService")

local Style = require(script.Parent:FindFirstChild("Style") or game:GetService("ReplicatedStorage"):FindFirstChild("Style", true))

local S = Style.sound
local V = Vector3.new
local Sound = {}

local folder, places, nextPlace = nil, {}, 0
local function setup()
	if folder then
		return
	end
	folder = Instance.new("Folder")
	folder.Name = "PartySounds"
	folder.Parent = workspace
	for k = 1, 16 do -- places in the world that are used again and again
		local p = Instance.new("Part")
		p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery, p.Transparency = true, false, false, false, 1
		p.Size = V(0.2, 0.2, 0.2)
		p.Parent = folder
		places[k] = { part = p, sounds = {} }
	end
end

local function make(layer, parent)
	local s = Instance.new("Sound")
	s.SoundId = "rbxasset://sounds/" .. layer[1]
	s.PlaybackSpeed, s.Volume = layer[2], layer[3]
	s.RollOffMode = Enum.RollOffMode.InverseTapered
	s.RollOffMinDistance, s.RollOffMaxDistance = S.near, S.far
	s.Parent = parent
	return s
end

-- the same everywhere: beeps and the fanfare
local flat = {}
local function here(name, pitch, delay)
	task.delay(delay or 0, function()
		for k, layer in S[name] do
			local key = name .. k
			flat[key] = flat[key] or make(layer, SoundService)
			flat[key].PlaybackSpeed = layer[2] * (pitch or 1)
			flat[key].TimePosition = 0
			flat[key]:Play()
		end
	end)
end

-- name: a row of Style.sound. position: studs, nil = everywhere
function Sound.at(name, position)
	if not S[name] then
		return
	end
	setup()
	if not position then
		here(name)
		return
	end
	nextPlace = nextPlace % #places + 1
	local place = places[nextPlace]
	place.part.Position = position
	for _, s in place.sounds do
		s:Stop()
		s:Destroy()
	end
	table.clear(place.sounds)
	for _, layer in S[name] do
		local s = make(layer, place.part)
		s:Play()
		table.insert(place.sounds, s)
	end
end

-- a sound that stays with a part. Returns the function that ends it
function Sound.ride(name, part)
	local riding = {}
	for _, layer in S[name] do
		local s = make(layer, part)
		s:Play()
		table.insert(riding, s)
	end
	return function()
		for _, s in riding do
			s:Destroy()
		end
	end
end

local rumble, falling = nil, false
local function rumbling(on)
	if on == falling then
		return
	end
	falling = on
	if on then
		rumble = rumble or make(S.rumble[1], SoundService)
		rumble.Looped, rumble.Volume = true, S.rumble[1][3]
		rumble:Play()
	elseif rumble then
		local r = rumble
		task.spawn(function() -- dies away
			while not falling and r.Volume > 0.05 do
				r.Volume -= 0.06
				task.wait(0.1)
			end
			if not falling then
				r:Stop()
			end
		end)
	end
end

local lastNumber, lastStars = nil, false
function Sound.phase(name, data)
	setup()
	rumbling(name == "fall")
	if name == "run" then
		if data.number ~= lastNumber then
			lastNumber = data.number
			here("beep", if data.number <= 3 then 1.5 else 1)
			here("siren", 1, 0.3)
			here("siren", 1.33, 0.65)
		end
	else
		lastNumber = nil
	end
	if name == "result" and not data.failed then
		if not lastStars then
			lastStars = true
			for k = 1, data.stars do
				here("fanfare", ({ 1, 1.26, 1.5 })[k], 0.3 * k)
			end
			if data.stars == 3 then
				here("fanfare", 2, 1.3)
			end
		end
	else
		lastStars = false
	end
end

return Sound

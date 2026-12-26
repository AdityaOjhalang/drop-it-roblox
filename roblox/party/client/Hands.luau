-- The hands of the player: which support is aimed at, throwing, taking back, the plunger. Phone first: tap the house, or
-- press the big button. The server checks everything again.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Party = game:GetService("ReplicatedStorage"):WaitForChild("Party")
local Phases = require(Party:WaitForChild("Phases"))

local me = Players.LocalPlayer
local V = Vector3.new
local FINGER = 90 -- pixels: so far beside a support a tap still counts
local KEEP = 9 -- seconds a tapped support stays the aim while I run there
local Hands = {}

-- actions: throw(id), take(id), push(). house() -> the drawn house, for taps
function Hands.new(actions)
	local hands = { active = false, plungerReady = false, left = 0, aimed = nil, near = false, hold = 0 }
	local supports, byBody, floor, site = {}, {}, 1, nil
	local taken = {} -- [support id] = "mine" | "other"
	local wished, wishedUntil = nil, 0 -- tapped, but too far away: I run there and throw. The stick cancels it
	local controls = nil -- of Roblox: does the player move the stick?
	task.spawn(function()
		local ok, module = pcall(function()
			return require(me:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule", 20))
		end)
		controls = ok and module and module:GetControls() or nil
	end)
	local stepAt, stepFrom, stuck = 0, nil, 0 -- running: the last look at how far I got
	local lastThrow, holding, pushed, onTop = 0, false, false, 0

	function hands.show(building, list, where)
		supports, byBody, site = list, {}, where
		floor = building.grid.height * Phases.K
		for _, s in list do
			byBody[s.body] = s
		end
		table.clear(taken)
		wished, hands.aimed = nil, nil
	end
	function hands.hangs(id, mine)
		taken[id] = if mine then "mine" else "other"
	end
	function hands.free(id)
		taken[id] = nil
	end

	local function root()
		local character = me.Character
		local hum = character and character:FindFirstChildOfClass("Humanoid")
		return if hum and hum.Health > 0 then character:FindFirstChild("HumanoidRootPart") else nil
	end
	local function reach(s, at)
		return (s.position - at).Magnitude <= Phases.REACH
	end
	-- the nearest free support, rather one in front of the camera than one behind it
	local function nearest(at)
		local look = workspace.CurrentCamera.CFrame.LookVector * V(1, 0, 1)
		look = if look.Magnitude > 0.05 then look.Unit else V(0, 0, -1)
		local best, least = nil, math.huge
		for _, s in supports do
			if not taken[s.id] and reach(s, at) then
				local way = (s.position - at) * V(1, 0, 1)
				local facing = if way.Magnitude > 1 then way.Unit:Dot(look) else 1
				local score = (way.Magnitude + 6) * (1.7 - facing) + math.abs(s.position.Y - at.Y) * 2
				if score < least then
					best, least = s, score
				end
			end
		end
		return best
	end

	local function throwAt(s)
		local r = root()
		if not hands.active or hands.left < 1 or not s or taken[s.id] or not r or not reach(s, r.Position) then
			return false
		end
		if os.clock() - lastThrow < Phases.RATE then
			return false
		end
		lastThrow = os.clock()
		wished = nil
		actions.throw(s.id)
		return true
	end
	function hands.throw() -- the big button
		return throwAt(hands.aimed)
	end

	-- Runs towards the tapped support until it is in reach, then throws. False: given up
	local function run(s, r)
		local hum = r.Parent:FindFirstChildOfClass("Humanoid")
		if controls and controls:GetMoveVector().Magnitude > 0.1 or os.clock() > wishedUntil then
			return false
		end
		if reach(s, r.Position) then
			if os.clock() - lastThrow >= Phases.RATE then
				hum:MoveTo(r.Position)
				throwAt(s)
				return false
			end
			return true
		end
		if os.clock() > stepAt then
			if stepFrom and (r.Position - stepFrom).Magnitude < 2 then -- something is in the way: over it
				stuck += 1
				hum.Jump = true
			end
			stepAt, stepFrom = os.clock() + 0.4, r.Position
			hum:MoveTo(V(s.position.X, r.Position.Y, s.position.Z))
		end
		return stuck < 6
	end

	-- Which support is meant by this place on the house? The nearest one on the same floor.
	function hands.meant(point)
		local storey = math.max(0, math.floor((point.Y + 0.1) / floor))
		local best, least = nil, math.huge
		for _, s in supports do
			if s.storey == storey then
				local d, half = point - s.position, s.size / 2
				local far = V(math.max(0, math.abs(d.X) - half.X), 0, math.max(0, math.abs(d.Z) - half.Z)).Magnitude
				-- a support with a bomb of somebody else is no use; my own one is only meant if the tap is close to it
				if taken[s.id] == "other" then
					far += 60
				elseif taken[s.id] == "mine" then
					far += 6
				end
				if far < least then
					best, least = s, far
				end
			end
		end
		return best
	end
	-- too high to be reached from anywhere: the highest free one below it
	local function low(s)
		if s.position.Y < Phases.REACH - 6 then
			return s
		end
		local best = nil
		for _, o in supports do
			if not taken[o.id] and o.position.Y < Phases.REACH - 6 and ((o.position - s.position) * V(1, 0, 1)).Magnitude < 1 and (not best or o.storey > best.storey) then
				best = o
			end
		end
		return best
	end
	function hands.tap(x, y, size) -- a place on the screen, in pixels of the viewport. size: only for tests, a screen of this size
		if not hands.active then
			return nil
		end
		local camera = workspace.CurrentCamera
		local ray = if size then nil else camera:ViewportPointToRay(x, y)
		local function onScreen(at)
			if not size then
				local q, seen = camera:WorldToViewportPoint(at)
				return Vector2.new(q.X, q.Y), seen
			end
			local q, up = camera.CFrame:PointToObjectSpace(at), math.tan(math.rad(camera.FieldOfView / 2))
			return Vector2.new((q.X / -q.Z / up / (size.X / size.Y) + 1) * size.X / 2, (1 - q.Y / -q.Z / up) * size.Y / 2), q.Z < 0
		end
		if size then
			local up = math.tan(math.rad(camera.FieldOfView / 2))
			ray = Ray.new(camera.CFrame.Position, camera.CFrame:VectorToWorldSpace(V((x / size.X * 2 - 1) * up * size.X / size.Y, (1 - y / size.Y * 2) * up, -1).Unit))
		end
		local model = actions.house()
		local s, touched = nil, nil
		if model then
			local params = RaycastParams.new()
			params.FilterType, params.FilterDescendantsInstances = Enum.RaycastFilterType.Include, { model }
			local hit = workspace:Raycast(ray.Origin, ray.Direction * 1000, params)
			touched = hit
			s = hit and byBody[tonumber(hit.Instance.Name) or 0]
		end
		if not s then -- a floor, a wall or beside the house: the support closest to the finger, rather one in front
			local least = FINGER
			for _, o in supports do
				local at, seen = onScreen(o.position)
				local far = (at - Vector2.new(x, y)).Magnitude + (o.position - camera.CFrame.Position).Magnitude * 0.1 + (if taken[o.id] == "other" then 30 else 0)
				if seen and far < least then
					s, least = o, far
				end
			end
		end
		if not s and touched then -- nothing near the finger: a big wall close to the eye
			s = hands.meant(touched.Position)
		end
		if not s then
			return nil
		end
		if taken[s.id] == "mine" then
			actions.take(s.id)
		elseif not taken[s.id] and hands.left > 0 and not throwAt(s) then
			s = low(s)
			wished, wishedUntil, stepAt, stepFrom, stuck = s, os.clock() + KEEP, 0, nil, 0
		end
		return s
	end

	function hands.push(down) -- the finger is on the push button
		holding = down
		if not down then
			pushed = false
		end
	end
	local function plunger(dt)
		local r = root()
		if not hands.plungerReady or not site or not r then
			hands.near, hands.hold, onTop = false, 0, 0
			return
		end
		local way = r.Position - site.plunger.Position
		local flat = (way * V(1, 0, 1)).Magnitude
		hands.near = flat <= Phases.PLUNGER - 2
		hands.hold = if hands.near and holding then math.min(1, hands.hold + dt / Phases.HOLD) else 0
		-- on it, on its handle, or in the air over it or right beside it: for 0.2 s. (Its handle keeps many jumps from landing on it.)
		onTop = if math.abs(way.X) < 6.6 and math.abs(way.Z) < 5.6 and way.Y > 5 then onTop + dt else 0
		if (hands.hold >= 1 or onTop >= 0.2) and not pushed then
			pushed = true
			actions.push()
			task.delay(1, function()
				pushed = false
			end)
		end
	end

	RunService.Heartbeat:Connect(function(dt)
		plunger(dt)
		local r = root()
		if not hands.active or hands.left < 1 or not r then
			hands.aimed, wished = nil, nil
			return
		end
		if wished and (taken[wished.id] or not run(wished, r)) then
			wished = nil
			local hum = r.Parent:FindFirstChildOfClass("Humanoid")
			hum:MoveTo(r.Position)
		end
		if wished then
			hands.aimed = wished
		else
			hands.aimed = nearest(r.Position)
		end
	end)

	-- input
	UserInputService.TouchTapInWorld:Connect(function(at, ui)
		if not ui then
			hands.tap(at.X, at.Y)
		end
	end)
	UserInputService.InputBegan:Connect(function(input, ui)
		if ui then
			return
		end
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			local at = UserInputService:GetMouseLocation()
			hands.tap(at.X, at.Y)
		elseif input.KeyCode == Enum.KeyCode.E or input.KeyCode == Enum.KeyCode.ButtonR2 then
			if hands.near then
				hands.push(true)
			else
				hands.throw()
			end
		end
	end)
	UserInputService.InputEnded:Connect(function(input)
		if input.KeyCode == Enum.KeyCode.E or input.KeyCode == Enum.KeyCode.ButtonR2 then
			hands.push(false)
		end
	end)
	Hands.current = hands -- for the tests
	return hands
end

return Hands

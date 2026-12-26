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
local KEEP = 4 -- seconds a tapped support stays aimed at
local Hands = {}

-- actions: throw(id), take(id), push(). house() -> the drawn house, for taps
function Hands.new(actions)
	local hands = { active = false, plungerReady = false, left = 0, aimed = nil, near = false, hold = 0 }
	local supports, byBody, floor, site = {}, {}, 1, nil
	local taken = {} -- [support id] = "mine" | "other"
	local wished, wishedUntil = nil, 0 -- tapped, but not thrown at yet (too far away): it stays aimed at while I walk there
	local lastThrow, holding, pushed = 0, false, false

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

	-- Which support is meant by this place on the house? The one that was hit, else the nearest one on the same floor.
	function hands.meant(point, body)
		local direct = body and byBody[body]
		if direct then
			return direct
		end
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
	function hands.tap(x, y) -- a place on the screen, in pixels of the viewport
		if not hands.active then
			return nil
		end
		local camera = workspace.CurrentCamera
		local ray = camera:ViewportPointToRay(x, y)
		local model = actions.house()
		local s = nil
		if model then
			local params = RaycastParams.new()
			params.FilterType, params.FilterDescendantsInstances = Enum.RaycastFilterType.Include, { model }
			local hit = workspace:Raycast(ray.Origin, ray.Direction * 1000, params)
			if hit then
				s = hands.meant(hit.Position, tonumber(hit.Instance.Name))
			end
		end
		if not s then -- beside the house: what is close to the finger
			local least = FINGER
			for _, o in supports do
				local at, seen = camera:WorldToViewportPoint(o.position)
				local far = (Vector2.new(at.X, at.Y) - Vector2.new(x, y)).Magnitude
				if seen and far < least then
					s, least = o, far
				end
			end
		end
		if not s then
			return nil
		end
		if taken[s.id] == "mine" then
			actions.take(s.id)
		elseif not taken[s.id] and not throwAt(s) then
			wished, wishedUntil = s, os.clock() + KEEP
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
			hands.near, hands.hold = false, 0
			return
		end
		local way = r.Position - site.plunger.Position
		local flat = (way * V(1, 0, 1)).Magnitude
		hands.near = flat <= Phases.PLUNGER - 2
		hands.hold = if hands.near and holding then math.min(1, hands.hold + dt / Phases.HOLD) else 0
		if (hands.hold >= 1 or flat < 5 and way.Y > 6) and not pushed then -- held long enough, or jumped on it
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
			hands.aimed = nil
			return
		end
		if wished and (os.clock() > wishedUntil or taken[wished.id]) then
			wished = nil
		end
		if wished then
			hands.aimed = if reach(wished, r.Position) then wished else nil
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

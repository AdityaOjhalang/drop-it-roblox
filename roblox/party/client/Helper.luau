-- The first ten seconds without words (PARTY.md, second 0). In the first round of a player, until the first own throw:
-- somebody in a yellow vest throws a toy bomb at a support again and again, an arrow stands over the support that the
-- button would hit, and a hand taps the button (Hud). In the same round, when the plunger lights up: arrows on the
-- street show the way to it. Every number is in Style.helper.
local Players = game:GetService("Players")

local Style = require(script.Parent:FindFirstChild("Style") or game:GetService("ReplicatedStorage"):FindFirstChild("Style", true))

local S = Style.helper
local V, rgb = Vector3.new, Color3.fromRGB
local UP = V(0, 1, 0)
local Helper = { thrown = false, over = false, phase = nil }

local played = false
-- Hud tells every phase. The first round is over when one that was played here has its result
function Helper.said(name, data)
	if name == "place" or name == "plunger" then
		played = true
	elseif played and (name == "next" or name == "result" and not data.failed) then
		Helper.over = true
	end
	Helper.phase = name
end
function Helper.teaching() -- throwing still has to be shown
	return not Helper.over and not Helper.thrown and (Helper.phase == "place" or Helper.phase == "plunger")
end

-- the things in the world. Made by Look
function Helper.new(parent)
	local helper = {}
	local folder = Instance.new("Folder")
	folder.Name = "Helper"
	folder.Parent = parent

	local function part(into, size, cf, color, material, shape)
		local p = Instance.new("Part")
		p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = true, false, false, false, false
		if shape then
			p.Shape = shape
		end
		p.Size, p.CFrame, p.Color, p.Material = size, cf, color, material or Enum.Material.SmoothPlastic
		p.Parent = into
		return p
	end

	-- the figure: drawn once, shown while it has something to teach
	local figure = Instance.new("Model")
	figure.Name = "Helper"
	local foot = V(S.at.X, 0, S.at.Z)
	local bomb, splat = nil, nil
	local arm, shoulder, hand = nil, nil, nil
	local aimAt, turned = nil, CFrame.new()
	local function build(target)
		figure:ClearAllChildren()
		turned = CFrame.lookAt(foot, V(target.X, 0, target.Z))
		local function add(size, at, color, material, shape)
			return part(figure, size, turned * at, color, material, shape)
		end
		for _, x in { -0.55, 0.55 } do
			add(V(0.9, 2.2, 0.9), CFrame.new(x, 1.1, 0), rgb(46, 52, 70))
		end
		add(V(2.2, 2.2, 1.2), CFrame.new(0, 3.3, 0), S.vest)
		add(V(2.26, 0.4, 1.26), CFrame.new(0, 3, 0), rgb(245, 248, 250), Enum.Material.Neon)
		add(V(1.4, 1.4, 1.4), CFrame.new(0, 5.1, 0), rgb(240, 196, 150), nil, Enum.PartType.Ball)
		add(V(1.7, 0.6, 1.7), CFrame.new(0, 5.8, 0), S.vest)
		add(V(0.7, 2, 0.7), CFrame.new(-1.45, 3.3, 0), S.vest)
		shoulder = CFrame.new(1.45, 4.1, 0)
		arm = add(V(0.7, 2, 0.7), shoulder * CFrame.new(0, -0.8, 0), S.vest)
		hand = turned * CFrame.new(1.45, 5.6, -0.4)
		bomb = part(figure, V(S.size, S.size, S.size), hand, S.color, Enum.Material.Neon, Enum.PartType.Ball)
		splat = part(figure, V(0.25, S.splat, S.splat), CFrame.new(target) * CFrame.Angles(0, math.pi / 2, 0), S.color, nil, Enum.PartType.Cylinder)
		splat.Transparency = 1
	end

	-- the arrow over the support
	local mark = part(folder, V(0.2, 0.2, 0.2), CFrame.new(0, -60, 0), S.color)
	mark.Transparency = 1
	local sign = Instance.new("BillboardGui")
	sign.Name = "Arrow"
	sign.Size, sign.AlwaysOnTop, sign.Enabled = UDim2.fromOffset(S.arrow, S.arrow * 1.2), true, false
	local point = Instance.new("TextLabel")
	point.Size, point.BackgroundTransparency, point.Text = UDim2.fromScale(1, 1), 1, "▼"
	point.TextColor3, point.TextScaled, point.Font = S.yellow, true, Style.hud.font
	local edge = Instance.new("UIStroke")
	edge.Thickness, edge.Color = 3, Style.hud.ink
	edge.Parent, point.Parent, sign.Parent = point, sign, mark

	-- the way to the plunger: arrow heads that run along the street
	local way = Instance.new("Folder")
	way.Name = "Way"
	local heads = {}
	for k = 1, S.steps do
		heads[k] = { part(way, V(0.7, 0.2, 3), CFrame.new(0, -60, 0), S.yellow, Enum.Material.Neon), part(way, V(0.7, 0.2, 3), CFrame.new(0, -60, 0), S.yellow, Enum.Material.Neon) }
	end

	local target, under, plunger = nil, nil, nil
	-- a new house: the figure throws at the support in front that is nearest to it
	function helper.show(supports, site)
		plunger = site.plunger.Position
		local best, least = nil, math.huge
		for _, s in supports do
			local far = math.abs(s.position.X - foot.X) - s.position.Z * 4
			if s.storey == 0 and far < least then
				best, least = s, far
			end
		end
		target = best and best.position + V(0, 0, 1.2)
		if target then
			build(target)
		end
	end
	function helper.aim(support) -- the support the button would hit, or nil
		under = support
	end

	local t = 0
	function helper.step(dt, clock)
		t = (t + dt) % S.every
		local teach = Helper.teaching() and target ~= nil
		figure.Parent = if teach then folder else nil
		sign.Enabled = teach and under ~= nil
		if teach then
			local release = 0.35
			local u = (t - release) / S.flight
			local from = hand.Position
			arm.CFrame = turned * shoulder * CFrame.Angles(if t < release then math.pi * t / release else math.pi * math.max(0, 1 - u * 2), 0, 0) * CFrame.new(0, -0.8, 0)
			if u < 1 then -- in the hand, then in the air
				bomb.Position = if u < 0 then from else from:Lerp(target, u) + UP * (Style.bomb.arc * 4 * u * (1 - u))
				bomb.Transparency, splat.Transparency = 0, 1
			else -- it sticks, then fades: nothing is left on the support
				local gone = math.clamp((t - release - S.flight - S.stays) / 0.4, 0, 1)
				bomb.Position = target
				bomb.Transparency, splat.Transparency = gone, gone
			end
		end
		if sign.Enabled then
			mark.Position = under.position + V(0, under.size.Y / 2 + 2 + math.abs(math.sin(clock * 4)) * 2.5, 1.5)
		end

		local character = Players.LocalPlayer.Character
		local root = character and character:FindFirstChild("HumanoidRootPart")
		local show = not Helper.over and Helper.phase == "plunger" and root ~= nil and plunger ~= nil
		way.Parent = if show then folder else nil
		if show then
			local from = V(root.Position.X, 0.45, root.Position.Z)
			local line = V(plunger.X, 0.45, plunger.Z) - from
			local long = line.Magnitude
			local to = if long > 0.1 then line.Unit else V(0, 0, 1)
			for k, head in heads do
				local at = 4 + (k - 1) * S.apart + clock * S.run % S.apart
				local seen = at < long - 6
				local tip = CFrame.lookAt(from + to * at, from + to * (at + 1))
				for side, p in head do
					local x = if side == 1 then -1 else 1
					p.CFrame = tip * CFrame.new(x * 0.95, 0, 0) * CFrame.Angles(0, x * math.pi / 4, 0)
					p.Transparency = if seen then 0 else 1
				end
			end
		end
	end
	return helper
end

return Helper

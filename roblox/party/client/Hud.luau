-- The screen of the party version: big numbers, one button, few words. Contract: party/shared/Phases.luau.
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")

local Style = require(script.Parent:FindFirstChild("Style") or game:GetService("ReplicatedStorage"):FindFirstChild("Style", true))
local Layout = require(script.Parent:WaitForChild("HudLayout"))
local Blast = require(script.Parent:WaitForChild("Blast"))
local Helper = require(script.Parent:WaitForChild("Helper"))

local H = Style.hud
local rgb = Color3.fromRGB
local Hud = {}

local function make(class, parent, props)
	local o = Instance.new(class)
	for k, v in props do
		o[k] = v
	end
	o.Parent = parent
	return o
end
local function corner(o, r)
	make("UICorner", o, { CornerRadius = UDim.new(0, r) })
end
local function outline(o, thick, color, border)
	make("UIStroke", o, { Thickness = thick, Color = color or H.ink, ApplyStrokeMode = if border then Enum.ApplyStrokeMode.Border else Enum.ApplyStrokeMode.Contextual, LineJoinMode = Enum.LineJoinMode.Round })
end
-- big words with a strong outline, no box behind them
local function words(parent, name, size, color, extra)
	local props = { Name = name, BackgroundTransparency = 1, BorderSizePixel = 0, Font = H.font, TextSize = size, TextColor3 = color or H.white, Text = "", Size = UDim2.fromScale(1, 1) }
	for k, v in extra or {} do
		props[k] = v
	end
	local o = make("TextLabel", parent, props)
	outline(o, if size >= H.huge then H.stroke * 2 else H.stroke)
	return o
end
-- a toy bomb made of frames
local function bombIcon(parent, size, at, color)
	local ball = make("Frame", parent, { Name = "Icon", Size = UDim2.new(0, size, 0, size), Position = at, AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = color, BorderSizePixel = 0 })
	corner(ball, size)
	outline(ball, H.stroke, H.ink, true)
	make("Frame", ball, { Size = UDim2.new(0.36, 0, 0.2, 0), Position = UDim2.new(0.32, 0, -0.14, 0), BackgroundColor3 = H.ink, BorderSizePixel = 0 })
	local shine = make("Frame", ball, { Size = UDim2.new(0.22, 0, 0.22, 0), Position = UDim2.new(0.2, 0, 0.18, 0), BackgroundColor3 = H.white, BackgroundTransparency = 0.3, BorderSizePixel = 0 })
	corner(shine, size)
	return ball
end

function Hud.new(actions)
	local gui = make("ScreenGui", Players.LocalPlayer:WaitForChild("PlayerGui"), { Name = "PartyHud", ResetOnSpawn = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling })
	local root = make("Frame", gui, { Name = "Root", BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1) })
	local scale = make("UIScale", root, {})

	local places = {} -- name -> frame
	local function box(name, class, props)
		props = props or {}
		props.Name, props.Visible, props.BorderSizePixel = name, false, 0
		if props.BackgroundTransparency == nil and class == nil then
			props.BackgroundTransparency = 1
		end
		local o = make(class or "Frame", root, props)
		places[name] = o
		return o
	end

	local title = words(box("title"), "Text", H.small, H.white, { TextXAlignment = Enum.TextXAlignment.Left })
	local timer = words(box("timer"), "Text", H.big, H.white)
	local banner = words(box("banner"), "Text", H.big, H.yellow)

	local throw = box("throw", "TextButton", { BackgroundColor3 = H.red, Text = "", AutoButtonColor = true })
	corner(throw, 56)
	outline(throw, H.stroke + 1, H.white, true)
	local throwIcon = bombIcon(throw, 46, UDim2.fromScale(0.5, 0.4), H.ink)
	local throwWord = words(throw, "Word", H.small, H.white, { Size = UDim2.new(1, 0, 0, 26), Position = UDim2.new(0, 0, 0.68, 0) })
	throw.Activated:Connect(function()
		actions.throw()
	end)

	-- the hand that taps the button until this player has thrown once (first round only)
	local tapping = words(throw, "Hand", 62, H.white, { Text = "👇", Size = UDim2.new(0, 70, 0, 70), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, 0, -0.34, 0), ZIndex = 5, Visible = false })
	TweenService:Create(tapping, TweenInfo.new(0.4, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Position = UDim2.new(0.5, 0, -0.08, 0) }):Play()

	local bombs = box("bombs")
	local bombsIcon = bombIcon(bombs, 40, UDim2.new(0, 24, 0.55, 0), H.red)
	local bombsNumber = words(bombs, "Number", 56, H.white, { Size = UDim2.new(1, -44, 1, 0), Position = UDim2.new(0, 44, 0, 0) })

	local push = box("push", "TextButton", { BackgroundColor3 = H.yellow, Text = "", AutoButtonColor = false })
	corner(push, 18)
	outline(push, H.stroke + 1, H.ink, true)
	local held = make("Frame", push, { Name = "Held", BackgroundColor3 = H.red, BorderSizePixel = 0, Size = UDim2.new(0, 0, 1, 0) })
	corner(held, 18)
	words(push, "Word", H.big, H.white, { Text = "PUSH!", ZIndex = 2 })
	local pressing = false
	local function press(down)
		if pressing ~= down then
			pressing = down
			actions.push(down)
		end
	end
	local function finger(input)
		return input.UserInputType == Enum.UserInputType.Touch or input.UserInputType == Enum.UserInputType.MouseButton1
	end
	push.InputBegan:Connect(function(input)
		if finger(input) then
			press(true)
		end
	end)
	push.InputEnded:Connect(function(input)
		if finger(input) then
			press(false)
		end
	end)

	local calm = box("calm", "TextButton", { BackgroundColor3 = H.ink, BackgroundTransparency = H.dim, Text = "" })
	corner(calm, 14)
	local calmWord = words(calm, "Word", 15, H.white, { Text = "SHAKE\nON", TextWrapped = true })
	calm.Activated:Connect(function()
		Blast.lessShake = not Blast.lessShake
		calmWord.Text = if Blast.lessShake then "SHAKE\nLOW" else "SHAKE\nON"
		calmWord.TextColor3 = if Blast.lessShake then H.yellow else H.white
	end)

	local number = words(box("number"), "Text", H.huge, H.white)
	local run = words(box("run"), "Text", H.big, H.red)

	local percent = words(box("percent"), "Text", H.percent, H.white)
	local stars = box("stars")
	local star = {}
	for k = 1, 3 do
		star[k] = words(stars, "Star" .. k, 50, H.grey, { Text = "★", Size = UDim2.new(0, 50, 1, 0), Position = UDim2.new(0, (k - 1) * 50, 0, 0) })
	end
	local best = words(box("best"), "Text", H.big, H.white, { TextScaled = false })
	local sentence = words(box("sentence"), "Text", H.small, H.white, { TextWrapped = true })

	local list = box("list", nil, { BackgroundColor3 = H.ink, BackgroundTransparency = H.dim })
	corner(list, 10)
	local rows = {}
	for k = 1, Layout.ROWS do
		local r = make("Frame", list, { Name = "Row" .. k, BackgroundTransparency = 1, Size = UDim2.new(1, -12, 0, Layout.ROW), Position = UDim2.new(0, 6, 0, 4 + (k - 1) * Layout.ROW), Visible = false })
		local dot = make("Frame", r, { Size = UDim2.new(0, 11, 0, 11), Position = UDim2.new(0, 0, 0, 4), BorderSizePixel = 0 })
		corner(dot, 11)
		local who = make("TextLabel", r, { Name = "Who", BackgroundTransparency = 1, Font = H.font, TextSize = 15, TextColor3 = H.white, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, Size = UDim2.new(1, -54, 1, 0), Position = UDim2.new(0, 16, 0, 0), Text = "" })
		local points = make("TextLabel", r, { Name = "Points", BackgroundTransparency = 1, Font = H.font, TextSize = 15, TextColor3 = H.yellow, TextXAlignment = Enum.TextXAlignment.Right, Size = UDim2.new(0, 40, 1, 0), Position = UDim2.new(1, -40, 0, 0), Text = "" })
		rows[k] = { frame = r, dot = dot, who = who, points = points }
	end

	local mine = H.red -- my colour, from the list
	local listed = false
	local phaseName = nil

	local function fit()
		local size = gui.AbsoluteSize
		if size.X < 100 then
			return
		end
		local s = Layout.scale(size.Y, Style.hud.baseHeight, Style.hud.mostScale)
		scale.Scale = s
		root.Size = UDim2.fromScale(1 / s, 1 / s)
		for name, r in Layout.rects(size.X / s, size.Y / s) do
			local o = places[name]
			o.Position, o.Size = UDim2.new(0, r.x, 0, r.y), UDim2.new(0, r.w, 0, r.h)
		end
	end
	gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(fit)
	fit()

	local function show(names)
		for name, o in places do
			o.Visible = names[name] == true or (name == "list" and listed and phaseName ~= "run" and phaseName ~= "result")
				or (name == "calm" and (phaseName == "place" or phaseName == "plunger" or phaseName == "fall"))
		end
		if not places.push.Visible then
			press(false)
			held.Size = UDim2.new(0, 0, 1, 0)
		end
	end
	local function button(data, on)
		if data.left > 0 or data.canTake then
			on.throw = true
			local bright = data.canThrow or data.canTake
			throw.BackgroundColor3 = if data.canTake then H.yellow elseif bright then H.red else H.grey
			throw.BackgroundTransparency = if bright then 0 else 0.25
			throwWord.Text = if data.canTake then "TAKE" else "THROW"
			throwIcon.BackgroundColor3 = mine
		end
	end

	local starsShown, failed = 0, false
	local draw = {}
	function draw.place(data, on)
		on.title, on.timer, on.bombs = true, true, true
		title.Text = data.house
		timer.Text = tostring(data.seconds)
		timer.TextColor3 = if data.seconds <= 10 then H.yellow else H.white
		-- with no bomb left: the same sign says how many of all hang
		bombsNumber.Text = if data.left == 0 then `{data.hanging} / {data.total}` else tostring(data.left)
		bombsNumber.TextSize = if data.left == 0 then 44 else 56
		bombsIcon.BackgroundColor3 = if data.left == 0 then H.ink else mine
		button(data, on)
	end
	function draw.plunger(data, on)
		draw.place(data, on)
		timer.TextColor3 = H.red
		if data.near then
			on.push, on.bombs = true, nil
			on.banner, banner.Text = true, "HOLD IT!"
			held.Size = UDim2.new(math.clamp(data.hold, 0, 1), 0, 1, 0)
		else
			on.banner, banner.Text = true, if failed then "Cable was loose! Push again" else "GO TO THE PLUNGER!"
		end
	end
	function draw.run(data, on)
		on.number, on.run = true, true
		number.Text = tostring(data.number)
		number.TextColor3 = if data.number <= 3 then H.red else H.white
		-- the bangs come: half see-through, so they are seen behind it
		number.TextTransparency = if data.number <= 1 then 0.5 else 0
		for _, c in number:GetChildren() do
			if c:IsA("UIStroke") then
				c.Transparency = number.TextTransparency
			end
		end
		run.Text = if data.inside then "▼ RUN! ▼" else "SAFE"
		run.TextColor3 = if data.inside then H.red else H.green
	end
	function draw.fall() end
	function draw.result(data, on)
		if data.failed then
			failed = true
			on.banner, banner.Text = true, "Cable was loose! Push again"
			return
		end
		on.percent, on.stars = true, true
		percent.Text = `{data.percent} % DOWN`
		if starsShown < 1 then
			starsShown = 1
			for k, s in star do
				s.TextColor3 = H.grey
				if k <= data.stars then -- flies in from above, one after the other
					s.TextColor3 = H.yellow
					s.Position = UDim2.new(0, (k - 1) * 50, 3, 0)
					TweenService:Create(s, TweenInfo.new(0.45, Enum.EasingStyle.Back, Enum.EasingDirection.Out, 0, false, (k - 1) * 0.3), { Position = UDim2.new(0, (k - 1) * 50, 0, 0) }):Play()
				end
			end
		end
		if data.step >= 2 then
			if data.best and data.best.name ~= "" then
				on.best = true
				best.Text = `Best bomb: {if data.best.mine then "YOU" else data.best.name}`
				best.TextColor3 = data.best.color
			end
			if data.sentence ~= "" then
				on.sentence, sentence.Text = true, data.sentence
			end
		end
	end
	function draw.next(data, on)
		if not data.house then -- the server has only just started
			return
		end
		on.banner = true
		banner.Text = if data.same then `AGAIN: +{data.more} bomb{if data.more == 1 then "" else "s"} each` else `NEXT: {data.house}`
	end

	local self = {}
	function self.phase(name, data)
		phaseName = name
		if name ~= "result" then
			starsShown = 0
		end
		if name == "run" then
			failed = false
		end
		Helper.said(name, data)
		local on = {}
		if draw[name] then
			draw[name](data, on)
		end
		tapping.Visible = on.throw == true and Helper.teaching()
		show(on)
	end
	function self.list(list_)
		listed = #list_ > 0
		for k, r in rows do
			local row = list_[k]
			r.frame.Visible = row ~= nil
			if row then
				r.dot.BackgroundColor3 = row.color
				r.who.Text = if row.me then "You" else row.name
				r.who.TextColor3 = if row.me then H.yellow else H.white
				r.points.Text = if row.best > 0 then `★{row.best}  {row.counted}` else tostring(row.counted)
				if row.me then
					mine = row.color
				end
			end
		end
		list.Visible = listed and phaseName ~= "run" and phaseName ~= "result"
	end
	return self
end

return Hud

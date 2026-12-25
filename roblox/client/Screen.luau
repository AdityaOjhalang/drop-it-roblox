-- Buttons, countdown, result and the measuring screen. Made for a phone first: big buttons, few words.
local Screen = {}
local Layout = require(script.Parent:WaitForChild("Layout"))
local rgb = Color3.fromRGB
local INK, PAPER, LINE, SIGN, GOOD, BAD = rgb(24, 27, 31), rgb(246, 244, 238), rgb(62, 67, 74), rgb(255, 196, 38), rgb(112, 214, 140), rgb(255, 122, 104)
local BOLD, PLAIN = Enum.Font.BuilderSansBold, Enum.Font.BuilderSansMedium

local function make(class, parent, props, children)
	local o = Instance.new(class)
	for k, v in props do
		o[k] = v
	end
	for _, c in children or {} do
		c.Parent = o
	end
	o.Parent = parent
	return o
end
local function round(r)
	return make("UICorner", nil, { CornerRadius = UDim.new(0, r) })
end
local function text(parent, props)
	local base = { BackgroundTransparency = 1, Font = PLAIN, TextColor3 = PAPER, TextSize = 18, TextXAlignment = Enum.TextXAlignment.Left, TextWrapped = true, BorderSizePixel = 0 }
	for k, v in props do
		base[k] = v
	end
	return make("TextLabel", parent, base)
end

local function place(r)
	return { Position = UDim2.new(0, r.x, 0, r.y), Size = UDim2.new(0, r.w, 0, r.h) }
end
local function with(r, props)
	for k, v in place(r) do
		props[k] = v
	end
	return props
end

function Screen.new(plans, act, titleText)
	local gui = make("ScreenGui", game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui"), { Name = "DropIt", ResetOnSpawn = false, IgnoreGuiInset = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling })
	local self = {}

	local L = Layout.rects(1600, 900) -- what does not depend on the size of the screen

	-- plans in a strip at the top, Fire and Again under them ---------------------------------
	local side = make("Frame", gui, with(L.strip, { BackgroundColor3 = INK, BackgroundTransparency = 0.08 }), { round(10) })
	text(side, with(L.title, { Text = titleText or "Choose a plan", Font = BOLD, TextSize = 17 }))
	local chosen, buttons = 1, {}
	local function button(parent, props)
		local base = { AutoButtonColor = true, Font = BOLD, TextSize = 18, TextColor3 = PAPER, BackgroundColor3 = LINE, BorderSizePixel = 0 }
		for k, v in props do
			base[k] = v
		end
		return make("TextButton", parent, base, { round(8) })
	end
	local about
	local function choose(k)
		chosen = k
		for i, b in buttons do
			b.BackgroundColor3 = if i == k then PAPER else LINE
			b.TextColor3 = if i == k then INK else PAPER
		end
		about.Text = plans[k].about
	end
	for k, p in plans do
		buttons[k] = button(side, with(L.plans[k], { Text = p.name }))
		buttons[k].Activated:Connect(function()
			choose(k)
		end)
	end
	about = text(side, with(L.about, { Text = "", TextSize = 15, TextColor3 = rgb(206, 208, 210) }))
	local fire = button(side, with(L.fire, { Text = "Fire", TextSize = 24, BackgroundColor3 = SIGN, TextColor3 = INK }))
	local again = button(side, with(L.again, { Text = "Again" }))
	fire.Activated:Connect(function()
		act("fire", chosen)
	end)
	again.Activated:Connect(function()
		act("again")
	end)
	local hasRecording, busy, covered = false, true, false -- covered: the sheet is over the whole screen
	local function enable()
		fire.Active, fire.AutoButtonColor, fire.BackgroundTransparency, fire.TextTransparency = not busy, not busy, if busy then 0.65 else 0, if busy then 0.5 else 0
		local can = hasRecording and not busy
		again.Active, again.AutoButtonColor, again.BackgroundTransparency, again.TextTransparency = can, can, if can then 0 else 0.65, if can then 0 else 0.5
	end
	function self.busy(on)
		busy = on
		side.Visible = not (busy or covered)
		enable()
	end
	function self.recording(on)
		hasRecording = on
		enable()
	end
	choose(1)
	enable()

	-- countdown -----------------------------------------------------------------------------
	local count = make("Frame", gui, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 14), Size = UDim2.new(0, 250, 0, 104), BackgroundColor3 = INK, BackgroundTransparency = 0.08, Visible = false }, { round(10) })
	local stripe = make("Frame", count, { Size = UDim2.new(1, -20, 0, 5), Position = UDim2.new(0, 10, 0, 8), BackgroundColor3 = SIGN, BorderSizePixel = 0 })
	local number = text(count, { Text = "", Font = BOLD, TextSize = 58, Size = UDim2.new(1, 0, 0, 62), Position = UDim2.new(0, 0, 0, 13), TextXAlignment = Enum.TextXAlignment.Center, TextColor3 = SIGN })
	local note = text(count, { Text = "", TextSize = 16, Size = UDim2.new(1, 0, 0, 22), Position = UDim2.new(0, 0, 0, 74), TextXAlignment = Enum.TextXAlignment.Center })
	function self.countdown(n, line, blink)
		count.Visible = n ~= nil
		if n then
			number.Text, note.Text = n, line
			number.TextSize = if #n > 3 then 28 else 58
			stripe.BackgroundTransparency = if blink then 0 else 0.7
		end
	end

	-- result and numbers --------------------------------------------------------------------
	local sheet = make("Frame", gui, { AnchorPoint = Vector2.new(1, 0), BackgroundColor3 = INK, BackgroundTransparency = 0.05, Visible = false, Active = true }, { round(10) })
	local heading = text(sheet, { Text = "", Font = BOLD, TextSize = 24, Position = UDim2.new(0, L.heading.x, 0, L.heading.y), Size = UDim2.new(1, -112, 0, L.heading.h) })
	local close = button(sheet, { Text = "Close", TextSize = 18, Size = UDim2.new(0, L.close.w, 0, L.close.h), Position = UDim2.new(1, -L.close.w - 8, 0, L.close.y) })
	local list = make("ScrollingFrame", sheet, { Position = UDim2.new(0, L.list.x, 0, L.list.y), Size = UDim2.new(1, -24, 1, -L.list.y - 8), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollingDirection = Enum.ScrollingDirection.Y }, {
		make("UIListLayout", nil, { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }), make("UIPadding", nil, { PaddingRight = UDim.new(0, 12) }),
	})
	local open = button(gui, { Text = "Numbers", TextSize = 16, Size = UDim2.new(0, L.numbers.w, 0, L.numbers.h), AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -8, 0, L.numbers.y), Visible = false })
	local narrow = false
	local function fit() -- the sheet for this size of screen
		local size = gui.AbsoluteSize
		local r = Layout.rects(size.X, size.Y)
		narrow = r.narrow
		sheet.Position = UDim2.new(1, -(size.X - r.sheet.x - r.sheet.w), 0, r.sheet.y)
		sheet.Size = if narrow then UDim2.new(1, -16, 1, -16) else UDim2.new(0, r.sheet.w, 0, r.sheet.h)
	end
	local function show(on, reopen)
		sheet.Visible, open.Visible = on, reopen
		covered = on and narrow
		side.Visible = not (busy or covered)
	end
	gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(function()
		fit()
		show(sheet.Visible, open.Visible)
	end)
	fit()
	close.Activated:Connect(function()
		show(false, true)
	end)
	open.Activated:Connect(function()
		show(true, false)
	end)
	function self.hideSheet()
		show(false, false)
	end
	--- lines: { { label, value, limit, good } }, copy: the text that can be copied
	function self.showSheet(title, sentences, lines, copy)
		for _, c in list:GetChildren() do
			if c:IsA("GuiObject") then
				c:Destroy()
			end
		end
		local order = 0
		local function put(props)
			order += 1
			props.LayoutOrder = order
			props.AutomaticSize = Enum.AutomaticSize.Y
			props.Size = props.Size or UDim2.new(1, 0, 0, 0)
			return text(list, props)
		end
		fit()
		heading.Text = title
		local function sentencesNow()
			for _, s in sentences do
				put({ Text = s, TextSize = 16, TextColor3 = rgb(214, 216, 218) })
			end
		end
		local function word(l)
			return if l[4] == nil then "" elseif l[4] then "GOOD" else "BAD"
		end
		if narrow then -- all numbers first and on one screen, so that one screenshot is enough
			order += 1
			local grid = make("Frame", list, { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, math.ceil(#lines / 2) * Layout.row), LayoutOrder = order })
			for k, l in lines do
				local r = make("Frame", grid, { BackgroundTransparency = 1, Size = UDim2.new(0.5, -8, 0, Layout.row), Position = UDim2.new((k - 1) % 2 * 0.5, (k - 1) % 2 * 8, 0, (k - 1) // 2 * Layout.row) })
				text(r, { Text = l[1], TextSize = 14, Size = UDim2.new(1, -124, 0, 16), TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false })
				text(r, { Text = l[3], TextSize = 11, Size = UDim2.new(1, -44, 0, 13), Position = UDim2.new(0, 0, 0, 16), TextColor3 = rgb(160, 165, 170), TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false })
				text(r, { Text = l[2], Font = BOLD, TextSize = 14, Size = UDim2.new(0, 76, 0, 16), Position = UDim2.new(1, -120, 0, 0), TextXAlignment = Enum.TextXAlignment.Right })
				text(r, { Text = word(l), Font = BOLD, TextSize = 14, TextColor3 = if l[4] then GOOD else BAD, Size = UDim2.new(0, 40, 0, 16), Position = UDim2.new(1, -40, 0, 0), TextXAlignment = Enum.TextXAlignment.Right })
			end
			sentencesNow()
		else
			sentencesNow()
			put({ Text = "Numbers for this device", Font = BOLD, TextSize = 19, Size = UDim2.new(1, 0, 0, 28) })
			for _, l in lines do
				order += 1
				local r = make("Frame", list, { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 40), LayoutOrder = order })
				text(r, { Text = l[1], TextSize = 16, Size = UDim2.new(1, -150, 0, 20) , TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false })
				text(r, { Text = l[3], TextSize = 14, Size = UDim2.new(1, -150, 0, 18), Position = UDim2.new(0, 0, 0, 20), TextColor3 = rgb(160, 165, 170), TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false })
				text(r, { Text = l[2], Font = BOLD, TextSize = 18, Size = UDim2.new(0, 84, 1, 0), Position = UDim2.new(1, -146, 0, 0), TextXAlignment = Enum.TextXAlignment.Right })
				text(r, { Text = word(l), Font = BOLD, TextSize = 17, TextColor3 = if l[4] then GOOD else BAD, Size = UDim2.new(0, 54, 1, 0), Position = UDim2.new(1, -54, 0, 0), TextXAlignment = Enum.TextXAlignment.Right })
			end
		end
		put({ Text = "Send these numbers: tap the button, then copy.", TextSize = 16, Size = UDim2.new(1, 0, 0, 28) })
		order += 1
		local mark = button(list, { Text = "Mark all text", Size = UDim2.new(0, L.mark.w, 0, L.mark.h), LayoutOrder = order })
		order += 1
		local box = make("TextBox", list, { Text = copy, TextEditable = true, ClearTextOnFocus = false, MultiLine = true, TextWrapped = true, Font = Enum.Font.Code, TextSize = 14, TextColor3 = INK, BackgroundColor3 = PAPER, BorderSizePixel = 0,
			TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = order },
			{ round(6), make("UIPadding", nil, { PaddingTop = UDim.new(0, 8), PaddingBottom = UDim.new(0, 8), PaddingLeft = UDim.new(0, 8), PaddingRight = UDim.new(0, 8) }) })
		mark.Activated:Connect(function()
			box:CaptureFocus()
			box.SelectionStart, box.CursorPosition = 1, #copy + 1
		end)
		box.FocusLost:Connect(function() -- typing into it changes nothing
			box.Text = copy
		end)
		list.CanvasPosition = Vector2.zero
		show(true, false)
	end
	return self
end

return Screen

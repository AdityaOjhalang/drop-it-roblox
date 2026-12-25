-- Buttons, countdown, result and the measuring screen. Made for a phone first: big buttons, few words.
local Screen = {}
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

function Screen.new(plans, act)
	local gui = make("ScreenGui", game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui"), { Name = "DropIt", ResetOnSpawn = false, IgnoreGuiInset = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling })
	local self = {}

	-- plans on the left, Fire and Again under them ------------------------------------------
	local side = make("Frame", gui, { Position = UDim2.new(0, 12, 0, 12), Size = UDim2.new(0, 236, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundColor3 = INK, BackgroundTransparency = 0.08 }, {
		round(10), make("UIPadding", nil, { PaddingTop = UDim.new(0, 10), PaddingBottom = UDim.new(0, 10), PaddingLeft = UDim.new(0, 10), PaddingRight = UDim.new(0, 10) }),
		make("UIListLayout", nil, { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }),
	})
	text(side, { Text = "Harbour House: choose a plan", Font = BOLD, Size = UDim2.new(1, 0, 0, 20), LayoutOrder = 1, TextSize = 17 })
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
		buttons[k] = button(side, { Text = p.name, Size = UDim2.new(1, 0, 0, 40), LayoutOrder = 1 + k })
		buttons[k].Activated:Connect(function()
			choose(k)
		end)
	end
	about = text(side, { Text = "", Size = UDim2.new(1, 0, 0, 36), TextSize = 15, LayoutOrder = 8, TextColor3 = rgb(206, 208, 210) })
	local row = make("Frame", side, { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 52), LayoutOrder = 9 })
	local fire = button(row, { Text = "Fire", TextSize = 24, Size = UDim2.new(0.58, -4, 1, 0), BackgroundColor3 = SIGN, TextColor3 = INK })
	local again = button(row, { Text = "Again", Size = UDim2.new(0.42, -4, 1, 0), Position = UDim2.new(0.58, 4, 0, 0) })
	fire.Activated:Connect(function()
		act("fire", chosen)
	end)
	again.Activated:Connect(function()
		act("again")
	end)
	local hasRecording, busy = false, true
	local function enable()
		fire.Active, fire.AutoButtonColor, fire.BackgroundTransparency, fire.TextTransparency = not busy, not busy, if busy then 0.65 else 0, if busy then 0.5 else 0
		local can = hasRecording and not busy
		again.Active, again.AutoButtonColor, again.BackgroundTransparency, again.TextTransparency = can, can, if can then 0 else 0.65, if can then 0 else 0.5
	end
	function self.busy(on)
		busy = on
		side.Visible = not on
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
	local sheet = make("Frame", gui, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -12, 0, 12), Size = UDim2.new(0.52, 0, 1, -24), BackgroundColor3 = INK, BackgroundTransparency = 0.05, Visible = false }, {
		round(10), make("UISizeConstraint", nil, { MaxSize = Vector2.new(520, 640), MinSize = Vector2.new(300, 200) }),
	})
	local close = button(sheet, { Text = "Close", TextSize = 16, Size = UDim2.new(0, 70, 0, 36), Position = UDim2.new(1, -80, 0, 8) })
	local list = make("ScrollingFrame", sheet, { Position = UDim2.new(0, 14, 0, 10), Size = UDim2.new(1, -24, 1, -20), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollingDirection = Enum.ScrollingDirection.Y }, {
		make("UIListLayout", nil, { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }), make("UIPadding", nil, { PaddingRight = UDim.new(0, 12) }),
	})
	local open = button(gui, { Text = "Numbers", TextSize = 16, Size = UDim2.new(0, 96, 0, 40), AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -12, 0, 12), Visible = false })
	close.Activated:Connect(function()
		sheet.Visible, open.Visible = false, true
	end)
	open.Activated:Connect(function()
		sheet.Visible, open.Visible = true, false
	end)
	function self.hideSheet()
		sheet.Visible, open.Visible = false, false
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
		put({ Text = title, Font = BOLD, TextSize = 24, Size = UDim2.new(1, -84, 0, 34) })
		for _, s in sentences do
			put({ Text = s, TextSize = 16, TextColor3 = rgb(214, 216, 218) })
		end
		put({ Text = "Numbers for this device", Font = BOLD, TextSize = 19, Size = UDim2.new(1, 0, 0, 28) })
		for _, l in lines do
			order += 1
			local r = make("Frame", list, { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 40), LayoutOrder = order })
			text(r, { Text = l[1], TextSize = 16, Size = UDim2.new(1, -150, 0, 20) , TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false })
			text(r, { Text = l[3], TextSize = 14, Size = UDim2.new(1, -150, 0, 18), Position = UDim2.new(0, 0, 0, 20), TextColor3 = rgb(160, 165, 170), TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false })
			text(r, { Text = l[2], Font = BOLD, TextSize = 18, Size = UDim2.new(0, 84, 1, 0), Position = UDim2.new(1, -146, 0, 0), TextXAlignment = Enum.TextXAlignment.Right })
			text(r, { Text = if l[4] == nil then "" elseif l[4] then "GOOD" else "BAD", Font = BOLD, TextSize = 17, TextColor3 = if l[4] then GOOD else BAD, Size = UDim2.new(0, 54, 1, 0), Position = UDim2.new(1, -54, 0, 0), TextXAlignment = Enum.TextXAlignment.Right })
		end
		put({ Text = "Send these numbers: tap the button, then copy.", TextSize = 16, Size = UDim2.new(1, 0, 0, 28) })
		order += 1
		local mark = button(list, { Text = "Mark all text", Size = UDim2.new(0, 150, 0, 40), LayoutOrder = order })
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
		sheet.Visible, open.Visible = true, false
	end
	return self
end

return Screen

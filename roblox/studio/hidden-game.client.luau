local HTTP, Players, RS = game:GetService("HttpService"), game:GetService("Players"), game:GetService("RunService")
local RepS = game:GetService("ReplicatedStorage")
local net, ask = RepS:WaitForChild("GameTest"), RepS:WaitForChild("DropItNet"):WaitForChild("Ask")
local Playback = require(script.Parent:WaitForChild("DropIt"):WaitForChild("Playback"))
local me, sent = Players.LocalPlayer, 0
local K = 3.5
local function send(what)
	sent += 1
	local s = HTTP:JSONEncode(what)
	local n = math.ceil(#s / 900)
	for k = 1, n do
		print(`DROPIT J {me.Name}-{sent} {k} {n} {s:sub(k * 900 - 899, k * 900)}`)
		if k % 40 == 0 then task.wait() end
	end
end
local function look() -- what is really on the screen of this client
	local s = {}
	for i, piece in Playback.current.house.pieces do
		local e = piece.list[1]
		local p = (e.part.CFrame * e.offset:Inverse()) * (Vector3.new(1, 1, 1) * K) / K
		s[i] = string.format("%d,%d,%d", math.round(p.X * 100), math.round(p.Y * 100), math.round(p.Z * 100))
	end
	return table.concat(s, " ")
end
-- The screen is 1 x 1 while the PC is locked. So the panels are put into frames as big as a phone and a PC, and measured.
local function layout(name, w, h, show)
	local own = me.PlayerGui.DropIt
	local try = Instance.new("ScreenGui") try.Parent = me.PlayerGui
	local frame = Instance.new("Frame") frame.Size = UDim2.new(0, w, 0, h) frame.Parent = try
	for _, c in own:GetChildren() do c:Clone().Parent = frame end
	for _, c in frame:GetChildren() do c.Visible = table.find(show, c.Name) ~= nil end
	task.wait(0.5)
	local out = {}
	local function walk(o)
		for _, d in o:GetChildren() do
			if d:IsA("GuiObject") and d.Visible then
				local e = { d.AbsolutePosition.X, d.AbsolutePosition.Y, d.AbsoluteSize.X, d.AbsoluteSize.Y, d.BackgroundColor3:ToHex(), d.BackgroundTransparency }
				if not d:IsA("Frame") and not d:IsA("ScrollingFrame") then
					e[7], e[8], e[9], e[10], e[11] = d.Text, d.TextColor3:ToHex(), d.TextSize, d.TextXAlignment.Name, d.TextFits
				end
				table.insert(out, e)
				walk(d)
			end
		end
	end
	walk(frame)
	try:Destroy()
	send({ kind = "layout", name = name, w = w, h = h, list = out })
end
local function parts(name)
	local out = {}
	for _, p in workspace:GetDescendants() do
		if p:IsA("BasePart") and p.Transparency < 1 and not p:IsA("Terrain") then
			local r = { p.CFrame:GetComponents() }
			for k, v in r do r[k] = math.round(v * 1000) / 1000 end
			table.insert(out, { r, { p.Size.X, p.Size.Y, p.Size.Z }, p.Color:ToHex(), p.Transparency })
		end
	end
	send({ kind = "parts", name = name, list = out, camera = { workspace.CurrentCamera.CFrame:GetComponents() } })
end
local rootPart = me.Character or me.CharacterAdded:Wait()
rootPart = rootPart:WaitForChild("HumanoidRootPart")
task.delay(3, function() print("DROPIT", me.Name, "stands at", rootPart.Position, "looks", rootPart.CFrame.LookVector) end)
local first = me.Name == "Player1"
local function gui()
	local out, bad = {}, {}
	for _, d in me.PlayerGui.DropIt:GetDescendants() do
		if d:IsA("TextBox") then table.insert(out, d.Text) end
		if (d:IsA("TextLabel") or d:IsA("TextButton")) and d.Text ~= "" and not d.TextFits then table.insert(bad, d.Text .. " " .. tostring(d.AbsoluteSize)) end
	end
	return { copy = out, cut = bad }
end
if first then task.delay(3, parts, "start") end
-- Player "who" presses Fire and, as soon as the server allows it, Again. The other one needs 2.5 times as long for a fall.
local function race(who)
	local film = Playback.current
	local side, sheet = me.PlayerGui.DropIt.Side, me.PlayerGui.DropIt.Sheet
	if me.Name ~= who then
		local step = film.step
		film.step = function(dt, _) step(dt * 0.4, 0) end
	end
	local during, replays, results, was, readies = 0, 0, 0, false, 0
	local tell = RepS.DropItNet.Tell.OnClientEvent:Connect(function(what)
		if what == "start" and film.playing then replays += 1 end
		if what == "result" then results += 1 end
		if what == "ready" then
			readies += 1
			if me.Name == who and results == 1 and readies == 1 then task.delay(1, function() ask:FireServer("again") end) end
		end
	end)
	local watch = RS.RenderStepped:Connect(function()
		if film.playing and (sheet.Visible or side.Visible) then during += 1 end
	end)
	if me.Name == who then ask:FireServer("fire", 1, 1) end
	local t = os.clock()
	while (results < 2 or film.playing) and os.clock() - t < 90 do task.wait(0.2) end
	task.wait(1.5)
	tell:Disconnect()
	watch:Disconnect()
	send({ kind = "race", player = me.Name, during = during, sheet = sheet.Visible, replays = if me.Name == who then 1 else replays })
	net:FireServer("done")
end
local picked, started = 1, 0
RepS.DropItNet.Tell.OnClientEvent:Connect(function(what, k)
	if what == "pick" then picked = k end
	if what == "start" then started += 1 end -- every fall on the screen, computed or not
end)
net.OnClientEvent:Connect(function(what, who, how, number, second)
	if what == "race" then
		race(who)
	elseif what == "pick" then
		if who == me.Name then ask:FireServer("pick", how) end
		local t = os.clock()
		while picked ~= how and os.clock() - t < 8 do task.wait(0.1) end
		if picked == how then
			task.wait(0.5)
			net:FireServer("done")
			if first then parts(`choice{how}`) end
		end
	elseif what == "disturb" then -- while a fall is computed or shown
		if who ~= me.Name then return end
		for k = 1, 4 do
			ask:FireServer("pick", k)
			task.wait(0.6)
			ask:FireServer("fire", how, 1)
			task.wait(0.6)
		end
	elseif what == "look" then
		send({ kind = "late", player = me.Name, look = look(), clock = Playback.current.clock, fired = Playback.current.fired })
	elseif what == "rude" then
		if who ~= me.Name then return end
		local before = started
		for _, bad in { { "fire", "1", 1 }, { "fire", how, 0 }, { "fire", how, 4 }, { "fire", how, 1.5 }, { "fire", how, 0 / 0 }, { "fire", how, {} }, { "fire", how }, { "fire" }, { "fire", how % 4 + 1, 1 }, { "again", 5 },
			{ "pick" }, { "pick", 0 }, { "pick", 5 }, { "pick", "2" }, { "pick", 1.5 }, { "pick", 0 / 0 }, { "pick", {} }, { "pick", how }, { "pick", how % 4 + 1, 1 }, { 5 }, {}, { string.rep("x", 100000) }, { "fire", how, 1, 2 }, { "hello" }, { "stars", 3 }, { "result", 1, {} } } do
			ask:FireServer(table.unpack(bad))
			task.wait(0.55) -- slow enough that the limit of requests per second does not hide a mistake
		end
		print("DROPIT check bad messages changed no house:", if picked == how then "yes" else "no")
		for _ = 1, 300 do ask:FireServer("fire", "x", 1) end
		task.wait(6)
		print("DROPIT check bad messages started no fall, also no old one:", if started == before then "yes" else "no")
	elseif what == "round" then
		if who == me.Name then ask:FireServer(how, number, second) end
		local pressed = os.clock()
		while Playback.current.playing do task.wait() end
		while not Playback.current.playing and os.clock() - pressed < 60 do RS.Heartbeat:Wait() end
		local began, samples = os.clock(), {}
		local times = if first and how == "fire" then { 1.4, 2.4, 3.6 } else {}
		local film = Playback.current
		while film.playing do
			table.insert(samples, { t = film.clock, there = film.length, p = look() })
			if times[1] and film.clock > times[1] then parts(`plan{number}-{second} {table.remove(times, 1)} s`) end
			for _ = 1, 7 do if film.playing then RS.Heartbeat:Wait() end end
		end
		table.insert(samples, { t = film.clock, there = film.length, p = look() })
		local took = os.clock() - began
		task.wait(1.5)
		local g = gui()
		send({ kind = "seen", player = me.Name, round = how, number = number, second = second, wait = began - pressed, took = took, waited = film.waited, samples = samples, copy = g.copy, cut = g.cut })
		if first and how == "fire" then
			parts(`plan{number}-{second} end`)
			layout(`phone, start {number}`, 667, 317, { "Side", "View" })
			layout("phone, countdown", 667, 317, { "Count", "View" })
			layout("phone, numbers", 844, 332, { "Sheet" })
			layout("PC", 1600, 840, { "Side", "Sheet" })
		end
		net:FireServer("done")
	end
end)

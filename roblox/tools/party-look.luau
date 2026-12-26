-- The driver for party-look.mjs: a small stand-in for Main. party-look.mjs puts it behind party-shim.luau, the
-- game's modules and the data (HOUSE, BOMBS, PICTURES, EVENTS). It prints what was built as lines of JSON.
local K = 3.5
local V, rgb = R.Vector3.new, R.Color3.fromRGB

local function json(v)
	local t = type(v)
	if t == "number" then
		return if v ~= v or v == math.huge or v == -math.huge then "0" else tostring(math.round(v * 1000) / 1000)
	elseif t == "boolean" then
		return tostring(v)
	elseif t == "string" then
		return '"' .. string.gsub(v, '[%c"\\]', function(c) return string.format("\\u%04x", string.byte(c)) end) .. '"'
	end
	local out = {}
	if #v > 0 or next(v) == nil then
		for _, x in v do
			table.insert(out, json(x))
		end
		return "[" .. table.concat(out, ",") .. "]"
	end
	for k, x in v do
		table.insert(out, json(k) .. ":" .. json(x))
	end
	return "{" .. table.concat(out, ",") .. "}"
end

local Building = require("Building")
local Recording = require("Recording")
local Look = require("Look")
local Hud = require("Hud")
local b = Building.getBuilding(HOUSE)
local look = Look.new()

local supports = {}
for _, m in b.members do
	if m.kind == "column" or m.kind == "wall" or m.kind == "core" then
		table.insert(supports, { id = m.id, body = m.body, kind = m.kind, storey = m.storey, position = V(m.pos[1], m.pos[2], m.pos[3]) * K, size = V(1, 1, 1) })
	end
end
local site = { plunger = R.CFrame.new(30, 0, 108), line = { x0 = -96, x1 = 96, z0 = -52, z1 = 124 } }

local function beat(seconds, dt)
	for _ = 1, math.ceil(seconds / dt) do
		NOW += dt
		setClock(NOW)
		services.RunService.Heartbeat:Fire(dt)
		if bound.PartyShakeOff then
			bound.PartyShakeOff(dt)
			bound.PartyShakeOn(dt)
		end
	end
end

-- what is in the world ----------------------------------------------------------------------------
local counts = {}
local VIEWS = {
	start = { from = V(46, 30, 176), to = V(-2, 24, 20) },
	inside = { from = V(-40, 6, 19), to = V(6, 6, -8) },
	behind = { from = V(-170, 110, -170), to = V(0, 10, 20) },
	top = { from = V(0, 430, 40), to = V(0, 0, 39) },
	spawn = { from = V(5, 17, 100), to = V(-7, 4, 30) },
	way = { from = V(-10, 60, 150), to = V(12, 0, 90) },
	eye = { from = V(34, 11, 158), to = V(-4, 26, 0) },
	gust = { from = V(14, 27, 115), to = V(-6, 27, 91) },
	landed = { from = V(22, 9, 138), to = V(5, 4, 117) },
	phone = { from = V(0, 26, 168), to = V(0, 20, 40) },
}
local function scene(name, view)
	local camera = R.workspace.CurrentCamera
	camera.CFrame = R.CFrame.lookAt(VIEWS[view].from, VIEWS[view].to)
	beat(0.12, 1 / 60)
	local parts, labels, signs, cards, lights, emitters, sounds = {}, {}, {}, {}, 0, 0, 0
	local function walk(o)
		local c = o.ClassName
		if (c == "Part" or c == "WedgePart" or c == "SpawnLocation") and o.Transparency < 0.98 then
			local s, f = o.Size, o.CFrame
			table.insert(parts, { s = { s.X, s.Y, s.Z }, p = { f.p.X, f.p.Y, f.p.Z }, r = f.r, c = { o.Color.R, o.Color.G, o.Color.B }, m = o.Material, t = o.Transparency, k = if c == "WedgePart" then c else o.Shape, sh = o.CastShadow })
		elseif c == "PointLight" or c == "SpotLight" then
			lights += 1
		elseif c == "ParticleEmitter" then
			emitters += 1
		elseif c == "Sound" then
			sounds += 1
		elseif c == "BillboardGui" and o.Enabled and o.Name == "Card" then
			local at, wide = o.Parent.Position, o.Size.X.Scale
			local right, up = camera.CFrame:Right(), camera.CFrame:Up()
			for _, picture in o:GetChildren() do
				local p = at + right * ((picture.Position.X.Scale - 0.5) * wide) - up * ((picture.Position.Y.Scale - 0.5) * wide)
				local disc = picture.ClassName == "Frame"
				local col = if disc then picture.BackgroundColor3 else picture.ImageColor3
				local see = if disc then picture.BackgroundTransparency else picture.ImageTransparency
				table.insert(cards, { p = { p.X, p.Y, p.Z }, s = picture.Size.X.Scale * wide, a = 1 - see, c = { col.R, col.G, col.B }, rot = math.rad(picture.Rotation), tex = if disc then "disc" else string.match(picture.Image, "([%w_]+)%.dds") })
			end
		elseif c == "BillboardGui" and o.Enabled and (o.Name == "Arrow" or o.Name == "Star") then
			local at = o.Parent.Position
			table.insert(labels, { p = { at.X, at.Y, at.Z }, text = o:FindFirstChild("TextLabel").Text, arrow = true, studs = 0, px = o.Size.X.Offset, c = { 1, 0.84, 0.12 }, faint = 0, big = 1 })
		elseif c == "BillboardGui" and o.Enabled then
			local at, dot = o.Parent.Position + o.StudsOffsetWorldSpace, o:FindFirstChild("Frame")
			local col = dot.BackgroundColor3
			table.insert(labels, { p = { at.X, at.Y, at.Z }, text = dot:FindFirstChild("TextLabel").Text, studs = o.Size.X.Scale, px = o.Size.X.Offset, c = { col.R, col.G, col.B }, faint = dot.BackgroundTransparency, big = dot.Size.X.Scale })
		elseif c == "SurfaceGui" and o.Enabled then
			local p, words = o.Parent, o:FindFirstChild("TextLabel")
			local f, col = p.CFrame, words.TextColor3
			table.insert(signs, { p = { f.p.X, f.p.Y, f.p.Z }, r = f.r, s = { p.Size.X, p.Size.Y, p.Size.Z }, text = words.Text, c = { col.R, col.G, col.B } })
		end
		for _, k in o:GetChildren() do
			walk(k)
		end
	end
	walk(R.workspace)
	local _, alive = look.quality()
	counts[name] = { drawn = #parts, lights = lights, emitters = emitters, sounds = sounds, look = look.parts(), alive = alive }
	print("SCENE " .. name .. " " .. json({ parts = parts, labels = labels, signs = signs, cards = cards, t = NOW, view = view }))
end

-- an avatar for scale, at the start point
local function avatar(x, z)
	for _, a in { { V(2, 2, 1), 3, rgb(40, 100, 200) }, { V(2, 2, 1), 1, rgb(40, 60, 80) }, { V(1.2, 1.2, 1.2), 4.6, rgb(255, 204, 150) } } do
		local p = R.Instance.new("Part")
		p.Size, p.CFrame, p.Color, p.Material = a[1], R.CFrame.new(x, a[2], z), a[3], "SmoothPlastic"
		p.Parent = R.workspace
	end
end

local Helper = require("Helper")
local function somebody(x, z)
	local character = R.Instance.new("Model")
	local hip = R.Instance.new("Part")
	hip.Name, hip.Size, hip.CFrame, hip.Transparency = "HumanoidRootPart", V(2, 2, 1), R.CFrame.new(x, 3, z), 1
	hip.Parent = character
	R.Instance.new("Humanoid").Parent = character
	character.Parent = R.workspace
	services.Players.LocalPlayer.Character = character
end
look.show(b, supports, true, site)
beat(0.55, 1 / 30)
scene("crane", "start")
beat(1.6, 1 / 30)
-- the first round, before the first throw: the helper, the arrow, then the way to the plunger
somebody(0, 74)
avatar(0, 74)
Helper.said("place", {})
look.aim(BOMBS[2])
beat(0.3, 1 / 60)
scene("first-a", "spawn")
beat(0.45, 1 / 60)
scene("first-b", "spawn")
Helper.said("plunger", {})
look.plunger("ready")
beat(0.3, 1 / 60)
scene("first-way", "way")
look.plunger("off")
Helper.said("place", {})
look.aim(nil)
for k, id in BOMBS do
	if k <= 9 then
		local s
		for _, x in supports do
			if x.id == id then
				s = x
			end
		end
		local normal = V(0, 0, 1)
		look.bomb(k, { id = id, position = s.position + V(0, -1, 1.2), normal = normal, color = require("Style").bomb and ({ rgb(255, 74, 74), rgb(45, 140, 255), rgb(255, 200, 0), rgb(40, 200, 90) })[(k - 1) % 4 + 1], order = k, mine = k % 4 == 1, from = V(20, 5, 90) })
	end
end
do -- the player's own avatar, for the dust on it
	local character = R.Instance.new("Model")
	local hip = R.Instance.new("Part")
	hip.Name, hip.Size, hip.CFrame, hip.Transparency = "HumanoidRootPart", V(2, 2, 1), R.CFrame.new(-6, 3, 140), 1
	hip.Parent = character
	character.Parent = R.workspace
	services.Players.LocalPlayer.Character = character
end
avatar(-6, 140)
avatar(12, 130)
beat(1, 1 / 30)
look.aim(BOMBS[10])
beat(0.2, 1 / 30)
for _, view in { "start", "inside", "phone", "behind" } do
	scene("throw-" .. view, view)
end
scene("street-eye", "eye")
look.aim(nil)
look.plunger("ready")
beat(0.6, 1 / 60)
scene("ready-start", "start")
do -- a slow one is carried out: in the air, then just landed
	local character = R.Instance.new("Model")
	local function body(name, size, color)
		local p = R.Instance.new("Part")
		p.Name, p.Size, p.Color, p.Material = name, size, color, "SmoothPlastic"
		p.Parent = character
		return p
	end
	local hip, head = body("HumanoidRootPart", V(2, 2, 1), rgb(40, 100, 200)), body("Head", V(1.2, 1.2, 1.2), rgb(255, 204, 150))
	character.Parent = R.workspace
	local from, to = V(-20, 3, 60), V(6, 3, 118)
	hip.CFrame, head.CFrame = R.CFrame.new(from), R.CFrame.new(from + V(0, 1.6, 0))
	look.carried(character)
	local flying = 0
	for k = 1, 48 do
		local u = k / 48
		local p = from:Lerp(to, u) + V(0, 26 * 4 * u * (1 - u), 0)
		hip.CFrame, head.CFrame = R.CFrame.new(p), R.CFrame.new(p + V(0, 1.6, 0))
		beat(1 / 60, 1 / 60)
		if k == 26 then
			scene("gust-flying", "gust")
		end
	end
	beat(0.15, 1 / 60)
	scene("gust-landed", "landed")
	beat(2.5, 1 / 30)
	character:Destroy()
end
scene("ready-top", "top")

-- the fall, once for each quality step
local hung = {}
for k, id in BOMBS do
	for _, x in supports do
		if x.id == id then
			hung[k] = x
		end
	end
end
local rest = {}
for _, body in b.bodies do
	for _, v in { body.pos[1], body.pos[2], body.pos[3], 0, 0, 0, 1 } do
		table.insert(rest, v)
	end
end
local function record()
	look.load()
	local writer = Recording.writer(rest)
	local e = 1
	for i, p in PICTURES do
		writer.picture(p.t, p.poses)
		while EVENTS[e] and EVENTS[e][1] <= p.t do
			writer.event(EVENTS[e][1], EVENTS[e][2], EVENTS[e][3])
			e += 1
		end
		if i % 8 == 0 or i == #PICTURES then
			look.add(writer.flush())
		end
	end
	look.finish()
end
local function fall(quality, shots)
	look.quality(quality)
	look.plunger("down")
	look.line(true)
	record()
	local t0 = NOW
	print("FALL " .. quality .. " " .. json({ t = t0 }))
	look.play(t0)
	local peak = 0
	for step = 1, 18 * 60 do
		beat(1 / 60, 1 / 60)
		local _, alive = look.quality()
		peak = math.max(peak, alive)
		for _, s in shots do
			if step == math.floor(s[2] * 60) then
				scene(s[1], "start")
			end
		end
	end
	counts["peak-" .. quality] = peak
end
look.carried(services.Players.LocalPlayer.Character)
fall("high", { { "fall1", 1.0 }, { "fall2", 7.2 }, { "fall3", 10.6 }, { "fall4", 17.5 } })
look.spot(BOMBS[5], rgb(45, 140, 255))
beat(0.2, 1 / 60)
scene("spot-start", "start")
scene("spot-phone", "phone")
look.cheer({ stars = 2, best = { color = rgb(45, 140, 255), mine = true, name = "You", id = "" } })
beat(0.9, 1 / 60)
scene("confetti", "start")
-- the other kind of wall, for comparison
require("Style").wall.kind = "puffs"
look.show(b, supports, false, site)
beat(0.5, 1 / 60)
fall("high", { { "puffs-wall", 10.6 } })
require("Style").wall.kind = "cards"
for _, q in { "middle", "low" } do
	look.show(b, supports, false, site)
	beat(0.5, 1 / 60)
	for k, s in hung do
		if k <= 12 then
			look.bomb(k, { id = s.id, position = s.position + V(0, -1, 1.2), normal = V(0, 0, 1), color = rgb(255, 74, 74), order = k, mine = false })
		end
	end
	fall(q, { { q .. "-wall", 10.6 } })
end
look.quality("high")

-- everything else is run once, so that an error shows here
for name, layers in require("Style").sound do
	if type(layers) ~= "table" then
		continue
	end
	require("Sound").at(name, V(0, 5, 0))
	require("Sound").at(name)
end
for _, key in { "One", "Two", "Three", "Four", "Five", "Six", "Six", "Zero", "Zero", "Zero" } do
	services.UserInputService.InputBegan:Fire({ UserInputType = "Keyboard", KeyCode = { Name = key } }, false)
	beat(0.5, 1 / 30)
end
look.clear()
beat(1.5, 1 / 30)
print("EMITS all " .. json(EMITS))

-- the screens ---------------------------------------------------------------------------------------
local hud = Hud.new({ throw = function() end, push = function() end })
local gui = services.Players.LocalPlayer:FindFirstChild("PlayerGui"):GetChildren()[1]
local DEVICES = {
	a = { w = 844, h = 390, left = 47, right = 47, top = 58, bottom = 21, touch = true },
	b = { w = 667, h = 375, left = 0, right = 0, top = 58, bottom = 0, touch = true },
	pc = { w = 1920, h = 1080, left = 0, right = 0, top = 58, bottom = 0 },
}
local Sound = require("Sound")
local rows = {}
for k, name in { "Mia", "You", "Grandpa_Joe_1954", "Sam", "Lea", "Tom" } do
	rows[k] = { name = name, color = ({ rgb(255, 74, 74), rgb(45, 140, 255), rgb(255, 200, 0), rgb(40, 200, 90), rgb(190, 90, 255), rgb(255, 130, 20) })[k], left = 2, counted = 14 - 2 * k, best = math.max(0, 3 - k), me = name == "You" }
end
hud.list(rows)
local base = { house = "Harbour House", round = 1, left = 3, most = 4, hanging = 7, total = 12, seconds = 27, canThrow = true, canTake = false }
local function with(extra)
	local out = table.clone(base)
	for k, v in extra do
		out[k] = v
	end
	return out
end
local result = { percent = 87, stars = 2, best = { name = "Mia", color = rgb(255, 74, 74), id = "", mine = false }, sentence = "It carried the middle of the house, but the stair tower on the left still holds it up. Hit that.", failed = false, step = 2 }
local PHASES = {
	{ "first", "place", base, "first-a" },
	{ "place", "place", base, "throw-phone" },
	{ "take", "place", with({ canTake = true, canThrow = false, left = 0 }), "throw-phone" },
	{ "plunger-far", "plunger", with({ near = false, hold = 0, left = 0, hanging = 12, canThrow = false }), "ready-start" },
	{ "plunger-near", "plunger", with({ near = true, hold = 0.6 }), "ready-start" },
	{ "run", "run", { number = 8, by = "Mia", inside = true }, "ready-start" },
	{ "run-last", "run", { number = 1, by = "", inside = false }, "fall1" },
	{ "result", "result", result, "spot-phone" },
	{ "result-nobody", "result", { percent = 40, stars = 0, sentence = "", failed = false, step = 2 }, "spot-phone" },
	{ "next", "next", { house = "Brick House", same = false, more = 0 }, "fall4" },
}
local function draw(node, parent, out)
	if node.Visible == false then
		return
	end
	local props = node._props
	local rect = parent
	if props.Size then
		local s, p, a = props.Size, props.Position, props.AnchorPoint or { 0, 0 }
		local w, h = s.X.Scale * parent.w + s.X.Offset, s.Y.Scale * parent.h + s.Y.Offset
		local x, y = 0, 0
		if p then
			x, y = p.X.Scale * parent.w + p.X.Offset, p.Y.Scale * parent.h + p.Y.Offset
		end
		rect = { x = parent.x + x - a[1] * w, y = parent.y + y - a[2] * h, w = w, h = h }
		local item = { x = rect.x, y = rect.y, w = w, h = h, corner = 0, bgt = node.BackgroundTransparency }
		for _, k in node:GetChildren() do
			if k.ClassName == "UICorner" then
				item.corner = math.min(k.CornerRadius.Offset, math.min(w, h) / 2)
			elseif k.ClassName == "UIStroke" then
				local c = { R = k.Color.R, G = k.Color.G, B = k.Color.B }
				if k.ApplyStrokeMode == "Border" then
					item.border = { w = k.Thickness, c = { c.R, c.G, c.B } }
				else
					item.stroke = { w = k.Thickness, c = { c.R, c.G, c.B } }
				end
			end
		end
		if item.bgt < 1 and props.BackgroundColor3 then
			local c = props.BackgroundColor3
			item.bg = { c.R, c.G, c.B }
		end
		if props.Text and props.Text ~= "" then
			local c = node.TextColor3 or rgb(255, 255, 255)
			item.cut = props.TextTruncate == "AtEnd"
			item.tt = props.TextTransparency or 0
			item.text, item.size, item.color, item.align, item.wrap = props.Text, props.TextSize, { c.R, c.G, c.B }, node.TextXAlignment or "Center", props.TextWrapped == true
		end
		table.insert(out, item)
	end
	local kids = node:GetChildren()
	table.sort(kids, function(x, y) return x.ZIndex < y.ZIndex end)
	for _, k in kids do
		if k._props.Size then
			draw(k, rect, out)
		end
	end
end
Helper.thrown = false
for _, p in PHASES do
	Helper.over = p[1] ~= "first"
	for _, key in if p[1] == "place" or p[1] == "result" then { "a", "b", "pc" } else { "a" } do
		local d = DEVICES[key]
		local w, h = d.w - d.left - d.right, d.h - d.top - d.bottom
		resize(gui, w, h)
		hud.phase(p[2], p[3])
		Sound.phase(p[2], p[3])
		local root = gui:GetChildren()[1]
		local scale = 1
		for _, k in root:GetChildren() do
			if k.ClassName == "UIScale" then
				scale = k.Scale
			end
		end
		local out = {}
		draw(root, { x = 0, y = 0, w = w, h = h }, out)
		for _, item in out do
			for _, k in { "x", "y", "w", "h", "corner" } do
				item[k] *= scale
			end
			if item.size then
				item.size *= scale
			end
			if item.stroke then
				item.stroke.w *= scale
			end
			if item.border then
				item.border.w *= scale
			end
		end
		print("SCREEN " .. p[1] .. "-" .. key .. " " .. json({ items = out, device = d, scene = p[4] }))
	end
end
print("COUNT counts " .. json(counts))

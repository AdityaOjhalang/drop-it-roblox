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
	end
end

-- what is in the world ----------------------------------------------------------------------------
local counts = {}
local function scene(name)
	local parts, labels, lights, emitters, emitted = {}, {}, 0, 0, 0
	local function walk(o, hidden)
		local c = o.ClassName
		if (c == "Part" or c == "WedgePart" or c == "SpawnLocation") and o.Transparency < 0.98 then
			local s, f = o.Size, o.CFrame
			table.insert(parts, { s = { s.X, s.Y, s.Z }, p = { f.p.X, f.p.Y, f.p.Z }, r = f.r, c = { o.Color.R, o.Color.G, o.Color.B }, m = o.Material, t = o.Transparency, k = if c == "WedgePart" then c else o.Shape, sh = o.CastShadow })
		elseif c == "PointLight" or c == "SpotLight" then
			lights += 1
		elseif c == "ParticleEmitter" then
			emitters += 1
		elseif c == "BillboardGui" then
			local at = o.Parent.Position + o.StudsOffsetWorldSpace
			table.insert(labels, { p = { at.X, at.Y, at.Z }, text = o:GetChildren()[1].Text, studs = o.Size.X.Scale, px = o.Size.X.Offset })
		end
		for _, k in o:GetChildren() do
			walk(k)
		end
	end
	walk(R.workspace)
	counts[name] = { drawn = #parts, lights = lights, emitters = emitters, look = look.parts() }
	print("SCENE " .. name .. " " .. json({ parts = parts, labels = labels }))
end

-- an avatar for scale, at the start point
local function avatar(x, z)
	for _, a in { { V(2, 2, 1), 3, rgb(40, 100, 200) }, { V(2, 2, 1), 1, rgb(40, 60, 80) }, { V(1.2, 1.2, 1.2), 4.6, rgb(255, 204, 150) } } do
		local p = R.Instance.new("Part")
		p.Size, p.CFrame, p.Color, p.Material = a[1], R.CFrame.new(x, a[2], z), a[3], "SmoothPlastic"
		p.Parent = R.workspace
	end
end

look.show(b, supports, true, site)
beat(1.2, 1 / 30)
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
avatar(-6, 140)
avatar(12, 130)
beat(1, 1 / 30)
look.aim(BOMBS[10])
beat(0.2, 1 / 30)
scene("throw")
look.aim(nil)
look.plunger("ready")
beat(0.6, 1 / 30)
scene("ready")

-- the fall
look.plunger("down")
look.line(true)
local rest = {}
for _, body in b.bodies do
	for _, v in { body.pos[1], body.pos[2], body.pos[3], 0, 0, 0, 1 } do
		table.insert(rest, v)
	end
end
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
local t0 = NOW
look.play(t0)
beat(1.4, 1 / 30)
scene("fall1")
beat(1.6, 1 / 30)
scene("fall2")
beat(14, 1 / 30)
scene("fall3")
look.spot(BOMBS[5], rgb(45, 140, 255))
beat(0.2, 1 / 30)
scene("spot")

-- the screens ---------------------------------------------------------------------------------------
local hud = Hud.new({ throw = function() end, push = function() end })
local gui = services.Players.LocalPlayer:FindFirstChild("PlayerGui"):GetChildren()[1]
local DEVICES = {
	a = { w = 844, h = 390, left = 47, right = 47, top = 58, bottom = 21, touch = true },
	b = { w = 667, h = 375, left = 0, right = 0, top = 58, bottom = 0, touch = true },
	pc = { w = 1920, h = 1080, left = 0, right = 0, top = 58, bottom = 0 },
}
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
local result = { percent = 87, stars = 2, best = { name = "Mia", color = rgb(255, 74, 74), id = "", mine = false }, sentence = "It carried the middle of the house. The stair tower still holds.", failed = false, step = 2 }
local PHASES = {
	{ "place", "place", base, "throw" },
	{ "take", "place", with({ canTake = true, canThrow = false, left = 0 }), "throw" },
	{ "plunger-far", "plunger", with({ near = false, hold = 0, left = 0, hanging = 12, canThrow = false }), "ready" },
	{ "plunger-near", "plunger", with({ near = true, hold = 0.6 }), "ready" },
	{ "run", "run", { number = 8, by = "Mia", inside = true }, "ready" },
	{ "safe", "run", { number = 3, by = "", inside = false }, "ready" },
	{ "result", "result", result, "spot" },
	{ "next", "next", { house = "Brick House", same = false, more = 0 }, "fall3" },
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
for _, p in PHASES do
	for _, key in if p[1] == "place" or p[1] == "result" then { "a", "b", "pc" } else { "a" } do
		local d = DEVICES[key]
		local w, h = d.w - d.left - d.right, d.h - d.top - d.bottom
		resize(gui, w, h)
		hud.phase(p[2], p[3])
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

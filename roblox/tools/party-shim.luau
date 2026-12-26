-- Enough of Roblox to run the party version's Look and Hud with luau.exe, so tools/party-look.mjs can draw what they
-- build. Only what these modules use. It draws nothing and knows nothing of light, materials or particles.
local function class()
	local c = {}
	c.__index = c
	return c
end

local Vector3 = class()
local function v3(x, y, z)
	return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, Vector3)
end
Vector3.__index = function(v, k)
	if k == "Magnitude" then
		return math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z)
	elseif k == "Unit" then
		local m = v.Magnitude
		return v3(v.X / m, v.Y / m, v.Z / m)
	end
	return Vector3[k]
end
Vector3.__add = function(a, b) return v3(a.X + b.X, a.Y + b.Y, a.Z + b.Z) end
Vector3.__sub = function(a, b) return v3(a.X - b.X, a.Y - b.Y, a.Z - b.Z) end
Vector3.__unm = function(a) return v3(-a.X, -a.Y, -a.Z) end
Vector3.__mul = function(a, b)
	if type(a) == "number" then return v3(a * b.X, a * b.Y, a * b.Z) end
	if type(b) == "number" then return v3(a.X * b, a.Y * b, a.Z * b) end
	return v3(a.X * b.X, a.Y * b.Y, a.Z * b.Z)
end
Vector3.__div = function(a, b)
	if type(b) == "number" then return v3(a.X / b, a.Y / b, a.Z / b) end
	return v3(a.X / b.X, a.Y / b.Y, a.Z / b.Z)
end
Vector3.__eq = function(a, b) return a.X == b.X and a.Y == b.Y and a.Z == b.Z end
function Vector3.Lerp(a, b, u) return a + (b - a) * u end
local function cross(a, b) return v3(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X) end

-- CFrame: p = place, r = 3 x 3 rotation, row by row
local CF = {}
local function cf(p, r)
	return setmetatable({ p = p, r = r or { 1, 0, 0, 0, 1, 0, 0, 0, 1 } }, CF)
end
local function turn(r, v)
	return v3(r[1] * v.X + r[2] * v.Y + r[3] * v.Z, r[4] * v.X + r[5] * v.Y + r[6] * v.Z, r[7] * v.X + r[8] * v.Y + r[9] * v.Z)
end
local function times(a, b)
	local out = {}
	for i = 0, 2 do
		for j = 1, 3 do
			out[i * 3 + j] = a[i * 3 + 1] * b[j] + a[i * 3 + 2] * b[3 + j] + a[i * 3 + 3] * b[6 + j]
		end
	end
	return out
end
local function columns(x, y, z) return { x.X, y.X, z.X, x.Y, y.Y, z.Y, x.Z, y.Z, z.Z } end
CF.__index = function(c, k)
	if k == "Position" then return c.p end
	if k == "LookVector" then return v3(-c.r[3], -c.r[6], -c.r[9]) end
	if k == "Right" then return function() return v3(c.r[1], c.r[4], c.r[7]) end end
	if k == "Up" then return function() return v3(c.r[2], c.r[5], c.r[8]) end end
	if k == "Rotation" then return cf(v3(), c.r) end
	return CF[k]
end
CF.__mul = function(a, b)
	if getmetatable(b) == Vector3 then return turn(a.r, b) + a.p end
	return cf(turn(a.r, b.p) + a.p, times(a.r, b.r))
end
CF.__add = function(a, v) return cf(a.p + v, a.r) end
function CF.Inverse(a)
	local r = a.r
	local t = { r[1], r[4], r[7], r[2], r[5], r[8], r[3], r[6], r[9] }
	return cf(-turn(t, a.p), t)
end
function CF.Lerp(a, b, u) return cf(a.p:Lerp(b.p, u), if u < 0.5 then a.r else b.r) end
local CFrame = {}
function CFrame.new(a, b, c, x, y, z, w)
	if a == nil then return cf(v3()) end
	if type(a) ~= "number" then return cf(a) end
	if w then
		return cf(v3(a, b, c), { 1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y) })
	end
	return cf(v3(a, b, c))
end
function CFrame.Angles(x, y, z)
	local cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
	return cf(v3(), times(times({ 1, 0, 0, 0, cx, -sx, 0, sx, cx }, { cy, 0, sy, 0, 1, 0, -sy, 0, cy }), { cz, -sz, 0, sz, cz, 0, 0, 0, 1 }))
end
function CFrame.fromMatrix(p, x, y, z) return cf(p, columns(x, y, z or cross(x, y))) end
function CFrame.lookAt(from, to)
	local back = (from - to).Unit
	local right = cross(v3(0, 1, 0), back)
	right = if right.Magnitude < 1e-6 then v3(1, 0, 0) else right.Unit
	return cf(from, columns(right, cross(back, right), back))
end

local Color3 = {}
Color3.__index = Color3
local function color(r, g, b) return setmetatable({ R = r, G = g, B = b }, Color3) end
function Color3.ToHex(c) return string.format("%02x%02x%02x", math.round(c.R * 255), math.round(c.G * 255), math.round(c.B * 255)) end
function Color3.Lerp(a, b, u) return color(a.R + (b.R - a.R) * u, a.G + (b.G - a.G) * u, a.B + (b.B - a.B) * u) end

local function udim2(sx, ox, sy, oy) return { X = { Scale = sx or 0, Offset = ox or 0 }, Y = { Scale = sy or 0, Offset = oy or 0 } } end
local function plain(...) return { ... } end

-- Enum.A.B is just "B"
local Enum = setmetatable({ RenderPriority = { Camera = { Value = 200 } } }, { __index = function() return setmetatable({}, { __index = function(_, k) return k end }) end })

local function signal()
	local list = {}
	return { Connect = function(_, f) table.insert(list, f) end, Fire = function(_, ...) for _, f in list do f(...) end end }
end
local SIGNALS = { Activated = true, InputBegan = true, InputEnded = true, Heartbeat = true }

local Inst = {}
local DEFAULTS = { Transparency = 0, CastShadow = true, CanCollide = true, Visible = true, Enabled = true, Text = "", BackgroundTransparency = 0, ZIndex = 1, Scale = 1, Shape = "Block", Brightness = 1, Range = 8, AbsoluteSize = { X = 750, Y = 311 } }
local function new(className, parent)
	local o = setmetatable({ ClassName = className, _props = {}, _kids = {}, _signals = {} }, Inst)
	if className ~= "Folder" then o._props.Name = className end
	if className == "Part" or className == "WedgePart" then o._props.CFrame, o._props.Size, o._props.Color = cf(v3()), v3(1, 1, 1), color(0.6, 0.6, 0.6) end
	if parent then o.Parent = parent end
	return o
end
Inst.__index = function(o, k)
	local p = rawget(o, "_props")
	if p[k] ~= nil then return p[k] end
	if Inst[k] then return Inst[k] end
	if SIGNALS[k] then
		local s = rawget(o, "_signals")
		s[k] = s[k] or signal()
		return s[k]
	end
	if k == "Position" and p.CFrame then return p.CFrame.p end
	if k == "Parent" or k == "Adornee" then return nil end
	for _, c in rawget(o, "_kids") do
		if c._props.Name == k then return c end
	end
	return DEFAULTS[k]
end
Inst.__newindex = function(o, k, v)
	if k == "Parent" then
		local old = o._props.Parent
		if old then table.remove(old._kids, table.find(old._kids, o)) end
		if v then table.insert(v._kids, o) end
	elseif k == "Position" and o._props.CFrame then
		o._props.CFrame = cf(v, o._props.CFrame.r)
		return
	end
	o._props[k] = v
end
function Inst.GetChildren(o) return table.clone(o._kids) end
function Inst.Destroy(o)
	o.Parent = nil
end
function Inst.ClearAllChildren(o)
	for _, k in table.clone(o._kids) do k.Parent = nil end
end
function Inst.ChangeState() end
function Inst.IsA(o, c) return o.ClassName == c or (c == "PostEffect" and string.find(o.ClassName, "Effect") ~= nil) end
function Inst.FindFirstChild(o, name)
	for _, k in o._kids do
		if k.Name == name then return k end
	end
	return nil
end
function Inst.FindFirstChildOfClass(o, c)
	for _, k in o._kids do
		if k.ClassName == c then return k end
	end
	return nil
end
function Inst.WaitForChild(o, name)
	return o:FindFirstChild(name) or error("no child " .. name)
end
local changed = {}
function Inst.GetPropertyChangedSignal(o, name)
	changed[o] = changed[o] or {}
	changed[o][name] = changed[o][name] or signal()
	return changed[o][name]
end
-- every Emit is written down with what the emitter was like, so party-look.mjs can fly the puffs itself
local EMITS = {}
local function points(sequence)
	local out = {}
	local list = sequence[1]
	if type(list) == "table" and type(list[1]) == "table" then
		for _, k in list do table.insert(out, { k[1], k[2] }) end
	else
		out = { { 0, sequence[1] }, { 1, sequence[2] or sequence[1] } }
	end
	return out
end
local clock = 0
function Inst.Emit(o, n)
	local holder, frame = o.Parent, nil
	if holder.ClassName == "Attachment" then
		frame = holder.Parent.CFrame * (holder.CFrame or cf(v3()))
	else
		frame = holder.CFrame
	end
	local colors = {}
	for _, k in points(o.Color) do table.insert(colors, { k[1], k[2].R, k[2].G, k[2].B }) end
	table.insert(EMITS, { t = clock, n = n, o = { frame.p.X, frame.p.Y, frame.p.Z }, r = frame.r, dir = o.EmissionDirection or "Top", spread = o.SpreadAngle or { 0, 0 },
		speed = o.Speed, life = o.Lifetime, drag = o.Drag or 0, size = points(o.Size), alpha = points(o.Transparency), color = colors, rise = if o.Acceleration then o.Acceleration.Y else 0,
		tex = string.match(o.Texture, "([%w_]+)%.dds") or "disc", glow = o.LightEmission or 0, flat = o.Orientation == "VelocityPerpendicular" })
end
function Inst.Play() end
function Inst.Stop() end
function Inst.IsClient() return true end
function Inst.IsStudio() return true end
local bound = {}
function Inst.BindToRenderStep(_, name, _, f) bound[name] = f end
function Inst.GetPlayers(o) return { o.LocalPlayer } end
function Inst.IsDescendantOf(o, other)
	local p = o.Parent
	while p do
		if p == other then return true end
		p = p.Parent
	end
	return false
end
function Inst.GetPivot(o) return o:FindFirstChild("HumanoidRootPart").CFrame end
-- the camera: what Look asks it
function Inst.WorldToViewportPoint(o, p)
	local q = o.CFrame:Inverse() * p
	local size = o.ViewportSize
	local k = size.Y / 2 / math.tan(math.rad(o.FieldOfView) / 2) / -q.Z
	local x, y = size.X / 2 + q.X * k, size.Y / 2 - q.Y * k
	return v3(x, y, -q.Z), q.Z < 0 and x >= 0 and y >= 0 and x <= size.X and y <= size.Y
end
function Inst.BulkMoveTo(_, parts, frames)
	for i, p in parts do p.CFrame = frames[i] end
end
function Inst.GetServerTimeNow() return clock end
-- the parts whose box lies between the camera and the point
function Inst.GetPartsObscuringTarget(o, targets, ignore)
	local from, to = o.CFrame.p, targets[1]
	local out = {}
	local function walk(node)
		if table.find(ignore, node) then return end
		if node.ClassName == "Part" then
			local back = node.CFrame:Inverse()
			local a, b = back * from, back * to
			local lo, hi = 0, 1
			for _, k in { "X", "Y", "Z" } do
				local half, s, d = node.Size[k] / 2, a[k], b[k] - a[k]
				if math.abs(d) < 1e-9 then
					if math.abs(s) > half then return end
				else
					local t0, t1 = (-half - s) / d, (half - s) / d
					lo, hi = math.max(lo, math.min(t0, t1)), math.min(hi, math.max(t0, t1))
				end
			end
			if lo < hi then table.insert(out, node) end
		end
		for _, k in node:GetChildren() do walk(k) end
	end
	walk(o.Parent)
	return out
end

local workspace = new("Workspace")
new("Terrain", workspace)
local camera = new("Camera", workspace)
camera.CFrame, camera.FieldOfView, camera.ViewportSize = CFrame.new(0, 26, 168), 70, { X = 1280, Y = 720 }
workspace.CurrentCamera = camera
local services = { UserInputService = new("UserInputService"), SoundService = new("SoundService"), Lighting = new("Lighting"), RunService = new("RunService"), Players = new("Players"), ReplicatedStorage = new("ReplicatedStorage"), Workspace = workspace }
local shared = new("Folder", services.ReplicatedStorage)
shared.Name = "DropIt"
services.TweenService = { Create = function(_, o, _, goal) return { Play = function() for k, v in goal do o[k] = v end end } end }
services.Players.LocalPlayer = new("Player")
new("PlayerGui", services.Players.LocalPlayer).Name = "PlayerGui"
local game = { GetService = function(_, n) return services[n] end }

local function random(seed)
	local state = seed
	return { NextNumber = function(_, a, b)
		state = (state * 48271) % 2147483647
		return a + (b - a) * (state / 2147483647)
	end }
end

local R = {
	Vector3 = { new = v3, zero = v3() },
	Vector2 = { new = plain, zero = {} },
	CFrame = CFrame,
	Color3 = { fromRGB = function(r, g, b) return color(r / 255, g / 255, b / 255) end, new = color },
	UDim = { new = function(s, o) return { Scale = s, Offset = o } end },
	UDim2 = { new = udim2, fromScale = function(x, y) return udim2(x, 0, y, 0) end, fromOffset = function(x, y) return udim2(0, x, 0, y) end },
	NumberRange = { new = plain },
	NumberSequence = { new = plain },
	NumberSequenceKeypoint = { new = plain },
	ColorSequence = { new = plain },
	ColorSequenceKeypoint = { new = plain },
	TweenInfo = { new = plain },
	Instance = { new = new },
	Random = { new = random },
	Enum = Enum,
	game = game,
	workspace = workspace,
	task = { spawn = function(f) f() end, delay = function() end, wait = function() end },
}

-- the modules of the game, each wrapped by party-look.mjs into a function
local MODULES, loaded = {}, {}
local function require(what)
	local name = if type(what) == "string" then string.match(what, "([%w_]+)$") else what.Name
	if not loaded[name] then
		for n in MODULES do
			if not shared:FindFirstChild(n) then new("ModuleScript", shared).Name = n end
		end
		local scripts = new("Folder")
		for n in MODULES do
			new("ModuleScript", scripts).Name = n
		end
		loaded[name] = MODULES[name](require, { Parent = scripts }, R)
	end
	return loaded[name]
end
local function setClock(t) clock = t end
local function resize(gui, w, h)
	gui.AbsoluteSize = { X = w, Y = h }
	gui:GetPropertyChangedSignal("AbsoluteSize"):Fire()
end

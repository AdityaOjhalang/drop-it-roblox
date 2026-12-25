-- What the player sees: Harbour House from shared/HarbourHouse, the street around it, dust and light.
-- Everything here is made on this device only. The server never sees it, and nothing of it decides anything.
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Building = require(Shared.Building)
local Tune = require(Shared.Tune)

local K = 3.5 -- studs per metre
local V, rgb = Vector3.new, Color3.fromRGB
local House = { K = K }

local LOOK = {
	column = { Enum.Material.Concrete, rgb(196, 194, 188) },
	core = { Enum.Material.Concrete, rgb(168, 170, 172) },
	slab = { Enum.Material.Concrete, rgb(214, 212, 206) },
	wall = { Enum.Material.Brick, rgb(164, 84, 66) },
	partition = { Enum.Material.SmoothPlastic, rgb(232, 226, 210) },
}

local function part(parent, size, cf, material, color, solid)
	local p = Instance.new("Part")
	p.Anchored = true
	p.Size, p.CFrame = size, cf
	p.Material, p.Color = material, color
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.CanCollide, p.CanTouch, p.CanQuery = solid or false, false, solid or false
	p.Parent = parent
	return p
end
local function vec(t)
	return V(t[1], t[2], t[3])
end

-- The street ----------------------------------------------------------------------------------
function House.site()
	local b = Building.getBuilding()
	local site = Instance.new("Folder")
	site.Name = "Street"
	local function box(x0, x1, y0, y1, z0, z1, material, color, solid)
		return part(site, V(x1 - x0, y1 - y0, z1 - z0) * K, CFrame.new(V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * K), material, color, solid)
	end
	local M = Enum.Material
	box(-22, 22, 0, 0.03, -14, 9, M.Pavement, rgb(186, 184, 178)) -- yard
	box(-20, 20, 0, 0.04, 10, 34, M.Asphalt, rgb(78, 80, 84)) -- car park
	for k = -6, 6 do
		for _, z in { 12, 27 } do
			box(k * 2.8 - 0.06, k * 2.8 + 0.06, 0.04, 0.06, z, z + 5, M.SmoothPlastic, rgb(238, 238, 232))
		end
	end
	for _, n in b.neighbours do
		local brick = n.id == "bakery"
		box(n.x0, n.x1, 0, n.height - 0.3, n.z0, n.z1, if brick then M.Brick else M.Concrete, if brick then rgb(186, 110, 82) else rgb(176, 186, 190), true)
		box(n.x0 - 0.3, n.x1 + 0.3, n.height - 0.3, n.height, n.z0 - 0.3, n.z1 + 0.3, M.Slate, rgb(88, 92, 98), true)
		for x = n.x0 + 1.5, n.x1 - 2.5, 3 do
			box(x, x + 1.6, 1, 2.6, n.z1 - 0.05, n.z1 + 0.05, M.Glass, rgb(120, 170, 190))
		end
	end
	-- a fence with an invisible wall on it: nobody stands under the building
	for _, f in { { -24, 24, -15, -15 }, { -24, 24, 36, 36 }, { -24, -24, 7, 36 }, { 24, 24, -15, 36 }, { -20, -20, -15, 7 }, { -24, -20, 7, 7 } } do
		local wall = box(f[1] - 0.05, f[2] + 0.05, 0, 20, f[3] - 0.05, f[4] + 0.05, M.SmoothPlastic, rgb(255, 255, 255), true)
		wall.Transparency, wall.CastShadow, wall.CanQuery = 1, false, false -- the camera looks through it
		for _, y in { 0.5, 1.1 } do
			box(f[1] - 0.05, f[2] + 0.05, y, y + 0.16, f[3] - 0.05, f[4] + 0.05, M.SmoothPlastic, if y < 1 then rgb(240, 240, 236) else rgb(214, 62, 48))
		end
	end
	site.Parent = workspace

	-- the warning light at the gate
	local post = box(4, 4.2, 0, 2.6, 36.2, 36.4, M.Metal, rgb(60, 62, 66))
	local lamp = part(site, V(1.6, 1.2, 1.6), post.CFrame * CFrame.new(0, post.Size.Y / 2 + 0.6, 0), M.Glass, rgb(120, 70, 20))
	local beam = Instance.new("SpotLight")
	beam.Angle, beam.Range, beam.Brightness, beam.Color, beam.Enabled = 70, 60, 12, rgb(255, 150, 30), false
	beam.Parent = lamp
	return {
		siren = function(on, now)
			beam.Enabled = on
			lamp.Material = if on then M.Neon else M.Glass
			lamp.Color = if on and now * 1.5 % 1 < 0.5 then rgb(255, 160, 40) else rgb(120, 70, 20)
			if on then
				lamp.CFrame = CFrame.new(lamp.Position) * CFrame.Angles(0, now * 7, 0)
			end
		end,
	}
end

-- The house -----------------------------------------------------------------------------------
-- One entry per piece: its parts with their place in the piece. Glass and brick bands hang on the outer floors.
function House.build()
	local b = Building.getBuilding()
	local model = Instance.new("Model")
	model.Name = "HarbourHouse"
	local pieces, all = {}, 0
	local PLATE = b.grid.plate
	for i, body in b.bodies do
		local look = LOOK[body.kind]
		local piece = { rest = CFrame.new(vec(body.pos)), list = {}, glass = {}, kind = body.kind, size = vec(body.size) }
		local function add(size, at, material, color)
			local p = part(model, size * K, CFrame.new((vec(body.pos) + at) * K), material, color, true)
			p.Name = tostring(i)
			local e = { part = p, size = size, at = at, offset = CFrame.new(at * K) }
			table.insert(piece.list, e)
			all += 1
			return e
		end
		for _, p in body.parts do
			local size = vec(p.size)
			if body.kind == "slab" then -- close the small gaps between the plates that only the physics needs
				size += V(0.05, 0, 0.05)
			end
			add(size, vec(p.pos), look[1], look[2])
		end
		for _, f in body.facade do
			local x = f.side:sub(1, 1) == "x"
			local sign = if f.side:sub(2, 2) == "+" then 1 else -1
			local half = (if x then body.size[1] else body.size[3]) / 2
			local long = (if x then body.size[3] else body.size[1]) + 0.06
			local out = if x then V(sign, 0, 0) else V(0, 0, sign)
			local function sheet(thick, y0, y1, material, color, away)
				return add(if x then V(thick, y1 - y0, long) else V(long, y1 - y0, thick), out * (half + away) + V(0, (y0 + y1) / 2, 0), material, color)
			end
			local top = PLATE / 2
			local last = body.storey == b.grid.storeys - 1
			sheet(0.2, -0.5, if last then top + 0.5 else top + 0.75, Enum.Material.Brick, rgb(178, 88, 68), 0.32)
			local ground = f.material == "glass" or body.storey == 0
			local g = sheet(0.06, -(b.grid.height - PLATE / 2) + (if ground then 0.05 else 0.75), -0.5, Enum.Material.Glass, rgb(92, 142, 160), 0.3)
			g.part.Reflectance, g.part.Transparency, g.part.CastShadow = 0.15, 0.15, false
			table.insert(piece.glass, g)
		end
		pieces[i] = piece
	end
	model.Parent = workspace

	local house = { K = K, pieces = pieces, parts = all, model = model }
	function house.solid(on) -- while it falls nothing of it pushes a player
		for _, piece in pieces do
			for _, e in piece.list do
				e.part.CanCollide = on
			end
		end
	end
	function house.shatter(piece)
		for _, g in piece.glass do
			g.part.Transparency = 1
		end
	end
	function house.crush(piece) -- a broken support is a low heap from now on
		if piece.kind == "slab" or piece.crushed then
			return
		end
		piece.crushed = true
		local lump = Tune.PHYS.lump
		for _, e in piece.list do
			e.part.Size = e.size * V(0.95, lump, 0.95) * K
			e.offset = CFrame.new((e.at - V(0, e.size.Y * (1 - lump) * 0.3, 0)) * K)
			e.part.Color = rgb(140, 136, 130)
		end
	end
	function house.reset()
		for _, piece in pieces do
			piece.open = false
			if piece.crushed then
				piece.crushed = false
				for _, e in piece.list do
					e.part.Size, e.part.Color, e.offset = e.size * K, LOOK[piece.kind][2], CFrame.new(e.at * K)
				end
			end
			for _, g in piece.glass do
				g.part.Transparency = 0.15
			end
			for _, e in piece.list do
				e.part.CFrame = CFrame.new(piece.rest.Position * K) * e.offset
			end
		end
	end
	return house
end

-- Dust, flash and sound -----------------------------------------------------------------------
-- A few emitters that are used again and again. The pictures and the sound are part of Roblox itself, nothing is loaded.
function House.effects()
	local folder = Instance.new("Folder")
	folder.Name = "Effects"
	folder.Parent = workspace
	local function pool(n, make)
		local list, k = {}, 0
		for i = 1, n do
			list[i] = make()
		end
		return function()
			k = k % n + 1
			return list[k]
		end, list
	end
	local function anchor()
		local p = part(folder, V(1, 1, 1), CFrame.new(0, -50, 0), Enum.Material.Neon, rgb(255, 236, 190))
		p.Transparency, p.CastShadow = 1, false
		return p
	end
	local dust = pool(24, function()
		local p = anchor()
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.Enabled, e.Rate = false, 0
		e.Color = ColorSequence.new(rgb(206, 198, 184), rgb(226, 222, 214))
		e.LightInfluence, e.LightEmission = 1, 0
		e.Lifetime = NumberRange.new(2.5, 4.5)
		e.Speed = NumberRange.new(8, 22)
		e.Drag, e.SpreadAngle = 1.6, Vector2.new(180, 60)
		e.Acceleration = V(0, 1.5, 0)
		e.RotSpeed, e.Rotation = NumberRange.new(-20, 20), NumberRange.new(0, 360)
		e.Parent = p
		return { p = p, e = e }
	end)
	local flash, flashes = pool(12, function()
		local p = anchor()
		p.Shape = Enum.PartType.Ball
		local l = Instance.new("PointLight")
		l.Range, l.Color, l.Brightness, l.Enabled = 50, rgb(255, 214, 140), 0, true
		l.Parent = p
		return { p = p, l = l, age = 1 }
	end)
	local boom = pool(8, function()
		local p = anchor()
		local s = Instance.new("Sound")
		s.SoundId = "rbxasset://sounds/impact_explosion_03.mp3"
		s.RollOffMinDistance, s.RollOffMaxDistance = 60, 900
		s.Parent = p
		return { p = p, s = s }
	end)
	local effects = {}
	function effects.sound(at, volume, pitch)
		local s = boom()
		s.p.Position = at
		s.s.Volume, s.s.PlaybackSpeed = volume, pitch
		s.s.TimePosition = 0
		s.s:Play()
	end
	function effects.dust(at, size, count)
		local d = dust()
		d.p.Position = at
		d.e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size * 0.3), NumberSequenceKeypoint.new(0.3, size), NumberSequenceKeypoint.new(1, size * 1.7) })
		d.e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.35), NumberSequenceKeypoint.new(0.4, 0.6), NumberSequenceKeypoint.new(1, 1) })
		d.e:Emit(count)
	end
	function effects.blast(at)
		local f = flash()
		f.p.Position, f.age = at, 0
		effects.dust(at, 9, 8)
	end
	function effects.step(dt) -- the flashes grow and fade within a quarter of a second
		for _, f in flashes do
			if f.age < 1 then
				local size = 3 + 10 * math.sqrt(f.age)
				f.p.Size, f.p.Transparency, f.l.Brightness = V(size, size, size), f.age, 14 * (1 - f.age)
				f.age += dt / 0.25
				if f.age >= 1 then
					f.p.Transparency, f.l.Brightness = 1, 0
				end
			end
		end
	end
	return effects
end

return House

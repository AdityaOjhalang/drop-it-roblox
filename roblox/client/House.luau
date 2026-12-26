-- What the player sees: the chosen house, the street around it, dust and light.
-- Everything here is made on this device only. The server never sees it, and nothing of it decides anything.
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Rules = require(Shared.Rules)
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
-- The place around a house for one goal: only the neighbours that are there in this job, and the zone where it has to land.
function House.site(b, goal)
	local site = Instance.new("Folder")
	site.Name = "Street"
	local parts = 0
	local function box(x0, x1, y0, y1, z0, z1, material, color, solid)
		parts += 1
		return part(site, V(x1 - x0, y1 - y0, z1 - z0) * K, CFrame.new(V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * K), material, color, solid)
	end
	local M = Enum.Material
	local grid, zone = b.grid, b.zones[goal]
	local halfX, halfZ, high = grid.x[#grid.x], grid.z[#grid.z], grid.levels[grid.storeys + 1]
	-- closed for people: the house and the zone, with some room around them
	local x0, x1 = math.min(-halfX - 6, zone.x0 - 3), math.max(halfX + 6, zone.x1 + 3)
	local z0, z1 = math.min(-halfZ - 6, zone.z0 - 3), math.max(halfZ + 6, zone.z1 + 3)
	box(x0, x1, 0, 0.03, z0, z1, M.Pavement, rgb(198, 194, 184))

	-- the landing zone: a green field with a white edge and words that can be read from the street
	local GREEN, WHITE = rgb(74, 170, 108), rgb(250, 250, 244)
	box(zone.x0, zone.x1, 0.03, 0.06, zone.z0, zone.z1, M.SmoothPlastic, GREEN)
	for _, e in { { zone.x0, zone.x1, zone.z0, zone.z0 + 0.5 }, { zone.x0, zone.x1, zone.z1 - 0.5, zone.z1 }, { zone.x0, zone.x0 + 0.5, zone.z0, zone.z1 }, { zone.x1 - 0.5, zone.x1, zone.z0, zone.z1 } } do
		box(e[1], e[2], 0.06, 0.09, e[3], e[4], M.SmoothPlastic, WHITE)
	end
	-- the words lie on the biggest free strip of the zone: beside the house or in front of it
	local right, front = zone.x1 - halfX, zone.z1 - halfZ
	local words = part(site, if right > front then V(right - 2, 0.02, 7) * K else V(math.min(26, zone.x1 - zone.x0 - 2), 0.02, math.max(2.6, front * 0.4)) * K,
		CFrame.new((if right > front then V(halfX + right / 2, 0.08, (zone.z0 + zone.z1) / 2) else V((zone.x0 + zone.x1) / 2, 0.08, halfZ + front / 2)) * K), M.SmoothPlastic, GREEN)
	parts += 1
	local sheet = Instance.new("SurfaceGui")
	sheet.Face, sheet.SizingMode, sheet.PixelsPerStud, sheet.LightInfluence = Enum.NormalId.Top, Enum.SurfaceGuiSizingMode.PixelsPerStud, 4, 1 -- scaled text ends at 100 pixels, so 25 studs
	local label = Instance.new("TextLabel")
	label.Size, label.BackgroundTransparency, label.TextScaled = UDim2.fromScale(1, 1), 1, true
	label.Font, label.TextColor3, label.Text = Enum.Font.BuilderSansBold, WHITE, "LAND IT HERE"
	label.Parent, sheet.Parent = sheet, words

	-- the street in front, wider for a higher house: this is where the players stand
	local s0 = z1 + 3
	local s1 = s0 + math.max(12, high / 2)
	box(-150, 150, 0, 0.12, s0 - 3, s0, M.Concrete, rgb(206, 204, 198))
	box(-150, 150, 0, 0.12, s1, s1 + 4, M.Concrete, rgb(206, 204, 198))
	box(-150, 150, 0, 0.05, s0, s1, M.Asphalt, rgb(66, 69, 75))
	for k = -7, 7 do
		box(k * 14 - 3, k * 14 + 3, 0.05, 0.08, (s0 + s1) / 2 - 0.12, (s0 + s1) / 2 + 0.12, M.SmoothPlastic, WHITE)
	end

	local doors = Rules.activeNeighbours(b, goal)
	for k, n in doors do
		local look = if k % 2 == 1 then { M.Plaster, rgb(240, 206, 140), rgb(150, 74, 56) } else { M.Plaster, rgb(150, 192, 214), rgb(74, 80, 92) }
		box(n.x0, n.x1, 0, n.height - 0.4, n.z0, n.z1, look[1], look[2], true)
		box(n.x0 - 0.4, n.x1 + 0.4, n.height - 0.4, n.height, n.z0 - 0.4, n.z1 + 0.4, M.Slate, look[3], true)
		for y = 1, n.height - 2.4, 3 do
			for x = n.x0 + 1.2, n.x1 - 2.4, 3 do
				box(x, x + 1.6, y, y + 1.5, n.z1 - 0.05, n.z1 + 0.06, M.Glass, rgb(70, 104, 126))
			end
		end
	end
	-- some green behind the fence, never where the house may go
	for k = 1, 8 do
		local x, z = -52 + k * 11.5, z0 - 9 - k % 2 * 3
		local free = true
		for _, n in doors do
			free = free and (x < n.x0 - 3 or x > n.x1 + 3 or z < n.z0 - 3 or z > n.z1 + 3)
		end
		if free then
			box(x - 0.25, x + 0.25, 0, 2.6, z - 0.25, z + 0.25, M.Wood, rgb(104, 76, 52))
			box(x - 2.2, x + 2.2, 2, 6.4, z - 2.2, z + 2.2, M.Grass, rgb(92, 148, 74)).Shape = Enum.PartType.Ball
		end
	end
	-- a fence with an invisible wall on it: nobody stands under the building
	for _, f in { { x0, x1, z0, z0 }, { x0, x1, z1, z1 }, { x0, x0, z0, z1 }, { x1, x1, z0, z1 } } do
		local wall = box(f[1] - 0.05, f[2] + 0.05, 0, 20, f[3] - 0.05, f[4] + 0.05, M.SmoothPlastic, rgb(255, 255, 255), true)
		wall.Transparency, wall.CastShadow, wall.CanQuery = 1, false, false -- the camera looks through it
		for _, y in { 0.5, 1.1 } do
			box(f[1] - 0.05, f[2] + 0.05, y, y + 0.16, f[3] - 0.05, f[4] + 0.05, M.SmoothPlastic, if y < 1 then rgb(240, 240, 236) else rgb(214, 62, 48))
		end
	end

	-- the warning light at the gate
	local post = box(4, 4.2, 0, 2.6, z1 + 0.5, z1 + 0.7, M.Metal, rgb(60, 62, 66))
	local lamp = part(site, V(1.6, 1.2, 1.6), post.CFrame * CFrame.new(0, post.Size.Y / 2 + 0.6, 0), M.Glass, rgb(120, 70, 20))
	parts += 1
	local beam = Instance.new("SpotLight")
	beam.Angle, beam.Range, beam.Brightness, beam.Color, beam.Enabled = 70, 60, 12, rgb(255, 150, 30), false
	beam.Parent = lamp
	site.Parent = workspace
	return {
		parts = parts,
		-- what the camera has to show, in metres: the house as it stands and the zone on the ground
		low = V(math.min(-halfX, zone.x0), 0, math.min(-halfZ, zone.z0)),
		top = V(math.max(halfX, zone.x1), 0, math.max(halfZ, zone.z1)),
		house = V(halfX, high, halfZ),
		destroy = function()
			site:Destroy()
		end,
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

-- Where the camera has to stand so that the whole house and the landing zone are in the picture. wide: width / height
function House.camera(site, wide, fieldOfView)
	local corners = {}
	for _, x in { site.low.X, site.top.X } do
		for _, z in { site.low.Z, site.top.Z } do
			table.insert(corners, V(x, 0, z))
		end
	end
	for _, x in { -site.house.X, site.house.X } do
		for _, z in { -site.house.Z, site.house.Z } do
			table.insert(corners, V(x, site.house.Y + 2, z))
		end
	end
	local middle = Vector3.zero
	for _, c in corners do
		middle += c / #corners
	end
	local up = math.tan(math.rad(fieldOfView / 2)) * 0.9 -- a little air at the edges
	local from = V(0.38, 0.3, 1).Unit -- from the street, a little to the right and above
	local frame
	for far = 20, 200, 2 do
		frame = CFrame.lookAt(middle + from * far, middle)
		local all = true
		for _, c in corners do
			local p = frame:PointToObjectSpace(c)
			all = all and p.Z < -1 and math.abs(p.Y) <= -p.Z * up and math.abs(p.X) <= -p.Z * up * wide
		end
		if all then
			break
		end
	end
	return frame.Rotation + frame.Position * K
end

-- The house -----------------------------------------------------------------------------------
-- One entry per piece: its parts with their place in the piece. The facade hangs on the outer floors: a brick band, glass
-- and brick piers between the windows. Where a carrying wall stands behind it there is only a small window.
-- party (nil in the test place): { open: no walls on the ground floor and no window piers, so the supports are seen and
-- players can walk in, glass: how clear the windows are }
function House.build(b, party)
	local open = party and party.open
	local clear = party and party.glass or 0.1
	local model = Instance.new("Model")
	model.Name = b.id
	local pieces, all = {}, 0
	local PLATE = b.grid.plate
	local BRICK, PALE = rgb(188, 92, 68), rgb(240, 232, 216)
	local function wallBehind(body, x, sign) -- a wall that stands on this side of this floor piece
		for _, w in b.bodies do
			if w.kind == "wall" and w.storey == body.storey and table.find(body.nodes, w.nodes[1]) and table.find(body.nodes, w.nodes[2]) then
				if math.abs((if x then w.pos[1] - body.pos[1] else w.pos[3] - body.pos[3]) * sign - (if x then body.size[1] else body.size[3]) / 2) < 0.5 then
					return true
				end
			end
		end
		return false
	end
	local frontMiddle = nil -- the x of the front piece on the ground that is nearest to the middle
	for _, body in b.bodies do
		if party and body.storey == 0 then
			for _, f in body.facade do
				if f.side == "z+" and (not frontMiddle or math.abs(body.pos[1]) < math.abs(frontMiddle)) then
					frontMiddle = body.pos[1]
				end
			end
		end
	end
	local function name(piece, e) -- the name of the house on the front of this part
		local face = Instance.new("SurfaceGui")
		face.Face, face.SizingMode, face.PixelsPerStud, face.LightInfluence = Enum.NormalId.Back, Enum.SurfaceGuiSizingMode.PixelsPerStud, 20, 0.4
		local words = Instance.new("TextLabel")
		words.Size, words.BackgroundTransparency, words.TextScaled = UDim2.fromScale(1, 1), 1, true
		words.Font, words.TextColor3, words.Text = Enum.Font.BuilderSansExtraBold, party.signText, string.upper(party.name or b.name)
		words.Parent, face.Parent = face, e.part
		table.insert(piece.signs, face)
	end
	for i, body in b.bodies do
		local look = LOOK[body.kind]
		local piece = { rest = CFrame.new(vec(body.pos)), list = {}, glass = {}, skin = {}, signs = {}, kind = body.kind, size = vec(body.size) }
		local function add(size, at, material, color)
			local p = part(model, size * K, CFrame.new((vec(body.pos) + at) * K), material, color, true)
			p.Name = tostring(i)
			local e = { part = p, size = size, at = at, offset = CFrame.new(at * K) }
			table.insert(piece.list, e)
			all += 1
			return e
		end
		local balcony = body.balcony
		for k, p in body.parts do
			local size, at = vec(p.size), vec(p.pos)
			if body.kind == "slab" then -- close the small gaps between the plates that only the physics needs
				size += V(0.05, 0, 0.05)
			end
			if party and body.kind == "core" then -- a core piece is one block: its inside is never seen from outside
				add(vec(body.size) - V(0, 0.02, 0), V(0, 0, 0), look[1], look[2])
				break
			end
			if party and balcony then -- the floor and its balcony are one plate
				local other = vec(body.parts[2].size)
				local depth = if balcony.side:sub(1, 1) == "x" then other.X else other.Z
				local out = if balcony.side:sub(2, 2) == "+" then 1 else -1
				if balcony.side:sub(1, 1) == "x" then
					add(size + V(depth, 0, 0), at + V(out * depth / 2, 0, 0), look[1], look[2])
				else
					add(size + V(0, 0, depth), at + V(0, 0, out * depth / 2), look[1], look[2])
				end
				break
			end
			if k > 1 and balcony then
				add(size, at, Enum.Material.Concrete, PALE)
			else
				add(size, at, look[1], look[2])
			end
		end
		if body.balcony then -- the railing (party: a solid parapet, in place of the band behind it)
			local p = body.parts[2]
			local x = body.balcony.side:sub(1, 1) == "x"
			local out = if body.balcony.side:sub(2, 2) == "+" then 1 else -1
			local at, size = vec(p.pos), vec(p.size)
			local e = add(if x then V(0.08, 1, size.Z) else V(size.X, 1, 0.08), at + V(if x then out * size.X / 2 else 0, 0.6, if x then 0 else out * size.Z / 2), Enum.Material.SmoothPlastic, PALE)
			table.insert(piece.skin, e)
			if party then
				e.part.Material, e.part.Color = Enum.Material.Concrete, PALE -- as the railing was, only solid
				if body.storey == 0 and body.pos[1] == frontMiddle then -- the middle one carries the name
					e.part.Material, e.part.Color = Enum.Material.SmoothPlastic, party.sign
					name(piece, e)
				end
			end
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
			local low = -(b.grid.height - PLATE / 2)
			local shop = f.material == "glass"
			local glass = rgb(64, 98, 122)
			local door = party and balcony and f.side == balcony.side -- glass doors onto the balcony, from floor to ceiling
			local back = party and f.side == "z-" and not shop and not door -- never seen from the street: one plain sheet
			local behind = not shop and wallBehind(body, x, sign)
			if back and not behind and body.storey > 0 then
				table.insert(piece.skin, sheet(0.2, low + 0.75, if last then top + 0.5 else top + 0.75, Enum.Material.Brick, BRICK, 0.32))
			elseif not door or last then
				table.insert(piece.skin, sheet(0.2, -0.5, if last then top + 0.5 else top + 0.75, Enum.Material.Brick, BRICK, 0.32))
			end
			if back and not behind and body.storey > 0 then
				-- that was all
			elseif behind then
				local g = add(if x then V(0.08, 1.4, 1.2) else V(1.2, 1.4, 0.08), out * (half + 0.3) + V(0, -1.3, 0), Enum.Material.Glass, glass)
				table.insert(piece.glass, g)
			elseif not (open and body.storey == 0) then
				local g = sheet(0.06, if door then low else low + (if shop then 0.05 else 0.75), if door then -top else -0.5, Enum.Material.Glass, glass, if door then 0.02 else 0.26)
				g.part.Reflectance, g.part.Transparency, g.part.CastShadow = 0.12, clear, false
				table.insert(piece.glass, g)
				if open and not shop and not door and f.side == "z+" then -- a bar in the middle of the front windows
					local tall = -0.5 - low - 0.75
					table.insert(piece.skin, add(V(0.14, tall, 0.1), out * (half + 0.31) + V(0, (low + 0.75 - 0.5) / 2, 0), Enum.Material.SmoothPlastic, party.frame))
				end
				if not shop and not open then
					local wide = long * 0.17
					for _, side in { -1, 1 } do
						local along = side * (long - wide) / 2
						local e = add(if x then V(0.2, -0.5 - low - 0.75, wide) else V(wide, -0.5 - low - 0.75, 0.2), out * (half + 0.32) + V(if x then 0 else along, (low + 0.75 - 0.5) / 2, if x then along else 0), Enum.Material.Brick, BRICK)
						table.insert(piece.skin, e)
					end
				end
			end
			if party then -- the face of the house
				local top = PLATE / 2
				if body.storey == b.grid.storeys - 1 then -- the edge of the roof
					local size = if x then V(0.5, 0.28, long + 0.1) else V(long + 0.1, 0.28, 0.5)
					table.insert(piece.skin, add(size, out * (half + 0.36) + V(0, top + 0.64, 0), Enum.Material.Concrete, party.coping))
				end
				-- the name over the entrance: on the front piece in the middle of the ground floor
				if f.side == "z+" and body.storey == 0 and body.pos[1] == frontMiddle and not balcony then
					local e = add(V(long * 0.98, 1.15, 0.12), out * (half + 0.48) + V(0, 0.02, 0), Enum.Material.SmoothPlastic, party.sign)
					table.insert(piece.skin, e)
					name(piece, e)
				end
			end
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
	function house.strip(piece) -- the floor has landed: its facade is dust
		for _, e in piece.skin do
			e.part.Transparency, e.part.CastShadow = 1, false
		end
		for _, sign in piece.signs do
			sign.Enabled = false
		end
	end
	function house.destroy()
		model:Destroy()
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
			piece.open, piece.bare = false, false
			if piece.crushed then
				piece.crushed = false
				for _, e in piece.list do
					e.part.Size, e.part.Color, e.offset = e.size * K, LOOK[piece.kind][2], CFrame.new(e.at * K)
				end
			end
			for _, g in piece.glass do
				g.part.Transparency = clear
			end
			for _, e in piece.skin do
				e.part.Transparency, e.part.CastShadow = 0, true
			end
			for _, sign in piece.signs do
				sign.Enabled = true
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
	local dust = pool(40, function()
		local p = anchor()
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.Enabled, e.Rate = false, 0
		e.Color = ColorSequence.new(rgb(214, 202, 182), rgb(236, 230, 220))
		e.LightInfluence, e.LightEmission = 1, 0
		e.Lifetime = NumberRange.new(1.8, 3.6)
		e.Speed = NumberRange.new(10, 30)
		e.Drag, e.SpreadAngle = 1.6, Vector2.new(180, 60)
		e.Acceleration = V(0, 1.5, 0)
		e.RotSpeed, e.Rotation = NumberRange.new(-20, 20), NumberRange.new(0, 360)
		e.Parent = p
		return { p = p, e = e }
	end)
	local flash, flashes = pool(16, function()
		local p = anchor()
		p.Shape = Enum.PartType.Ball
		local l = Instance.new("PointLight")
		l.Range, l.Color, l.Brightness, l.Enabled = 60, rgb(255, 214, 140), 0, true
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
	function effects.dust(at, size, count, fast)
		local d = dust()
		d.p.Position = at
		d.e.Speed = NumberRange.new(10 * (fast or 1), 30 * (fast or 1))
		d.e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size * 0.3), NumberSequenceKeypoint.new(0.3, size), NumberSequenceKeypoint.new(1, size * 1.7) })
		d.e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.35), NumberSequenceKeypoint.new(0.4, 0.6), NumberSequenceKeypoint.new(1, 1) })
		d.e:Emit(count)
	end
	function effects.blast(at)
		local f = flash()
		f.p.Position, f.age = at, 0
		effects.dust(at, 16, 12)
	end
	-- the mass lands: a cloud that rolls outwards along the ground and is gone 4 seconds later (the longest Lifetime is 3.6)
	function effects.cloud(at)
		effects.dust(at, 46, 9, 2.2)
	end
	function effects.step(dt) -- the flashes grow and fade within a third of a second
		for _, f in flashes do
			if f.age < 1 then
				local size = 6 + 20 * math.sqrt(f.age)
				f.p.Size, f.p.Transparency, f.l.Brightness = V(size, size, size), f.age, 22 * (1 - f.age)
				f.age += dt / 0.3
				if f.age >= 1 then
					f.p.Transparency, f.l.Brightness = 1, 0
				end
			end
		end
	end
	return effects
end

return House

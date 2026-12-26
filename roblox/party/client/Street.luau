-- The sunny place around the house: ground, yard, fence, street, neighbours, the firm's van and container, trees, lamps,
-- and far away a crane, low houses and hills. Made once per house, on this device only. At most 600 parts.
local Style = require(script.Parent:FindFirstChild("Style") or game:GetService("ReplicatedStorage"):FindFirstChild("Style", true))

local K = 3.5
local V, rgb = Vector3.new, Color3.fromRGB
local Street = {}

-- building: from shared/Building. line: the rectangle of the yellow line (studs). Returns the folder and its part count.
function Street.build(building, line)
	local folder = Instance.new("Folder")
	folder.Name = "Street"
	local count = 0

	local function part(size, cf, look, color, solid, class)
		local p = Instance.new(class or "Part")
		p.Anchored = true
		p.Size, p.CFrame = size, cf
		p.Material, p.Color = look[1], color or look[2]
		p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
		p.CanCollide, p.CanTouch, p.CanQuery = solid == true, false, solid == true
		-- flat and small things throw no shadow worth its price
		p.CastShadow = size.Y > 1.2 and math.max(size.X, size.Z) > 1
		p.Parent = folder
		count += 1
		return p
	end
	local function box(x0, x1, y0, y1, z0, z1, look, color, solid)
		return part(V(x1 - x0, y1 - y0, z1 - z0), CFrame.new((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), look, color, solid)
	end
	local function ball(at, d, look, color)
		local p = part(V(d, d, d), CFrame.new(at), look, color)
		p.Shape = Enum.PartType.Ball
		return p
	end
	-- a gable roof on the box x0..x1, z0..z1, its ridge along x
	local function roof(x0, x1, y, high, z0, z1, color)
		local deep = (z1 - z0) / 2
		local look = { Enum.Material.Slate, color }
		part(V(x1 - x0, high, deep), CFrame.new((x0 + x1) / 2, y + high / 2, z0 + deep / 2), look, nil, false, "WedgePart")
		part(V(x1 - x0, high, deep), CFrame.new((x0 + x1) / 2, y + high / 2, z1 - deep / 2) * CFrame.Angles(0, math.pi, 0), look, nil, false, "WedgePart")
	end

	local G = Style.ground
	-- the road lies so that the yellow line runs over the asphalt: who is behind it stands on the street
	local road0, road1 = line.z1 - 24, line.z1 + 14
	local walk0, walk1 = road0 - 9, road1 + 9

	box(-700, 700, -1, 0.04, -700, 700, G.grass, nil, true)
	box(-66, 66, 0.04, 0.08, -36, walk0, G.yard)
	box(-700, 700, 0.04, 0.16, walk0, road0 - 1, G.path)
	box(-700, 700, 0.04, 0.3, road0 - 1, road0, G.kerb)
	box(-700, 700, 0.04, 0.1, road0, road1, G.road)
	box(-700, 700, 0.04, 0.3, road1, road1 + 1, G.kerb)
	box(-700, 700, 0.04, 0.16, road1 + 1, walk1, G.path)
	local middle = (road0 + road1) / 2
	for k = -14, 14 do
		box(k * 22 - 5, k * 22 + 5, 0.1, 0.13, middle - 0.4, middle + 0.4, G.paint)
	end
	for _, z in { road0 + 1.6, road1 - 2 } do
		box(-700, 700, 0.1, 0.13, z, z + 0.4, G.paint)
	end
	for k = 0, 6 do -- a zebra crossing, far to the left
		box(-126, -112, 0.1, 0.14, road0 + 3 + k * 5, road0 + 5.5 + k * 5, G.paint)
	end

	-- the fence around the work site, with wide gaps: { from, to } along one side
	local F = Style.fence
	local function fence(alongX, fixed, runs)
		for _, r in runs do
			local a, b = r[1], r[2]
			local posts = math.ceil((b - a) / 11)
			for i = 0, posts do
				local s = a + (b - a) * i / posts
				local x, z = if alongX then s else fixed, if alongX then fixed else s
				box(x - 0.3, x + 0.3, 0, 4, z - 0.3, z + 0.3, F, nil, false)
			end
			for k, y in { 2.2, 3.4 } do
				local c = if k == 1 then F.rail else F[2]
				if alongX then
					box(a, b, y, y + 0.55, fixed - 0.12, fixed + 0.12, F, c, false)
				else
					box(fixed - 0.12, fixed + 0.12, y, y + 0.55, a, b, F, c, false)
				end
			end
		end
	end
	local back, front = -38, walk0 - 1.5
	fence(true, back, { { -68, -10 }, { 10, 68 } })
	fence(true, front, { { -68, -20 }, { 20, 68 } })
	for _, x in { -68, 68 } do
		fence(false, x, { { back, -8 }, { 10, front } })
	end

	-- the neighbours of the building data
	local near = {}
	for k, n in building.neighbours do
		local x0, x1, z0, z1, h = n.x0 * K, n.x1 * K, n.z0 * K, n.z1 * K, n.height * K
		table.insert(near, { x0 - 8, x1 + 8, z0 - 8, z1 + 8 })
		local wall = { Enum.Material.Plaster, Style.walls[(k - 1) % #Style.walls + 1] }
		box(x0, x1, 0, h, z0, z1, wall, nil, true)
		box(x0 - 0.6, x1 + 0.6, h, h + 0.8, z0 - 0.6, z1 + 0.6, G.kerb)
		roof(x0 - 0.6, x1 + 0.6, h + 0.8, 7, z0 - 0.6, z1 + 0.6, Style.roofs[(k - 1) % #Style.roofs + 1])
		local columns = math.max(2, math.floor((x1 - x0) / 11))
		local wide = (x1 - x0) / columns
		for i = 0, columns - 1 do
			local x = x0 + (i + 0.5) * wide
			for y = 4, h - 6, 9 do
				if y > 4 or i ~= 0 then
					box(x - 2.4, x + 2.4, y, y + 4.6, z1 - 0.1, z1 + 0.15, Style.window)
					box(x - 2.8, x + 2.8, y - 0.5, y, z1, z1 + 0.5, G.kerb)
				end
			end
		end
		local door = x0 + wide / 2
		box(door - 2.2, door + 2.2, 0, 7.6, z1 - 0.1, z1 + 0.2, Style.wood)
		box(x0 + 1, x1 - 1, 8.2, 8.8, z1, z1 + 2.4, Style.fence) -- a little red awning
	end
	-- three bigger houses of the street, outside the yellow line and the reach of the rubble (farthest piece: 39 m): they
	-- give the fall its size. A box, a band of glass round it for each floor, a flat roof. Nobody bumps into them.
	for k, n in { { line.x0 - 58, line.x0 - 16, -72, -28, 5 }, { line.x1 + 18, line.x1 + 62, -112, -66, 6 }, { -136, -84, line.z0 - 90, line.z0 - 46, 4 } } do
		local x0, x1, z0, z1, floors = table.unpack(n)
		local high = floors * 10.5 + 3
		table.insert(near, { x0 - 8, x1 + 8, z0 - 8, z1 + 8 })
		box(x0, x1, 0, high, z0, z1, { Enum.Material.Plaster, Style.walls[(k + 1) % #Style.walls + 1] })
		for f = 0, floors - 1 do
			box(x0 - 0.2, x1 + 0.2, 4 + f * 10.5, 9 + f * 10.5, z0 - 0.2, z1 + 0.2, Style.window).CastShadow = false
		end
		box(x0 - 1, x1 + 1, high, high + 1.6, z0 - 1, z1 + 1, { Enum.Material.Slate, Style.roofs[k % #Style.roofs + 1] })
	end
	local function free(x, z, room)
		for _, n in near do
			if x > n[1] - room and x < n[2] + room and z > n[3] - room and z < n[4] + room then
				return false
			end
		end
		return true
	end

	-- the firm: its van on the street, its container and a stack of barriers in the yard
	local S, D = Style.firm, Style.firm.dark
	do
		local x, z = 62, road0 + 8
		box(x - 8, x + 4, 1.6, 7.6, z - 3.4, z + 3.4, S, nil, true)
		box(x + 4, x + 9, 1.6, 5.6, z - 3.4, z + 3.4, S, nil, true)
		box(x + 4.2, x + 8, 5.6, 7.2, z - 3.2, z + 3.2, Style.window, S.glass)
		box(x - 8.1, x + 9.1, 2.8, 3.8, z - 3.5, z + 3.5, S, D)
		for _, dx in { -5.5, 6 } do
			for _, dz in { -3.2, 3.2 } do
				local w = part(V(1, 3, 3), CFrame.new(x + dx, 1.5, z + dz) * CFrame.Angles(0, math.pi / 2, 0), Style.steel, D)
				w.Shape = Enum.PartType.Cylinder
			end
		end
		box(x - 4, x - 1, 7.6, 8.4, z - 0.8, z + 0.8, Style.lamp, rgb(255, 150, 30))
	end
	do
		local x, z = -55, walk0 - 9
		box(x - 9, x + 9, 0, 8, z - 4, z + 4, S, nil, true)
		for k = -3, 3 do
			box(x + k * 2.6 - 0.25, x + k * 2.6 + 0.25, 0.4, 7.6, z + 4, z + 4.2, S, D)
		end
		box(x - 9.2, x + 9.2, 8, 8.5, z - 4.2, z + 4.2, S, D)
		for k = 0, 2 do
			box(40, 52, k * 1.1, k * 1.1 + 0.8, walk0 - 8 + k * 0.3, walk0 - 7 + k * 0.3, Style.fence, if k == 1 then F.rail else F[2], true)
		end
	end

	-- trees and lamp posts
	local random = Random.new(27)
	local function tree(x, z)
		local high = random:NextNumber(5, 7.5)
		box(x - 0.7, x + 0.7, 0, high, z - 0.7, z + 0.7, Style.wood)
		local d = random:NextNumber(8, 11)
		ball(V(x, high + d * 0.28, z), d, Style.leaf)
		ball(V(x + random:NextNumber(-3, 3), high + d * 0.62, z + random:NextNumber(-2, 2)), d * 0.62, Style.leaf, Style.leaf.other)
	end
	for _, at in { { -82, -52 }, { -62, -58 }, { -44, -46 }, { 46, -50 }, { 64, -62 }, { 84, -44 }, { 92, -16 }, { 88, 14 }, { -88, 40 }, { 90, 42 }, { -64, -90 }, { 70, -96 }, { -40, walk1 + 16 }, { 46, walk1 + 20 } } do
		if free(at[1], at[2], 2) then
			tree(at[1], at[2])
		end
	end
	for _, x in { -84, 84 } do
		for _, side in { -1, 1 } do
			local z = if side < 0 then road0 - 4 else road1 + 4
			box(x - 0.35, x + 0.35, 0, 17, z - 0.35, z + 0.35, Style.steel, nil, true)
			box(x - 0.25, x + 0.25, 16.6, 17.1, math.min(z, z - side * 4), math.max(z, z - side * 4), Style.steel)
			box(x - 0.9, x + 0.9, 15.9, 16.6, z - side * 4 - 0.9, z - side * 4 + 0.9, Style.lamp)
		end
	end

	-- the tower crane, far behind to the right
	do
		local x, z = 170, -250
		box(x - 3, x + 3, 0, 170, z - 3, z + 3, S)
		for k = 1, 8 do
			box(x - 3.2, x + 3.2, k * 19, k * 19 + 2, z - 3.2, z + 3.2, S, D)
		end
		box(x - 130, x + 44, 170, 173, z - 1.6, z + 1.6, S)
		box(x + 28, x + 44, 163, 170, z - 3, z + 3, S, D)
		box(x - 4, x + 4, 173, 180, z - 4, z + 4, Style.window)
		box(x - 1, x + 1, 180, 196, z - 1, z + 1, S)
		box(x - 92.2, x - 91.8, 118, 170, z - 0.2, z + 0.2, Style.steel, D)
		box(x - 95, x - 89, 115, 118, z - 1.5, z + 1.5, Style.steel, D)
	end

	-- low houses all around, then hills
	for k = 0, 11 do
		local a = k / 12 * 2 * math.pi + random:NextNumber(-0.06, 0.06)
		local far = random:NextNumber(230, 340)
		local x, z = math.sin(a) * far, math.cos(a) * far
		if math.abs(z - middle) > 45 and free(x, z, 24) then -- the street runs on
			local w, d, h = random:NextNumber(24, 46), random:NextNumber(20, 30), random:NextNumber(12, 26)
			box(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, { Enum.Material.Plaster, Style.walls[k % #Style.walls + 1] })
			-- one sloping roof is enough at this distance
			part(V(w + 2, 8, d + 2), CFrame.new(x, h + 4, z) * CFrame.Angles(0, if z > 0 then math.pi else 0, 0), { Enum.Material.Slate, Style.roofs[k % #Style.roofs + 1] }, nil, false, "WedgePart")
		end
	end
	local H = Style.hill
	for k = 0, 13 do
		local a = (k + 0.5) / 14 * 2 * math.pi
		local far = random:NextNumber(520, 640)
		local d = random:NextNumber(240, 380)
		ball(V(math.sin(a) * far, -d * 0.34, math.cos(a) * far), d, H, if k % 2 == 0 then H[2] else H.far)
	end

	return folder, count
end

return Street

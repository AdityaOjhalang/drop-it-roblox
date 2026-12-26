-- Everything of the party version that is seen in the world. The contract is in party/shared/Phases.luau (type Look).
local Lighting = game:GetService("Lighting")
local RunService = game:GetService("RunService")
local Players = game:GetService("Players")
local UserInputService = game:GetService("UserInputService")

local Style = require(script.Parent:FindFirstChild("Style") or game:GetService("ReplicatedStorage"):FindFirstChild("Style", true))
local Street = require(script.Parent:WaitForChild("Street"))
local House = require(script.Parent:WaitForChild("House"))
local Playback = require(script.Parent:WaitForChild("Playback"))
local Blast = require(script.Parent:WaitForChild("Blast"))
local Sound = require(script.Parent:WaitForChild("Sound"))
local Helper = require(script.Parent:WaitForChild("Helper"))

local K = 3.5
local V, rgb = Vector3.new, Color3.fromRGB
local UP = V(0, 1, 0)
local Look = {}

local function part(parent, size, cf, material, color, solid, class)
	local p = Instance.new(class or "Part")
	p.Anchored = true
	p.Size, p.CFrame = size, cf
	p.Material, p.Color = material, color
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.CanCollide, p.CanTouch, p.CanQuery = solid or false, false, solid or false
	p.Parent = parent
	return p
end

local function light() -- sky, sun and colours
	for k, v in Style.lighting do
		Lighting[k] = v
	end
	for _, o in Lighting:GetChildren() do
		if o:IsA("Atmosphere") or o:IsA("PostEffect") then
			o:Destroy() -- no grey haze
		end
	end
	for class, props in { BloomEffect = Style.bloom, SunRaysEffect = Style.sunRays, ColorCorrectionEffect = Style.grade } do
		local o = Instance.new(class)
		for k, v in props do
			o[k] = v
		end
		o.Parent = Lighting
	end
	local terrain = workspace:FindFirstChildOfClass("Terrain")
	if terrain and not terrain:FindFirstChildOfClass("Clouds") then
		local c = Instance.new("Clouds")
		for k, v in Style.clouds do
			c[k] = v
		end
		c.Parent = terrain
	end
end

function Look.new()
	light()
	local look = {}
	local root = Instance.new("Folder")
	root.Name = "Party"
	root.Parent = workspace

	local blast = Blast.new()
	local helper = Helper.new(root)
	local wanted = nil -- the id Main last aimed at: it holds also for a house that comes later
	local thrown, mineHung = {}, false -- colours of the bombs of this round, and if one was mine
	local crane = nil -- what holds the next house
	local street, streetFor, streetParts = nil, nil, 0
	local house, film, supports, byId = nil, nil, {}, {}
	local shining, aimed = false, nil
	local bombs = {} -- [slot]
	local site, plunger, lines = nil, nil, {}
	local spot = nil
	local footprint = { x = 52, z = 22 } -- half of the house, studs
	local anims = {} -- functions of dt; each returns true when it is done
	local random = Random.new(11)
	local starts, started, past = nil, false, false -- past: the fall had begun before we heard of it
	local clock = 0

	-- the supports ---------------------------------------------------------------------------
	local function paint(s, color, material)
		for _, e in house.pieces[s.body].list do
			e.part.Color, e.part.Material = color, material or Enum.Material.Concrete
		end
	end
	local function quiet()
		shining = false
		for _, s in supports do
			paint(s, Style.support.color)
		end
	end
	local function glow(s) -- softly, and the same in the shade inside
		local S = Style.support
		paint(s, S.low:Lerp(S.high, 0.5 + 0.5 * math.sin(clock / S.period * 2 * math.pi)), Enum.Material.Neon)
	end

	-- bombs ------------------------------------------------------------------------------------
	local B = Style.bomb
	local function pose(b, at) -- the parts of a bomb, its ball at 'at'
		for _, e in b.parts do
			e.part.CFrame = CFrame.new(at) * e.offset
		end
	end
	local function drop(slot)
		local b = bombs[slot]
		if b then
			b.model:Destroy()
			bombs[slot] = nil
		end
	end
	local function clearBombs()
		for slot in bombs do
			drop(slot)
		end
	end

	function look.bomb(slot, info)
		drop(slot)
		local model = Instance.new("Model")
		model.Name = "Bomb"
		model.Parent = root
		local n = info.normal.Unit
		local b = { model = model, parts = {}, age = 0, color = info.color, mine = info.mine }
		b.to = info.position + n * B.size * 0.42
		b.out = n
		b.from = info.from
		b.body = byId[info.id] and byId[info.id].body
		thrown[info.color:ToHex()] = info.color
		if info.mine then
			mineHung, Helper.thrown = true, true
		end
		local function add(size, offset, material, color)
			local p = part(model, size, CFrame.new(b.to) * offset, material, color)
			p.CastShadow = false
			table.insert(b.parts, { part = p, offset = offset })
			return p
		end
		local ball = add(V(B.size, B.size, B.size), CFrame.new(), Enum.Material.Neon, info.color)
		ball.Shape, ball.CastShadow = Enum.PartType.Ball, true
		local halo = add(V(B.size, B.size, B.size) * B.halo, CFrame.new(), Enum.Material.Neon, info.color)
		halo.Shape, halo.Transparency = Enum.PartType.Ball, B.haloAlpha
		-- the glint: up and towards the side the bomb looks to
		add(V(B.glint, B.glint, B.glint), CFrame.new((n + V(-0.45, 0.75, 0.25)).Unit * (B.size * 0.5 - B.glint * 0.25)), Enum.Material.Neon, B.light).Shape = Enum.PartType.Ball
		add(V(0.7, B.size * 0.42, B.size * 0.42), CFrame.new(0, B.size * 0.52, 0) * CFrame.Angles(0, 0, math.pi / 2), Enum.Material.Metal, B.cap).Shape = Enum.PartType.Cylinder
		b.lamp = add(V(0.75, 0.75, 0.75), CFrame.new(0, B.size * 0.72, 0), Enum.Material.Neon, B.light)
		b.lamp.Shape = Enum.PartType.Ball
		-- the splat lies flat on the support and appears when the bomb sticks
		b.splat = part(model, V(0.25, B.splat, B.splat), CFrame.lookAt(info.position + n * 0.12, info.position + n * 2) * CFrame.Angles(0, math.pi / 2, 0), Enum.Material.SmoothPlastic, info.color)
		b.splat.Shape, b.splat.CastShadow, b.splat.Transparency = Enum.PartType.Cylinder, false, if info.from then 1 else 0
		b.splatAt = b.splat.CFrame
		local sign = Instance.new("BillboardGui")
		sign.Name = "Number"
		sign.Size, sign.StudsOffsetWorldSpace, sign.AlwaysOnTop, sign.MaxDistance = UDim2.new(B.label.studs, B.label.pixels, B.label.studs, B.label.pixels), V(0, B.size * 1.15, 0), true, 500
		local dot = Instance.new("Frame")
		dot.AnchorPoint, dot.Position = Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5)
		dot.Size, dot.BackgroundColor3, dot.BorderSizePixel = UDim2.fromScale(0.92, 0.92), info.color, 0
		local round = Instance.new("UICorner")
		round.CornerRadius = UDim.new(0.5, 0)
		local ring = Instance.new("UIStroke")
		ring.Thickness, ring.Color = 2, B.light
		local text = Instance.new("TextLabel")
		text.Size, text.BackgroundTransparency, text.TextScaled = UDim2.fromScale(1, 1), 1, true
		text.Font, text.TextColor3, text.Text = Style.hud.font, B.digits, tostring(info.order)
		local edge = Instance.new("UIStroke")
		edge.Thickness, edge.Color = 2, B.outline
		round.Parent, ring.Parent, edge.Parent, text.Parent, dot.Parent, sign.Parent = dot, dot, text, dot, sign, ball
		b.text, b.dot, b.ring, b.edge, b.sign = text, dot, ring, edge, sign
		if info.from then
			local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
			a0.Position, a1.Position = V(0, B.size * 0.3, 0), V(0, -B.size * 0.3, 0)
			a0.Parent, a1.Parent = ball, ball
			local trail = Instance.new("Trail")
			trail.Attachment0, trail.Attachment1, trail.Lifetime = a0, a1, 0.25
			trail.Color, trail.Transparency = ColorSequence.new(info.color), NumberSequence.new(0.1, 1)
			trail.Parent = ball
			b.trail = trail
			pose(b, info.from)
		end
		bombs[slot] = b
	end
	function look.unbomb(slot)
		drop(slot)
	end
	function look.number(slot, order)
		if bombs[slot] then
			bombs[slot].text.Text = tostring(order)
		end
	end

	local function stepBombs(dt)
		local lit = clock % (B.blink * 2) < B.blink
		for _, b in bombs do
			if b.gone then
				continue
			end
			b.lamp.Color = if lit then B.light else b.color
			if b.from then -- in the air
				b.age += dt
				local u = math.min(1, b.age / B.flight)
				pose(b, b.from:Lerp(b.to, u) + UP * (B.arc * 4 * u * (1 - u)))
				if u >= 1 then
					b.from, b.landed = nil, 0
					b.trail.Enabled = false
					b.splat.Transparency = 0
				end
			elseif b.landed then -- the splat spreads with a little overshoot
				b.landed += dt
				local u = math.min(1, b.landed / 0.22)
				local d = B.splat * (0.3 + 0.7 * u + 0.35 * math.sin(math.pi * u))
				b.splat.Size = V(0.25, d, d)
				if u >= 1 then
					b.landed = nil
				end
			end
			if started and b.body and house then -- it rides on its support until it bangs
				local piece = house.pieces[b.body]
				local e = piece.list[1]
				local now = e.part.CFrame * e.offset:Inverse()
				b.rest = b.rest or (piece.rest.Rotation + piece.rest.Position * K)
				local move = now * b.rest:Inverse()
				for _, x in b.parts do
					x.part.CFrame = move * CFrame.new(b.to) * x.offset
				end
				b.splat.CFrame = move * b.splatAt
			end
		end
	end

	-- numbers must not lie over each other: the nearest one wins, one behind a wall is faint
	local function sort()
		local camera = workspace.CurrentCamera
		if not camera or not house then
			return
		end
		local from = camera.CFrame.Position
		local list = {}
		for _, b in bombs do
			if not b.gone then
				b.far = (b.to - from).Magnitude
				table.insert(list, b)
			end
		end
		table.sort(list, function(x, y)
			return x.far < y.far
		end)
		local taken = {}
		for _, b in list do
			local at, seen = camera:WorldToViewportPoint(b.to + V(0, B.size * 1.15, 0))
			local hidden = false
			if seen then
				for _, p in camera:GetPartsObscuringTarget({ b.to }, {}) do
					if p.Transparency < 0.4 and p:IsDescendantOf(house.model) then -- a wall of the house
						hidden = true
					end
				end
			end
			local covered = false
			if seen then
				-- about half of the dot's width on the screen
				local wide = B.label.pixels / 2 + B.label.studs / 2 * camera.ViewportSize.Y / (2 * b.far * math.tan(math.rad(camera.FieldOfView) / 2))
				for _, o in taken do
					if math.abs(o.x - at.X) < (wide + o.wide) * 0.8 and math.abs(o.y - at.Y) < (wide + o.wide) * 0.8 then
						covered = true
					end
				end
				if not covered then
					table.insert(taken, { x = at.X, y = at.Y, wide = wide })
				end
			end
			local faint = if hidden then B.behind else 0
			b.sign.Enabled = not covered
			b.dot.BackgroundTransparency, b.ring.Transparency = faint, faint
			b.text.TextTransparency, b.edge.Transparency = faint, faint
			b.dot.Size = if hidden then UDim2.fromScale(0.65, 0.65) else UDim2.fromScale(0.92, 0.92)
		end
	end

	-- the plunger on the street, the arrow above it, and the yellow line -------------------------
	local P = Style.plunger
	local function makePlunger(foot)
		local model = Instance.new("Model")
		model.Name = "Plunger"
		model.Parent = root
		local function add(size, at, material, color, solid, class)
			return part(model, size, foot * at, material, color, solid, class)
		end
		add(V(8, 0.6, 8), CFrame.new(0, 0.3, 0), Enum.Material.Metal, P.dark, true)
		for k = -1, 1 do -- yellow stripes on the base plate, to the front and to the back
			for _, z in { -3.5, 3.5 } do
				add(V(1.4, 0.1, 1), CFrame.new(k * 2.8, 0.65, z), Enum.Material.SmoothPlastic, P.yellow)
			end
		end
		add(V(4.6, 3, 4.6), CFrame.new(0, 2.1, 0), Enum.Material.SmoothPlastic, P.red, true)
		for _, y in { 1.2, 2.6 } do
			add(V(4.7, 0.6, 4.7), CFrame.new(0, y, 0), Enum.Material.SmoothPlastic, P.yellow, true)
		end
		add(V(5, 0.4, 5), CFrame.new(0, 3.75, 0), Enum.Material.Metal, P.dark, true)
		local moving = {}
		local function handle(size, at, material, color, shape)
			local p = add(size, at, material, color, true)
			if shape then
				p.Shape = shape
			end
			table.insert(moving, { part = p, at = at })
			return p
		end
		local high = P.top
		handle(V(0.9, high - 3, 0.9), CFrame.new(0, high - (high - 3) / 2, 0), Enum.Material.Metal, rgb(200, 204, 212))
		handle(V(7, 1.4, 1.4), CFrame.new(0, high + 0.5, 0), Enum.Material.SmoothPlastic, P.red, Enum.PartType.Cylinder)
		for _, x in { -3.7, 3.7 } do
			handle(V(1.9, 1.9, 1.9), CFrame.new(x, high + 0.5, 0), Enum.Material.SmoothPlastic, P.yellow, Enum.PartType.Ball)
		end
		local glow = Instance.new("PointLight")
		glow.Color, glow.Range, glow.Brightness, glow.Enabled = P.glow, 18, 0, true
		glow.Parent = moving[2].part
		-- the arrow: a shaft and a head that points down
		local arrow = {}
		local base = P.top + 6
		local function mark(size, at, class)
			local p = add(size, at, Enum.Material.Neon, P.arrow, false, class)
			p.CastShadow = false
			table.insert(arrow, { part = p, at = at })
		end
		mark(V(2, 3.4, 1), CFrame.new(0, base + 4.7, 0))
		for _, side in { 1, -1 } do
			mark(V(1, 3, 2.4), CFrame.fromMatrix(V(-side * 1.2, base + 1.5, 0), V(0, 0, side), V(0, -1, 0), V(side, 0, 0)), "WedgePart")
		end
		return { model = model, foot = foot, moving = moving, arrow = arrow, glow = glow, state = "off", sunk = 0 }
	end
	function look.plunger(state)
		if not plunger then
			return
		end
		plunger.state = state
		for _, a in plunger.arrow do
			a.part.Transparency = if state == "ready" then 0 else 1
		end
		if state ~= "ready" then
			plunger.glow.Brightness = 0
		end
	end
	local function stepPlunger(dt)
		if not plunger then
			return
		end
		local want = if plunger.state == "down" then P.top - P.down else 0
		if plunger.sunk ~= want then
			plunger.sunk = if want > plunger.sunk then math.min(want, plunger.sunk + dt * 30) else math.max(want, plunger.sunk - dt * 8)
			for _, e in plunger.moving do
				e.part.CFrame = plunger.foot * CFrame.new(0, -plunger.sunk, 0) * e.at
			end
		end
		if plunger.state == "ready" then
			local bob = math.abs(math.sin(clock * 3.4)) * 2
			for _, a in plunger.arrow do
				a.part.CFrame = plunger.foot * CFrame.new(0, bob, 0) * a.at
			end
			plunger.glow.Brightness = 2 + math.sin(clock * 6) * 1.5
		end
	end
	function look.line(on)
		for _, p in lines do
			p.Transparency = if on then 0 else 1
		end
		if on and house then
			quiet()
		end
	end

	local function setSite(building, new)
		site = new
		local l = new.line
		local key = `{building.id} {l.x0} {l.x1} {l.z0} {l.z1} {new.plunger.Position}`
		if key == streetFor then
			return
		end
		streetFor = key
		if street then
			street:Destroy()
			plunger.model:Destroy()
			for _, p in lines do
				p:Destroy()
			end
		end
		street, streetParts = Street.build(building, l)
		street.Parent = root
		plunger = makePlunger(new.plunger)
		lines = {}
		local w = Style.line.width
		for _, r in { { l.x0, l.x1, l.z0, l.z0 + w }, { l.x0, l.x1, l.z1 - w, l.z1 }, { l.x0, l.x0 + w, l.z0 + w, l.z1 - w }, { l.x1 - w, l.x1, l.z0 + w, l.z1 - w } } do
			local p = part(root, V(r[2] - r[1], 0.14, r[4] - r[3]), CFrame.new((r[1] + r[2]) / 2, 0.18, (r[3] + r[4]) / 2), Enum.Material.Neon, Style.line.color)
			p.CastShadow, p.Transparency = false, 1
			table.insert(lines, p)
		end
		look.plunger("off")
	end

	-- quality: a PC starts on high, a phone (touch, no mouse) on middle. It is judged only while a house falls, not while
	-- loading, by the middle frame of some seconds: a single stall counts for nothing. Numbers: Style.adapt
	local A = Style.adapt
	local STEPS, RANK = { "high", "middle", "low" }, { high = 1, middle = 2, low = 3 }
	local phone = UserInputService.TouchEnabled and not UserInputService.MouseEnabled
	local first = if phone then "middle" else "high"
	local quality = first
	print(`Party quality: start {first}: {if phone then "a phone (touch, no mouse)" else "a PC"}`)
	local age, long, window, fall = 0, 0, {}, {} -- the frames of the last seconds, and of this whole fall
	local tooSlow, stepped = {}, false -- tooSlow[step]: how often it had to be left
	local function setQuality(name)
		quality = name
		local level = Style.quality[name]
		blast.quality(level)
		Lighting.GlobalShadows = level.shadows
		if street then
			for _, p in street:GetChildren() do
				if p:IsA("BasePart") and math.max(p.Size.X, p.Size.Y, p.Size.Z) < 14 then
					p.CastShadow = level.smallShadows and p.Size.Y > 1.2
				end
			end
		end
	end
	local function change(name, why)
		print(`Party quality: {quality} -> {name}: {why}`)
		setQuality(name)
	end
	local function middle(list) -- seconds: half of the frames were faster
		local sorted = table.clone(list)
		table.sort(sorted)
		return sorted[(#sorted + 1) // 2]
	end
	local function ms(seconds)
		return math.round(seconds * 1000)
	end
	local function measure(dt)
		age += dt
		if age < A.loading or not (film and film.playing) then
			long = 0
			table.clear(window)
			return
		end
		long += dt
		table.insert(window, dt)
		table.insert(fall, dt)
		if long < A.window or #window < 10 then
			return
		end
		local typical = middle(window)
		long = 0
		table.clear(window)
		if typical > A.slow and quality ~= "low" then
			tooSlow[quality] = (tooSlow[quality] or 0) + 1
			stepped = true
			change(STEPS[RANK[quality] + 1], `middle frame {ms(typical)} ms over {A.window} s of a fall (over {ms(A.slow)})`)
		end
	end
	-- the fall is over. Smooth all the way through: one step up again, not higher than at the start
	local function judge()
		if not stepped and #fall >= 10 and RANK[quality] > RANK[first] then
			local up, typical = STEPS[RANK[quality] - 1], middle(fall)
			if typical < A.smooth and (tooSlow[up] or 0) < 2 then
				change(up, `middle frame {ms(typical)} ms over a whole fall (under {ms(A.smooth)})`)
			end
		end
		stepped = false
		table.clear(fall)
	end
	function look.quality(set) -- "high" | "middle" | "low"; set only by tests and the tuning key
		if set then
			setQuality(set)
		end
		return quality, blast.alive()
	end

	-- only in Studio: keys 1 to 5 fire one effect at the house, to tune Style while looking. 6: the other kind of dust
	-- wall. 0: the next quality step
	local function tune(key)
		local at = V(random:NextNumber(-footprint.x, footprint.x), 4, footprint.z)
		if key == "One" then
			blast.bang(at, V(0, 0, 1))
		elseif key == "Two" then
			blast.smash(V(at.X, 30, at.Z))
		elseif key == "Three" then
			blast.hit(at)
		elseif key == "Four" then
			blast.fall(footprint.x, footprint.z)
			blast.wall()
		elseif key == "Five" then -- the whole order of a fall, without the house
			blast.fall(footprint.x, footprint.z)
			local t, k = 0, 0
			table.insert(anims, function(dt)
				t += dt
				if k < 8 and t > k * 0.2 then
					k += 1
					blast.bang(V(-footprint.x + footprint.x * 2 * (k - 0.5) / 8, 4, footprint.z), V(0, 0, 1))
				end
				if t > 2.2 then
					blast.hit(V(random:NextNumber(-footprint.x, footprint.x), 4, random:NextNumber(-footprint.z, footprint.z)))
				end
				return t > 3.4
			end)
		elseif key == "Six" then -- the other kind of dust wall, and at once
			Style.wall.kind = if Style.wall.kind == "cards" then "puffs" else "cards"
			print("Party dust wall:", Style.wall.kind)
			blast.fall(footprint.x, footprint.z)
			blast.wall()
		elseif key == "Zero" then
			change(STEPS[RANK[quality] % 3 + 1], "key 0")
		end
	end
	if RunService:IsStudio() then
		UserInputService.InputBegan:Connect(function(input, taken)
			if not taken and input.UserInputType == Enum.UserInputType.Keyboard then
				tune(input.KeyCode.Name)
			end
		end)
	end

	-- the house --------------------------------------------------------------------------------
	local function lifted(h) -- every part of the house h studs above its place
		local parts, frames = {}, {}
		for _, piece in house.pieces do
			for _, e in piece.list do
				table.insert(parts, e.part)
				table.insert(frames, CFrame.new(piece.rest.Position * K + V(0, h, 0)) * e.offset)
			end
		end
		workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
	end
	local function noSpot()
		if spot then
			spot.beam:Destroy()
			spot.glow:Destroy()
			spot = nil
		end
	end
	local function forget()
		blast.quiet()
		noSpot()
		clearBombs()
		starts, started, aimed, shining = nil, false, nil, false
		supports, byId = {}, {}
		thrown, mineHung = {}, false
		for character in gusts do
			gone(character)
		end
		if crane then
			crane:Destroy()
			crane = nil
		end
	end

	-- a crane lets the next house down: a beam with four ropes over it, the last studs it falls
	local function letDown(new)
		local C = Style.joy.crane
		local top = 0
		for _, piece in new.pieces do
			top = math.max(top, piece.rest.Position.Y * K)
		end
		top += 8
		crane = Instance.new("Model")
		crane.Name = "Crane"
		crane.Parent = root
		local held = {}
		local function rope(from, to, thick, material, color)
			local p = part(crane, V(thick, thick, (to - from).Magnitude), CFrame.lookAt((from + to) / 2, to), material, color)
			p.CastShadow = false
			table.insert(held, { part = p, at = p.CFrame })
		end
		local steel, yellow = Style.steel, Style.firm
		local hook = V(0, top + 18, 0)
		rope(V(-footprint.x * 0.7, top + 6, 0), V(footprint.x * 0.7, top + 6, 0), 2.4, yellow[1], yellow[2])
		for _, x in { -1, 1 } do
			rope(hook, V(x * footprint.x * 0.7, top + 6, 0), 0.6, steel[1], steel[2])
			for _, z in { -1, 1 } do
				rope(V(x * footprint.x * 0.7, top + 6, 0), V(x * footprint.x * 0.9, top - 6, z * footprint.z * 0.9), 0.4, steel[1], steel[2])
			end
		end
		rope(hook, hook + V(0, 400, 0), 0.9, steel[1], steel[2])
		local function hang(h)
			lifted(h)
			for _, e in held do
				e.part.CFrame = e.at + V(0, h, 0)
			end
		end
		new.solid(false)
		hang(C.height)
		local t, mine = 0, crane
		table.insert(anims, function(dt)
			t += dt
			if t < C.time then -- let down, slower at the end
				hang(C.last + (C.height - C.last) * (1 - t / C.time) ^ 2)
			elseif t < C.time + C.drop then
				local u = (t - C.time) / C.drop
				hang(C.last * (1 - u * u))
			elseif not new.down then
				new.down = true
				lifted(0)
				new.solid(true)
				blast.ring(footprint.x, footprint.z)
			else -- the empty hook goes up again
				local up = (t - C.time - C.drop) ^ 2 * 260
				for _, e in held do
					e.part.CFrame = e.at + V(0, up, 0)
				end
				if up > 200 then
					mine:Destroy()
					return true
				end
			end
			return false
		end)
	end

	function look.show(building, list, falls, where)
		anims = {}
		if house then
			house.destroy()
			house = nil
		end
		forget()
		setSite(building, where)
		setQuality(quality)
		local party = table.clone(Style.house)
		party.name = building.name
		house = House.build(building, party)
		house.model.Parent = root
		footprint = { x = building.grid.x[#building.grid.x] * K, z = building.grid.z[#building.grid.z] * K }
		film = Playback.new(house, {
			blast = function(at, body)
				local out = nil
				for _, b in bombs do
					if b.body == body and not b.gone then
						at, out = b.to, b.out
						b.gone, b.model.Parent = true, nil
					end
				end
				blast.bang(at, out)
			end,
			smash = blast.smash,
			hit = function(at, body)
				blast.hit(at, house.pieces[body].kind)
			end,
			sound = function() end, dust = function() end, cloud = function() end, -- Blast does it itself
		}, building)
		supports = list
		for _, s in list do
			byId[s.id] = s
		end
		quiet()
		shining = true
		helper.show(list, where)
		look.aim(wanted)
		if falls then
			letDown(house)
		end
	end

	function look.clear()
		if not house then
			return
		end
		local old, t = house, 0
		house = nil
		forget()
		old.solid(false)
		table.insert(anims, function(dt)
			t += dt / Style.clearTime
			local parts, frames = {}, {}
			for _, piece in old.pieces do
				for _, e in piece.list do
					table.insert(parts, e.part)
					table.insert(frames, e.part.CFrame + V(0, dt * 260 * t, 0))
				end
			end
			workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
			if t < 1 then
				return false
			end
			old.destroy()
			return true
		end)
	end

	function look.aim(id)
		wanted = id
		local s = id and byId[id]
		helper.aim(s)
		if s == aimed or not house then
			return
		end
		if aimed then
			if shining then
				glow(aimed)
			else
				paint(aimed, Style.support.color)
			end
		end
		aimed = s
		if s then
			paint(s, Style.support.aim, Enum.Material.Neon)
		end
	end

	function look.spot(id, color)
		noSpot()
		local s = byId[id]
		if not s or not house then
			return
		end
		local high = Style.support.spotHeight
		local beam = part(root, V(high, 3, 3), CFrame.new(s.position.X, high / 2, s.position.Z) * CFrame.Angles(0, 0, math.pi / 2), Enum.Material.Neon, color)
		beam.Shape, beam.Transparency, beam.CastShadow = Enum.PartType.Cylinder, 0.55, false
		local glow = Instance.new("Highlight")
		glow.Adornee, glow.FillColor, glow.OutlineColor = house.pieces[s.body].list[1].part, color, rgb(255, 255, 255)
		glow.FillTransparency, glow.DepthMode = 0.2, Enum.HighlightDepthMode.AlwaysOnTop
		glow.Parent = root
		spot = { beam = beam, glow = glow }
	end

	-- the result: confetti in the colour of the best bomb (nobody named: of all that hung), and the best player jumps
	function look.cheer(result)
		local best, colors = result.best, {}
		if best and best.name == "" then
			best = nil
		end
		if best then
			colors = { best.color }
		else
			for _, c in thrown do
				table.insert(colors, c)
			end
		end
		if result.stars < 1 or not site or #colors == 0 then
			return
		end
		local z = site.line.z1 - 6
		blast.confetti({ V(-34, 1, z), V(34, 1, z) }, colors)
		local mine = if best then best.mine else mineHung
		local character = Players.LocalPlayer.Character
		local hum = character and character:FindFirstChildOfClass("Humanoid")
		if mine and hum then
			task.spawn(function()
				for _ = 1, Style.joy.jumps do
					hum:ChangeState(Enum.HumanoidStateType.Jumping)
					task.wait(0.8)
				end
			end)
		end
	end

	-- the fall ---------------------------------------------------------------------------------
	function look.load()
		starts, started = nil, false
		noSpot()
		if film then
			film.load()
		end
	end
	function look.add(data)
		if film then
			film.add(data)
		end
	end
	function look.finish()
		if film then
			film.finish()
		end
	end
	function look.play(startTime)
		if not started then
			past = workspace:GetServerTimeNow() - startTime > 1
		end
		starts = startTime
		if house and not started then
			look.aim(nil)
			quiet()
		end
	end
	function look.playing()
		return film ~= nil and starts ~= nil and (not started or film.playing)
	end
	function look.cancel()
		starts, started = nil, false
		if house then
			film.reset()
			quiet()
			shining = true
			for _, b in bombs do
				b.rest, b.gone, b.model.Parent = nil, nil, root
				pose(b, b.to)
				b.splat.CFrame = b.splatAt
			end
		end
	end

	-- the gust takes a slow player out of the line: a white swirl under them, a tail, wind; where they land a puff of
	-- dust, a ring, a boing and stars round the head. It follows the player, whatever way the flight takes, so every
	-- device shows it for everybody. Numbers: Style.gust
	local gusts = {} -- [character]
	local function gone(character)
		local g = gusts[character]
		gusts[character] = nil
		g.wind()
		for _, o in g.things do
			o:Destroy()
		end
	end
	local function flat(at, size, color, shape)
		local p = part(root, size, CFrame.new(at), Enum.Material.Neon, color)
		p.CastShadow = false
		if shape then
			p.Shape = shape
		end
		return p
	end
	-- to, seconds: where and how long the flight goes, if the caller knows it. Without them the landing is seen
	function look.gust(character, from, to, seconds)
		local hip = character and character:FindFirstChild("HumanoidRootPart")
		if not hip or gusts[character] then
			return
		end
		local G = Style.gust
		blast.dusty(character)
		local model = Instance.new("Model")
		model.Name = "Gust"
		model.Parent = root
		local g = { hip = hip, t = 0, start = (from or hip.Position).Y, high = hip.Position.Y, to = to, last = seconds or G.longest, swirl = {}, stars = {}, things = { model }, wind = Sound.ride("wind", hip) }
		for k = 1, G.swirl do
			local p = flat(hip.Position, V(0.45, 0.45, 1.6), G.white)
			p.Transparency, p.Parent = 0.3, model
			g.swirl[k] = p
		end
		local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
		a0.Position, a1.Position = V(0, 1.4, 0), V(0, -2, 0)
		a0.Parent, a1.Parent = hip, hip
		local tail = Instance.new("Trail")
		tail.Attachment0, tail.Attachment1, tail.Lifetime = a0, a1, G.trail
		tail.Color, tail.Transparency = ColorSequence.new(G.white), NumberSequence.new(0.25, 1)
		tail.Parent = hip
		g.tail = tail
		for _, o in { a0, a1, tail } do
			table.insert(g.things, o)
		end
		gusts[character] = g
	end
	local function land(g)
		local G = Style.gust
		local at = g.hip.Position
		g.landed, g.t = true, 0
		g.wind()
		g.tail.Enabled = false
		for _, p in g.swirl do
			p:Destroy()
		end
		blast.poof(at - V(0, 1.5, 0))
		Sound.at("boing", at)
		g.ring = flat(V(at.X, 0.35, at.Z), V(0.2, 1, 1), G.white, Enum.PartType.Cylinder)
		g.ring.CFrame = CFrame.new(at.X, 0.35, at.Z) * CFrame.Angles(0, 0, math.pi / 2)
		g.ring.Parent = g.things[1]
		for k = 1, G.stars do
			local p = flat(at + V(0, 3, 0), V(0.2, 0.2, 0.2), G.yellow)
			p.Transparency, p.Parent = 1, g.things[1]
			local sign = Instance.new("BillboardGui")
			sign.Name = "Star"
			sign.Size = UDim2.fromOffset(G.star, G.star)
			local star = Instance.new("TextLabel")
			star.Size, star.BackgroundTransparency, star.Text = UDim2.fromScale(1, 1), 1, "★"
			star.TextColor3, star.TextScaled, star.Font = G.yellow, true, Style.hud.font
			local edge = Instance.new("UIStroke")
			edge.Thickness, edge.Color = 2, Style.hud.ink
			edge.Parent, star.Parent, sign.Parent = star, sign, p
			g.stars[k] = p
		end
	end
	local function stepGusts(dt)
		local G = Style.gust
		for character, g in gusts do
			g.t += dt
			if not g.hip.Parent then
				gone(character)
				continue
			end
			local at = g.hip.Position
			if not g.landed then
				g.high = math.max(g.high, at.Y)
				for k, p in g.swirl do
					local u = k / #g.swirl
					local a = u * math.pi * 4 + g.t * G.spin
					local r = G.wide * (0.35 + 0.65 * u)
					local here = at + V(math.cos(a) * r, -2.6 + u * 1.6, math.sin(a) * r)
					p.CFrame = CFrame.lookAt(here, here + V(-math.sin(a), 0.15, math.cos(a)))
				end
				local there = g.to and ((at - g.to) * V(1, 0, 1)).Magnitude < 3 and at.Y < g.to.Y + 2
				local down = g.high > g.start + 4 and at.Y < 5.5
				if (g.t > 0.3 and (there or down)) or g.t > g.last then
					land(g)
				end
			else
				local u = math.min(1, g.t / 0.45)
				local wide = G.ring * (u + 0.25 * math.sin(math.pi * u * 2)) -- it bounces
				g.ring.Size = V(0.2, wide, wide)
				g.ring.Transparency = 0.25 + 0.75 * u
				local head = character:FindFirstChild("Head")
				local over = (if head then head.Position else at + V(0, 2, 0)) + V(0, 1.7, 0)
				for k, p in g.stars do
					local a = k / #g.stars * math.pi * 2 + g.t * 6
					p.Position = over + V(math.cos(a) * 1.8, math.sin(a * 2) * 0.3, math.sin(a) * 1.8)
				end
				if g.t > G.dizzy then
					gone(character)
				end
			end
		end
	end

	function look.carried(character) -- Main's call: the flight with its own times
		look.gust(character)
	end

	function look.house()
		return house
	end
	function look.parts() -- for the tests
		return { house = if house then house.parts else 0, street = streetParts }
	end

	local shone, sorted = 0, 0
	RunService.Heartbeat:Connect(function(dt)
		clock += dt
		blast.step(dt)
		measure(dt)
		if clock - sorted > 0.1 then
			sorted = clock
			sort()
		end
		for k = #anims, 1, -1 do
			if anims[k](dt) then
				table.remove(anims, k)
			end
		end
		if starts then
			local now = workspace:GetServerTimeNow()
			if not started then
				if now >= starts and film.ready() then
					started = true
					film.start()
					blast.fall(footprint.x, footprint.z)
					if past then -- straight to this point, without the old flashes
						film.seek(now - starts)
						clearBombs()
					end
				end
			elseif film.playing then
				film.step(dt, now - starts - film.clock)
			elseif film.done then
				clearBombs()
				blast.settle()
				judge()
				starts, started = nil, false
			end
		end
		stepBombs(dt)
		stepPlunger(dt)
		helper.step(dt, clock)
		stepGusts(dt)
		if shining and house and clock - shone > 1 / 15 then
			shone = clock
			for _, s in supports do
				if s ~= aimed then
					glow(s)
				end
			end
		end
	end)

	look.tune = tune -- the tests fire the tuning keys through this
	return look
end

return Look

-- Everything of the party version that is seen in the world. The contract is in party/shared/Phases.luau (type Look).
local Lighting = game:GetService("Lighting")
local RunService = game:GetService("RunService")

local Style = require(script.Parent:FindFirstChild("Style") or game:GetService("ReplicatedStorage"):FindFirstChild("Style", true))
local Street = require(script.Parent:WaitForChild("Street"))
local House = require(script.Parent:WaitForChild("House"))
local Playback = require(script.Parent:WaitForChild("Playback"))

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

	local effects = House.effects() -- step 4 puts Blast here
	local street, streetFor, streetParts = nil, nil, 0
	local house, film, supports, byId = nil, nil, {}, {}
	local shining, aimed = false, nil
	local bombs = {} -- [slot]
	local site, plunger, lines = nil, nil, {}
	local spot = nil
	local anims = {} -- functions of dt; each returns true when it is done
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
		b.from = info.from
		b.body = byId[info.id] and byId[info.id].body
		local function add(size, offset, material, color)
			local p = part(model, size, CFrame.new(b.to) * offset, material, color)
			p.CastShadow = false
			table.insert(b.parts, { part = p, offset = offset })
			return p
		end
		local ball = add(V(B.size, B.size, B.size), CFrame.new(), Enum.Material.SmoothPlastic, info.color)
		ball.Shape, ball.CastShadow = Enum.PartType.Ball, true
		add(V(0.7, B.size * 0.42, B.size * 0.42), CFrame.new(0, B.size * 0.52, 0) * CFrame.Angles(0, 0, math.pi / 2), Enum.Material.Metal, B.cap).Shape = Enum.PartType.Cylinder
		b.lamp = add(V(0.75, 0.75, 0.75), CFrame.new(0, B.size * 0.72, 0), Enum.Material.Neon, B.light)
		b.lamp.Shape = Enum.PartType.Ball
		-- the splat lies flat on the support and appears when the bomb sticks
		b.splat = part(model, V(0.25, B.splat, B.splat), CFrame.lookAt(info.position + n * 0.12, info.position + n * 2) * CFrame.Angles(0, math.pi / 2, 0), Enum.Material.SmoothPlastic, info.color)
		b.splat.Shape, b.splat.CastShadow, b.splat.Transparency = Enum.PartType.Cylinder, false, if info.from then 1 else 0
		b.splatAt = b.splat.CFrame
		local sign = Instance.new("BillboardGui")
		sign.Size, sign.StudsOffsetWorldSpace, sign.AlwaysOnTop, sign.MaxDistance = UDim2.new(B.label.studs, B.label.pixels, B.label.studs, B.label.pixels), V(0, B.size * 1.15, 0), true, 500
		local text = Instance.new("TextLabel")
		text.Size, text.BackgroundTransparency, text.TextScaled = UDim2.fromScale(1, 1), 1, true
		text.Font, text.TextColor3, text.Text = Style.hud.font, B.digits, tostring(info.order)
		local edge = Instance.new("UIStroke")
		edge.Thickness, edge.Color = Style.hud.stroke, B.outline
		edge.Parent, text.Parent, sign.Parent = text, sign, ball
		b.text = text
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
		noSpot()
		clearBombs()
		starts, started, aimed, shining = nil, false, nil, false
		supports, byId = {}, {}
	end

	function look.show(building, list, falls, where)
		anims = {}
		if house then
			house.destroy()
			house = nil
		end
		forget()
		setSite(building, where)
		house = House.build(building, Style.house)
		house.model.Parent = root
		film = Playback.new(house, {
			blast = function(at, body)
				for slot, b in bombs do
					if b.body == body then
						drop(slot)
					end
				end
				effects.blast(at)
			end,
			sound = effects.sound, dust = effects.dust, cloud = effects.cloud,
		}, building)
		supports = list
		for _, s in list do
			byId[s.id] = s
		end
		quiet()
		shining = true
		if falls then
			local new, t = house, 0
			new.solid(false)
			lifted(Style.dropHeight)
			table.insert(anims, function(dt)
				t += dt / Style.dropTime
				if t < 1 then
					lifted(Style.dropHeight * (1 - t * t))
					return false
				end
				lifted(0)
				new.solid(true)
				local half, deep = building.grid.x[#building.grid.x] * K, building.grid.z[#building.grid.z] * K
				for _, x in { -half, 0, half } do
					for _, z in { -deep, deep } do
						effects.dust(V(x, 2, z), 12, 8, 1.4)
					end
				end
				effects.sound(V(0, 4, deep), 0.9, 0.35)
				return true
			end)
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
		local s = id and byId[id]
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
				b.rest = nil
				pose(b, b.to)
				b.splat.CFrame = b.splatAt
			end
		end
	end

	function look.carried(character)
		local hip = character and character:FindFirstChild("HumanoidRootPart")
		if not hip then
			return
		end
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.Color = ColorSequence.new(rgb(236, 230, 218))
		e.Rate, e.Lifetime, e.Speed = 18, NumberRange.new(0.6, 1.2), NumberRange.new(0.5, 2)
		e.Size = NumberSequence.new(2, 3.5)
		e.Transparency = NumberSequence.new(0.3, 1)
		e.SpreadAngle = Vector2.new(180, 180)
		e.Parent = hip
		local left = Style.carriedDust
		table.insert(anims, function(dt)
			left -= dt
			e.Enabled = left > 1.2
			if left > 0 then
				return false
			end
			e:Destroy()
			return true
		end)
	end

	function look.house()
		return house
	end
	function look.parts() -- for the tests
		return { house = if house then house.parts else 0, street = streetParts }
	end

	local shone = 0
	RunService.Heartbeat:Connect(function(dt)
		clock += dt
		effects.step(dt)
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
					if past then -- straight to this point, without the old flashes
						film.seek(now - starts)
						clearBombs()
					end
				end
			elseif film.playing then
				film.step(dt, now - starts - film.clock)
			elseif film.done then
				clearBombs()
				starts, started = nil, false
			end
		end
		stepBombs(dt)
		stepPlunger(dt)
		if shining and house and clock - shone > 1 / 15 then
			shone = clock
			for _, s in supports do
				if s ~= aimed then
					glow(s)
				end
			end
		end
	end)

	return look
end

return Look

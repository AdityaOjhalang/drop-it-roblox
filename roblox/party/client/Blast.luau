-- The bang and the fall: flash, fire, dark smoke, brick dust, bits, rings, dust from breaking floors and landings, the
-- rolling wall of dust, dusty avatars and the camera shake. Every number is in party/shared/Style.luau.
-- Nothing here pushes or hurts anything: it is only seen.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local Style = require(script.Parent:FindFirstChild("Style") or game:GetService("ReplicatedStorage"):FindFirstChild("Style", true))
local Sound = require(script.Parent:WaitForChild("Sound"))

local V, rgb = Vector3.new, Color3.fromRGB
local UP = V(0, 1, 0)
local DIRECTIONS = 8
local Blast = { lessShake = false } -- the switch on the screen (Hud)

local function keys(three, grow)
	return NumberSequence.new({ NumberSequenceKeypoint.new(0, three[1]), NumberSequenceKeypoint.new(grow, three[2]), NumberSequenceKeypoint.new(1, three[3]) })
end

local function emitter(parent, L, sizeBy)
	local e = Instance.new("ParticleEmitter")
	e.Name = "Puff"
	e.Texture = `rbxasset://textures/particles/{L.tex}.dds`
	e.Enabled, e.Rate = false, 0
	e.Lifetime = NumberRange.new(L.life[1], L.life[2])
	e.Speed = NumberRange.new(L.speed[1], L.speed[2])
	e.Drag = L.drag
	local by = sizeBy or 1
	e.Size = keys({ L.size[1] * by, L.size[2] * by, L.size[3] * by }, L.grow)
	e.Transparency = keys(L.alpha, L.grow)
	e.Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, L.color[1]), ColorSequenceKeypoint.new(L.grow, L.color[2]), ColorSequenceKeypoint.new(1, L.color[3]) })
	e.LightEmission, e.LightInfluence = L.emission, L.light
	e.Acceleration = V(0, L.rise, 0)
	e.Rotation, e.RotSpeed = NumberRange.new(0, 360), NumberRange.new(-L.spin, L.spin)
	e.ZOffset = L.z
	e.Parent = parent
	return e
end

function Blast.new()
	local B = Style.blast
	local blast = {}
	local level = Style.quality.high
	local clock = 0
	local folder = Instance.new("Folder")
	folder.Name = "Blast"
	folder.Parent = workspace

	local function anchor(size, at, material, color)
		local p = Instance.new("Part")
		p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = true, false, false, false, false
		p.Size, p.CFrame = size or V(0.2, 0.2, 0.2), CFrame.new(at or V(0, -60, 0))
		p.Material, p.Color = material or Enum.Material.SmoothPlastic, color or rgb(0, 0, 0)
		p.Transparency = 1
		p.Parent = folder
		return p
	end
	local function attach(part, offset)
		local a = Instance.new("Attachment")
		a.CFrame = offset or CFrame.new()
		a.Parent = part
		return a
	end

	-- the budget: how many puffs can be alive now ------------------------------------------------
	local alive, ledger, wallCame = 0, {}, true
	local function emit(e, L, count, isWall)
		local room = level.budget - alive
		if not isWall and not wallCame then
			room -= level.budget * Style.wallKeeps
		end
		local n = math.min(math.floor(count * level.share + 0.5), math.floor(room))
		if n <= 0 and count > 0 and room >= 1 and L ~= B.sparks then
			n = 1 -- never no dust at all
		end
		if n > 0 then
			e:Emit(n)
			alive += n
			table.insert(ledger, { ends = clock + L.life[2], n = n })
		end
	end

	-- one bomb ---------------------------------------------------------------------------------
	local rigs, nextRig = {}, 0
	for k = 1, 6 do
		local p = anchor()
		local rig = { part = p, ring = {} }
		local here = attach(p)
		for _, name in { "flash", "fire", "smoke", "brick", "sparks" } do
			local e = emitter(here, B[name])
			e.SpreadAngle = Vector2.new(180, 180)
			rig[name] = e
		end
		rig.sparks.Orientation = Enum.ParticleOrientation.VelocityParallel
		rig.ground = attach(p)
		rig.shock = emitter(rig.ground, B.shock)
		rig.shock.Orientation = Enum.ParticleOrientation.VelocityPerpendicular -- going up very slowly, so it lies flat
		rig.shock.EmissionDirection = Enum.NormalId.Top
		rig.shock.Rotation, rig.shock.RotSpeed = NumberRange.new(0), NumberRange.new(0)
		for d = 1, DIRECTIONS do
			local a = attach(p, CFrame.Angles(0, d / DIRECTIONS * 2 * math.pi, 0))
			local e = emitter(a, B.ring)
			e.EmissionDirection, e.SpreadAngle = Enum.NormalId.Front, Vector2.new(6, 18)
			rig.ring[d] = { at = a, e = e }
		end
		rigs[k] = rig
	end

	local flashes, nextFlash = {}, 0
	local F = Style.flash
	for k = 1, F.lights do
		local p = anchor(V(1, 1, 1), nil, Enum.Material.Neon, rgb(255, 252, 232))
		p.Shape = Enum.PartType.Ball
		local lamp = Instance.new("PointLight")
		lamp.Color, lamp.Range, lamp.Brightness, lamp.Shadows = F.color, F.range, 0, false
		lamp.Parent = p
		flashes[k] = { part = p, lamp = lamp, age = 1 }
	end

	-- dust from breaking floors and from landings ------------------------------------------------
	local puffs, nextPuff = {}, 0
	for k = 1, 8 do
		local p = anchor()
		local here = attach(p)
		local rig = { part = p, floor = emitter(here, B.floor), land = emitter(here, B.land) }
		rig.floor.SpreadAngle = Vector2.new(180, 180)
		rig.land.SpreadAngle, rig.land.EmissionDirection = Vector2.new(75, 75), Enum.NormalId.Top
		puffs[k] = rig
	end
	local function puff(kind, at, count)
		nextPuff = nextPuff % #puffs + 1
		local rig = puffs[nextPuff]
		rig.part.Position = at
		emit(rig[kind], B[kind], count)
	end

	-- the wall ------------------------------------------------------------------------------------
	local W = Style.wall
	local wallPart = anchor(V(0.2, 0.2, 0.2), V(0, 0, 0))
	local points = {}
	for k = 1, W.points do
		local low, high = attach(wallPart), attach(wallPart)
		points[k] = { low = low, high = high, lowE = emitter(low, B.wall), highE = emitter(high, B.wallTop) }
		for _, e in { points[k].lowE, points[k].highE } do
			e.EmissionDirection, e.SpreadAngle = Enum.NormalId.Front, Vector2.new(5, 14)
		end
	end
	local half, deep = 52, 22 -- the footprint of the house that falls
	local wave = nil -- { next = seconds until the next one, left = waves left }
	local passing = {} -- { character, in }
	local dusted = {} -- character -> { e, left }

	local function place(used) -- the points around the footprint, looking outwards
		local round = 4 * (half + deep)
		for k = 1, used do
			local s = (k - 0.5) / used * round
			local x, z, nx, nz
			if s < 2 * half then
				x, z, nx, nz = -half + s, deep, 0, 1
			elseif s < 2 * half + 2 * deep then
				x, z, nx, nz = half, deep - (s - 2 * half), 1, 0
			elseif s < 4 * half + 2 * deep then
				x, z, nx, nz = half - (s - 2 * half - 2 * deep), -deep, 0, -1
			else
				x, z, nx, nz = -half, -deep + (s - 4 * half - 2 * deep), -1, 0
			end
			local out = V(nx, 0, nz)
			-- the corners lean outwards, so no gap stays open there
			out = (out + V(x / half, 0, z / deep) * 0.35).Unit
			points[k].low.CFrame = CFrame.lookAt(V(x, W.height, z), V(x, W.height, z) + out)
			points[k].high.CFrame = CFrame.lookAt(V(x, W.top, z), V(x, W.top, z) + out)
		end
	end
	local function burst()
		local used = math.min(#points, level.wallPoints)
		for k = 1, used do
			local p = points[k]
			if level.wallSize ~= p.by then
				p.by = level.wallSize
				local w, t = B.wall, B.wallTop
				p.lowE.Size = keys({ w.size[1] * p.by, w.size[2] * p.by, w.size[3] * p.by }, w.grow)
				p.highE.Size = keys({ t.size[1] * p.by, t.size[2] * p.by, t.size[3] * p.by }, t.grow)
			end
			emit(p.lowE, B.wall, B.wall.count, true)
			emit(p.highE, B.wallTop, B.wallTop.count, true)
		end
	end

	-- dust on an avatar for some seconds
	function blast.dusty(character)
		local hip = character and character:FindFirstChild("HumanoidRootPart")
		if not hip then
			return
		end
		local d = dusted[character]
		if not d then
			local e = Instance.new("ParticleEmitter")
			e.Texture = "rbxasset://textures/particles/smoke_main.dds"
			e.Color = ColorSequence.new(rgb(236, 230, 218))
			e.Lifetime, e.Speed = NumberRange.new(0.6, 1.1), NumberRange.new(0.5, 2)
			e.Size = NumberSequence.new(2, 3.5)
			e.Transparency = NumberSequence.new(0.3, 1)
			e.SpreadAngle = Vector2.new(180, 180)
			e.Parent = hip
			d = { e = e }
			dusted[character] = d
		end
		d.e.Rate = 16 * level.share
		d.e.Enabled = true
		d.left = Style.carriedDust
	end

	-- bits of brick --------------------------------------------------------------------------------
	local I = Style.bits
	local bits, nextBit = {}, 0
	local random = Random.new(5)
	for k = 1, I.pool do
		local p = anchor(V(1, 1, 1), nil, Enum.Material.Brick, I.colors[(k - 1) % #I.colors + 1])
		local a0, a1 = attach(p, CFrame.new(0, 0.3, 0)), attach(p, CFrame.new(0, -0.3, 0))
		local tail = Instance.new("Trail")
		tail.Attachment0, tail.Attachment1, tail.Lifetime = a0, a1, I.trail
		tail.Color, tail.Transparency = ColorSequence.new(rgb(214, 196, 176)), NumberSequence.new(0.3, 1)
		tail.Enabled = false
		tail.Parent = p
		bits[k] = { part = p, tail = tail, age = I.life }
	end
	local function throwBits(at, out)
		for _ = 1, level.bits do
			nextBit = nextBit % #bits + 1
			local b = bits[nextBit]
			local side = V(random:NextNumber(-1, 1), 0, random:NextNumber(-1, 1))
			side = (side + out * 0.7).Unit
			b.speed = (side + UP * random:NextNumber(0.3, I.up * 1.6)).Unit * random:NextNumber(I.speed[1], I.speed[2])
			b.at, b.age = at, 0
			b.spin = CFrame.Angles(random:NextNumber(-9, 9), random:NextNumber(-9, 9), 0)
			b.turn = CFrame.new()
			local s = random:NextNumber(I.size[1], I.size[2])
			b.part.Size = V(s * 1.6, s, s)
			b.part.CFrame = CFrame.new(at)
			b.part.Transparency = 0
			b.tail.Enabled = true
		end
	end

	-- the camera -----------------------------------------------------------------------------------
	local S = Style.shake
	local strength = 0
	local function shake(at, much)
		local camera = workspace.CurrentCamera
		local far = camera and (camera.CFrame.Position - at).Magnitude or 0
		local near = math.clamp(1 - far / S.far, 0, 1)
		strength = math.min(S.most, strength + much * near)
	end
	local applied = nil
	if RunService:IsClient() then
		-- taken off before Roblox moves the camera and put on again after it, so the view never drifts
		RunService:BindToRenderStep("PartyShakeOff", Enum.RenderPriority.Camera.Value - 1, function()
			if applied then
				local camera = workspace.CurrentCamera
				camera.CFrame = camera.CFrame * applied:Inverse()
				applied = nil
			end
		end)
		RunService:BindToRenderStep("PartyShakeOn", Enum.RenderPriority.Camera.Value + 1, function()
			if strength > 0.01 then
				local camera = workspace.CurrentCamera
				local a = math.rad(S.angle) * strength ^ 2 * (if Blast.lessShake then S.less else 1)
				local t = clock * 23
				applied = CFrame.Angles(math.noise(t, 0.5) * 2 * a, math.noise(0.5, t) * 2 * a, math.noise(t, t) * a)
				camera.CFrame = camera.CFrame * applied
			end
		end)
	end

	-- what Playback and Look call -----------------------------------------------------------------
	local landings, lastLand, lastSmash, lastBang = 0, -9, -9, -9

	-- a new fall begins. footprint: half the width and half the depth of the house, studs
	function blast.fall(x, z)
		half, deep = x, z
		wallCame, landings, wave = false, 0, nil
		place(math.min(#points, level.wallPoints))
	end

	function blast.bang(at, out)
		out = out or V(0, 0, 1)
		nextRig = nextRig % #rigs + 1
		local rig = rigs[nextRig]
		rig.part.Position = at
		rig.ground.Position = V(0, 0.4 - at.Y, 0) -- the rings are on the ground under it
		for _, r in rig.ring do
			r.at.Position = V(0, 1.6 - at.Y, 0)
		end
		for _, name in { "flash", "fire", "smoke", "brick", "sparks" } do
			emit(rig[name], B[name], B[name].count)
		end
		if at.Y < 24 then
			emit(rig.shock, B.shock, B.shock.count)
			for _, r in rig.ring do
				emit(r.e, B.ring, B.ring.count)
			end
		end
		nextFlash = nextFlash % #flashes + 1
		local f = flashes[nextFlash]
		f.part.Position, f.age = at, 0
		throwBits(at, out)
		shake(at, Style.shake.bang)
		if clock - lastBang > 0.05 then
			lastBang = clock
			Sound.at("bang", at)
		end
	end

	function blast.smash(at)
		if clock - lastSmash < 0.06 then
			return
		end
		lastSmash = clock
		puff("floor", at, B.floor.count)
		Sound.at("creak", at)
	end

	function blast.hit(at, kind) -- kind of the piece: "slab" is a piece of floor, the mass of the house
		if kind == "slab" and at.Y < 40 then
			landings += 1
			if landings == Style.wall.landings and not wallCame and not wave then
				wave = { next = Style.wall.after, left = Style.wall.waves }
			end
		end
		if clock - lastLand < 0.09 then
			return
		end
		lastLand = clock
		if at.Y < 30 then
			puff("land", V(at.X, math.max(3, at.Y - 2), at.Z), B.land.count)
			shake(at, Style.shake.land)
			Sound.at("thump", at)
		else
			puff("floor", at, B.floor.count)
		end
	end

	-- the recording is over: a small fall that never brought the wall still gets its dust
	function blast.settle()
		if landings > 0 and not wallCame and not wave then
			blast.wall()
		end
	end

	-- the wall comes now (the tuning key)
	function blast.wall()
		wallCame = false
		wave = { next = 0, left = Style.wall.waves }
		place(math.min(#points, level.wallPoints))
	end

	-- a soft puff, for the house that drops in
	function blast.thump(at)
		puff("land", at, B.land.count)
		shake(at, Style.shake.land)
		Sound.at("thump", at)
	end

	function blast.quiet()
		wave, wallCame, strength = nil, true, 0
		table.clear(passing)
	end
	function blast.quality(new)
		level = new
	end
	function blast.alive()
		return alive
	end

	function blast.step(dt)
		clock += dt
		for k = #ledger, 1, -1 do
			if ledger[k].ends <= clock then
				alive -= ledger[k].n
				table.remove(ledger, k)
			end
		end
		strength = math.max(0, strength - S.fade * dt)
		for _, f in flashes do
			if f.age < 1 then
				f.age = math.min(1, f.age + dt / F.time)
				local d = F.size * (0.3 + 0.7 * f.age)
				f.part.Size = V(d, d, d)
				f.part.Transparency = if f.age >= 1 then 1 else f.age * f.age
				f.lamp.Brightness = if f.age >= 1 then 0 else F.light * (1 - f.age * 0.5)
			end
		end
		for _, b in bits do
			if b.age < I.life then
				b.age += dt
				if b.at.Y > 0.4 or b.speed.Y > 0 then
					b.speed -= V(0, I.gravity * dt, 0)
					b.at += b.speed * dt
					b.turn = b.turn * CFrame.new():Lerp(b.spin, math.min(1, dt))
				end
				if b.at.Y <= 0.4 then
					b.at = V(b.at.X, 0.4, b.at.Z)
					b.tail.Enabled = false
				end
				b.part.CFrame = CFrame.new(b.at) * b.turn
				b.part.Transparency = math.clamp((b.age / I.life - 0.7) / 0.3, 0, 1)
				if b.age >= I.life then
					b.part.Transparency, b.tail.Enabled = 1, false
				end
			end
		end
		if wave then
			wave.next -= dt
			if wave.next <= 0 then
				if wave.left == W.waves then -- it starts: who stands in its way gets dusty when it is there
					for _, player in Players:GetPlayers() do
						local character = player.Character
						local hip = character and character:FindFirstChild("HumanoidRootPart")
						if hip then
							local p = hip.Position
							local far = V(math.max(0, math.abs(p.X) - half), 0, math.max(0, math.abs(p.Z) - deep)).Magnitude
							if far < W.reach then
								table.insert(passing, { character = character, wait = far / W.speed })
							end
						end
					end
				end
				wallCame = true
				burst()
				wave.left -= 1
				wave.next = W.over / math.max(1, W.waves - 1)
				if wave.left <= 0 then
					wave = nil
				end
			end
		end
		for k = #passing, 1, -1 do
			local p = passing[k]
			p.wait -= dt
			if p.wait <= 0 then
				blast.dusty(p.character)
				table.remove(passing, k)
			end
		end
		for character, d in dusted do
			d.left -= dt
			d.e.Enabled = d.left > 1.1
			if d.left <= 0 then
				d.e:Destroy()
				dusted[character] = nil
			end
		end
	end

	return blast
end

return Blast

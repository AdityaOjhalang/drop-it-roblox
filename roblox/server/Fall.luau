-- The hidden run. The load rules (shared/Load) decide what breaks and when. Roblox physics only does the falling and
-- tells the rules how hard the floors land. Based on pro/src/sim/run.js (commit 6a63886), on joints that were
-- tried in the gate (GATE.md). Metres, tonnes and seconds here, studs only where parts are touched.
-- SPEED: the hidden building falls faster than a real one (gravity x SPEED^2). The recording is played at true speed.

local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Building = require(Shared.Building)
local Explain = require(Shared.Explain)
local Plan = require(Shared.Plan)
local Rules = require(Shared.Rules)
local Tune = require(Shared.Tune)

local LOAD, PHYS = Tune.LOAD, Tune.PHYS
local V = Vector3.new
local K = 3.5 -- studs per metre
local G = 9.81
local DT = 1 / 60
local LEAD = 30 -- half a second of standing before delay 0
local RANK = { core = 0, column = 1, wall = 1, slab = 2 }
local COS = { [45] = math.cos(math.rad(45)), [60] = 0.5 }
local COS10 = math.cos(math.rad(10))

local Fall = { K = K, G = G }

local function vec(t)
	return V(t[1], t[2], t[3])
end

--[[ options:
	parent     where the hidden parts go
	origin     Vector3 in studs, the middle of the hidden ground
	speed      see above
	batch      seconds: joints change only every so often, together
	pull       how much a missing support pulls the floors above towards the gap (1 = as in the web version; 0.7 was no better in 24 falls)
	soft       how easily corners bend (1 = as in the web version)
	own        true: the server keeps every hidden part (false only for a test on a client)
	onShot     function(seconds, cframes in metres, moving) ten times per second of the fall
	still      seconds: the fall ends when no piece got further than 0.25 m in that time after the last bang, also if a support
	           is still a little overloaded (nil: it waits until that one breaks or the time is over)
	limit      seconds of computing: then the fall ends where it is (nil: no limit)
	onEvent    function(seconds, "blast" | "smash" | "hit", body)
]]
local function run(plan, options, made) -- made: what must be gone afterwards, also after an error
	local began = os.clock()
	local speed, batch, pullBy, soft = options.speed or 2, options.batch or 0.1, options.pull or 1, options.soft or 0.15
	local origin = options.origin
	local check = Plan.checkPlan(plan)
	if not check.ok then
		error(table.concat(check.errors, " "))
	end
	local B0 = Building.getBuilding(plan.building)
	local ties = {
		bend = PHYS.bend,
		bendColumn = PHYS.bendColumn,
		bendCore = PHYS.bendCore,
		rubble = 1,
		thud = 0,
	}
	if B0.ties then
		for k, v in B0.ties do
			ties[k] = v
		end
	end
	local members, bodies, grid = B0.members, B0.bodies, B0.grid
	local B, M, S, levels, NZ = #bodies, #members, grid.storeys, grid.levels, #grid.z
	local NODES = #grid.x * NZ
	local MAX_TICKS = (18 + levels[S + 1] // 6) * 60
	local wide = { grid.x[#grid.x] - grid.x[1], grid.z[NZ] - grid.z[1] }
	local bay = { wide[1] / (#grid.x - 1), wide[2] / (NZ - 1) }
	local load = Plan.prepared(plan)
	local neighbours = Rules.activeNeighbours(B0, plan.goal or B0.goalOrder[1])

	local charges = {}
	for _, c in plan.charges do
		table.insert(charges, { m = B0.index[c.id], type = c.type, tick = LEAD + math.round(c.delay * 10) * 6 })
	end
	table.sort(charges, function(a, b)
		if a.tick ~= b.tick then
			return a.tick < b.tick
		end
		if a.m ~= b.m then
			return a.m < b.m
		end
		return a.type < b.type
	end)
	local lastCharge = if #charges > 0 then charges[#charges].tick else LEAD

	-- pieces ------------------------------------------------------------------------------
	local hidden = Instance.new("Folder")
	table.insert(made, hidden)
	hidden.Name = "HiddenRun"
	local log, tick, partCount = {}, 0, 0
	local moving, absent, smashed = table.create(B, false), table.create(B, 0), table.create(B, 0)
	local root, offset, shell = {}, {}, {}
	local toStuds = K * speed -- metres per second of the fall into studs per second here

	local function prepare(p, friction, density)
		p.CustomPhysicalProperties = PhysicalProperties.new(density, friction, 0, 1, 1)
		p.CollisionGroup = options.group or "Default"
		p.CanTouch, p.CastShadow = false, false -- CanQuery stays on: dangle() asks what lies on what
		p.Transparency = 1
	end
	local function ground(pos, size)
		local p = Instance.new("Part")
		p.Anchored = true
		p.Size = size * K
		p.Position = origin + pos * K
		prepare(p, 0.8, 2.4)
		p.Parent = hidden
	end
	ground(V(0, -5, 0), V(400, 10, 400))
	for _, n in neighbours do
		ground(V((n.x0 + n.x1) / 2, n.height / 2, (n.z0 + n.z1) / 2), V(n.x1 - n.x0, n.height, n.z1 - n.z0))
	end

	local function make(i, parts, cf, anchored, lump)
		local b, volume = bodies[i], 0
		for _, p in parts do
			volume += p.size[1] * p.size[2] * p.size[3]
		end
		local list = {}
		for k, p in parts do
			local size, pos = vec(p.size), vec(p.pos)
			if lump then
				pos -= V(0, size.Y * (1 - PHYS.lump) * 0.3, 0)
				size *= V(0.95, PHYS.lump, 0.95)
			elseif b.kind == "column" then
				size -= V(0, 0.1, 0)
			end
			local q = Instance.new("Part")
			q.Size = size * K
			q.CFrame = cf * CFrame.new(pos * K)
			q.Anchored = anchored
			prepare(q, PHYS.friction, math.clamp(b.mass / volume, 0.01, 100))
			if k > 1 then
				local w = Instance.new("WeldConstraint")
				w.Part0, w.Part1, w.Parent = list[1], q, q
			end
			q.Parent = hidden
			list[k] = q
			partCount += 1
		end
		shell[i], root[i] = list, list[1]
		offset[i] = list[1].CFrame:ToObjectSpace(cf)
	end
	for i, b in bodies do
		if b.member and b.kind ~= "core" and load.gone[B0.index[b.member]] ~= 0 then
			absent[i] = 1
		else
			make(i, b.parts, CFrame.new(origin + vec(b.pos) * K), true)
		end
	end
	local function frame(i)
		return root[i].CFrame * offset[i]
	end
	local function let(i)
		for _, p in shell[i] do
			p.Anchored = false
		end
		if options.own ~= false then
			root[i]:SetNetworkOwner(nil)
		end
	end

	-- joints ------------------------------------------------------------------------------
	local joints, jointsOf, nodeBodies, cutOff = {}, {}, {}, {}
	local unitTorque = K ^ 5 * speed * speed * soft -- 1 kNm in Roblox units (density 1 = 1 per cubic stud)
	for i = 1, B do
		jointsOf[i] = {}
	end
	for l = 0, S * NODES - 1 do
		nodeBodies[l] = {}
	end
	local function nodeAt(l)
		local n = l % NODES
		return V(grid.x[n // NZ + 1], levels[l // NODES + 2], grid.z[n % NZ + 1])
	end
	local function tie(a, b, at, limit, node)
		local plate = bodies[a].kind == "slab" or bodies[b].kind == "slab"
		local j = {
			a = a, b = b, node = node, alive = true, bent = false, limit = limit, made = {},
			slabs = node >= 0 and bodies[a].kind == "slab" and bodies[b].kind == "slab",
			la = CFrame.new((at - vec(bodies[a].pos)) * K).Position,
			lb = CFrame.new((at - vec(bodies[b].pos)) * K).Position,
			cos = COS[if plate then PHYS.tearAngle else PHYS.tearColumn],
		}
		local A0, A1, s = Instance.new("Attachment"), Instance.new("Attachment"), Instance.new("BallSocketConstraint")
		A0.CFrame, A1.CFrame = offset[a] * CFrame.new(j.la), offset[b] * CFrame.new(j.lb)
		A0.Parent, A1.Parent = root[a], root[b]
		s.Attachment0, s.Attachment1 = A0, A1
		s.MaxFrictionTorque = limit * unitTorque
		s.Parent = root[a]
		j.made, j.socket = { A0, A1, s }, s
		for _, p in shell[a] do
			for _, q in shell[b] do
				local n = Instance.new("NoCollisionConstraint")
				n.Part0, n.Part1, n.Parent = p, q, p
				table.insert(j.made, n)
			end
		end
		table.insert(joints, j)
		table.insert(jointsOf[a], j)
		table.insert(jointsOf[b], j)
	end
	local function drop(j)
		if j.alive then
			j.alive = false
			for _, o in j.made do
				o:Destroy()
			end
		end
	end
	for i, b in bodies do
		if absent[i] == 0 then
			if b.holds then
				for _, n in b.nodes do
					table.insert(nodeBodies[b.storey * NODES + n], i)
					if b.storey > 0 then
						table.insert(nodeBodies[(b.storey - 1) * NODES + n], i)
					end
				end
			elseif b.kind == "slab" then
				for _, n in b.nodes do
					table.insert(nodeBodies[b.storey * NODES + n], i)
				end
			end
		end
	end
	-- all pieces at a node are tied to one of them; when that one breaks, the others hold on to each other
	local function tieNode(l, without)
		local list = {}
		for _, i in nodeBodies[l] do
			if i ~= without and smashed[i] == 0 and not (without and cutOff[i * 1000 + l]) then
				table.insert(list, i)
			end
		end
		if #list < 2 then
			return
		end
		table.sort(list, function(a, b)
			local ra, rb = RANK[bodies[a].kind], RANK[bodies[b].kind]
			if ra ~= rb then
				return ra < rb
			end
			if bodies[a].storey ~= bodies[b].storey then
				return bodies[a].storey < bodies[b].storey
			end
			return a < b
		end)
		for k = 2, #list do
			local i = list[k]
			local both = bodies[i].kind == "core" and bodies[list[1]].kind == "core"
			tie(list[1], i, nodeAt(l), if both then ties.bendCore elseif bodies[i].kind == "column" then ties.bendColumn else ties.bend, l)
		end
	end
	for l = 0, S * NODES - 1 do
		tieNode(l)
	end
	for i, b in bodies do
		if absent[i] ~= 0 then
			continue
		end
		if not b.holds and b.kind ~= "slab" then
			for k, o in bodies do
				if o.kind == "slab" and o.storey == b.storey - 1 and table.find(o.nodes, b.nodes[1]) and table.find(o.nodes, b.nodes[2]) then
					tie(k, i, V(b.pos[1], levels[b.storey + 1], b.pos[3]), 150, -1)
					break
				end
			end
		end
		if b.mate then
			for _, n in b.nodes do
				tie(b.mate, i, V(nodeAt(n).X, levels[b.storey + 2], (b.pos[3] + bodies[b.mate].pos[3]) / 2), ties.bendCore, -1)
			end
		end
	end
	hidden.Parent = options.parent
	local jointCount = #joints

	-- what happens ------------------------------------------------------------------------
	-- Changing joints is what makes Roblox stand still for a moment. So these changes wait for the next common moment.
	local waiting = {}
	local vel, old, was, stop, pose = {}, table.create(B, 0), table.create(B, 0), table.create(B, 0), {}
	for i, b in bodies do
		vel[i] = Vector3.zero
		pose[i] = CFrame.new(vec(b.pos))
	end
	local function say(kind, body)
		if options.onEvent then
			options.onEvent(tick / 60, kind, body)
		end
	end

	local released, releaseTick = S, nil
	local function wake(i)
		if not moving[i] and absent[i] == 0 then
			moving[i] = true
			let(i)
		end
	end
	-- is the gap in this storey in the middle of the supports that still stand, and not at one side of them?
	local function hole(s)
		local n, x, z, x0, x1, z0, z1 = 0, 0, 0, math.huge, -math.huge, math.huge, -math.huge
		for m, d in members do
			if d.storey == s and #d.nodes > 0 and d.kind ~= "partition" then
				if load.gone[m] ~= 0 then
					n, x, z = n + 1, x + d.pos[1], z + d.pos[3]
				else
					x0, x1 = math.min(x0, d.pos[1]), math.max(x1, d.pos[1])
					z0, z1 = math.min(z0, d.pos[3]), math.max(z1, d.pos[3])
				end
			end
		end
		return n > 0 and x / n > x0 + 1 and x / n < x1 - 1 and z / n > z0 + 1 and z / n < z1 - 1
	end
	local function release(s)
		if s >= released then
			return
		end
		released = s
		releaseTick = releaseTick or tick
		table.insert(log, { type = "release", tick = tick, storey = s })
		table.insert(waiting, function()
			for i, b in bodies do
				if b.storey > s or b.storey == s and b.kind == "slab" then
					wake(i)
				end
			end
			if not hole(s) then
				return
			end
			-- Joints do not stretch in Roblox. Tied to columns or walls all around, the floors would hang there like a tight rope
			-- and the middle could not sink. So from now on they lie on these supports and may slide.
			for i, b in bodies do
				if b.holds and b.kind ~= "core" and b.storey == s and not moving[i] and absent[i] == 0 and smashed[i] == 0 then
					for _, n in b.nodes do
						local l = s * NODES + n
						for _, j in jointsOf[i] do
							if j.node == l then
								drop(j)
							end
						end
						tieNode(l, i)
					end
				end
			end
		end)
	end

	local lost, gap, together, flat, thrown = {}, {}, {}, {}, {}
	for s = 0, S - 1 do
		lost[s], gap[s], together[s] = {}, {}, 0
	end
	local swingX, swingZ, supports = 0, 0, 0
	for _, m in members do
		if m.storey == 0 and m.kind ~= "partition" and m.kind ~= "stair" then
			supports += 1
		end
	end
	-- every support that goes lets the floors above swing towards the side that went before it
	local function pull(d)
		local n, x, z = 0, 0, 0
		for _, g in gap[d.storey] do
			if g.tick <= tick - 12 then
				n += 1
				x += g.x
				z += g.z
			end
		end
		if n > 0 and released <= d.storey then
			x = (x / n - d.pos[1]) / wide[1]
			z = (z / n - d.pos[3]) / wide[2]
			for i, b in bodies do
				if moving[i] and b.storey > d.storey then
					local f = PHYS.pull * pullBy * (b.storey - d.storey) / S
					table.insert(thrown, { i, V(x * f, 0, z * f) })
				end
			end
			swingX += x
			swingZ += z
		end
		table.insert(gap[d.storey], { tick = tick, x = d.pos[1], z = d.pos[3] })
	end
	local function count(m)
		local d = members[m]
		local s = d.storey
		if d.kind == "partition" or d.kind == "stair" or moving[d.body] and s > released then
			return
		end
		table.insert(lost[s], tick)
		pull(d)
		local n = 0
		for _, t in lost[s] do
			if t > tick - 15 then
				n += 1
			end
		end
		together[s] = math.max(together[s], n / supports)
	end

	local broken = {} -- by piece; smashed follows at the next common moment
	local function smash(m, how)
		if broken[members[m].body] then
			return
		end
		broken[members[m].body] = true
		load.gone[m] = 1
		if how ~= "crushed" then
			count(m)
		end
		local i = members[m].body
		local b = bodies[i]
		table.insert(log, { type = how, tick = tick, member = m, use = load.use[m] })
		table.insert(waiting, function()
			if smashed[i] ~= 0 then
				return
			end
			smashed[i] = 1
			say("smash", i)
			for _, j in jointsOf[i] do
				drop(j)
			end
			if b.holds then
				for _, n in b.nodes do
					tieNode(b.storey * NODES + n, i)
					if b.storey > 0 then
						tieNode((b.storey - 1) * NODES + n, i)
					end
				end
			end
			local cf, v, w = frame(i), root[i].AssemblyLinearVelocity, root[i].AssemblyAngularVelocity
			for _, p in shell[i] do
				p:Destroy()
				partCount -= 1
			end
			make(i, b.parts, cf, false, true)
			moving[i] = true
			let(i)
			root[i].AssemblyLinearVelocity, root[i].AssemblyAngularVelocity = v, w
		end)
	end

	-- Rule "brittle": a partition carries nothing and holds nothing up. It breaks as soon as the supports at one of its
	-- ends are gone, or its room is skewed or squeezed.
	local brittle = {}
	for m, d in members do
		if d.kind == "partition" then
			local ends = {}
			for _, n in d.nodes do
				local list = {}
				for k, o in members do
					if o.storey == d.storey and o.kind ~= "partition" and table.find(o.nodes, n) then
						table.insert(list, k)
					end
				end
				if #list > 0 then
					table.insert(ends, list)
				end
			end
			table.insert(brittle, { m = m, a = d.storey * NODES + d.nodes[1] + 1, b = d.storey * NODES + d.nodes[2] + 1, ends = ends })
		end
	end
	local function crumble()
		for _, p in brittle do
			if load.gone[p.m] == 0 then
				local sink, low = load.sink, members[p.m].storey > 0
				local a, b = sink[p.a], sink[p.b]
				local bad = math.abs(a - b) > LOAD.brittle
					or math.max(a - (if low then sink[p.a - NODES] else 0), b - (if low then sink[p.b - NODES] else 0)) > 2 * LOAD.brittle
				for _, list in p.ends do
					local left = false
					for _, k in list do
						left = left or load.gone[k] == 0
					end
					bad = bad or not left
				end
				if bad then
					smash(p.m, "crushed")
				end
			end
		end
	end

	-- Rule "brick": a carrying brick wall is only laid stones. It falls apart when it leans too much, or when the floor
	-- over or under it turns away from it.
	local laid = {}
	for m, d in members do
		if d.kind == "wall" and bodies[d.body].holds then
			local plates = {}
			for i, b in bodies do
				if b.kind == "slab" and (b.storey == d.storey or b.storey == d.storey - 1) and table.find(b.nodes, d.nodes[1]) and table.find(b.nodes, d.nodes[2]) then
					table.insert(plates, i)
				end
			end
			table.insert(laid, { m = m, i = d.body, plates = plates })
		end
	end
	local function unlay()
		for _, w in laid do
			if moving[w.i] and not broken[w.i] then
				local up = pose[w.i].UpVector
				local bad = up.Y < LOAD.brickLean
				for _, o in w.plates do
					bad = bad or up:Dot(pose[o].UpVector) < LOAD.brickSkew
				end
				if bad then
					smash(w.m, "crushed")
				end
			end
		end
	end

	local hurt, pushes = table.create(M, 0), {}
	local function fire(c)
		local m = members[c.m]
		say("blast", m.body)
		table.insert(log, { type = "boom", tick = tick, member = c.m })
		if load.gone[c.m] ~= 0 then
			table.insert(log, { type = "wasted", tick = tick, member = c.m })
			return
		end
		hurt[c.m] += 1
		if hurt[c.m] >= (if load.weak[c.m] < 1 then 1 else m.charges) then
			smash(c.m, "blast")
		else
			load.weak[c.m] *= 0.75
			table.insert(log, { type = "held", tick = tick, member = c.m })
		end
		if c.type ~= "push" then
			return
		end
		-- the push shakes the neighbours and shoves the floors above away from itself
		local x, z = m.pos[1], m.pos[3]
		for k, o in members do
			local dx, dz = (o.pos[1] - x) / bay[1], (o.pos[3] - z) / bay[2]
			local d = dx * dx + dz * dz
			if o.storey == m.storey and k ~= c.m and d < 2.2 then
				load.weak[k] *= 1 - LOAD.shake
			end
		end
		table.insert(pushes, { x = x, z = z, storey = m.storey, untilTick = tick + 60, done = {} })
	end
	local function shove()
		for _, p in pushes do
			if tick <= p.untilTick then
				for i, b in bodies do
					if moving[i] and not p.done[i] and b.kind == "slab" and b.storey >= p.storey and b.storey <= p.storey + 1 then
						local dx, dz = b.pos[1] - p.x, b.pos[3] - p.z
						local d = math.sqrt(dx * dx + dz * dz)
						if d <= 0.9 * (bay[1] + bay[2]) and d >= 0.1 then
							p.done[i] = true
							root[i].AssemblyLinearVelocity += V(dx / d * PHYS.push, 0, dz / d * PHYS.push) * toStuds
						end
					end
				end
			end
		end
	end

	-- a storey whose supports go in the same moment lands flat: the ends tear off and fall outwards
	local function burst(s)
		local k = -1
		for l = 0, S - 1 do
			if together[l] > LOAD.together and not flat[l] and s > l then
				k = l
			end
		end
		if k < 0 then
			return
		end
		flat[k] = true
		local out = PHYS.burst * (together[k] - LOAD.together) / (1 - LOAD.together)
		table.insert(log, { type = "burst", tick = tick, storey = k, share = together[k] })
		local long = if wide[1] >= wide[2] then 1 else 2
		local function ends(i)
			return bodies[i].kind ~= "core" and bodies[i].storey > k and math.abs(bodies[i].pos[long * 2 - 1]) > wide[long] / 2 - bay[long] * 0.7
		end
		table.insert(waiting, function()
			for _, j in joints do
				if j.alive and j.node >= 0 and ends(j.a) ~= ends(j.b) then
					drop(j)
					cutOff[j.a * 1000 + j.node], cutOff[j.b * 1000 + j.node] = true, true
				end
			end
		end)
		for i, b in bodies do
			if moving[i] and smashed[i] == 0 and b.storey > k then
				local f = out * (0.4 + b.storey / 6)
				local along = (if ends(i) then 1 else 0.2) * (if b.pos[long * 2 - 1] < 0 then -f else f)
				local across = b.pos[5 - long * 2] / wide[3 - long] * f * 0.8
				table.insert(thrown, { i, if long == 1 then V(along, 0, across) else V(across, 0, along) })
			end
		end
	end

	local rest -- what every member carried before the first charge
	local function land()
		local swing = math.clamp((math.sqrt(swingX * swingX + swingZ * swingZ) - 1) / LOAD.oneSided, 0, 1)
		local crushed = {}
		for m, d in members do
			if load.gone[m] ~= 0 or d.kind == "stair" or d.kind == "partition" then
				continue
			end
			local sum, n = 0, 0
			for _, l in d.nodes do
				for _, i in nodeBodies[d.storey * NODES + l] do
					if moving[i] and bodies[i].kind == "slab" then
						sum += math.max(0, stop[i] - 0.4)
						n += 1
					end
				end
			end
			if n == 0 or d.kind == "core" and load.weak[m] == 1 and rest[m] < LOAD.coreWhole and next(flat) == nil then
				continue
			end
			local lying = 1 - pose[d.body].UpVector.Y
			load.harm[m] += sum / n * math.max(LOAD.least, rest[m]) / LOAD.landing * math.max(LOAD.rolling, 1 - swing * lying / 0.02)
			if load.harm[m] >= 1 then
				table.insert(crushed, m)
			end
		end
		local again, top = {}, 0
		for _, m in crushed do
			smash(m, "crushed")
			top = math.max(top, members[m].storey)
			for _, n in members[m].nodes do
				for s = members[m].storey, S - 1 do
					for _, i in nodeBodies[s * NODES + n] do
						if moving[i] and smashed[i] == 0 then
							again[i] = true
						end
					end
				end
			end
		end
		if #crushed > 0 then
			burst(top)
		end
		for i in again do -- the breaking column takes away only a part of the speed
			local y = vel[i].Y + (was[i] - vel[i].Y) * LOAD.keep
			if y < vel[i].Y then
				root[i].AssemblyLinearVelocity = V(vel[i].X, y, vel[i].Z) * toStuds
			end
		end
		for _, t in thrown do
			root[t[1]].AssemblyLinearVelocity += t[2] * toStuds
		end
		table.clear(thrown)
	end

	local hits, hitAt, knocks = {}, table.create(B, -99), {}
	for _, n in neighbours do
		table.insert(hits, { id = n.id, name = n.name, hit = 0, tick = 0, first = 0, by = {}, n = n })
	end
	local function touch(i, fast)
		local cf, size = pose[i], bodies[i].size
		local p = cf.Position
		for _, h in hits do
			local n = h.n
			if h.by[i] or p.X < n.x0 - 4 or p.X > n.x1 + 4 or p.Z < n.z0 - 4 or p.Z > n.z1 + 4 or fast < 0.7 then
				continue
			end
			for c = 0, 7 do
				local q = cf * V(size[1] * (c % 2 - 0.5), size[2] * (c // 2 % 2 - 0.5), size[3] * (c // 4 - 0.5))
				if q.X >= n.x0 - 0.2 and q.X <= n.x1 + 0.2 and q.Z >= n.z0 - 0.2 and q.Z <= n.z1 + 0.2 and q.Y <= n.height + 0.2 then
					h.by[i] = true
					if h.first == 0 then
						h.first, h.tick = i, tick
					end
					h.hit = math.min(1, h.hit + bodies[i].mass * (if smashed[i] ~= 0 then ties.rubble else 1) * fast / 1000 / (n.tough or 1))
					break
				end
			end
		end
	end

	local function read(ticks) -- what the physics did in this frame
		local energy, downward, dt = 0, 0, ticks * DT
		local blend = 1 - 0.75 ^ ticks
		for i, b in bodies do
			if not moving[i] then
				stop[i] = 0
				continue
			end
			local cf = frame(i)
			pose[i] = cf.Rotation + (cf.Position - origin) / K
			local v = root[i].AssemblyLinearVelocity / toStuds
			if smashed[i] ~= 0 and v.X * v.X + v.Z * v.Z > 9 then -- crushed rubble crumbles, it does not shoot away like a pip
				local f = 3 / math.sqrt(v.X * v.X + v.Z * v.Z)
				v = V(v.X * f, v.Y, v.Z * f)
				root[i].AssemblyLinearVelocity = v * toStuds
			end
			old[i] = vel[i].Y
			vel[i] = v
			local fast = v.Magnitude
			energy += b.mass * fast * fast
			touch(i, fast)
			local dv = v.Y - old[i]
			stop[i] = dv
			downward += b.mass * (dv + G * dt)
			load.press[i] = math.clamp(load.press[i] + ((G + dv / dt) / G - load.press[i]) * blend, 0, LOAD.most)
			was[i] = math.min(v.Y, was[i] + 0.5 * ticks)
			if dv > 2.5 and tick - hitAt[i] > 12 then
				hitAt[i] = tick
				say("hit", i)
			end
		end
		for _ = 1, ticks do
			table.insert(knocks, downward / ticks)
		end
		return energy < 90
	end

	local function lean() -- how far every node sank, and which columns lean too much
		if released == S then
			return
		end
		for l = 0, S * NODES - 1 do
			local at, y = nodeAt(l), nil
			for _, i in nodeBodies[l] do
				if smashed[i] == 0 and bodies[i].kind == "slab" then
					y = math.max(y or -99, if moving[i] then (pose[i] * (at - vec(bodies[i].pos))).Y else at.Y)
				end
			end
			if y then
				load.sink[l + 1] = at.Y - y
			end
		end
		for m, d in members do
			if load.gone[m] == 0 and d.kind ~= "stair" and moving[d.body] and pose[d.body].UpVector.Y < 0.766 then
				load.gone[m] = 1
				table.insert(log, { type = "toppled", tick = tick, member = m })
			end
		end
	end

	local function stands(i)
		return bodies[i].kind ~= "slab" and smashed[i] == 0 and pose[i].UpVector.Y > 0.94
	end
	local tornOff = {}
	local function tear()
		local torn = {}
		for _, j in joints do
			if not j.alive or tornOff[j] or not (moving[j.a] or moving[j.b]) then
				continue
			end
			local a, b = pose[j.a], pose[j.b]
			local turn = (a.XVector:Dot(b.XVector) + a.YVector:Dot(b.YVector) + a.ZVector:Dot(b.ZVector) - 1) / 2
			if not j.bent and turn < COS10 then -- the concrete is broken, only the bars still hold
				j.bent = tick
				j.socket.MaxFrictionTorque = j.limit * unitTorque * PHYS.bars
				table.insert(log, { type = "hinge", tick = tick, joint = j })
			end
			local pa, pb = a * (j.la / K), b * (j.lb / K)
			local tired = type(j.bent) == "number"
				and j.node >= 0
				and tick - j.bent > PHYS.barTime * 60
				-- corners bend earlier here than in the web version. Bars that let go in the middle of the fall made the
				-- house sink where it should turn over. So only what hangs still lets go, 4 seconds after the last charge.
				and tick > lastCharge + 240
				and vel[j.a].Magnitude < 1
				and vel[j.b].Magnitude < 1
				and (bodies[j.a].kind == "slab" or bodies[j.b].kind == "slab")
				and not stands(j.a)
				and not stands(j.b)
			if tired or j.slabs and math.max(stop[j.a], stop[j.b]) > PHYS.tearHit or turn < j.cos or (pa - pb).Magnitude > PHYS.tearGap then
				tornOff[j] = true
				table.insert(torn, j)
				table.insert(log, { type = "tear", tick = tick, joint = j })
				if j.node >= 0 then
					cutOff[j.a * 1000 + j.node], cutOff[j.b * 1000 + j.node] = true, true
				end
			end
		end
		if #torn > 0 then
			table.insert(waiting, function()
				for _, j in torn do
					drop(j)
				end
			end)
		end
	end

	-- Rule "air": when all is quiet, and every second from ten seconds after the last charge on, a floor that touches
	-- nothing and is tied to no whole support comes off.
	local number = {} -- part -> piece
	local around = OverlapParams.new()
	around.FilterType, around.FilterDescendantsInstances = Enum.RaycastFilterType.Include, { hidden }
	around.CollisionGroup = options.group or "Default" -- else the search passes over all parts of a group that does not touch "Default"
	local function dangle()
		table.clear(number)
		for i, list in shell do
			for _, p in list do
				number[p] = i
			end
		end
		local off = false
		for i, b in bodies do
			if not moving[i] or b.kind ~= "slab" then
				continue
			end
			local held, tied = false, { [i] = true }
			for _, j in jointsOf[i] do
				if j.alive and not tornOff[j] then
					local o = if j.a == i then j.b else j.a
					tied[o] = true
					held = held or bodies[o].kind ~= "slab" and smashed[o] == 0
				end
			end
			if held or next(tied, next(tied)) == nil then
				continue
			end
			for _, p in shell[i] do
				for _, q in workspace:GetPartBoundsInBox(p.CFrame, p.Size + V(0.3, 0.3, 0.3), around) do
					held = held or not tied[number[q] or 0]
				end
			end
			if not held then
				off = true
				for _, j in jointsOf[i] do
					if j.alive then
						tornOff[j] = true
						table.insert(waiting, function()
							drop(j)
						end)
						table.insert(log, { type = "tear", tick = tick, joint = j })
						cutOff[j.a * 1000 + j.node], cutOff[j.b * 1000 + j.node] = true, true
					end
				end
			end
		end
		return off
	end

	local told = table.create(M, false)
	local function loads()
		load.flow()
		for m = 1, M do
			if load.use[m] > 1 and not told[m] then
				told[m] = true
				table.insert(log, { type = "over", tick = tick, member = m, use = load.use[m] })
			end
		end
		for _, m in load.wear(DT) do
			smash(m, "fail")
		end
		for s = 0, released - 1 do
			for n = 0, NODES - 1 do
				if load.loose[s * NODES + n + 1] ~= 0 then
					release(s)
					break
				end
			end
		end
	end
	local function overloaded()
		for m = 1, M do
			if load.use[m] > 1 then
				return true
			end
		end
		return false
	end

	loads()
	local early = overloaded()
	for m = 1, M do
		if load.use[m] > 1 then
			load.harm[m] = 1
		end
	end
	rest = table.clone(load.use)

	-- run ---------------------------------------------------------------------------------
	local shotTicks, shotPoses = {}, {}
	local function shot()
		local copy = table.clone(pose)
		table.insert(shotTicks, tick)
		table.insert(shotPoses, copy)
		if options.onShot then
			options.onShot(tick / 60, copy, moving)
		end
	end
	shot()
	local buildTime = os.clock() - began
	local stepBegan, longestStep, longestFrame, longestScript, freezes, changes = 0, 0, 0, 0, 0, 0
	local stepTime, simulated = 0, 0
	local c1 = RunService.PreSimulation:Connect(function()
		stepBegan = os.clock()
	end)
	local c2 = RunService.PostSimulation:Connect(function(dt)
		stepTime = os.clock() - stepBegan
		simulated += dt
	end)
	table.insert(made, c1)
	table.insert(made, c2)
	RunService.Heartbeat:Wait()
	simulated = 0
	local started, last = os.clock(), os.clock()
	local nextCharge, calm, owed, batchTicks = 1, 0, 0, math.max(1, math.round(batch * 60))
	local stood, stoodTick, asleep = nil, 0, false
	local function still() -- see options
		if tick < math.max(stoodTick + options.still * 60, lastCharge + 1) then
			return false
		end
		local most = if stood and stoodTick > lastCharge then 0 else math.huge
		for i = 1, B do
			if moving[i] and most < 0.25 then
				most = math.max(most, (pose[i].Position - stood[i].Position).Magnitude)
			end
		end
		stood, stoodTick = table.clone(pose), tick
		return most < 0.25
	end
	local ok, problem = pcall(function()
		while calm <= 50 and not asleep and tick < MAX_TICKS and os.clock() - started < (options.limit or math.huge) do
			-- 1. the rules, one step per 1/60 s of the fall
			owed += simulated * speed * 60
			simulated = 0
			local ticks = math.round(owed)
			owed -= ticks
			if ticks > 0 then
				local before = tick
				tick += ticks
				local quiet = read(ticks)
				lean()
				crumble()
				unlay()
				land()
				shove()
				tear()
				local target = tick
				for t = before, target - 1 do
					tick = t
					while charges[nextCharge] and charges[nextCharge].tick <= t do
						fire(charges[nextCharge])
						nextCharge += 1
					end
					loads()
				end
				tick = target
				if #waiting > 0 and (before - 1) // batchTicks ~= (target - 1) // batchTicks then
					changes += 1
					local list = waiting
					waiting = {}
					for _, change in list do
						change()
					end
				end
				if tick >= #shotTicks * 6 then
					shot()
				end
				local was15 = calm < 15
				calm = if quiet and #waiting == 0 and not overloaded() and tick > lastCharge + 1 then calm + ticks else 0
				if (was15 and calm >= 15 or tick > lastCharge + 600 and tick // 60 ~= before // 60) and dangle() then
					calm = 0
				end
				asleep = options.still ~= nil and still()
				longestScript = math.max(longestScript, os.clock() - last)
			end
			-- 2. Roblox moves everything
			RunService.Heartbeat:Wait()
			local now = os.clock()
			longestFrame = math.max(longestFrame, now - last)
			if now - last > 0.1 then
				freezes += 1
			end
			longestStep = math.max(longestStep, stepTime)
			last = now
		end
	end)
	c1:Disconnect()
	c2:Disconnect()
	local seconds = os.clock() - started
	hidden:Destroy()
	if not ok then
		error(problem)
	end
	if shotTicks[#shotTicks] ~= tick then
		shot()
	end

	-- the causes, the kind of fall and the numbers come from the shared rules; they read poses tick by tick
	local k = 1
	local poses = setmetatable({}, { __index = function(_, p)
		local t, r = (p - 1) // (B * 7), (p - 1) % (B * 7)
		while k > 1 and shotTicks[k] > t do
			k -= 1
		end
		while k < #shotTicks and shotTicks[k + 1] <= t do
			k += 1
		end
		local i, w = r // 7 + 1, r % 7
		local cf = if absent[i] ~= 0 then CFrame.new(bodies[i].pos[1], -50, bodies[i].pos[3]) else shotPoses[k][i]
		if w < 3 then
			local pos = cf.Position
			return if w == 0 then pos.X elseif w == 1 then pos.Y else pos.Z
		end
		local axis, angle = cf:ToAxisAngle()
		if w == 6 then
			return math.cos(angle / 2)
		end
		axis *= math.sin(angle / 2)
		return if w == 3 then axis.X elseif w == 4 then axis.Y else axis.Z
	end })
	local mass = 0
	for i, b in bodies do
		mass += if absent[i] ~= 0 then 0 else b.mass
	end
	local result = Explain.explain({
		plan = plan, check = check, BUILDING = B0, load = load, log = log, poses = poses, tick = tick, stride = B * 7,
		absent = absent, smashed = smashed, knocks = knocks, hits = hits, early = early, LEAD = LEAD, mass = mass,
		joints = joints,
	})
	local pushed = 0
	for _, h in hits do
		if h.hit > 0.1 then
			pushed += 1
		end
	end
	return {
		result = result, neighbours = pushed, price = check.price, log = log, releaseTick = releaseTick, released = released,
		fallTime = tick / 60, computeTime = seconds, buildTime = buildTime, longestFrame = longestFrame, longestStep = longestStep,
		longestScript = longestScript, freezes = freezes, changes = changes, parts = partCount, pieces = B, joints = jointCount,
		smashed = smashed, absent = absent, cut = calm <= 50 and not asleep,
	}
end

function Fall.run(plan, options)
	local made = {}
	local ok, result = pcall(run, plan, options, made)
	for _, x in made do -- a second time does no harm
		if typeof(x) == "Instance" then
			x:Destroy()
		else
			x:Disconnect()
		end
	end
	if not ok then
		error(result, 0)
	end
	return result
end

return Fall

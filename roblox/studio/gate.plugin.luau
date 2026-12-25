-- The gate: Harbour House falls with real Roblox physics. tools/gate-run.mjs puts DATA and JOBS in front of this file
-- and runs it as a local plugin. Everything is built in the open local place and thrown away again.
local RS, Stats, HTTP = game:GetService("RunService"), game:GetService("Stats"), game:GetService("HttpService") -- HTTP: only JSONEncode
if RS:IsRunning() then return end
local K = 3.5 -- studs per metre
local V = Vector3.new
local clock = os.clock
local AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
local C1 = {} for i = 0, 63 do C1[i] = AZ:sub(i + 1, i + 1) end
local C2 = {} for i = 0, 4095 do C2[i] = C1[i // 64] .. C1[i % 64] end
local function cm(v) v = math.clamp(math.round(v * 100) + 131072, 0, 262143) return C2[v // 64] .. C1[v % 64] end
local function unit(v) return C2[math.clamp(math.round((v + 1) * 2047), 0, 4095)] end

local sent = 0
local function send(what)
	sent += 1
	local s = HTTP:JSONEncode(what)
	local n = math.ceil(#s / 900)
	for k = 1, n do
		print(`DROPIT J {sent} {k} {n} {s:sub(k * 900 - 899, k * 900)}`)
		if k % 40 == 0 then task.wait() end
	end
end

local ground
local function site()
	ground = Instance.new("Model") ground.Name = "GateSite"
	local function box(pos, size) local p = Instance.new("Part") p.Anchored = true p.Size = size * K p.Position = pos * K p.CustomPhysicalProperties = PhysicalProperties.new(2.4, 0.8, 0) p.Parent = ground end
	box(V(0, -5, 0), V(400, 10, 400))
	for _, n in DATA.neighbours do box(V((n.x0 + n.x1) / 2, n.height / 2, (n.z0 + n.z1) / 2), V(n.x1 - n.x0, n.height, n.z1 - n.z0)) end
	ground.Parent = workspace
end

local RANK = { core = 0, column = 1, slab = 2 }
local function vec(t) return V(t[1], t[2], t[3]) end

local function play(job)
	local D = HOUSES and HOUSES[job.house or ""] or DATA
	local plan, P, B = D.plans[job.plan], DATA.phys, D.bodies
	local storeys = D.storeys or 6
	local method = job.method or "socket"
	local step1 = clock()
	local model = Instance.new("Model") model.Name = "House"
	local root, offset, moving, smashed, absent, all = {}, {}, {}, {}, {}, {} -- all[i]: the parts of piece i
	for _, i in plan.absent do absent[i] = true end
	local function make(i, list, cf, anchored)
		local b = B[i]
		local volume = 0
		for _, p in list do volume += p.size[1] * p.size[2] * p.size[3] end
		local phys = PhysicalProperties.new(math.clamp(b.mass / volume, 0.01, 100), job.friction or P.friction, 0, 1, 1)
		all[i] = {}
		for k, p in list do
			local size = vec(p.size)
			if b.kind == "column" and #list == 1 and list ~= b.lump then size -= V(0, 0.1, 0) end
			local nx, ny, nz = 1, 1, 1
			if job.cut and list ~= b.lump then -- cut the piece into more parts
				local c = job.cut[b.kind] if c then nx, ny, nz = c[1], c[2], c[3] end
			end
			for x = 1, nx do for y = 1, ny do for z = 1, nz do
				local q = Instance.new("Part")
				q.Size = V(size.X / nx, size.Y / ny, size.Z / nz) * K
				q.CFrame = cf * CFrame.new((vec(p.pos) + V((x - .5) / nx - .5, (y - .5) / ny - .5, (z - .5) / nz - .5) * size) * K)
				q.Anchored = anchored
				q.CustomPhysicalProperties = phys
				q.TopSurface = Enum.SurfaceType.Smooth q.BottomSurface = Enum.SurfaceType.Smooth
				if #all[i] > 0 and not job.loose then local w = Instance.new("WeldConstraint") w.Part0 = all[i][1] w.Part1 = q w.Parent = q end
				q.Parent = model
				table.insert(all[i], q)
			end end end
		end
		root[i] = all[i][1]
		offset[i] = root[i].CFrame:ToObjectSpace(cf)
	end
	for i, b in B do if not absent[i] then make(i, b.parts, CFrame.new(vec(b.pos) * K), true) end end
	local function frame(i) return root[i].CFrame * offset[i] end

	-- joints -------------------------------------------------------------------------
	local joints, jointsOf, missed = {}, {}, 0
	for i in B do jointsOf[i] = {} end
	local unitT = K ^ 5 -- 1 kNm = 1 t m2/s2; a part of density 1 weighs 1 per cubic stud
	local COS = { [45] = math.cos(math.rad(45)), [60] = 0.5 }
	-- fewer moving things: the plates of one bay in one storey are one piece (strips), and the pieces of g storeys in a bay as well (block)
	local strips = job.strips or job.block
	local function strip(i) return math.clamp((B[i].pos[1] + 15) // 6, 0, 4) end
	local function group(i) return B[i].storey * 10 + strip(i) end
	local plates = {}
	for i, b in B do if b.kind == "slab" then local g = group(i) plates[g] = plates[g] or {} table.insert(plates[g], i) end end
	local function sameBlock(a, b) return job.block and B[a].storey // job.block == B[b].storey // job.block and strip(a) == strip(b) and B[a].kind ~= "wall" and B[b].kind ~= "wall" end
	local function near(i) -- all parts that move together with this plate
		if not strips or B[i].kind ~= "slab" then return all[i] end
		local l = {} for _, k in plates[group(i)] do for _, p in all[k] do table.insert(l, p) end end
		return l
	end
	if strips then for _, l in plates do for k = 2, #l do local w = Instance.new("WeldConstraint") w.Part0 = root[l[1]] w.Part1 = root[l[k]] w.Parent = root[l[1]] end end end
	local function connect(j, how)
		for _, o in j.made do o:Destroy() end
		table.clear(j.made)
		local before = j.how
		j.how = how
		if how == "weld" then
			local w = Instance.new("WeldConstraint") w.Part0 = root[j.a] w.Part1 = root[j.b] w.Parent = root[j.a]
			table.insert(j.made, w)
			return
		end
		local A0, A1, s = Instance.new("Attachment"), Instance.new("Attachment"), Instance.new("BallSocketConstraint")
		A0.CFrame = offset[j.a] * CFrame.new(j.la * K) A0.Parent = root[j.a]
		A1.CFrame = offset[j.b] * CFrame.new(j.lb * K) A1.Parent = root[j.b]
		if before == "weld" then A1.WorldPosition = A0.WorldPosition end -- from where it is now, or it would jump
		s.Attachment0 = A0 s.Attachment1 = A1 s.MaxFrictionTorque = j.limit * unitT * (job.torque or 1) s.Parent = root[j.a]
		table.insert(j.made, A0) table.insert(j.made, A1) table.insert(j.made, s)
		if job.collide then return end
		for _, p in near(j.a) do for _, q in near(j.b) do
			local n = Instance.new("NoCollisionConstraint") n.Part0 = p n.Part1 = q n.Parent = p
			table.insert(j.made, n)
		end end
	end
	local function drop(j) if j.alive then j.alive = false for _, o in j.made do o:Destroy() end end end
	local function tie(a, b, at, limit, node)
		if method == "cards" then return end
		local plate = B[a].kind == "slab" or B[b].kind == "slab"
		local j = { a = a, b = b, node = node, limit = limit, alive = true, made = {}, la = at - vec(B[a].pos), lb = at - vec(B[b].pos), cos = COS[plate and P.tearAngle or P.tearColumn] }
		connect(j, if method == "socket" and not (sameBlock(a, b) and (moving[a] or false) == (moving[b] or false)) then "socket" else "weld")
		table.insert(joints, j) table.insert(jointsOf[a], j) table.insert(jointsOf[b], j)
	end
	local nodeBodies = {}
	for l = 0, storeys * 24 - 1 do nodeBodies[l] = {} end
	for i, b in B do
		if absent[i] then continue end
		if b.kind == "column" or b.kind == "core" then for _, n in b.nodes do
			table.insert(nodeBodies[b.storey * 24 + n], i)
			if b.storey > 0 then table.insert(nodeBodies[(b.storey - 1) * 24 + n], i) end
		end elseif b.kind == "slab" then for _, n in b.nodes do table.insert(nodeBodies[b.storey * 24 + n], i) end end
	end
	local cutOff = {}
	local function tieNode(l, without)
		local n, list = l % 24, {}
		for _, i in nodeBodies[l] do if i ~= without and not smashed[i] and not (without and cutOff[i * 10000 + l]) then table.insert(list, i) end end
		if #list < 2 then return end
		table.sort(list, function(a, b)
			local ra, rb = RANK[B[a].kind], RANK[B[b].kind]
			if ra ~= rb then return ra < rb end
			if B[a].storey ~= B[b].storey then return B[a].storey < B[b].storey end
			return a < b
		end)
		local at = V(DATA.gridX[n // 4 + 1], ((l - n) / 24 + 1) * 3.2, DATA.gridZ[n % 4 + 1])
		local seen = {}
		if strips and B[list[1]].kind == "slab" then seen[group(list[1])] = true end
		for k = 2, #list do
			local i = list[k]
			if strips and B[i].kind == "slab" then if seen[group(i)] then continue end seen[group(i)] = true end
			tie(list[1], i, at, if B[i].kind == "core" and B[list[1]].kind == "core" then P.bendCore else P.bend, l)
		end
	end
	for l = 0, storeys * 24 - 1 do tieNode(l) end
	for i, b in B do
		if absent[i] then continue end
		if b.kind == "wall" or b.kind == "partition" then
			for k, o in B do if o.kind == "slab" and o.storey == b.storey - 1 and table.find(o.nodes, b.nodes[1]) and table.find(o.nodes, b.nodes[2]) then tie(k, i, V(b.pos[1], b.storey * 3.2, b.pos[3]), 150, -1) break end end
		end
		if b.id:sub(1, 3) == "K1-" then for k, o in B do if o.id == "K2-" .. b.storey then for _, x in { 3, 9 } do tie(i, k, V(x, (b.storey + 1) * 3.2, 0), P.bendCore, -1) end end end end
	end
	model.Parent = workspace
	local buildMs = (clock() - step1) * 1000

	-- what happens -------------------------------------------------------------------
	local queue = {} -- pieces that wait for their release, if they are let go in small groups
	local function free(i) for _, p in all[i] do p.Anchored = false end end
	local function wake(i) if moving[i] or absent[i] then return end moving[i] = true if job.perFrame then table.insert(queue, i) else free(i) end end
	local act, now = {}, 0
	function act.release(e)
		for i, b in B do if b.storey > e[3] or (b.storey == e[3] and b.kind == "slab") then wake(i) end end
		for _, j in joints do if j.alive and j.how == "weld" and method == "socket" and (moving[j.a] or false) ~= (moving[j.b] or false) then connect(j, "socket") end end
	end
	function act.smash(e)
		local i = e[3]
		if smashed[i] then return end
		local b, cf = B[i], frame(i)
		local v, w = root[i].AssemblyLinearVelocity, root[i].AssemblyAngularVelocity
		smashed[i] = now moving[i] = true
		for _, j in jointsOf[i] do drop(j) end
		if b.kind == "column" or b.kind == "core" then for _, n in b.nodes do
			tieNode(b.storey * 24 + n, i)
			if b.storey > 0 then tieNode((b.storey - 1) * 24 + n, i) end
		end end
		if job.own and b.kind ~= "partition" then -- no web version tells what bends: every corner from here up, at most one bay away
			for _, j in joints do if j.alive and j.how == "weld" and j.node >= b.storey * 24 then
				for _, n in b.nodes do local o = j.node % 24 if math.abs(o // 4 - n // 4) + math.abs(o % 4 - n % 4) <= 1 then connect(j, "socket") break end end
			end end
		end
		for _, p in all[i] do p:Destroy() end
		make(i, b.lump, cf, false)
		root[i].AssemblyLinearVelocity = v root[i].AssemblyAngularVelocity = w
	end
	function act.burst(e)
		local s, speed = e[3], P.burst * (e[4] - P.together) / (1 - P.together) * K
		local function out(i) return B[i].kind ~= "core" and B[i].storey > s and math.abs(B[i].pos[1]) > 11 end
		for _, j in joints do if j.alive and j.node >= 0 and out(j.a) ~= out(j.b) then drop(j) cutOff[j.a * 10000 + j.node] = true cutOff[j.b * 10000 + j.node] = true end end
		for i, b in B do if moving[i] and not smashed[i] and b.storey > s then
			local f = speed * (0.4 + b.storey / 6)
			root[i].AssemblyLinearVelocity += V((out(i) and 1 or 0.2) * (b.pos[1] < 0 and -f or f), 0, b.pos[3] / 6.3 * f * 0.4)
		end end
	end
	local function like(a, b) return a == b or strips and B[a].kind == "slab" and B[b].kind == "slab" and group(a) == group(b) end
	local function find(e)
		if strips then for _, j in joints do if j.alive and j.how == "weld" and j.node == e[5] and (like(j.a, e[3]) and like(j.b, e[4]) or like(j.a, e[4]) and like(j.b, e[3])) then return j end end return nil end
		for _, j in jointsOf[e[3]] do if j.alive and (j.b == e[4] or j.a == e[4]) and j.node == e[5] then return j end end
		return nil
	end
	function act.hinge(e) -- the web version says: this corner starts to bend. Only the welded buildings need to be told
		if job.own or method ~= "weld" and method ~= "weldsocket" then return end
		local j = find(e)
		if not j then missed += 1 return end
		if method == "weldsocket" then connect(j, "socket") else drop(j) end
	end
	function act.tear(e) if method == "weld" then local j = find(e) if j then drop(j) end end end

	local torn = 0
	local function tear()
		for _, j in joints do
			if not j.alive or j.how ~= "socket" or not (moving[j.a] or moving[j.b]) then continue end
			local a, b = frame(j.a), frame(j.b)
			local turn = (a.XVector:Dot(b.XVector) + a.YVector:Dot(b.YVector) + a.ZVector:Dot(b.ZVector) - 1) / 2
			if turn < j.cos or ((a * (j.la * K)) - (b * (j.lb * K))).Magnitude > P.tearGap * K then
				drop(j) torn += 1
				if j.node >= 0 then cutOff[j.a * 10000 + j.node] = true cutOff[j.b * 10000 + j.node] = true end
			end
		end
	end

	-- the web version's rule "land" (run.js), but fed by the Roblox speeds: a floor that is stopped hard breaks what carries it
	local vel, was, harm, crushed = {}, {}, {}, 0
	for i in B do vel[i] = 0 was[i] = 0 harm[i] = 0 end
	local function land(open)
		local stop = {}
		for i, b in B do if moving[i] then
			local v = root[i].AssemblyLinearVelocity.Y / K
			stop[i] = math.max(0, v - vel[i] - 0.4)
			vel[i] = v was[i] = math.min(v, was[i] + 0.5)
		end end
		local again
		for i, b in B do
			if smashed[i] or absent[i] or b.kind == "slab" or b.kind == "partition" then continue end
			local s, n = 0, 0
			for _, l in b.nodes do for _, k in nodeBodies[b.storey * 24 + l] do if stop[k] and B[k].kind == "slab" then s += stop[k] n += 1 end end end
			if n == 0 then continue end
			harm[i] += s / n * math.max(0.12, b.rest) / 0.95 / b.tough
			if harm[i] >= 1 and open then
				act.smash({ now, "smash", i }) crushed += 1
				again = again or {}
				for _, l in b.nodes do for f = b.storey, storeys - 1 do for _, k in nodeBodies[f * 24 + l] do if moving[k] and not smashed[k] then again[k] = true end end end end
			end
		end
		if again then for k in again do -- the breaking column takes away only a part of the speed
			local v = vel[k] + (was[k] - vel[k]) * 0.6
			local a = root[k].AssemblyLinearVelocity
			if v < vel[k] then root[k].AssemblyLinearVelocity = V(a.X, v * K, a.Z) end
		end end
	end

	-- run ----------------------------------------------------------------------------
	local frames, phys, script, frameDt, speeds, series, tenth = {}, {}, {}, {}, {}, {}, 0
	local function shot(t)
		local s = table.create(#B)
		for i, b in B do
			if absent[i] then s[i] = cm(b.pos[1]) .. cm(-50) .. cm(b.pos[3]) .. unit(0) .. unit(0) .. unit(0) .. unit(1) continue end
			local cf = root[i].Parent and frame(i) or CFrame.new(0, -400, 0)
			local p, axis, angle = cf.Position / K, cf:ToAxisAngle()
			local q = axis * math.sin(angle / 2)
			s[i] = cm(p.X) .. cm(p.Y) .. cm(p.Z) .. unit(q.X) .. unit(q.Y) .. unit(q.Z) .. unit(math.cos(angle / 2))
		end
		table.insert(frames, { t = math.round(t * 1000) / 1000, p = table.concat(s) })
	end
	task.wait(0.5)
	local t, next, rest, before, wall = 0, 1, nil, clock(), clock()
	local releaseMs, contacts, maxMoving = nil, 0, 0
	local sim = 0
	local c1 = RS.PreSimulation:Connect(function() before = clock() end)
	local c2 = RS.PostSimulation:Connect(function(dt) sim = clock() - before t += dt end)
	local lastEvent = plan.events[#plan.events] and plan.events[#plan.events][1] or 0
	if job.dropAll then lastEvent = 0.5 end
	shot(0)
	local limit = job.limit or 22
	while t < limit and clock() - wall < (job.wall or 100) do
		local dt = RS.Heartbeat:Wait()
		table.insert(phys, sim * 1000) tenth = math.max(tenth, sim * 1000) table.insert(frameDt, dt * 1000)
		local s0 = clock()
		if job.dropAll then
			if t > 0.5 and next == 1 then local e0 = clock() next = 2 for i in B do wake(i) end releaseMs = (clock() - e0) * 1000 end
		else
			now = t
			local open = not job.batch or t // job.batch ~= (t - dt) // job.batch -- all changes of a short time in one frame
			while open and plan.events[next] and plan.events[next][1] <= t do
				local e = plan.events[next]
				local e0 = clock()
				if not (job.live and e[4] == "crushed") then act[e[2]](e) end
				if e[2] == "release" then releaseMs = (clock() - e0) * 1000 end
				next += 1
			end
			if job.live then land(open) end
		end
		if job.perFrame then for _ = 1, job.perFrame do local i = table.remove(queue, 1) if i and not smashed[i] then free(i) end end end
		tear()
		local fast, slow = 0, true
		for i in B do if moving[i] then
			local v = root[i].AssemblyLinearVelocity.Magnitude / K
			if v > fast then fast = v end
		end end
		slow = fast < 0.25
		table.insert(script, (clock() - s0) * 1000)
		if t >= #speeds * 0.1 then
			if job.frames and (not job.house or #speeds % 5 == 0) then shot(t) end -- a tall house: 2 a second is enough
			table.insert(speeds, math.round(fast * 10) / 10)
			table.insert(series, math.round(tenth * 10) / 10) tenth = 0
			contacts = math.max(contacts, Stats.ContactsCount) maxMoving = math.max(maxMoving, Stats.MovingPrimitivesCount)
		end
		if slow and t > lastEvent + 0.5 then rest = rest or t if t - rest > 1 then break end else rest = nil end
	end
	c1:Disconnect() c2:Disconnect()
	if not job.frames then frames = {} end
	shot(t)
	local function sum(l)
		if #l == 0 then return {} end
		local o, s = table.clone(l), 0
		table.sort(o) for _, v in o do s += v end
		return { mean = s / #o, p95 = o[math.ceil(#o * 0.95)], max = o[#o] }
	end
	-- the busiest second
	local busy = 0 for k = 30, #phys do local s = 0 for q = k - 29, k do s += phys[q] end busy = math.max(busy, s / 30) end
	local broken = {} for i, w in smashed do table.insert(broken, { i, math.round(w * 100) / 100 }) end
	local count = 0 for _, l in all do count += #l end
	local result = { job = job, parts = count, joints = #joints, torn = torn, missed = missed, buildMs = buildMs, releaseMs = releaseMs, seconds = t, wall = clock() - wall, rest = rest, frameCount = #phys,
		phys = sum(phys), physBusy = busy, script = sum(script), frame = sum(frameDt), contacts = contacts, moving = maxMoving, speeds = speeds, series = series, smashed = broken, crushed = crushed, frames = frames }
	model:Destroy()
	task.wait(0.3)
	return result
end

local function forces() -- can a script read the force in a joint?
	local out = {}
	for _, class in { "BallSocketConstraint", "RigidConstraint", "HingeConstraint", "WeldConstraint" } do
		local a, b = Instance.new("Part"), Instance.new("Part")
		a.Anchored = true a.Size = V(4, 4, 4) a.Position = V(0, 60, 0) b.Size = V(4, 4, 4) b.Position = V(0, 54, 0)
		b.CustomPhysicalProperties = PhysicalProperties.new(2, 0.5, 0)
		a.Parent = ground b.Parent = ground
		local c = Instance.new(class)
		if class == "WeldConstraint" then c.Part0 = a c.Part1 = b else
			local p, q = Instance.new("Attachment"), Instance.new("Attachment")
			p.Position = V(0, -3, 0) q.Position = V(0, 3, 0) p.Parent = a q.Parent = b c.Attachment0 = p c.Attachment1 = q
		end
		c.Parent = a
		task.wait(1)
		local row = { weight = b:GetMass() * workspace.Gravity, hangs = b.Position.Y }
		for _, f in { "GetDebugAppliedForce", "GetDebugAppliedTorque" } do for k, body in { 0, 1 } do
			local ok, v = pcall(function() return c[f](c, body) end)
			row[f .. k] = tostring(v)
		end end
		out[class] = row
		a:Destroy() b:Destroy()
	end
	return out
end

task.wait(4)
local ok, err = pcall(function()
	settings().Physics.PhysicsEnvironmentalThrottle = Enum.EnviromentalPhysicsThrottle.Disabled
	workspace.Gravity = 9.81 * K
	site()
	RS:Run()
	task.wait(1)
	for n, job in JOBS do
		print("DROPIT start", n, job.name or job.plan)
		if job.kind == "forces" then send({ job = job, forces = forces() }) else send(play(job)) end
	end
end)
if not ok then print("DROPIT ERROR", err) end
pcall(function() RS:Stop() end)
if ground then ground:Destroy() end
print("DROPIT END")

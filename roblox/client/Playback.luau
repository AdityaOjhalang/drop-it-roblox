-- Plays a recording: ten pictures per second, smooth in between. It never gets ahead of what has arrived.
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Recording = require(Shared.Recording)

local V = Vector3.new
local SAFE = 0.3 -- seconds of recording that must be there before it goes on at full speed
local Playback = {}

function Playback.new(house, effects, building)
	local K = house.K
	local pieces = house.pieces
	local B = #pieces
	local rest = {}
	for _, b in building.bodies do -- the same numbers as on the server, or the differences would not fit
		for _, v in { b.pos[1], b.pos[2], b.pos[3], 0, 0, 0, 1 } do
			table.insert(rest, v)
		end
	end
	local self = { house = house, clock = 0, waited = 0, done = true, playing = false, moved = 0 }
	local reader, pictures, events, complete
	local at, nextEvent, busy, lastDust -- busy: the pieces that move between picture 'at' and the next one

	function self.load() -- a new recording begins
		reader, pictures, events, complete = Recording.reader(rest), {}, {}, false
		self.playing, self.done = false, false
		self.length = 0
	end
	function self.add(b)
		local newPictures, newEvents = reader.read(b)
		for _, p in newPictures do
			local turn, pos = table.create(B), table.create(B)
			for i = 1, B do
				local o = i * 7 - 7
				local x, y, z, w = p.poses[o + 4], p.poses[o + 5], p.poses[o + 6], p.poses[o + 7]
				local n = math.sqrt(x * x + y * y + z * z + w * w)
				pos[i] = V(p.poses[o + 1], p.poses[o + 2], p.poses[o + 3])
				turn[i] = CFrame.new(0, 0, 0, x / n, y / n, z / n, w / n)
			end
			table.insert(pictures, { t = p.t, pos = pos, turn = turn })
			self.length = p.t
		end
		for _, e in newEvents do
			table.insert(events, e)
		end
	end
	function self.finish()
		complete = true
	end
	function self.start()
		house.reset()
		house.solid(false)
		self.clock, self.waited, self.done, self.playing, self.moved = 0, 0, false, true, 0
		self.fired = 0 -- charges shown
		at, nextEvent, busy, lastDust = 0, 1, {}, 0
	end

	-- the speed of a piece at a picture, so that the way through the pictures has no corners. At a hit the way turns:
	-- there the speed is 0 in that direction, so nothing swings through the ground.
	local function slope(before, here, after)
		local a, b = here - before, after - here
		local function one(p, q)
			return if p * q <= 0 then 0 else 2 * p * q / (p + q)
		end
		return V(one(a.X, b.X), one(a.Y, b.Y), one(a.Z, b.Z))
	end
	local function enter(k) -- from picture k to k + 1
		at = k
		local p0, p1, p2, p3 = pictures[math.max(1, k - 1)], pictures[k], pictures[k + 1], pictures[k + 2] or pictures[k + 1]
		local parts, frames = {}, {}
		for _, m in busy do -- end exactly on the picture
			local cf = p1.turn[m.i] + p1.pos[m.i] * K
			for _, e in pieces[m.i].list do
				table.insert(parts, e.part)
				table.insert(frames, cf * e.offset)
			end
		end
		if #parts > 0 then
			workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
		end
		busy = {}
		for i = 1, B do
			local a, b = p1.pos[i], p2.pos[i]
			if a ~= b or p1.turn[i] ~= p2.turn[i] then
				local q0, q3 = p0.pos[i], p3.pos[i]
				table.insert(busy, { i = i, a = a, b = b, ma = if k == 1 then b - a else slope(q0, a, b), mb = if p3 == p2 then b - a else slope(a, b, q3), ta = p1.turn[i], tb = p2.turn[i] })
				local piece = pieces[i]
				if #piece.glass > 0 and not piece.open and (b - piece.rest.Position).Magnitude > 0.35 then
					piece.open = true
					house.shatter(piece)
				end
			end
		end
		self.moved = math.max(self.moved, #busy)
	end
	local function bare(piece)
		if piece.open and not piece.bare then
			piece.bare = true
			house.strip(piece)
		end
	end
	local function happen(e, now)
		local piece = pieces[e.body]
		local p = pictures[math.min(at + 1, #pictures)]
		local where = p.pos[e.body] * K
		if e.kind == "smash" then
			house.crush(piece)
			if effects.smash then
				effects.smash(where, e.body)
			end
			-- if it moves, the next lines of step() put it in the right place. If it lies still, this does
			local here = pictures[at]
			local cf = here.turn[e.body] + here.pos[e.body] * K
			for _, x in piece.list do
				x.part.CFrame = cf * x.offset
			end
		elseif e.kind == "blast" then
			self.fired += 1
			effects.blast(where, e.body)
			effects.sound(where, 1.6, 0.9 + e.body % 5 * 0.05)
		elseif e.kind == "hit" and effects.hit then
			effects.hit(where, e.body)
		elseif e.kind == "hit" and now - lastDust > 0.08 then
			lastDust = now
			if where.Y < 10 * K then
				effects.cloud(V(where.X, math.max(4, where.Y - 2), where.Z))
			else
				effects.dust(V(where.X, where.Y - 2, where.Z), 24, 5)
			end
			effects.sound(where, 0.7, 0.45)
		end
		if e.kind == "hit" then
			bare(piece)
		end
	end

	-- straight to t, for somebody who came late: the rubble and the broken pieces, but none of the flashes and booms
	function self.seek(t)
		if not self.playing or #pictures < 2 then
			return
		end
		t = math.min(t, pictures[#pictures].t)
		local k = 1
		while k < #pictures - 1 and pictures[k + 1].t <= t do
			k += 1
		end
		while events[nextEvent] and events[nextEvent].t <= t - 0.15 do
			local e = events[nextEvent]
			if e.kind == "smash" then
				house.crush(pieces[e.body])
			end
			nextEvent += 1
		end
		local landed = {}
		for n = 1, nextEvent - 1 do
			landed[events[n].body] = events[n].kind == "hit" or landed[events[n].body]
		end
		local p = pictures[k]
		local parts, frames = {}, {}
		for i = 1, B do
			local piece = pieces[i]
			if #piece.glass > 0 and not piece.open and (p.pos[i] - piece.rest.Position).Magnitude > 0.35 then
				piece.open = true
				house.shatter(piece)
			end
			if landed[i] then
				bare(piece)
			end
			local cf = p.turn[i] + p.pos[i] * K
			for _, x in piece.list do
				table.insert(parts, x.part)
				table.insert(frames, cf * x.offset)
			end
		end
		workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
		self.clock, at, busy = t, 0, {}
		enter(k) -- which pieces move on from here
	end

	-- one frame. dt: seconds since the last one. late: how far this device is behind the common clock
	function self.step(dt, late)
		if not self.playing or #pictures < 2 then
			return
		end
		local there = pictures[#pictures].t
		local wish = dt * (if late > 0.05 then 1 + math.min(0.25, late) else 1) -- catch up gently
		if not complete then -- slower and slower instead of running out of pictures
			local allowed = dt * math.clamp((there - self.clock) / SAFE, 0, 2)
			if allowed < wish then
				self.waited += math.max(0, dt - allowed)
				wish = allowed
			end
		end
		self.clock = math.min(self.clock + wish, there)
		local t = self.clock
		local k = math.max(at, 1)
		while k < #pictures - 1 and pictures[k + 1].t <= t do
			k += 1
			if k - at > 1 then -- a slow device skips pictures, but no piece may stay behind
				enter(k - 1)
			end
		end
		if k ~= at then
			enter(k)
		end
		while events[nextEvent] and events[nextEvent].t <= t do
			happen(events[nextEvent], t)
			nextEvent += 1
		end
		local p1, p2 = pictures[at], pictures[at + 1]
		local u = math.clamp((t - p1.t) / math.max(1e-3, p2.t - p1.t), 0, 1)
		local uu, uuu = u * u, u * u * u
		local h01, h10, h11 = 3 * uu - 2 * uuu, uuu - 2 * uu + u, uuu - uu
		local parts, frames, n = {}, {}, 0
		for _, m in busy do
			local pos = m.a + (m.b - m.a) * h01 + m.ma * h10 + m.mb * h11
			local cf = m.ta:Lerp(m.tb, u) + pos * K
			for _, e in pieces[m.i].list do
				n += 1
				parts[n], frames[n] = e.part, cf * e.offset
			end
		end
		if n > 0 then
			workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
		end
		if complete and t >= there then
			self.playing, self.done = false, true
			for _, piece in pieces do
				bare(piece)
			end
		end
	end
	function self.reset()
		self.playing = false
		house.reset()
		house.solid(true)
	end
	function self.ready()
		return pictures ~= nil and #pictures >= 2
	end
	Playback.current = self -- for the tests
	return self
end

return Playback

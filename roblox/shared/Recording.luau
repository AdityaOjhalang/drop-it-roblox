--!strict
-- A recorded fall in small buffers. Plain numbers, no Roblox types, so it can be tested with luau.exe.
-- A pose list is flat: x y z (metres) and a rotation x y z w per piece. Only the difference to "it goes on like before"
-- is written, so pieces at rest cost almost nothing. The buffers must be read in the order they were written.

export type Event = { t: number, kind: string, body: number }
export type Picture = { t: number, poses: { number } }
export type Writer = {
	picture: (t: number, poses: { number }) -> (),
	event: (t: number, kind: string, body: number) -> (),
	flush: () -> buffer?,
}
export type Reader = { read: (b: buffer) -> ({ Picture }, { Event }) }

local CM, TURN = 100, 2000 -- steps per metre, steps per 1 of a quaternion
local KINDS = { "blast", "smash", "hit" }

local function quantize(poses: { number }, k: number): number
	local v = poses[k] * (if (k - 1) % 7 < 3 then CM else TURN)
	-- a number that is not finite would never end below, so: 10 km at most, and "not a number" is 0
	return if v ~= v then 0 else math.round(math.clamp(v, -1e6, 1e6))
end

local function start(rest: { number }): ({ number }, { number })
	local now: { number } = table.create(#rest, 0)
	for k = 1, #rest do
		now[k] = quantize(rest, k)
	end
	return now, table.clone(now)
end

local function writer(rest: { number }): Writer
	local now, before = start(rest)
	local pieces = #rest // 7
	local pictures: { Picture } = {}
	local events: { Event } = {}

	local function flush(): buffer?
		if #pictures == 0 and #events == 0 then
			return nil
		end
		local b = buffer.create(3 + #events * 5 + #pictures * (2 + pieces // 8 + 1 + pieces * 7 * 4))
		local at = 0
		local function u8(v: number)
			buffer.writeu8(b, at, v)
			at += 1
		end
		local function u16(v: number)
			buffer.writeu16(b, at, v)
			at += 2
		end
		u8(#pictures)
		u16(#events)
		for _, e in events do
			u16(math.round(e.t * 1000))
			u8(table.find(KINDS, e.kind) :: number)
			u16(e.body)
		end
		for _, p in pictures do
			u16(math.round(p.t * 1000))
			local mask = at
			at += pieces // 8 + 1
			for i = 0, pieces - 1 do
				local o = i * 7
				-- q and -q are the same rotation: take the one that is closer to the last picture
				local dot = 0
				for c = 4, 7 do
					dot += p.poses[o + c] * now[o + c]
				end
				local sign = if dot < 0 then -1 else 1
				local rest7: { number } = table.create(7, 0)
				local same = true
				for c = 1, 7 do
					local v = quantize(p.poses, o + c) * (if c > 3 then sign else 1)
					local guess = 2 * now[o + c] - before[o + c]
					before[o + c] = now[o + c]
					now[o + c] = v
					rest7[c] = v - guess
					same = same and v == guess
				end
				if not same then
					buffer.writeu8(b, mask + i // 8, bit32.bor(buffer.readu8(b, mask + i // 8), bit32.lshift(1, i % 8)))
					for c = 1, 7 do
						local v = rest7[c]
						local z = if v < 0 then -2 * v - 1 else 2 * v
						while z >= 128 do
							u8(z % 128 + 128)
							z //= 128
						end
						u8(z)
					end
				end
			end
		end
		table.clear(pictures)
		table.clear(events)
		local out = buffer.create(at)
		buffer.copy(out, 0, b, 0, at)
		return out
	end

	return {
		picture = function(t: number, poses: { number })
			table.insert(pictures, { t = t, poses = poses })
		end,
		event = function(t: number, kind: string, body: number)
			table.insert(events, { t = t, kind = kind, body = body })
		end,
		flush = flush,
	}
end

local function reader(rest: { number }): Reader
	local now, before = start(rest)
	local pieces = #rest // 7
	return {
		read = function(b: buffer): ({ Picture }, { Event })
			local at = 0
			local function u8(): number
				at += 1
				return buffer.readu8(b, at - 1)
			end
			local function u16(): number
				at += 2
				return buffer.readu16(b, at - 2)
			end
			local pictures: { Picture } = {}
			local events: { Event } = {}
			local n, m = u8(), u16()
			for _ = 1, m do
				local t, kind, body = u16() / 1000, KINDS[u8()], u16()
				table.insert(events, { t = t, kind = kind, body = body })
			end
			for _ = 1, n do
				local t = u16() / 1000
				local mask = at
				at += pieces // 8 + 1
				local poses: { number } = table.create(#rest, 0)
				for i = 0, pieces - 1 do
					local o = i * 7
					local differs = bit32.btest(buffer.readu8(b, mask + i // 8), bit32.lshift(1, i % 8))
					for c = 1, 7 do
						local v = 2 * now[o + c] - before[o + c]
						if differs then
							local z, scale = 0, 1
							repeat
								local part = u8()
								z += part % 128 * scale
								scale *= 128
							until part < 128
							v += if z % 2 == 1 then -(z + 1) // 2 else z // 2
						end
						before[o + c] = now[o + c]
						now[o + c] = v
						poses[o + c] = v / (if c <= 3 then CM else TURN)
					end
				end
				table.insert(pictures, { t = t, poses = poses })
			end
			return pictures, events
		end,
	}
end

return { writer = writer, reader = reader }

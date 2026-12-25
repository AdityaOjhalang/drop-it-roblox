--!strict
-- A made-up fall goes through the recording and comes back: same pictures, same events, pieces at rest are free.
local Recording = require("../shared/Recording")

local B = 228
local rest: { number } = {}
for i = 1, B do
	for _, v in { i % 20 - 10, i // 20 * 3.2, i % 7, 0, 0, 0, 1 } do
		table.insert(rest, v)
	end
end
local w, r = Recording.writer(rest), Recording.reader(rest)
local worst, turn, bytes, late, count = 0, 0, 0, 0, 0
local seen = 0
for chunk = 0, 19 do
	local sent: { Recording.Picture } = {}
	for k = 1, 5 do
		local t = (chunk * 5 + k) / 10
		local poses = table.clone(rest)
		for i = 0, B // 2 do -- the first half falls, turns (more than one full turn) and lies still from 6 s on
			local f = math.min(t, 6)
			local a = f * (i % 5) * 0.7
			poses[i * 7 + 1] += f * 0.3 * (i % 3 - 1)
			poses[i * 7 + 2] = math.max(-1.5, poses[i * 7 + 2] - 4.9 * f * f)
			poses[i * 7 + 4], poses[i * 7 + 7] = math.sin(a / 2), math.cos(a / 2)
		end
		w.picture(t, poses)
		table.insert(sent, { t = t, poses = poses })
	end
	w.event(chunk * 0.5 + 0.125, "smash", chunk + 200)
	local b = w.flush() :: buffer
	bytes += buffer.len(b)
	if chunk >= 13 then
		late += buffer.len(b)
	end
	local pictures, events = r.read(b)
	assert(#pictures == 5 and #events == 1, "number of pictures and events")
	assert(events[1].kind == "smash" and events[1].body == chunk + 200 and math.abs(events[1].t - chunk * 0.5 - 0.125) < 1e-9, "event")
	seen += 1
	for k, p in pictures do
		assert(math.abs(p.t - sent[k].t) < 1e-9, "time")
		for i = 0, B - 1 do
			local d, dot = 0, 0
			for c = 1, 3 do
				d = math.max(d, math.abs(p.poses[i * 7 + c] - sent[k].poses[i * 7 + c]))
			end
			for c = 4, 7 do
				dot += p.poses[i * 7 + c] * sent[k].poses[i * 7 + c]
			end
			worst, turn, count = math.max(worst, d), math.max(turn, 1 - math.abs(dot)), count + 1
		end
	end
end
assert(w.flush() == nil, "nothing left")
do -- more than 255 pieces, and numbers that are not finite
	local many = table.create(300 * 7, 0)
	local w2, r2 = Recording.writer(many), Recording.reader(many)
	local poses = table.clone(many)
	poses[1], poses[2], poses[3] = math.huge, -math.huge, 0 / 0
	w2.picture(0.1, poses)
	w2.event(0.1, "blast", 300)
	local pictures, events = r2.read(w2.flush() :: buffer)
	assert(events[1].body == 300, "body over 255")
	assert(pictures[1].poses[1] == 10000 and pictures[1].poses[2] == -10000 and pictures[1].poses[3] == 0, "not finite")
end
assert(worst <= 0.0051, `position off by {worst} m`)
assert(turn < 1e-3, `rotation off by {turn}`)
assert(late <= 7 * (3 + 5 + 5 * 31), `pieces at rest cost {late} bytes`)
print(string.format("recording ok: %d poses, off by at most %.1f mm, %d bytes for 10 s", count, worst * 1000, bytes))

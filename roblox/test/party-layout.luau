-- The rectangles of party/client/HudLayout on two phones held sideways and on a PC: inside the picture, things seen
-- together do not overlap, buttons at least 60 px, nothing where the thumb walks (lower left) or Roblox's jump button is.
local Layout = require("../party/client/HudLayout")

local BUTTON = 60
local WALK, JUMP = { w = 200, h = 140 }, { w = 120, h = 130 }
local WORDS = 150 -- words take no touch: they only have to stay off the stick itself
local DEVICES = {
	{ name = "phone 667 x 375", w = 667, h = 375, left = 0, right = 0, top = 58, bottom = 0 },
	{ name = "phone 844 x 390", w = 844, h = 390, left = 47, right = 47, top = 58, bottom = 21 },
	{ name = "PC 1920 x 1080", w = 1920, h = 1080, left = 0, right = 0, top = 58, bottom = 0 },
}
local BUTTONS = { throw = true, push = true, calm = true }
-- what Hud.phase shows together
local SEEN = {
	place = { "title", "list", "timer", "banner", "calm", "throw", "bombs" },
	push = { "title", "list", "timer", "banner", "calm", "throw", "push" },
	run = { "number", "run" },
	result = { "percent", "stars", "best", "sentence" },
}
local bad = 0
local function check(ok, what)
	if not ok then
		bad += 1
		print("BAD " .. what)
	end
end
local function cross(a, b)
	return a.x < b.x + b.w and b.x < a.x + a.w and a.y < b.y + b.h and b.y < a.y + a.h
end
for _, d in DEVICES do
	local w, h = d.w - d.left - d.right, d.h - d.top - d.bottom
	local s = Layout.scale(h)
	local rects = Layout.rects(w / s, h / s)
	local corners = { walking = { x = 0, y = d.h - WALK.h, w = WALK.w, h = WALK.h }, jumping = { x = d.w - JUMP.w, y = d.h - JUMP.h, w = JUMP.w, h = JUMP.h } }
	for phase, names in SEEN do
		for k, name in names do
			local a = rects[name]
			check(a.x >= 0 and a.y >= 0 and a.x + a.w <= w / s and a.y + a.h <= h / s, `{d.name}: {name} is outside the screen`)
			if BUTTONS[name] then
				check(a.w * s >= BUTTON and a.h * s >= BUTTON, `{d.name}: {name} is {a.w * s} x {a.h * s}`)
			end
			local whole = { x = a.x * s + d.left, y = a.y * s + d.top, w = a.w * s, h = a.h * s }
			for corner, c in corners do
				check(not cross(whole, if corner == "walking" and not BUTTONS[name] then { x = 0, y = c.y, w = WORDS, h = c.h } else c), `{d.name}: {name} is where the thumb is {corner}`)
			end
			for j = k + 1, #names do
				check(not cross(a, rects[names[j]]), `{d.name}, {phase}: {name} and {names[j]} overlap`)
			end
		end
	end
end
assert(bad == 0, `party layout: {bad} problems`)
print("party layout ok: " .. #DEVICES .. " screens")

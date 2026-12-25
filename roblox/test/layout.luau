-- The rectangles of Screen.luau (client/Layout) on two phones held sideways and on a PC: inside the picture, nothing on
-- top of something else, buttons at least 44 px, nothing where the thumbs walk (lower left) and jump (lower right).
local Layout = require("../client/Layout")

local BUTTON = 44
local WALK, JUMP = { w = 200, h = 140 }, { w = 120, h = 130 } -- the corners of the whole screen
local DEVICES = { -- whole screen, what Roblox keeps free at the edges (top bar, notch, home line)
	{ name = "phone 667 x 375", w = 667, h = 375, left = 0, right = 0, top = 58, bottom = 0 },
	{ name = "phone 844 x 390", w = 844, h = 390, left = 47, right = 47, top = 58, bottom = 21 },
	{ name = "PC 1920 x 1080", w = 1920, h = 1080, left = 0, right = 0, top = 58, bottom = 0 },
}
local bad = 0
local function check(ok, what)
	if not ok then
		bad += 1
		print("BAD " .. what)
	end
end
local function inside(a, w, h)
	return a.x >= 0 and a.y >= 0 and a.x + a.w <= w and a.y + a.h <= h
end
local function cross(a, b)
	return a.x < b.x + b.w and b.x < a.x + a.w and a.y < b.y + b.h and b.y < a.y + a.h
end
for _, d in DEVICES do
	local w, h = d.w - d.left - d.right, d.h - d.top - d.bottom
	local r = Layout.rects(w, h)
	local corners = { walking = { x = 0, y = d.h - WALK.h, w = WALK.w, h = WALK.h }, jumping = { x = d.w - JUMP.w, y = d.h - JUMP.h, w = JUMP.w, h = JUMP.h } }
	local function screen(a, parent) -- place on the whole screen
		return { x = a.x + (if parent then parent.x else 0) + d.left, y = a.y + (if parent then parent.y else 0) + d.top, w = a.w, h = a.h }
	end
	-- each group: things that are seen together
	local function group(where, things, parent, pw, ph, free)
		for k, a in things do
			check(inside(a.r, pw, ph), `{d.name}: {a.name} is outside {where}`)
			if a.button then
				check(a.r.w >= BUTTON and a.r.h >= BUTTON, `{d.name}: {a.name} is {a.r.w} x {a.r.h}`)
			end
			if free then
				for corner, c in corners do
					check(not cross(screen(a.r, parent), c), `{d.name}: {a.name} is where the thumb is {corner}`)
				end
			end
			for j = k + 1, #things do
				check(not cross(a.r, things[j].r), `{d.name}: {a.name} and {things[j].name} overlap`)
			end
		end
	end
	local function named(name, rect, button)
		return { name = name, r = rect, button = button }
	end
	group("the screen", { named("strip", r.strip), named("Numbers", r.numbers, true), named("View", r.view, true) }, nil, w, h, true)
	group("the strip", {
		named("house 1", r.houses[1], true),
		named("house 2", r.houses[2], true),
		named("job 1", r.jobs[1], true),
		named("job 2", r.jobs[2], true),
		named("title", r.title),
		named("plan 1", r.plans[1], true),
		named("plan 2", r.plans[2], true),
		named("plan 3", r.plans[3], true),
		named("about", r.about),
		named("Fire", r.fire, true),
		named("Again", r.again, true),
	}, r.strip, r.strip.w, r.strip.h, true)
	group("the screen", { named("countdown", r.count), named("View", r.view, true) }, nil, w, h, true)
	group("the screen", { named("sheet", r.sheet) }, nil, w, h, false)
	group("the sheet", { named("heading", r.heading), named("Close", r.close, true), named("list", r.list) }, r.sheet, r.sheet.w, r.sheet.h, false)
	group("the sheet", { named("heading", r.heading), named("Close", r.close, true) }, r.sheet, r.sheet.w, r.sheet.h, true)
	group("the list", { named("Mark all text", r.mark, true) }, nil, r.list.w, r.list.h, false)
	if r.narrow then
		check(6 * Layout.row <= r.list.h, `{d.name}: the 11 numbers do not fit on one screen ({6 * Layout.row} of {r.list.h})`)
	else
		check(not cross(r.sheet, r.strip), `{d.name}: sheet and strip overlap`)
	end
end
assert(bad == 0, `layout: {bad} problems`)
print("layout ok: " .. #DEVICES .. " screens")

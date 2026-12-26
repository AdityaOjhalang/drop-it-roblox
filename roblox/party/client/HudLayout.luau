-- Where everything of the party screen is. Plain numbers, so test/party-layout.luau can check them with luau.exe.
-- A rectangle is { x, y, w, h } in the free part of the screen, counted on a phone: bigger screens scale it all up.
-- Lower left is for walking, lower right for Roblox's jump button: nothing of ours is there.
local HudLayout = {}

HudLayout.BASE = 375 -- free height at which the scale is 1
HudLayout.MOST = 2.4
HudLayout.ROWS, HudLayout.ROW = 6, 19

function HudLayout.scale(h, base, most)
	return math.max(1, math.min(most or HudLayout.MOST, h / (base or HudLayout.BASE)))
end

-- w, h: the free part of the screen, already divided by the scale
function HudLayout.rects(w, h)
	local function middle(y, wide, high)
		return { x = (w - wide) // 2, y = y, w = wide, h = high }
	end
	local bottom = h - 8
	return {
		title = { x = 8, y = 6, w = 168, h = 24 },
		list = { x = w - 8 - 138, y = 6, w = 138, h = HudLayout.ROWS * HudLayout.ROW + 8 },
		timer = middle(4, 96, 42),
		banner = middle(50, 360, 40),
		calm = { x = 8, y = 34, w = 64, h = 64 }, -- the switch "less shake"
		-- the right thumb: left of the jump button
		throw = { x = w - 120 - 8 - 112, y = bottom - 112, w = 112, h = 112 },
		bombs = middle(bottom - 72, 180, 72),
		push = middle(bottom - 92, 168, 92),
		-- the countdown: high up, the house stays free
		number = middle(2, 200, 96),
		run = middle(100, 260, 44),
		-- the result: one line at the top, two at the bottom, the pile stays free in the middle
		percent = { x = (w - 420) // 2, y = 4, w = 270, h = 52 },
		stars = { x = (w - 420) // 2 + 270, y = 4, w = 150, h = 52 },
		best = middle(h - 98, 360, 34),
		sentence = middle(h - 64, 360, 62), -- three lines: the longest sentence has about 100 letters
	}
end

return HudLayout

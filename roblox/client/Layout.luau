-- Where everything on the screen is: the numbers Screen.luau draws with. Plain numbers, so test/layout.luau can check
-- them with luau.exe. A rectangle is { x, y, w, h } inside the part of the screen that Roblox leaves free.
local Layout = {}

Layout.narrow = 1100 -- below this width the numbers sheet takes the whole screen
Layout.row = 32 -- one number on a narrow screen: two of them side by side

-- w, h: the free part of the screen
function Layout.rects(w, h)
	local narrow = w < Layout.narrow
	local sheet = if narrow then { x = 8, y = 8, w = w - 16, h = h - 16 } else { x = w - 12 - 520, y = 12, w = 520, h = math.min(640, h - 24) }
	return {
		narrow = narrow,
		-- house, job and plans: a strip at the top, so that walking (lower left) and jumping (lower right) stay free
		strip = { x = 8, y = 6, w = 540, h = 169 },
		-- inside the strip
		houses = { { x = 8, y = 6, w = 170, h = 44 }, { x = 182, y = 6, w = 170, h = 44 } },
		jobs = { { x = 362, y = 6, w = 83, h = 44 }, { x = 449, y = 6, w = 83, h = 44 } },
		title = { x = 8, y = 52, w = 524, h = 18 },
		plans = { { x = 8, y = 72, w = 170, h = 44 }, { x = 185, y = 72, w = 170, h = 44 }, { x = 362, y = 72, w = 170, h = 44 } },
		about = { x = 8, y = 120, w = 282, h = 44 },
		fire = { x = 298, y = 120, w = 130, h = 44 },
		again = { x = 436, y = 120, w = 96, h = 44 },
		count = { x = (w - 350) // 2, y = 14, w = 350, h = 104 },
		numbers = { x = w - 8 - 96, y = 8, w = 96, h = 44 }, -- opens the sheet again
		view = { x = w - 8 - 96, y = 58, w = 96, h = 44 }, -- the whole house, or walk around
		sheet = sheet,
		-- inside the sheet
		heading = { x = 14, y = 8, w = sheet.w - 112, h = 44 },
		close = { x = sheet.w - 84, y = 8, w = 76, h = 44 },
		list = { x = 14, y = 56, w = sheet.w - 24, h = sheet.h - 64 },
		mark = { x = 0, y = 0, w = 150, h = 44 }, -- its place in the list is given by the list
	}
end

return Layout

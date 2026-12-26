-- Every colour, size and number of the party version's look, sound and screen. Change the looks here, nowhere else.
-- Studs, seconds. The middle of the house is (0, y, 0), the street is on the side z+.
local rgb, M = Color3.fromRGB, Enum.Material

local Style = {
	-- set by Look when it starts. LightingStyle = "Realistic" cannot be set by a script: it stands in the project file
	lighting = {
		ClockTime = 9.6, GeographicLatitude = 36, Brightness = 3.2, ExposureCompensation = 0.05, ShadowSoftness = 0.08, GlobalShadows = true,
		EnvironmentDiffuseScale = 1, EnvironmentSpecularScale = 1,
		Ambient = rgb(118, 118, 128), OutdoorAmbient = rgb(128, 140, 166), ColorShift_Top = rgb(255, 232, 196),
	},
	bloom = { Intensity = 0.5, Size = 22, Threshold = 1.6 },
	sunRays = { Intensity = 0.06, Spread = 0.7 },
	grade = { Brightness = 0.01, Contrast = 0.14, Saturation = 0.18, TintColor = rgb(255, 250, 242) },
	clouds = { Cover = 0.52, Density = 0.55, Color = rgb(255, 255, 255) },

	-- the place: { material, colour }
	ground = {
		grass = { M.Grass, rgb(96, 164, 66) }, yard = { M.Pavement, rgb(196, 188, 170) }, path = { M.Concrete, rgb(206, 202, 194) },
		road = { M.Asphalt, rgb(62, 64, 70) }, kerb = { M.Concrete, rgb(232, 230, 222) }, paint = { M.SmoothPlastic, rgb(250, 248, 236) },
	},
	fence = { M.Metal, rgb(216, 72, 56), rail = rgb(244, 244, 238) },
	wood = { M.Wood, rgb(112, 80, 52) },
	leaf = { M.Grass, rgb(70, 150, 58), other = rgb(112, 176, 60) },
	steel = { M.Metal, rgb(62, 68, 78) },
	firm = { M.Metal, rgb(255, 190, 26), dark = rgb(44, 48, 56), glass = rgb(110, 170, 210) }, -- van, container, crane: the demolition firm
	lamp = { M.Neon, rgb(255, 240, 196) },
	walls = { rgb(244, 206, 128), rgb(140, 196, 222), rgb(232, 150, 122), rgb(176, 208, 138), rgb(238, 232, 214) }, -- neighbours and far houses
	roofs = { rgb(160, 70, 52), rgb(70, 80, 100), rgb(128, 58, 48) },
	window = { M.Glass, rgb(84, 138, 176) },
	hill = { M.Grass, rgb(104, 156, 92), far = rgb(130, 166, 150) },

	-- the house that comes down. glass: how clear the windows are, so the supports behind them can be seen
	house = { open = true, glass = 0.55 },
	support = {
		color = rgb(236, 170, 74), -- quiet: warm concrete
		low = rgb(188, 128, 40), high = rgb(240, 178, 72), period = 1.6, -- glows softly between these two while bombs are thrown
		aim = rgb(255, 244, 170), spotHeight = 90,
	},
	dropHeight = 90, dropTime = 0.7, clearTime = 0.8,

	bomb = {
		size = 2.4, flight = 0.45, arc = 9, splat = 3.4, blink = 0.5, -- blink: seconds, faster for bombs that bang sooner is not shown
		cap = rgb(40, 42, 48), light = rgb(255, 255, 255), digits = rgb(255, 255, 255), outline = rgb(20, 22, 28),
		label = { studs = 1.8, pixels = 18 }, -- the number above the bomb: grows as you come near, readable from far
	},
	plunger = {
		red = rgb(232, 46, 40), yellow = rgb(255, 204, 24), dark = rgb(40, 42, 48), arrow = rgb(255, 214, 30),
		top = 6.2, down = 3.4, -- height of the handle above the street, up and pushed
		glow = rgb(255, 120, 60),
	},
	line = { color = rgb(255, 206, 20), width = 1.4 },

	-- particle numbers and the like, by quality step (step 4 and 7 fill this)
	quality = { high = 1, middle = 0.65, low = 0.4 },
	carriedDust = 6,

	-- the screen. All sizes are for a phone of 375 points height; bigger screens scale it all
	hud = {
		font = Enum.Font.BuilderSansExtraBold, small = 18, big = 32, percent = 68, huge = 110, stroke = 3,
		white = rgb(255, 255, 255), ink = rgb(22, 24, 34), yellow = rgb(255, 210, 40), red = rgb(236, 52, 44), grey = rgb(150, 154, 166),
		green = rgb(80, 222, 110), dim = 0.45, baseHeight = 375, mostScale = 2.4,
	},
}

return Style

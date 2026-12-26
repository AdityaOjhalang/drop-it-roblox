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
	house = {
		open = true, glass = 0.55,
		coping = rgb(240, 236, 226), -- the edge of the roof
		frame = rgb(236, 236, 230), -- the bar in the front windows
		sign = rgb(28, 40, 66), signText = rgb(255, 222, 90), -- the name over the entrance
	},
	support = {
		color = rgb(236, 170, 74), -- quiet: warm concrete
		low = rgb(188, 128, 40), high = rgb(240, 178, 72), period = 1.6, -- glows softly between these two while bombs are thrown
		aim = rgb(255, 244, 170), spotHeight = 90,
	},
	clearTime = 0.8, -- the rubble is lifted away (the next house: joy.crane)

	bomb = {
		size = 2.8, flight = 0.45, arc = 9, splat = 3.6, blink = 0.5, -- blink: seconds
		halo = 1.45, haloAlpha = 0.72, -- the soft shine around the bomb, times its size
		glint = 0.85, -- the white spot that makes it look glossy, studs
		cap = rgb(40, 42, 48), light = rgb(255, 255, 255), digits = rgb(255, 255, 255), outline = rgb(20, 22, 28),
		label = { studs = 1.5, pixels = 13 }, -- the dot with the number: farther away smaller
		behind = 0.65, -- see-through of a dot whose bomb is behind a wall
	},
	plunger = {
		red = rgb(232, 46, 40), yellow = rgb(255, 204, 24), dark = rgb(40, 42, 48), arrow = rgb(255, 214, 30),
		top = 6.2, down = 3.4, -- height of the handle above the street, up and pushed
		glow = rgb(255, 120, 60),
	},
	line = { color = rgb(255, 206, 20), width = 1.4 },

	-- THE BANG AND THE FALL -------------------------------------------------------------------------------
	-- One table per layer of puffs. count: puffs at once. life: seconds {least, most}. speed: studs/s {least, most}.
	-- drag: speed halves every 1/drag s. size: studs {born, grown, at the end}. grow: part of the life at which it is grown.
	-- alpha: see-through {born, grown, at the end}, 1 = gone. color: {born, grown, at the end}. emission: 1 = shines like fire,
	-- 0 = plain smoke. light: how much the sun colours it. rise: studs/s² upwards. spin: degrees/s. z: pulled to the camera.
	blast = {
		-- each bomb, in this order of the eye
		flash = { -- the white blink, gone in a tenth of a second
			tex = "explosion01_implosion_main", -- soft white round glow
			count = 2, -- puffs
			life = { 0.08, 0.12 }, -- shorter = harder blink
			speed = { 0, 0 }, -- stands still
			drag = 0, -- none
			size = { 9, 20, 24 }, -- how big the blink gets
			grow = 0.4, -- grown early
			alpha = { 0, 0.1, 1 }, -- solid, then gone
			color = { rgb(255, 255, 255), rgb(255, 250, 220), rgb(255, 220, 150) }, -- white to warm
			emission = 1, -- additive
			light = 0, -- own colour
			rise = 0, -- none
			spin = 0, -- none
			z = 2, -- in front of the support
		},
		fire = { -- the fire ball
			tex = "explosion01_core_main", -- boiling flame
			count = 10, -- more = fuller ball
			life = { 0.28, 0.55 }, -- longer = fire stays
			speed = { 6, 20 }, -- how fast it swells
			drag = 4, -- stops quickly
			size = { 3, 9, 7 }, -- ball of about 10 studs
			grow = 0.35, -- grows fast
			alpha = { 0, 0.15, 1 }, -- solid at first
			color = { rgb(255, 245, 190), rgb(255, 140, 30), rgb(110, 34, 16) }, -- yellow, orange, dark
			emission = 0.85, -- glows
			light = 0, -- own colour
			rise = 8, -- hot air goes up
			spin = 80, -- rolls
			z = 1, -- before the smoke
		},
		smoke = { -- dark smoke that is left of the fire
			tex = "explosion01_smoke_main", -- thick puff
			count = 7, -- more = blacker
			life = { 1.1, 2.3 }, -- how long it hangs
			speed = { 4, 13 }, -- slow
			drag = 2.2, -- slows
			size = { 3, 10, 15 }, -- keeps growing
			grow = 0.45, -- slowly
			alpha = { 0.55, 0.3, 1 }, -- comes as the fire goes
			color = { rgb(190, 120, 70), rgb(104, 92, 86), rgb(150, 142, 136) }, -- brown, dark, grey (the texture is dark itself)
			emission = 0, -- plain
			light = 0.8, -- sunlit
			rise = 6, -- climbs
			spin = 25, -- turns
			z = 0, -- middle
		},
		brick = { -- light brick dust thrown out
			tex = "smoke_main", -- loose puff
			count = 12, -- more = dustier
			life = { 1.3, 2.8 }, -- how long it hangs
			speed = { 12, 34 }, -- how far it flies
			drag = 2.4, -- stops after about 10 studs
			size = { 2, 8, 13 }, -- grows
			grow = 0.4, -- slowly
			alpha = { 0.15, 0.45, 1 }, -- thins
			color = { rgb(214, 160, 126), rgb(222, 196, 170), rgb(226, 214, 198) }, -- brick to pale
			emission = 0, -- plain
			light = 1, -- sunlit
			rise = 1, -- barely
			spin = 30, -- turns
			z = -0.5, -- behind the fire
		},
		sparks = { -- hot specks
			tex = "sparkles_main", -- small star
			count = 26, -- specks
			life = { 0.25, 0.8 }, -- short
			speed = { 35, 80 }, -- fast
			drag = 3, -- braked
			size = { 1.1, 0.8, 0.2 }, -- shrink
			grow = 0.3, -- early
			alpha = { 0, 0, 1 }, -- solid
			color = { rgb(255, 255, 210), rgb(255, 190, 50), rgb(255, 80, 20) }, -- white, gold, red
			emission = 1, -- glows
			light = 0, -- own colour
			rise = -50, -- they fall
			spin = 0, -- none
			z = 1, -- in front
		},
		shock = { -- the ring that runs over the ground
			tex = "explosion01_shockwave_main", -- a ring
			count = 1, -- one ring
			life = { 0.42, 0.42 }, -- how fast it runs out
			speed = { 0.05, 0.05 }, -- only so it lies flat
			drag = 0, -- none
			size = { 4, 26, 34 }, -- its width at the end
			grow = 0.55, -- quick
			alpha = { 0.1, 0.5, 1 }, -- fades
			color = { rgb(255, 248, 232), rgb(232, 218, 196), rgb(220, 208, 190) }, -- pale
			emission = 0.3, -- a little bright
			light = 0.5, -- half sunlit
			rise = 0, -- flat
			spin = 0, -- none
			z = 0, -- on the ground
		},
		ring = { -- puffs of dust that run out along the ground, in 8 directions
			tex = "smoke_main", -- loose puff
			count = 2, -- per direction
			life = { 0.9, 1.7 }, -- short
			speed = { 22, 36 }, -- how wide the ring gets
			drag = 2.4, -- stops
			size = { 2, 6, 9 }, -- low
			grow = 0.4, -- slowly
			alpha = { 0.25, 0.55, 1 }, -- thin
			color = { rgb(212, 190, 164), rgb(222, 208, 188), rgb(228, 218, 202) }, -- sand
			emission = 0, -- plain
			light = 1, -- sunlit
			rise = 1, -- barely
			spin = 30, -- turns
			z = 0, -- ground
		},
		-- the fall
		floor = { -- out of a floor or support that breaks
			tex = "smoke_main", -- loose puff
			count = 7, -- per break
			life = { 1.4, 2.8 }, -- hangs
			speed = { 8, 24 }, -- bursts out
			drag = 2, -- slows
			size = { 4, 11, 16 }, -- grows
			grow = 0.4, -- slowly
			alpha = { 0.25, 0.5, 1 }, -- thins
			color = { rgb(188, 172, 156), rgb(206, 194, 178), rgb(220, 212, 200) }, -- concrete grey
			emission = 0, -- plain
			light = 1, -- sunlit
			rise = 0, -- none
			spin = 25, -- turns
			z = 0, -- middle
		},
		land = { -- where a piece hits the ground
			tex = "smoke_main", -- loose puff
			count = 9, -- per landing
			life = { 1.8, 3.4 }, -- hangs
			speed = { 14, 34 }, -- bursts out
			drag = 2, -- slows
			size = { 5, 14, 20 }, -- big
			grow = 0.4, -- slowly
			alpha = { 0.2, 0.45, 1 }, -- thins
			color = { rgb(168, 148, 130), rgb(196, 182, 164), rgb(214, 204, 190) }, -- dirty
			emission = 0, -- plain
			light = 1, -- sunlit
			rise = 1.5, -- a little
			spin = 20, -- turns
			z = 0, -- middle
		},
		wall = { -- THE WALL OF DUST, low: rolls over the street and the players
			tex = "smoke_main", -- loose puff
			count = 13, -- per point and wave: the main knob for how thick the wall is
			life = { 5.5, 8 }, -- gone after about 8 s: the pile must be seen again
			speed = { 34, 58 }, -- with drag 0.55 a puff rolls 90 to 150 studs
			drag = 0.55, -- speed halves every 1.8 s
			size = { 11, 26, 34 }, -- big
			grow = 0.4, -- slowly
			alpha = { 0.15, 0.45, 1 }, -- thick first, then thins
			color = { rgb(186, 166, 144), rgb(208, 194, 174), rgb(224, 216, 204) }, -- warm dust
			emission = 0, -- plain
			light = 1, -- sunlit
			rise = 0.6, -- rolls up a little
			spin = 14, -- turns slowly
			z = 0, -- middle
		},
		wallTop = { -- the higher, thinner part of the wall
			tex = "smoke_main", -- loose puff
			count = 6, -- per point and wave
			life = { 4.5, 7 }, -- thins before the low part
			speed = { 14, 34 }, -- slower, so the wall leans
			drag = 0.6, -- slows
			size = { 10, 30, 40 }, -- very big
			grow = 0.5, -- slowly
			alpha = { 0.45, 0.65, 1 }, -- thin
			color = { rgb(178, 164, 150), rgb(198, 190, 178), rgb(216, 212, 204) }, -- greyer
			emission = 0, -- plain
			light = 1, -- sunlit
			rise = 2.2, -- climbs
			spin = 10, -- turns slowly
			z = -1, -- behind
		},
	},
	-- PUFF SIZE. How big may one particle be? The official page names no limit:
	--   https://create.roblox.com/docs/reference/engine/classes/ParticleEmitter#Size
	-- Forum posts of 2016 say the engine takes up to 200 and only Studio's graph stops at 10 (a script may set more); no staff
	-- badge shows there, and nothing newer says that a puff over 10 is really drawn at its size:
	--   https://devforum.roblox.com/t/particle-size-cant-be-animated-above-10-despite-size-limit-being-200/26161
	--   https://devforum.roblox.com/t/increase-particleemitter-size-limit/79122
	-- So it is not sure, and the wall does not depend on it. THE SWITCH is wall.kind below (in Studio also key 6):
	--   "cards": flat clouds of our own, turned to the camera (table "cards"), with small puffs of at most 10 between them
	--   "puffs": particles only, up to 40 studs (tables blast.wall and blast.wallTop)
	-- The other layers above may want more than 10 too (flash 24, shock 34, smoke 15, land 20). Cut, they are only smaller.
	wall = {
		kind = "cards",
		points = 24, -- places around the house the wall starts from (fewer on slow devices)
		waves = 3, -- bursts after each other
		over = 0.9, -- seconds between the first and the last wave
		landings = 3, -- floor pieces that must have hit the ground before the wall starts
		after = 0.15, -- seconds after that
		height = 4, -- studs: where the low part starts
		top = 13, -- studs: where the high part starts
		reach = 170, -- studs: avatars nearer than this get dusty when it passes
		speed = 45, -- studs/s: when it passes an avatar
	},
	cards = { -- the wall's own clouds (wall.kind = "cards")
		pool = 44, -- cards that exist at most (their number by quality: quality.…cards)
		picture = "particles/smoke_main.dds", -- in rbxasset://textures/. "" = round spots of our own (if the file does not show)
		disc = 0.3, -- how solid one round frame is, when there is no picture
		lumps = { { 0.5, 0.55, 0.9 }, { 0.3, 0.6, 0.66 }, { 0.72, 0.58, 0.7 }, { 0.4, 0.38, 0.62 }, { 0.63, 0.4, 0.58 } }, -- pictures on one card: { across, down, size }, more = thicker
		size = { 16, 42, 54 }, -- studs: born, grown, at the end
		grow = 0.3, -- part of the life at which it is grown
		alpha = { 0, 0.08, 1 }, -- see-through: born, grown, gone
		color = { rgb(196, 174, 150), rgb(214, 200, 180), rgb(228, 220, 208) }, -- warm dust, paler with time
		life = { 5.5, 8 }, -- seconds {least, most}
		speed = { 34, 58 }, -- studs/s outwards
		drag = 0.55, -- speed halves every 1/drag s
		rise = 0.7, -- studs/s upwards
		spin = 7, -- degrees/s
		high = 3, -- every third card is a higher one, slower
		puffSize = { 5, 9, 10 }, -- the particles between the cards: never over 10 studs
	},
	flash = { time = 0.1, size = 11, light = 14, range = 46, color = rgb(255, 226, 170), lights = 4 }, -- the ball of light and its lamp
	bits = { -- bits of brick with a dusty trail
		life = 1.7, -- seconds
		speed = { 28, 62 }, -- studs/s
		up = 0.9, -- how much upwards (1 = 45 degrees)
		gravity = 110, -- studs/s²
		size = { 0.5, 1.3 }, -- studs
		trail = 0.22, -- seconds of tail
		colors = { rgb(176, 84, 60), rgb(196, 110, 80), rgb(190, 184, 172), rgb(150, 144, 136) }, -- brick and concrete
		pool = 48, -- bits that exist at most
	},
	shake = {
		bang = 0.55, -- strength of one bomb
		land = 0.35, -- strength of one landing
		far = 320, -- studs: from here on nothing shakes
		most = 1, -- strength never above this
		fade = 2.2, -- strength lost per second
		angle = 1.1, -- degrees at strength 1
		less = 0.25, -- factor when the switch "less shake" is on
	},

	-- quality steps (when which: table adapt). budget: puffs alive at most. share: part of every count
	quality = {
		high = { budget = 2500, share = 1, cards = 40, wallPoints = 24, wallSize = 1, bits = 6, shadows = true, smallShadows = true },
		middle = { budget = 1200, share = 0.8, cards = 30, wallPoints = 18, wallSize = 1.12, bits = 3, shadows = true, smallShadows = false },
		low = { budget = 500, share = 0.45, cards = 22, wallPoints = 12, wallSize = 1.3, bits = 2, shadows = false, smallShadows = false },
	},
	-- a PC starts on high, a phone on middle. Down one step: the middle frame of "window" seconds of a fall is over "slow".
	-- Up one step: it was under "smooth" over a whole fall. Seconds. loading: nothing is measured this long after the start
	adapt = { loading = 5, window = 4, slow = 0.025, smooth = 0.02 },
	wallKeeps = 0.4, -- part of the budget that is held back for the wall until it has come
	carriedDust = 6, -- seconds an avatar stays dusty

	-- the first round of each player: what nobody has to read
	helper = {
		at = Vector3.new(-12, 0, 62), -- where the figure in the vest stands (the spawn is at 0, 74)
		vest = rgb(255, 205, 20), color = rgb(255, 74, 74), yellow = rgb(255, 214, 30),
		size = 2.2, splat = 3.4, -- its bomb, studs
		every = 2.2, flight = 0.7, stays = 0.7, -- seconds: from throw to throw, in the air, on the support
		arrow = 52, -- pixels: the arrow over the nearest support
		steps = 6, apart = 8, run = 10, -- arrow heads on the way to the plunger, studs between them, studs/s
	},
	-- the gust that carries a slow player out of the line: it must look meant, and funny
	gust = {
		swirl = 14, wide = 5.5, spin = 11, -- white strips under the player, the radius of the swirl (studs), rad/s
		trail = 0.6, -- seconds of the white tail
		ring = 12, -- studs: the ring on the ground where they land
		stars = 3, dizzy = 2.2, star = 26, -- round the head after landing: how many, seconds, pixels
		white = rgb(255, 255, 255), yellow = rgb(255, 222, 60),
		longest = 2.5, -- seconds: then it counts as landed, whatever the flight did
	},
	-- joy between the rounds
	joy = {
		confetti = { count = 150, life = { 3, 4.5 }, speed = { 55, 85 }, size = 1.5, fall = 26 }, -- count: each of the two throwers
		jumps = 3, -- how often the best player jumps
		crane = { height = 70, time = 1.25, drop = 0.18, last = 6 }, -- the next house: let down from here, the last studs it falls
	},

	-- SOUND: only files that come with Studio (content/sounds). { file, pitch, volume }
	sound = {
		near = 40, far = 900, -- studs: full loud until near, silent from far
		bang = { { "impact_explosion_03.mp3", 1, 1.4 }, { "impact_explosion_03.mp3", 0.45, 1.6 } }, -- the crack and the deep layer
		thump = { { "action_jump_land.mp3", 0.35, 2 }, { "impact_explosion_03.mp3", 0.32, 0.6 } }, -- a piece lands
		rumble = { { "impact_explosion_03.mp3", 0.17, 1.1 } }, -- looped while it falls
		creak = { { "action_get_up.mp3", 0.3, 1.3 } }, -- something gives way
		splat = { { "impact_water.mp3", 1.7, 0.7 }, { "action_jump_land.mp3", 1.5, 0.6 } }, -- a bomb sticks
		throw = { { "action_jump.mp3", 1.5, 0.5 } }, -- whoosh
		take = { { "volume_slider.ogg", 1.6, 0.6 } }, -- click
		plunger = { { "action_jump_land.mp3", 0.6, 1.6 }, { "volume_slider.ogg", 0.5, 1 } }, -- clunk
		gust = { { "action_jump.mp3", 0.5, 1.8 } }, -- whoosh (Main, once)
		wind = { { "action_falling.ogg", 1.5, 0.9 } }, -- rides along with the player until they land
		boing = { { "action_jump.mp3", 1.7, 1 }, { "action_jump_land.mp3", 1.25, 1 }, { "volume_slider.ogg", 2.3, 0.6 } }, -- the landing
		beep = { { "volume_slider.ogg", 1, 0.9 } }, -- each number of the countdown, higher for 3 2 1
		siren = { { "volume_slider.ogg", 0.62, 0.8 } }, -- two tones in turn while running
		fanfare = { { "volume_slider.ogg", 1, 1 } }, -- one note for each star
	},

	-- the screen. All sizes are for a phone of 375 points height; bigger screens scale it all
	hud = {
		font = Enum.Font.BuilderSansExtraBold, small = 18, big = 32, percent = 44, huge = 100, stroke = 3,
		white = rgb(255, 255, 255), ink = rgb(22, 24, 34), yellow = rgb(255, 210, 40), red = rgb(236, 52, 44), grey = rgb(150, 154, 166),
		green = rgb(80, 222, 110), dim = 0.45, baseHeight = 375, mostScale = 2.4,
	},
}

return Style

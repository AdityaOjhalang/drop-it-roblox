--!strict
-- THE CONTRACT of the party version, between the server, Main and what is seen and heard.
-- Read it again before every commit; a change is written here and told to nobody. At the bottom: the list of changes.
--
-- All places are in studs, in the world. The middle of the house is (0, y, 0), the street is on the side z+. K studs = 1 m.
-- All times are workspace:GetServerTimeNow(). A piece ("body") and a support are numbered as in shared/Building.

local Phases = {
	K = 3.5,
	REACH = 70, -- studs from the player to the support
	RATE = 0.35, -- seconds between two throws of one player, at least
	STEP = 0.2, -- seconds between two bangs
	PLACE = 45, -- seconds until the plunger lights up, also with bombs left
	ALONE = 90, -- seconds until it goes down by itself, if a bomb hangs
	RUN = 10, -- the countdown
	LEAD = 0.5, -- every recording begins with half a second of silence: it starts at "1", and the first bang comes at zero
	NEXT = 3, -- seconds from "rubble goes away" to "you can throw"
	PLUNGER = 16, -- studs: so near a player must be to push it
}

-- The order of a round. "plunger": throwing and taking back still work. "next": the rubble is lifted, the new house drops in.
export type Phase = "place" | "plunger" | "run" | "fall" | "result" | "next"
Phases.ORDER = { "place", "plunger", "run", "fall", "result", "next" } :: { Phase }

-- One colour for each player on the server; the server hands them out. B may change the numbers, not the count.
Phases.COLORS = {
	Color3.fromRGB(255, 74, 74),
	Color3.fromRGB(45, 140, 255),
	Color3.fromRGB(255, 200, 0),
	Color3.fromRGB(40, 200, 90),
	Color3.fromRGB(190, 90, 255),
	Color3.fromRGB(255, 130, 20),
	Color3.fromRGB(0, 210, 210),
	Color3.fromRGB(255, 110, 190),
}

-- What can take a bomb.
export type Support = {
	id: string, -- as in shared/Building, for example "B2-0"
	body: number, -- its piece: house.pieces[body] of client/House
	kind: "column" | "wall" | "core", -- "wall" only if it carries. Thin walls (partitions) are no supports
	storey: number, -- 0 = ground floor
	position: Vector3, -- its middle
	size: Vector3,
}

-- A bomb that hangs. The numbers move up when one is taken back: Main then calls look.number.
export type Bomb = {
	id: string, -- the support
	position: Vector3, -- where it sticks, on the surface
	normal: Vector3, -- away from the surface
	color: Color3,
	order: number, -- 1 = bangs first. The big number on it
	mine: boolean, -- a tap on it takes it back
	from: Vector3?, -- the hand that threw it. nil: it hangs already (somebody came late): no flight
}

-- One line of the list of players, best first.
export type Row = { name: string, color: Color3, left: number, counted: number, best: number, me: boolean }

-- Data of hud.phase(name, data) and Sound.phase(name, data) ---------------------------------------
-- Main calls both at every change of phase and again whenever something in it changes. For "place", "plunger" and "run"
-- also once per second, with the new number. So: draw what it says, keep nothing.
export type Place = {
	house: string, -- "Harbour House"
	round: number,
	left: number, -- my bombs
	most: number, -- my bombs at the start of the round
	hanging: number, -- bombs of all that hang
	total: number, -- bombs of all
	seconds: number, -- until the plunger lights up
	canThrow: boolean, -- something in reach is aimed at: the big button is bright
	canTake: boolean, -- the aimed support carries my own bomb: the button takes it back
}
export type Plunger = { -- all of Place too, for the bombs that are left
	house: string, round: number, left: number, most: number, hanging: number, total: number,
	seconds: number, -- until it goes by itself
	canThrow: boolean, canTake: boolean,
	near: boolean, -- I stand at the plunger: show the button "push" (it is held for HOLD seconds)
	hold: number, -- 0 to 1, how far I have held it
}
Phases.HOLD = 0.6
export type Run = {
	number: number, -- 10 ... 1. It can stay on one number for some seconds if the server is slow
	by: string, -- who pushed ("" = nobody, it went by itself)
	inside: boolean, -- I am still inside the line: RUN!
}
export type FallData = { number: number } -- bangs so far. "fall" begins with the first bang (+ up to 0.5 s)
export type Best = { name: string, color: Color3, id: string, mine: boolean }
export type Result = {
	percent: number, -- whole number, 0 to 100: "87 % DOWN"
	stars: number, -- 0 to 3
	best: Best?, -- nil: nobody threw anything that counted
	sentence: string, -- one short sentence: about the best bomb, or about what holds the rest. "" = nothing to say
	failed: boolean, -- the computation broke: "The cable was loose! Push again". Then the phase after it is "plunger"
	step: number, -- 1 = the number and the stars, 2 = (2 s later) also the best bomb and the sentence. The data is all there at once
}
export type Next = { house: string, same: boolean, more: number } -- same: the same house again, with "more" bombs each

-- What Main needs from B ------------------------------------------------------------------------
-- party/client/Look.luau
export type Look = {
	show: (building: any, supports: { Support }, drop: boolean, site: Site) -> (), -- drop: it falls in from above (phase "next"); false: it stands there
	clear: () -> (), -- the rubble is lifted away (at most 1 s)
	aim: (id: string?) -> (),
	bomb: (slot: number, bomb: Bomb) -> (), -- a slot is used once per round
	unbomb: (slot: number) -> (),
	number: (slot: number, order: number) -> (), -- the bomb has another number now
	plunger: (state: "off" | "ready" | "down") -> (),
	line: (on: boolean) -> (),
	load: () -> (), -- a new recording comes. The next four are passed on to client/Playback as they are
	add: (data: buffer) -> (),
	finish: () -> (), -- nothing more comes
	play: (startTime: number) -> (), -- from now on: the recording begins at this time (0.5 s of silence, then the first bang). Already past: straight to that point, no old flashes. Called again with a later time if the server is slow
	playing: () -> boolean, -- the fall is on the screen
	cancel: () -> (), -- the computation failed: the house stands as before, all bombs still hang
	spot: (id: string, color: Color3) -> (),
	cheer: (result: Result) -> (), -- 2 s after the result: confetti, the best player jumps
	carried: (character: Model) -> (), -- the gust takes this player out of the line now (1.4 s in the air, then sits): all of the gust's picture
	house: () -> any, -- the house of client/House that is shown (for aiming and the tests)
}
-- Look.new() -> Look
export type Site = {
	plunger: CFrame, -- the middle of its foot on the street
	line: { x0: number, x1: number, z0: number, z1: number }, -- studs. Another one for each house: look.show gets it too
}
-- party/client/Hud.luau:   Hud.new(actions: Actions) -> { phase = function(name, data), list = function(rows: { Row }) }
export type Actions = {
	throw: () -> (), -- throws at the aimed support, or takes my bomb back from it
	push: (down: boolean) -> (), -- the finger is on the push button / has left it
}
-- party/client/Sound.luau: Sound.phase(name, data), Sound.at(name, position)
--   Main calls Sound.at with "throw" | "splat" | "take" | "plunger" | "gust". Everything of the fall belongs to Blast.

-- What Main does itself: aiming, throwing, taps in the world, the camera (it stays with the player, B only shakes it),
-- moving the own player out of the line, all messages of the net.

-- The net: ReplicatedStorage.PartyNet.Ask and .Tell (only A) ----------------------------------------
-- Ask, from a client:  "hello" | "throw", support id | "take", support id | "push"
-- Tell, from the server (first the name, then these):
--   "state"    everything for a player who comes: { round, phase, data, houseNo, bombs, take, at }
--   "phase"    name, data
--   "bomb"     slot, id, userId, color number, order, position, normal, from
--   "unbomb"   slot
--   "bag"      left, most          only to this player
--   "total"    bombs of all, thrown or not
--   "list"     rows
--   "take"     number              a new recording begins
--   "data"     number, k, buffer
--   "complete" number, count
--   "start"    number, at          when it begins on all screens; can come again with a later time
--   "carry"    userId, place       this player is taken out of the line, to this place

-- Changes of the contract (newest last):
-- 25 Dec: first version. Added to the list in party-common.md: look.number, load/add/finish/playing/cancel, carried, house,
--         "drop" in look.show, "step" in Result. look.play has only the start time, the recording comes through add.
-- 25 Dec (B): party.project.json needs, next to Main in one folder of StarterPlayerScripts: party/client/*.luau,
--         client/House.luau, client/Playback.luau (and best party/shared/Style.luau; else anywhere in ReplicatedStorage).
--         shared/ stays ReplicatedStorage.DropIt. Lighting: only LightingStyle = "Realistic", no Atmosphere; Look sets the
--         rest itself. Look builds the street on the client only: the server needs its own floor (top at y = 0).
--         look.add takes the decompressed buffer. Hud.push is called on finger down and up. Sound is silent until step 5.
-- 25 Dec (B): look.cheer. party/client/Helper.luau shows the first round without words; only Look and Hud use it.
-- 25 Dec (A): the fence of Street.luau has no collision any more: scripted players on their way out got stuck on it. Please
--         no solid things between the house and the line. Hands: a tap on a far support makes the player run there.
-- 25 Dec (A): Result.best and Result.sentence are filled now (party/shared/Story.luau). best is nil with 0 stars. The longest
--         sentence has about 100 letters: please leave room for two lines. Row.counted: bombs that hit a support that still stood.
-- 25 Dec (B): the gust. look.carried at take-off is all: the picture follows the player and sees the landing itself
--         (up, then below 5.5 studs; at most Style.gust.longest s). Main keeps calling Sound.at("gust"): the whoosh now.

return Phases

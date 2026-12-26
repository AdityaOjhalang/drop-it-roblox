-- The player's side of the party game: takes the messages of the server and tells Look, Hud and Sound what to show.
-- The contract is party/shared/Phases.luau.
local EncodingService = game:GetService("EncodingService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Party = ReplicatedStorage:WaitForChild("Party")
local Phases = require(Party:WaitForChild("Phases"))
local Plans = require(Party:WaitForChild("Plans"))
local Hands = require(script.Parent:WaitForChild("Hands"))
local Hud = require(script.Parent:WaitForChild("Hud"))
local Look = require(script.Parent:WaitForChild("Look"))
local Sound = require(script.Parent:WaitForChild("Sound"))
local net = ReplicatedStorage:WaitForChild("PartyNet")
local ask, tell = net:WaitForChild("Ask"), net:WaitForChild("Tell")
local me = Players.LocalPlayer

local look = Look.new()
local hands = Hands.new({
	throw = function(id)
		ask:FireServer("throw", id)
	end,
	take = function(id)
		ask:FireServer("take", id)
	end,
	push = function()
		ask:FireServer("push")
	end,
	house = function()
		local house = look.house()
		return house and house.model
	end,
})
local hud = Hud.new({
	throw = function()
		hands.throw()
	end,
	push = function(down)
		hands.push(down)
	end,
})

local phase, data = nil, {} -- as the server says
local site, left, most, total = nil, 0, 0, 0
local bombs = {} -- in the order of the bangs: { slot, id }
local at, takeNumber = nil, nil -- when the fall begins
local shown = nil -- what the screen shows now, as text: it is drawn again only if that changes
local step = 1
local FLIGHT = 0.45 -- seconds until the splat
local seq = 0 -- counts the houses: an old "drop in" must not come after a new one

local function now()
	return workspace:GetServerTimeNow()
end
local function rootOf(player)
	return player and player.Character and player.Character:FindFirstChild("HumanoidRootPart")
end

local function show(k, drop)
	seq += 1
	local building = Plans.building(k)
	local list = Plans.supports(building)
	site = Plans.site(k)
	table.clear(bombs)
	look.show(building, list, drop, site)
	hands.show(building, list, site)
end

-- the screen ---------------------------------------------------------------------------------
local function bangs() -- how many bombs have fired
	return if at then math.clamp(math.floor((now() - at - Phases.LEAD) / Phases.STEP) + 1, 0, #bombs) else 0
end
local function picture() -- the data of hud.phase, as the contract wants it
	local seconds = math.max(0, math.ceil((data.ends or 0) - now()))
	if phase == "place" or phase == "plunger" then
		local d = {
			house = data.house, round = data.round, left = left, most = most, hanging = #bombs, total = math.max(total, #bombs), seconds = seconds,
			canThrow = hands.aimed ~= nil, canTake = false,
		}
		if phase == "plunger" then
			d.near, d.hold = hands.near, math.floor(hands.hold * 20) / 20
		end
		return d
	elseif phase == "run" then
		local root = rootOf(me)
		return { number = math.clamp(math.ceil((at or now()) + Phases.LEAD - now()), 1, Phases.RUN), by = data.by, inside = root ~= nil and site ~= nil and Plans.inside(site.line, root.Position, 0) }
	elseif phase == "fall" then
		return { number = bangs() }
	elseif phase == "result" then
		local d = table.clone(data)
		d.step = step
		return d
	end
	return data
end
local function draw()
	if not phase then
		return
	end
	local d = picture()
	local parts = { phase }
	for k, v in d do
		table.insert(parts, `{k}={tostring(v)}`)
	end
	table.sort(parts)
	local text = table.concat(parts, " ")
	if text ~= shown then
		shown = text
		hud.phase(phase, d)
		Sound.phase(phase, d)
	end
end

local function enter(name, new, late)
	phase, data, step = name, new, 1
	hands.active = name == "place" or name == "plunger"
	hands.plungerReady = name == "plunger"
	look.plunger(if name == "plunger" then "ready" elseif name == "run" or name == "fall" then "down" else "off")
	look.line(name == "run" or name == "fall")
	if name == "run" and site and not late then
		Sound.at("plunger", site.plunger.Position)
	elseif name == "result" then
		if new.best then
			new.best.mine = new.best.userId == me.UserId
		end
		if new.failed then
			look.cancel()
		else
			task.delay(2, function()
				if data == new then
					step = 2
					look.cheer(new)
					if new.best and new.best.name ~= "" then
						look.spot(new.best.id, new.best.color)
					end
				end
			end)
		end
	elseif name == "next" and not late then
		at, takeNumber = nil, nil
		seq += 1
		local mine = seq
		look.clear()
		task.delay(1.1, function()
			if seq == mine then
				show(new.houseNo, true)
			end
		end)
	end
	draw()
end

-- messages ------------------------------------------------------------------------------------
local on = {}
function on.bomb(slot, id, userId, color, order, position, normal, from)
	local mine = userId == me.UserId
	table.insert(bombs, order, { slot = slot, id = id, position = position })
	hands.hangs(id, mine)
	look.bomb(slot, { id = id, position = position, normal = normal, color = Phases.COLORS[color], order = order, mine = mine, from = from })
	if from then
		Sound.at("throw", from)
		task.delay(FLIGHT, Sound.at, "splat", position)
	end
end
function on.unbomb(slot)
	for k, b in bombs do
		if b.slot == slot then
			table.remove(bombs, k)
			hands.free(b.id)
			look.unbomb(slot)
			Sound.at("take", b.position)
			break
		end
	end
	for k, b in bombs do
		look.number(b.slot, k)
	end
end
function on.bag(l, m)
	left, most, hands.left = l, m, l
end
function on.total(n)
	total = n
end
function on.list(rows)
	local list = {}
	for k, r in rows do
		list[k] = { name = r.name, color = Phases.COLORS[r.color], left = r.left, counted = r.counted, best = r.best, me = r.userId == me.UserId }
	end
	hud.list(list)
end
function on.phase(name, new)
	enter(name, new, false)
end
function on.take(number)
	takeNumber = number
	look.load()
end
function on.data(number, _, b)
	if number == takeNumber then
		look.add(EncodingService:DecompressBuffer(b, Enum.CompressionAlgorithm.Zstd))
	end
end
function on.complete(number)
	if number == takeNumber then
		look.finish()
	end
end
function on.start(number, time)
	if number == takeNumber then
		at = time
		look.play(time)
	end
end
function on.state(s)
	show(s.houseNo, false)
	for _, b in s.bombs do
		on.bomb(b.slot, b.id, b.userId, b.color, b.order, b.position, b.normal, nil)
	end
	if s.take then
		on.take(s.take)
		on.start(s.take, s.at)
	end
	enter(s.phase, s.data, true)
end

local flying = false
-- the gust: this device moves its own player, in a bow to the place that the server names
local function fly(place)
	local character, root = me.Character, rootOf(me)
	local hum = character and character:FindFirstChildOfClass("Humanoid")
	if not root or not hum then
		return
	end
	flying = true
	local from, t = character:GetPivot(), 0
	local high = 30 + (place - from.Position).Magnitude * 0.12
	while t < 1 and root.Parent do
		t = math.min(1, t + RunService.Heartbeat:Wait() / 1.4)
		local p = from.Position:Lerp(place, t) + Vector3.new(0, high * 4 * t * (1 - t), 0)
		character:PivotTo(CFrame.new(p) * from.Rotation * CFrame.Angles(-math.pi * 2 * t * t * (3 - 2 * t), 0, 0)) -- one somersault
		root.AssemblyLinearVelocity = Vector3.zero
	end
	character:PivotTo(CFrame.lookAt(place, Vector3.new(0, place.Y, 0))) -- lands with the eyes on the house
	hum.Sit, flying = true, false
	task.delay(1.6, function()
		hum.Sit = false
	end)
end
function on.carry(userId, place)
	local player = Players:GetPlayerByUserId(userId)
	if player and player.Character then
		look.carried(player.Character)
		Sound.at("gust", place)
	end
	if player == me then
		task.spawn(fly, place)
	end
end

-- while it falls the line is a wall for the own player: nobody runs back in
local function keepOut()
	local root = rootOf(me)
	if phase ~= "fall" or flying or not root or not Plans.inside(site.line, root.Position, 0) then
		return
	end
	local l, at_ = site.line, root.Position
	local ways = { { at_.X - l.x0, l.x0, at_.Z }, { l.x1 - at_.X, l.x1, at_.Z }, { at_.Z - l.z0, at_.X, l.z0 }, { l.z1 - at_.Z, at_.X, l.z1 } }
	table.sort(ways, function(a, b)
		return a[1] < b[1]
	end)
	if ways[1][1] < 6 then -- further in: the server sends the gust
		me.Character:PivotTo(CFrame.new(ways[1][2], at_.Y, ways[1][3]) * root.CFrame.Rotation)
	end
end

local greeted = false
tell.OnClientEvent:Connect(function(what, ...)
	if what == "state" then
		greeted = true
	end
	if greeted and on[what] then
		on[what](...)
	end
end)
local aimed = nil
RunService.Heartbeat:Connect(function()
	local id = hands.aimed and hands.aimed.id
	if id ~= aimed then
		aimed = id
		look.aim(id)
	end
	keepOut()
	draw()
end)
ask:FireServer("hello")

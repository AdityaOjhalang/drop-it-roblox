-- The houses of the party game, what can take a bomb in them, and how hanging bombs become a plan of the load rules.
-- Plain arithmetic, the same on the server, on the clients and in the tests (only supports() and stick() need Vector3).
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Building = require(Shared:WaitForChild("Building"))
local Plan = require(Shared:WaitForChild("Plan"))

local K = 3.5 -- studs per metre
local Plans = {}

-- bombs: of all players together, measured with random throws (roblox/PARTY-NUMBERS.md).
-- line: how far the yellow line is from the outer walls, in studs: { sides, back, front }
Plans.HOUSES = {
	{ id = "harbour-house", bombs = 15, line = { 80, 90, 95 } },
	{ id = "brick-house", bombs = 8, line = { 100, 125, 130 } },
}
Plans.MOST = 30 -- bombs in one round: the last bang has to come within 6 s
local STEP = 0.2 -- as Phases.STEP
local SAFE = 0.95 -- a bomb must not break the house before the first bang

function Plans.building(k)
	return Building.getBuilding(Plans.HOUSES[k].id)
end

function Plans.canHold(m)
	return m.kind == "column" or m.kind == "wall" or m.kind == "core"
end

-- list of Phases.Support
function Plans.supports(building)
	local out = {}
	for _, m in building.members do
		if Plans.canHold(m) then
			local b = building.bodies[m.body]
			table.insert(out, {
				id = m.id, body = m.body, kind = m.kind, storey = m.storey,
				position = Vector3.new(b.pos[1], b.pos[2], b.pos[3]) * K, size = Vector3.new(b.size[1], b.size[2], b.size[3]) * K,
			})
		end
	end
	return out
end

-- where a bomb sticks that comes from "from": on the side that looks there, at the height of a chest
function Plans.stick(s, from)
	local d, half = from - s.position, s.size / 2
	local x, z, n
	if math.abs(d.X) - half.X > math.abs(d.Z) - half.Z then
		n = Vector3.new(if d.X < 0 then -1 else 1, 0, 0)
		x, z = half.X * n.X, math.clamp(d.Z, -math.max(0, half.Z - 1.5), math.max(0, half.Z - 1.5))
	else
		n = Vector3.new(0, 0, if d.Z < 0 then -1 else 1)
		x, z = math.clamp(d.X, -math.max(0, half.X - 1.5), math.max(0, half.X - 1.5)), half.Z * n.Z
	end
	return s.position + Vector3.new(x, 4.4 - half.Y, z), n
end

-- ids: the supports in the order of the bangs. One bomb is enough for every support, also for half a stair core: it is
-- made weak first (the step "weaken" of the load rules), unless the house would break from that alone.
function Plans.plan(building, ids)
	local plan = { building = building.id, goal = "footprint", prep = {}, charges = {} }
	for k, id in ids do
		table.insert(plan.charges, { id = id, type = "cut", delay = math.round((k - 1) * STEP * 10) / 10 })
	end
	for _, id in ids do
		if building.members[building.index[id]].kind == "core" then
			table.insert(plan.prep, { id = id, action = "weaken" })
			for _, u in Plan.liveUse(plan).use do
				if u > SAFE then
					table.remove(plan.prep)
					break
				end
			end
		end
	end
	return plan
end

-- Bombs of all players together, the same for 1 player as for 6. more: extra ones for each player, after a house that did
-- not fall. lap: how often all houses were done; the game gets a little harder
function Plans.total(k, players, more, lap)
	local bombs = Plans.HOUSES[k].bombs
	return math.min(Plans.MOST, math.max(math.ceil(bombs * 0.6), bombs - 2 * lap) + more * players)
end
-- how many of them player number i (1, 2 ...) gets; those with one more change from round to round
function Plans.share(all, players, i, round)
	return all // players + (if (i - 1 + round) % players < all % players then 1 else 0)
end

-- How much came down, in % of the mass, as the eye sees it: a piece counts when it lies a third lower than it was, or is
-- rubble. (A house that sank by one floor in one piece still stands there.)
-- last: for each piece { height in metres, up (1 = upright, 0 = on its side) }
function Plans.down(building, last, smashed)
	local all, down = 0, 0
	for i, b in building.bodies do
		all += b.mass
		if smashed[i] ~= 0 or last[i][1] < b.pos[2] * 2 / 3 or last[i][2] < 0.5 then -- (0.5: a house that lies on its side is down)
			down += b.mass
		end
	end
	return down / all * 100
end

-- When has the house settled, so that only rubble still rolls? Give see() every picture (metres). last: the last moment in
-- which more than 5 % of the mass moved, or a big piece above the rubble
local QUIET = 1.2 -- metres per second. Slower than that is rubble that settles: it goes on behind the result
function Plans.settle(building)
	local mass, high = 0, building.grid.levels[building.grid.storeys + 1] * 0.45
	for _, b in building.bodies do
		mass += b.mass
	end
	local settle, before, at = { last = 0 }, nil, 0
	function settle.see(t, cframes)
		if before and t > at then
			local loose, up = 0, false
			for i, b in building.bodies do
				if (cframes[i].Position - before[i].Position).Magnitude > QUIET * (t - at) then
					loose += b.mass
					up = up or b.mass > 5 and cframes[i].Y > high
				end
			end
			if loose > mass * 0.05 or up then
				settle.last = t
			end
		end
		before, at = cframes, t
	end
	return settle
end

-- stars by the measured limits (PARTY-NUMBERS.md). down: % that came down; hit: how hard the neighbours were hit, 0 to 1
Plans.DOWN, Plans.NEARLY, Plans.HIT = 30, 85, 0.5 -- 30: half of the house is gone, the stair tower stands
function Plans.stars(down, neighbours)
	if down < Plans.DOWN then
		return 0
	elseif down < Plans.NEARLY then
		return 1
	end
	for _, n in neighbours do
		if n.hit > Plans.HIT then
			return 2
		end
	end
	return 3
end

-- the yellow line in studs
function Plans.site(k)
	local grid, line = Plans.building(k).grid, Plans.HOUSES[k].line
	local x, z = grid.x[#grid.x] * K, grid.z[#grid.z] * K
	local l = { x0 = -x - line[1], x1 = x + line[1], z0 = -z - line[2], z1 = z + line[3] }
	return { line = l, plunger = CFrame.new(0, 0, l.z1 + 8) }
end

function Plans.inside(line, p, room)
	return p.X > line.x0 - room and p.X < line.x1 + room and p.Z > line.z0 - room and p.Z < line.z1 + room
end

return Plans

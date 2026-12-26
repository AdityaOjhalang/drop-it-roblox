-- After the fall: which bomb was the best, and one short true sentence. Everything is calculated with the load rules and
-- with where the pieces really lie; tools/party-story.mjs lists the sentences for all recorded falls.
-- Left and right are as seen from the street.
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Failures = require(Shared:WaitForChild("Failures"))
local Plan = require(Shared:WaitForChild("Plan"))

local Story = {}
local UP = { [0] = "", " one floor up", " two floors up", " three floors up", " four floors up", " five floors up", " six floors up" }

-- a support in words that can be found from the street
function Story.place(building, m)
	local grid = building.grid
	local x, z = m.pos[1] / grid.x[#grid.x], m.pos[3] / grid.z[#grid.z]
	local up = UP[m.storey] or " high up"
	local side = if x < 0 then "left" else "right"
	local middle, last = math.abs(x) < 0.34, math.abs(x) > 0.9
	local row = if z > 0.34 then "front" elseif z < -0.34 then "back" else nil
	if m.kind == "core" then
		return `the {if string.find(m.name, "back wall") then "back" else "front"} half of the stair tower{up}`
	elseif m.kind == "wall" then
		if last then
			return if row then `the {row} half of the {side} end wall{up}` else `the {side} end wall{up}`
		end
		local where = if middle then "in the middle" else `on the {side}`
		return `the wall {where}, {if row == "back" then "at the back" else "at the front"}{if up ~= "" then "," .. up else ""}`
	end
	if up ~= "" then
		up = "," .. up
	end
	if not row then
		return `the column inside, {if middle then "in the middle" elseif last then `at the {side} end` else `on the {side}`}{up}`
	elseif last then
		return `the {side} corner column at the {row}{up}`
	elseif middle then
		return `the column in the middle of the {row}{up}`
	end
	return `the column at the {row}, on the {side}{up}`
end

local function without(plan, k)
	local p = { building = plan.building, goal = plan.goal, prep = {}, charges = table.clone(plan.charges) }
	local gone = table.remove(p.charges, k)
	for _, o in plan.prep do
		if o.id ~= gone.id then
			table.insert(p.prep, o)
		end
	end
	return p
end

-- The bomb without which least would break: without it the house stands, else it begins to fall latest, else least breaks.
-- If several are equal, the first. wasted[id]: its support was broken already. Returns its number and true if the house would stand without it. rest(): a short break
function Story.best(plan, wasted, rest)
	local best, late, few = nil, -1, 0
	for k, c in plan.charges do
		if wasted[c.id] then
			continue
		end
		local r = Failures.traceFailures(without(plan, k))
		local tick = r.releaseTick or math.huge
		if tick > late or tick == late and #r.failed < few then
			best, late, few = k, tick, #r.failed
		end
		if rest then
			rest()
		end
	end
	return best, late == math.huge
end

-- plan; percent as shown; best, stands: from Story.best; last: for each piece { y (metres), up (1 = upright) }; smashed: by piece
function Story.sentence(building, plan, percent, best, stands, last, smashed)
	local members, grid = building.members, building.grid
	if percent >= 85 then
		if not best then
			return ""
		end
		local m = members[building.index[plan.charges[best].id]]
		local place = Story.place(building, m)
		if stands then
			return `It broke {place}. Without that the house would still stand.`
		end
		local load, all = Plan.prepared({ building = building.id, prep = {}, charges = {} }), 0
		for i, o in members do
			if o.storey == m.storey then
				all += load.carries[i]
			end
		end
		local share = math.floor(load.carries[building.index[m.id]] / all * 100 + 0.5)
		if share >= 5 then
			return `It broke {place}. That carried {share} % of {if m.storey == 0 then "the house" else "everything above"}.`
		end
		return `It broke {place}.`
	end

	-- much stayed: what holds it?
	local hit = {}
	for _, c in plan.charges do
		hit[c.id] = true
	end
	local function upright(i)
		local b = building.bodies[i]
		return smashed[i] == 0 and last[i][1] > b.pos[2] - 0.5 and last[i][2] > 0.94
	end
	if percent >= 10 then
		local halves, standing, free = {}, 0, nil
		for _, m in members do
			if m.kind == "core" then
				local half = string.match(m.id, "^(.-)%-")
				halves[half] = halves[half] or { whole = true, name = if string.find(m.name, "back wall") then "back" else "front" }
				if m.storey < grid.storeys * 0.6 and not upright(m.body) then
					halves[half].whole = false
				end
				if m.storey == 0 then
					halves[half].hit = hit[m.id] == true
				end
			end
		end
		for _, h in halves do
			standing += if h.whole then 1 else 0
			if h.whole and not h.hit then
				free = h.name
			end
		end
		if standing == 2 then
			return if free then "The stair tower holds it. Hit that." else "The stair tower holds it. Hit it on another floor too."
		elseif standing == 1 and free then
			return `Half of the stair tower still stands. Hit its {free} side.`
		end
		local mass, x, z = 0, 0, 0 -- where is what did not come down?
		for i, b in building.bodies do
			if smashed[i] == 0 and last[i][1] >= b.pos[2] * 2 / 3 and last[i][2] >= 0.5 then
				mass += b.mass
				x += b.mass * b.pos[1]
				z += b.mass * b.pos[3]
			end
		end
		x /= math.max(1, mass) * grid.x[#grid.x]
		z /= math.max(1, mass) * grid.z[#grid.z]
		if math.abs(z) > 0.2 and math.abs(z) > math.abs(x) then
			return `The {if z < 0 then "back" else "front"} still stands. Hit that.`
		elseif math.abs(x) > 0.2 then
			return `The {if x < 0 then "left" else "right"} part still stands. Hit that.`
		end
		return "It stopped half way. Hit more supports."
	end
	local r = Failures.traceFailures(plan)
	local first = Plan.prepared({ building = building.id, prep = {}, charges = {} }) -- use = load / strength
	local top, most = nil, 0
	for i, m in members do
		if (m.kind == "column" or m.kind == "wall" or m.kind == "core") and not hit[m.id] and m.storey <= 4 and upright(m.body) and first.use[i] > 0 then
			local carried = r.use[m.id] * first.carries[i] / first.use[i]
			if carried > most then
				top, most = m, carried
			end
		end
	end
	if not top then
		return "The house still stands. Hit supports next to each other."
	end
	return `It still stands. {string.gsub(Story.place(building, top), "^t", "T")} holds the most now. Hit that.`
end

return Story

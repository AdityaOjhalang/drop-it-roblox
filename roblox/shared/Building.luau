--!strict
-- Turns a building table (plain data) into members, pieces and rooms. Plain arithmetic, no special cases per building.
-- Ported from pro/src/sim/building.js (commit 15f5a85).
-- Note: Luau arrays are 1-based, while storey (0 = ground floor) and node ids (i * nz + j, 0-based) match JavaScript.

local brickHouse = require("./BrickHouse")
local harbourHouse = require("./HarbourHouse")
local pencilOffice = require("./PencilOffice")

export type Vec3 = { number }

export type Part = {
	pos: Vec3,
	size: Vec3,
}

export type Facade = {
	side: string,
	material: string,
}

export type Beam = {
	side: string,
}

export type Member = {
	id: string,
	kind: string,
	name: string,
	short: string,
	storey: number,
	nodes: { number },
	strength: number,
	prep: { string },
	charges: number,
	pos: Vec3,
	body: number,
	stair: string?,
}

export type BalconySpec = {
	side: string,
	depth: number,
}

export type HeavySpec = {
	name: string,
	bays: { { number } },
	floors: { number },
	mass: number,
}

export type TiesSpec = {
	bend: number?,
	bendColumn: number?,
	bendCore: number?,
	rubble: number?,
	thud: number?,
}

export type Body = {
	id: string,
	member: string?,
	kind: string,
	storey: number,
	pos: Vec3,
	size: Vec3,
	parts: { Part },
	mass: number,
	floors: number?,
	material: string,
	rebar: boolean,
	rooms: { string },
	facade: { Facade },
	beams: { Beam },
	nodes: { number },
	mate: number?,
	holds: boolean,
	balcony: BalconySpec?,
	heavy: number?,
}

export type Room = {
	id: string,
	name: string,
	storey: number,
	x0: number,
	x1: number,
	z0: number,
	z1: number,
	y0: number,
	y1: number,
}

export type Neighbour = {
	id: string,
	name: string,
	x0: number,
	x1: number,
	z0: number,
	z1: number,
	height: number,
	tough: number?,
	goals: { string }?,
}

export type Zone = {
	x0: number,
	x1: number,
	z0: number,
	z1: number,
}

export type GoalLimit = {
	two: number,
	three: number,
	block: number,
	pile: number,
	shock: number,
}

export type Prices = {
	remove: { [string]: number },
	weaken: { [string]: number },
	cut: number,
	push: number,
}

export type GridTable = {
	x: { number },
	z: { number },
	letters: { string },
	numbers: { string },
	storeys: number,
	height: number,
	plate: number,
	floorsPerPiece: { number }?,
}

export type Grid = {
	x: { number },
	z: { number },
	letters: { string },
	numbers: { string },
	storeys: number,
	floors: number,
	height: number,
	plate: number,
	floorsPerPiece: { number }?,
	levels: { number },
	names: { string },
}

export type ColumnSpec = {
	strength: number,
	size: number,
}

export type CoreTable = {
	id: string,
	stair: string,
	name: string,
	bay: { number },
	strength: number,
	mass: number,
	thick: number,
}

export type WallTable = {
	id: string,
	name: string,
	from: { number },
	to: { number },
	strength: number,
	thick: number,
	mass: number,
}

export type PartitionSpot = {
	from: { number },
	to: { number },
}

export type PartitionTable = {
	id: string,
	name: string,
	spots: { PartitionSpot },
	strength: number,
	thick: number,
	mass: number,
	charges: number?,
}

export type BuildingTable = {
	id: string,
	name: string,
	grid: GridTable,
	floorMass: number,
	taper: number,
	columns: {
		inner: ColumnSpec,
		edge: ColumnSpec,
		corner: ColumnSpec,
		mass: number,
	}?,
	cores: { CoreTable }?,
	walls: { WallTable }?,
	partitions: { PartitionTable }?,
	heavy: { HeavySpec }?,
	balconies: BalconySpec?,
	ties: TiesSpec?,
	shockFull: number?,
	sides: { [string]: string }?,
	goalOrder: { string }?,
	rooms: { string },
	hall: string,
	facade: {
		ground: string,
		upper: string,
	},
	neighbours: { Neighbour },
	zones: { [string]: Zone },
	goals: { [string]: GoalLimit },
	prices: Prices,
}

export type Building = {
	id: string,
	name: string,
	grid: Grid,
	members: { Member },
	bodies: { Body },
	rooms: { Room },
	neighbours: { Neighbour },
	zones: { [string]: Zone },
	goals: { [string]: GoalLimit },
	goalOrder: { string },
	sides: { [string]: string }?,
	ties: TiesSpec?,
	shockFull: number?,
	prices: Prices,
	index: { [string]: number },
}

local function jsRound(x: number): number
	return math.floor(x + 0.5)
end

local function splitFirst(s: string, sep: string): string
	local idx = string.find(s, sep, 1, true)
	if idx == nil then
		return s
	end
	return string.sub(s, 1, idx - 1)
end

local function floorName(s: number): string
	if s == 0 then
		return "ground floor"
	end
	local mod10 = s % 10
	local mod100 = s % 100
	local suffix = "th"
	if mod10 == 1 and mod100 ~= 11 then
		suffix = "st"
	elseif mod10 == 2 and mod100 ~= 12 then
		suffix = "nd"
	elseif mod10 == 3 and mod100 ~= 13 then
		suffix = "rd"
	end
	return string.format("%d%s floor", s, suffix)
end

local function expand(tableData: BuildingTable): Building
	local g = tableData.grid
	local X = g.x
	local Z = g.z
	local LX = g.letters
	local LZ = g.numbers
	local floors = g.storeys
	local one = g.height
	local PLATE = g.plate

	local per: { number } = g.floorsPerPiece or { 1 }
	local group: { { first: number, n: number } } = {}
	local f = 0
	while f < floors do
		local perIdx = math.min(#group + 1, #per)
		local n = math.min(floors - f, per[perIdx])
		table.insert(group, { first = f, n = n })
		f += n
	end

	local S = #group
	local levels: { number } = {}
	local names: { string } = {}
	for _, grp in group do
		table.insert(levels, grp.first * one)
		if grp.n == 1 then
			table.insert(names, floorName(grp.first))
		else
			table.insert(names, floorName(grp.first) .. " to " .. floorName(grp.first + grp.n - 1))
		end
	end
	table.insert(levels, floors * one)

	local nx = #X
	local nz = #Z
	local function node(i: number, j: number): number
		return i * nz + j
	end

	local members: { Member } = {}
	local bodies: { Body } = {}
	local rooms: { Room } = {}
	local cores: { CoreTable } = tableData.cores or {}
	local walls: { WallTable } = tableData.walls or {}
	local partitions: { PartitionTable } = tableData.partitions or {}

	local function roomId(i: number, j: number, s: number): string
		return string.format("R%d-%s%s", s, LX[i + 1], LZ[j + 1])
	end

	local function coreAt(i: number, j: number): CoreTable?
		for _, c in cores do
			if c.bay[1] == i and c.bay[2] == j then
				return c
			end
		end
		return nil
	end

	local inCore: { [number]: boolean } = {}
	for _, c in cores do
		local ci = c.bay[1]
		local cj = c.bay[2]
		inCore[node(ci, cj)] = true
		inCore[node(ci + 1, cj)] = true
		inCore[node(ci, cj + 1)] = true
		inCore[node(ci + 1, cj + 1)] = true
	end

	local function addBody(b: {
		id: string,
		kind: string,
		member: string?,
		storey: number,
		pos: Vec3,
		size: Vec3,
		parts: { Part }?,
		mass: number,
		floors: number?,
		material: string,
		rebar: boolean?,
		rooms: { string },
		facade: { Facade }?,
		beams: { Beam }?,
		nodes: { number },
		balcony: BalconySpec?,
		heavy: number?,
	}): number
		local body: Body = {
			id = b.id,
			member = b.member,
			kind = b.kind,
			storey = b.storey,
			pos = b.pos,
			size = b.size,
			parts = b.parts or { { pos = { 0, 0, 0 }, size = b.size } },
			mass = b.mass,
			floors = b.floors,
			material = b.material,
			rebar = if b.rebar ~= nil then b.rebar else (b.material == "concrete"),
			rooms = b.rooms,
			facade = b.facade or {},
			beams = b.beams or {},
			nodes = b.nodes,
			mate = nil,
			holds = false,
			balcony = b.balcony,
			heavy = b.heavy,
		}
		table.insert(bodies, body)
		return #bodies
	end

	local function add(m: {
		id: string,
		kind: string,
		name: string,
		storey: number,
		nodes: { number },
		strength: number,
		prep: { string },
		charges: number,
		pos: Vec3,
		stair: string?,
	}, b: {
		size: Vec3,
		mass: number,
		material: string,
		rooms: { string },
		parts: { Part }?,
	})
		local bodyIdx = addBody({
			id = m.id,
			member = m.id,
			kind = m.kind,
			storey = m.storey,
			pos = m.pos,
			size = b.size,
			parts = b.parts,
			mass = b.mass,
			material = b.material,
			rooms = b.rooms,
			nodes = m.nodes,
		})
		local member: Member = {
			id = m.id,
			kind = m.kind,
			name = m.name,
			short = splitFirst(m.name, ","),
			storey = m.storey,
			nodes = m.nodes,
			strength = m.strength,
			prep = m.prep,
			charges = m.charges,
			pos = m.pos,
			body = bodyIdx,
			stair = m.stair,
		}
		table.insert(members, member)
	end

	local function inside(i: number, j: number): boolean
		return i >= 0 and i < nx - 1 and j >= 0 and j < nz - 1
	end

	for s = 0, S - 1 do
		local n = group[s + 1].n
		local H = n * one
		local tall = H - PLATE
		local y0 = levels[s + 1]
		local mid = y0 + tall / 2
		local down = tableData.taper + (1 - tableData.taper) * (floors - group[s + 1].first) / floors

		for i = 0, nx - 2 do
			for j = 0, nz - 2 do
				local rname: string
				if coreAt(i, j) then
					rname = "Stairs and lift"
				elseif s == 0 and j == nz - 2 then
					rname = tableData.hall
				else
					local rIdx = (i + 2 * j + s) % #tableData.rooms
					rname = tableData.rooms[rIdx + 1]
				end
				table.insert(rooms, {
					id = roomId(i, j, s),
					name = rname,
					storey = s,
					x0 = X[i + 1],
					x1 = X[i + 2],
					z0 = Z[j + 1],
					z1 = Z[j + 2],
					y0 = y0,
					y1 = y0 + tall,
				})
			end
		end

		local function roomsAt(bays: { { number } }): { string }
			local out: { string } = {}
			for _, bay in bays do
				local a = bay[1]
				local b = bay[2]
				if inside(a, b) then
					table.insert(out, roomId(a, b, s))
				end
			end
			return out
		end

		local cols = tableData.columns
		if cols then
			for i = 0, nx - 1 do
				for j = 0, nz - 1 do
					if not inCore[node(i, j)] then
						local sides = (if i == 0 or i == nx - 1 then 1 else 0)
							+ (if j == 0 or j == nz - 1 then 1 else 0)
						local c: ColumnSpec
						if sides == 0 then
							c = cols.inner
						elseif sides == 1 then
							c = cols.edge
						else
							c = cols.corner
						end
						local label = LX[i + 1] .. LZ[j + 1]
						add({
							id = string.format("%s-%d", label, s),
							kind = "column",
							name = string.format("%s, %s", label, names[s + 1]),
							storey = s,
							nodes = { node(i, j) },
							strength = c.strength * down,
							prep = { "weaken" },
							charges = 1,
							pos = { X[i + 1], mid, Z[j + 1] },
						}, {
							size = { c.size, tall, c.size },
							mass = cols.mass * n,
							material = "concrete",
							rooms = roomsAt({ { i - 1, j - 1 }, { i, j - 1 }, { i - 1, j }, { i, j } }),
						})
					end
				end
			end
		end

		for _, c in cores do
			local i = c.bay[1]
			local j = c.bay[2]
			local w = X[i + 2] - X[i + 1]
			local D = (Z[j + 2] - Z[j + 1]) / 2
			local t = c.thick
			local cx = (X[i + 1] + X[i + 2]) / 2
			local rows = { j, j + 1 }
			for k = 0, 1 do
				local row = rows[k + 1]
				local dir = if k == 0 then 1 else -1
				local halfName = if k == 0 then "back" else "front"
				add({
					id = string.format("%s%d-%d", c.id, k + 1, s),
					kind = "core",
					name = string.format("%s %s wall, %s", c.name, halfName, names[s + 1]),
					storey = s,
					nodes = { node(i, row), node(i + 1, row) },
					strength = c.strength * down,
					prep = { "weaken" },
					charges = 2,
					stair = string.format("%s-%d", c.stair, s),
					pos = { cx, y0 + H / 2, Z[row + 1] + dir * D / 2 },
				}, {
					size = { w, H, D },
					mass = c.mass * n,
					material = "concrete",
					rooms = { roomId(i, j, s) },
					parts = {
						{ pos = { 0, 0, -dir * (D - t) / 2 }, size = { w, H - 0.02, t } },
						{ pos = { -(w - t) / 2, 0, dir * t / 2 }, size = { t, H - 0.02, D - t } },
						{ pos = { (w - t) / 2, 0, dir * t / 2 }, size = { t, H - 0.02, D - t } },
					},
				})
			end
			local front = members[#members].body
			bodies[front].mate = front - 1
			table.insert(members, {
				id = string.format("%s-%d", c.stair, s),
				kind = "stair",
				name = string.format("Stairs and lift, %s", names[s + 1]),
				short = "Stairs and lift",
				storey = s,
				nodes = {},
				strength = 0,
				prep = { "remove" },
				charges = 0,
				pos = { cx, y0 + H / 2, (Z[j + 1] + Z[j + 2]) / 2 },
				body = front,
				stair = nil,
			})
		end

		local function addWall(
			id: string,
			wname: string,
			mass: number,
			thick: number,
			spot: PartitionSpot,
			kind: string,
			prep: { string },
			charges: number,
			strength: number
		)
			local a = spot.from[1]
			local b = spot.from[2]
			local c = spot.to[1]
			local d = spot.to[2]
			local alongX = a ~= c
			local free = if tableData.columns then 0.7 else 0.1
			local longLen = (if alongX then X[c + 1] - X[a + 1] else Z[d + 1] - Z[b + 1]) - free
			add({
				id = string.format("%s-%d", id, s),
				kind = kind,
				name = string.format("%s, %s", wname, names[s + 1]),
				storey = s,
				nodes = { node(a, b), node(c, d) },
				strength = strength,
				prep = prep,
				charges = charges,
				pos = { (X[a + 1] + X[c + 1]) / 2, mid, (Z[b + 1] + Z[d + 1]) / 2 },
			}, {
				size = if alongX
					then { longLen, tall - 0.06, thick }
					else { thick, tall - 0.06, longLen },
				mass = mass * n,
				material = "brick",
				rooms = roomsAt(if alongX then { { a, b - 1 }, { a, b } } else { { a - 1, b }, { a, b } }),
			})
		end

		for _, w in walls do
			addWall(w.id, w.name, w.mass, w.thick, { from = w.from, to = w.to }, "wall", { "remove", "weaken" }, 1, w.strength * down)
		end
		for _, p in partitions do
			local spot = p.spots[(s % #p.spots) + 1]
			addWall(p.id, p.name, p.mass, p.thick, spot, "partition", { "remove" }, p.charges or 0, p.strength)
		end

		for i = 0, nx - 2 do
			for j = 0, nz - 2 do
				if not coreAt(i, j) then
					local w = X[i + 2] - X[i + 1]
					local d = Z[j + 2] - Z[j + 1]
					local skin = tableData.facade.upper
					local facade: { Facade } = {}
					if i == 0 then
						table.insert(facade, { side = "x-", material = skin })
					end
					if i == nx - 2 then
						table.insert(facade, { side = "x+", material = skin })
					end
					if j == 0 then
						table.insert(facade, { side = "z-", material = skin })
					end
					if j == nz - 2 then
						table.insert(facade, { side = "z+", material = if s == 0 then tableData.facade.ground else skin })
					end
					local grpFirst = group[s + 1].first
					local extra = 0
					if tableData.heavy then
						for _, h in tableData.heavy do
							local inBay = false
							for _, bay in h.bays do
								if bay[1] == i and bay[2] == j then
									inBay = true
									break
								end
							end
							if inBay then
								local cnt = 0
								for _, fl in h.floors do
									if fl >= grpFirst and fl < grpFirst + n then
										cnt += 1
									end
								end
								extra += h.mass * cnt
							end
						end
					end
					local bal = tableData.balconies
					local slabParts: { Part } = { { pos = { 0, 0, 0 }, size = { w - 0.06, PLATE, d - 0.06 } } }
					local hasBalcony = false
					if bal ~= nil then
						for _, fc in facade do
							if fc.side == bal.side then
								hasBalcony = true
								break
							end
						end
						if hasBalcony then
							local sign = if string.sub(bal.side, 2, 2) == "+" then 1 else -1
							local alongX = string.sub(bal.side, 1, 1) == "z"
							local bpos: Vec3 = if alongX
								then { 0, 0, sign * (d + bal.depth) / 2 }
								else { sign * (w + bal.depth) / 2, 0, 0 }
							local bsize: Vec3 = if alongX
								then { w - 0.4, 0.2, bal.depth }
								else { bal.depth, 0.2, d - 0.4 }
							table.insert(slabParts, { pos = bpos, size = bsize })
						end
					end
					addBody({
						id = string.format("F%d-%s%s", s + 1, LX[i + 1], LZ[j + 1]),
						kind = "slab",
						member = nil,
						storey = s,
						pos = { (X[i + 1] + X[i + 2]) / 2, y0 + H - PLATE / 2, (Z[j + 1] + Z[j + 2]) / 2 },
						size = { w - 0.06, PLATE, d - 0.06 },
						parts = slabParts,
						balcony = if hasBalcony then bal else nil,
						heavy = if extra ~= 0 then extra else nil,
						mass = jsRound((w - 0.06) * (d - 0.06) * tableData.floorMass * n) + extra,
						floors = n,
						material = "concrete",
						rooms = { roomId(i, j, s) },
						facade = facade,
						beams = {
							{ side = "x-" },
							{ side = "x+" },
							{ side = "z-" },
							{ side = "z+" },
						},
						nodes = { node(i, j), node(i + 1, j), node(i, j + 1), node(i + 1, j + 1) },
					})
				end
			end
		end
	end

	-- a wall holds the floors at its ends if no column or core does (brick houses)
	local taken: { [number]: boolean } = {}
	for _, m in members do
		if m.kind == "column" or m.kind == "core" then
			for _, nd in m.nodes do
				taken[nd] = true
			end
		end
	end
	for _, b in bodies do
		local holdsWall = false
		if b.kind == "wall" then
			for _, nd in b.nodes do
				if not taken[nd] then
					holdsWall = true
					break
				end
			end
		end
		b.holds = b.kind == "column" or b.kind == "core" or holdsWall
	end

	local grid: Grid = {
		x = X,
		z = Z,
		letters = LX,
		numbers = LZ,
		floors = floors,
		storeys = S,
		levels = levels,
		names = names,
		height = one,
		plate = PLATE,
		floorsPerPiece = g.floorsPerPiece,
	}

	local index: { [string]: number } = {}
	for i, m in members do
		m.short = splitFirst(m.name, ",")
		index[m.id] = i
	end

	local goalOrder: { string } = {}
	if tableData.goalOrder then
		goalOrder = table.clone(tableData.goalOrder)
	else
		for k in tableData.goals do
			table.insert(goalOrder, k)
		end
		table.sort(goalOrder)
	end

	return {
		id = tableData.id,
		name = tableData.name,
		grid = grid,
		members = members,
		bodies = bodies,
		rooms = rooms,
		neighbours = tableData.neighbours,
		zones = tableData.zones,
		goals = tableData.goals,
		goalOrder = goalOrder,
		sides = tableData.sides,
		ties = tableData.ties,
		shockFull = tableData.shockFull,
		prices = tableData.prices,
		index = index,
	}
end

local tables: { [string]: BuildingTable } = {}
local made: { [string]: Building } = {}

local function getBuilding(id: string?): Building
	local key = id or harbourHouse.id
	if not made[key] then
		local t = tables[key]
		if not t then
			error("There is no building called " .. key .. ".")
		end
		made[key] = expand(t)
	end
	return made[key]
end

local function addBuilding(tableData: BuildingTable): Building
	tables[tableData.id] = tableData
	made[tableData.id] = nil
	return getBuilding(tableData.id)
end

addBuilding(harbourHouse :: any)
addBuilding(brickHouse :: any)
addBuilding(pencilOffice :: any)

return {
	floorName = floorName,
	expand = expand,
	addBuilding = addBuilding,
	getBuilding = getBuilding,
}

-- Finished falls. The same plan must give the same fall and the same stars, but Roblox computes a little differently each
-- time. So the server keeps the last recordings, and a plan it has seen before is not computed again.
local Takes = {}
Takes.MOST, Takes.BYTES = 12, 4 * 1024 * 1024 -- recordings (compressed, up to 0.2 MB each); the one used longest ago goes first
Takes.fresh = false -- only for tests on the server: true = compute every time. No request of a client can change it
local kept = {} -- { key, take }, the one used last at the end

--- house, job and plan as text. The order in the lists does not count, and delays count in steps of 0.01 s
function Takes.key(level, job, plan)
	local list = {}
	for _, o in plan.prep do
		table.insert(list, `{o.id} {o.action}`)
	end
	for _, c in plan.charges do
		table.insert(list, `{c.id} {c.type} {math.round(c.delay * 100)}`)
	end
	table.sort(list)
	return `{level} {job} {table.concat(list, ",")}`
end

function Takes.find(key)
	for k, e in kept do
		if e.key == key and not Takes.fresh then
			table.insert(kept, table.remove(kept, k))
			return e.take
		end
	end
	return nil
end

function Takes.keep(key, take)
	for k, e in kept do
		if e.key == key then
			table.remove(kept, k)
			break
		end
	end
	table.insert(kept, { key = key, take = take })
	local bytes = 0
	for k = #kept, 1, -1 do
		bytes += kept[k].take.bytes
		if #kept - k >= Takes.MOST or bytes > Takes.BYTES then
			for _ = 1, k do
				table.remove(kept, 1)
			end
			break
		end
	end
end

return Takes

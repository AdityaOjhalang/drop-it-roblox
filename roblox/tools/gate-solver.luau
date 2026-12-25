--!native
--!optimize 2
-- How long would a fall solver of our own take in Luau? Not a finished solver: the real inner loops on the real pieces.
-- 252 boxes and their joints fall and pile on the ground: point joints, corner-ground contacts, and the usual
-- 15-axis test for pairs of boxes that are near each other. 60 steps per second, 8 rounds per step.
-- tools/bin/luau/luau.exe [--codegen] -O2 roblox/tools/gate-solver.luau
local DATA = require("../studio/gate-data")
local sqrt, abs, min, max = math.sqrt, math.abs, math.min, math.max
local B = DATA.bodies
local N, DT, ROUNDS = #B, 1 / 60, 8
local function arr(v) return table.create(N, v) end
local px, py, pz, qx, qy, qz, qw = arr(0), arr(0), arr(0), arr(0), arr(0), arr(0), arr(1)
local vx, vy, vz, wx, wy, wz = arr(0), arr(0), arr(0), arr(0), arr(0), arr(0)
local hx, hy, hz, im, ii = arr(0), arr(0), arr(0), arr(0), arr(0)
local R = {} -- rotation, 9 numbers per box
for i, b in B do
	px[i], py[i], pz[i] = b.pos[1], b.pos[2] + 0.5, b.pos[3]
	hx[i], hy[i], hz[i] = b.size[1] / 2, b.size[2] / 2, b.size[3] / 2
	im[i] = 1 / b.mass ii[i] = 6 / (b.mass * (hx[i] ^ 2 + hy[i] ^ 2 + hz[i] ^ 2)) -- round inertia is enough for the time test
end
local ja, jb, lx, ly, lz, mx, my, mz = {}, {}, {}, {}, {}, {}, {}, {}
local at = {}
for i, b in B do for _, n in b.nodes do
	local s = if b.kind == "slab" or b.kind == "column" or b.kind == "core" then b.storey else nil
	if not s then continue end
	local top, foot = s * 24 + n, (s - 1) * 24 + n
	for _, l in (if b.kind == "slab" or s == 0 then { top } else { top, foot }) do
		if at[l] and at[l] ~= i then
			local a, x, y, z = at[l], DATA.gridX[n // 4 + 1], (l // 24 + 1) * 3.2, DATA.gridZ[n % 4 + 1]
			local k = #ja + 1
			ja[k], jb[k] = a, i
			lx[k], ly[k], lz[k] = x - B[a].pos[1], y - B[a].pos[2], z - B[a].pos[3]
			mx[k], my[k], mz[k] = x - b.pos[1], y - b.pos[2], z - b.pos[3]
		else at[l] = i end
	end
end end
local J = #ja
local pairsTested, contacts = 0, 0
local ax, ay, az, bx, by, bz = {}, {}, {}, {}, {}, {}
local ci, cx, cy, cz, cp = {}, {}, {}, {}, {}
local function rotate(i, x, y, z)
	local o = i * 9 - 8
	return R[o] * x + R[o + 1] * y + R[o + 2] * z, R[o + 3] * x + R[o + 4] * y + R[o + 5] * z, R[o + 6] * x + R[o + 7] * y + R[o + 8] * z
end
local function overlap(a, b) -- 15-axis test
	local o, p = a * 9 - 8, b * 9 - 8
	local dx, dy, dz = px[b] - px[a], py[b] - py[a], pz[b] - pz[a]
	local ha, hb = { hx[a], hy[a], hz[a] }, { hx[b], hy[b], hz[b] }
	local C, A = table.create(9), table.create(9)
	local T = { dx * R[o] + dy * R[o + 3] + dz * R[o + 6], dx * R[o + 1] + dy * R[o + 4] + dz * R[o + 7], dx * R[o + 2] + dy * R[o + 5] + dz * R[o + 8] }
	for i = 0, 2 do for j = 0, 2 do local c = R[o + i] * R[p + j] + R[o + 3 + i] * R[p + 3 + j] + R[o + 6 + i] * R[p + 6 + j] C[i * 3 + j + 1] = c A[i * 3 + j + 1] = abs(c) + 1e-6 end end
	for i = 0, 2 do if abs(T[i + 1]) > ha[i + 1] + hb[1] * A[i * 3 + 1] + hb[2] * A[i * 3 + 2] + hb[3] * A[i * 3 + 3] then return false end end
	for j = 1, 3 do if abs(T[1] * C[j] + T[2] * C[j + 3] + T[3] * C[j + 6]) > hb[j] + ha[1] * A[j] + ha[2] * A[j + 3] + ha[3] * A[j + 6] then return false end end
	for i = 0, 2 do for j = 0, 2 do
		local i1, i2, j1, j2 = (i + 1) % 3, (i + 2) % 3, (j + 1) % 3, (j + 2) % 3
		if abs(T[i2 + 1] * C[i1 * 3 + j + 1] - T[i1 + 1] * C[i2 * 3 + j + 1]) > ha[i1 + 1] * A[i2 * 3 + j + 1] + ha[i2 + 1] * A[i1 * 3 + j + 1] + hb[j1 + 1] * A[i * 3 + j2 + 1] + hb[j2 + 1] * A[i * 3 + j1 + 1] then return false end
	end end
	return true
end
local touching = 0
local function step()
	for i = 1, N do
		vy[i] -= 9.81 * DT
		local x, y, z, w, o = qx[i], qy[i], qz[i], qw[i], i * 9 - 8
		R[o], R[o + 1], R[o + 2] = 1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)
		R[o + 3], R[o + 4], R[o + 5] = 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)
		R[o + 6], R[o + 7], R[o + 8] = 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)
	end
	-- boxes near each other: sorted along x
	local order = {}
	for i = 1, N do order[i] = i end
	local r = {} for i = 1, N do r[i] = hx[i] + 0.3 * hy[i] end
	table.sort(order, function(a, b) return px[a] - r[a] < px[b] - r[b] end)
	for k = 1, N do local a = order[k] for l = k + 1, N do local b = order[l]
		if px[b] - r[b] > px[a] + r[a] then break end
		if abs(py[a] - py[b]) < hy[a] + hy[b] + 0.4 and abs(pz[a] - pz[b]) < hz[a] + hz[b] + 0.3 then pairsTested += 1 if overlap(a, b) then touching += 1 end end
	end end
	-- corners in the ground
	local n = 0
	for i = 1, N do if py[i] < hx[i] + hy[i] + hz[i] then for c = 0, 7 do
		local x, y, z = rotate(i, (c % 2 * 2 - 1) * hx[i], (c // 2 % 2 * 2 - 1) * hy[i], (c // 4 * 2 - 1) * hz[i])
		if py[i] + y < 0.02 then n += 1 ci[n], cx[n], cy[n], cz[n], cp[n] = i, x, y, z, 0 end
	end end end
	contacts = max(contacts, n)
	for k = 1, J do
		ax[k], ay[k], az[k] = rotate(ja[k], lx[k], ly[k], lz[k])
		bx[k], by[k], bz[k] = rotate(jb[k], mx[k], my[k], mz[k])
	end
	for _ = 1, ROUNDS do
		for k = 1, J do
			local a, b, x1, y1, z1, x2, y2, z2 = ja[k], jb[k], ax[k], ay[k], az[k], bx[k], by[k], bz[k]
			local ex = vx[b] + wy[b] * z2 - wz[b] * y2 - vx[a] - wy[a] * z1 + wz[a] * y1 + (px[b] + x2 - px[a] - x1) * 12
			local ey = vy[b] + wz[b] * x2 - wx[b] * z2 - vy[a] - wz[a] * x1 + wx[a] * z1 + (py[b] + y2 - py[a] - y1) * 12
			local ez = vz[b] + wx[b] * y2 - wy[b] * x2 - vz[a] - wx[a] * y1 + wy[a] * x1 + (pz[b] + z2 - pz[a] - z1) * 12
			local ia, ib, m = ii[a], ii[b], im[a] + im[b]
			-- 3 x 3 matrix, solved exactly
			local k11, k22, k33 = m + ia * (y1 * y1 + z1 * z1) + ib * (y2 * y2 + z2 * z2), m + ia * (x1 * x1 + z1 * z1) + ib * (x2 * x2 + z2 * z2), m + ia * (x1 * x1 + y1 * y1) + ib * (x2 * x2 + y2 * y2)
			local k12, k13, k23 = -ia * x1 * y1 - ib * x2 * y2, -ia * x1 * z1 - ib * x2 * z2, -ia * y1 * z1 - ib * y2 * z2
			local c1, c2, c3 = k22 * k33 - k23 * k23, k13 * k23 - k12 * k33, k12 * k23 - k13 * k22
			local d = -1 / (k11 * c1 + k12 * c2 + k13 * c3)
			local jx = d * (c1 * ex + c2 * ey + c3 * ez)
			local jy = d * (c2 * ex + (k11 * k33 - k13 * k13) * ey + (k12 * k13 - k11 * k23) * ez)
			local jz = d * (c3 * ex + (k12 * k13 - k11 * k23) * ey + (k11 * k22 - k12 * k12) * ez)
			vx[a] -= jx * im[a] vy[a] -= jy * im[a] vz[a] -= jz * im[a]
			vx[b] += jx * im[b] vy[b] += jy * im[b] vz[b] += jz * im[b]
			wx[a] -= (y1 * jz - z1 * jy) * ia wy[a] -= (z1 * jx - x1 * jz) * ia wz[a] -= (x1 * jy - y1 * jx) * ia
			wx[b] += (y2 * jz - z2 * jy) * ib wy[b] += (z2 * jx - x2 * jz) * ib wz[b] += (x2 * jy - y2 * jx) * ib
			-- the corner resists bending, up to a limit
			local ux, uy, uz = wx[b] - wx[a], wy[b] - wy[a], wz[b] - wz[a]
			local s = 1 / (ia + ib)
			local l = sqrt(ux * ux + uy * uy + uz * uz) * s
			if l > 0.8 then s *= 0.8 / l end
			wx[a] += ux * s * ia wy[a] += uy * s * ia wz[a] += uz * s * ia
			wx[b] -= ux * s * ib wy[b] -= uy * s * ib wz[b] -= uz * s * ib
		end
		for k = 1, n do
			local i, x, y, z = ci[k], cx[k], cy[k], cz[k]
			local v = vy[i] + wz[i] * x - wx[i] * z
			local m = im[i] + ii[i] * (x * x + z * z)
			local old = cp[k]
			cp[k] = max(0, old - (v + min(0, py[i] + y) * 6) / m)
			local p = cp[k] - old
			vy[i] += p * im[i] wx[i] -= z * p * ii[i] wz[i] += x * p * ii[i]
			local f = min(1, 0.7 * cp[k] * m / (abs(vx[i]) + abs(vz[i]) + 1e-6)) * 0.5
			vx[i] -= vx[i] * f vz[i] -= vz[i] * f
		end
	end
	for i = 1, N do
		px[i] += vx[i] * DT py[i] += vy[i] * DT pz[i] += vz[i] * DT
		local x, y, z, w, a, b, c = qx[i], qy[i], qz[i], qw[i], wx[i] * DT / 2, wy[i] * DT / 2, wz[i] * DT / 2
		x, y, z, w = x + a * w + b * z - c * y, y + b * w + c * x - a * z, z + c * w + a * y - b * x, w - a * x - b * y - c * z
		local l = 1 / sqrt(x * x + y * y + z * z + w * w)
		qx[i], qy[i], qz[i], qw[i] = x * l, y * l, z * l, w * l
	end
end
local t0, worst = os.clock(), 0
local STEPS = 480
for _ = 1, STEPS do local s = os.clock() step() worst = max(worst, os.clock() - s) end
local all = os.clock() - t0
local low, high = 1e9, -1e9
for i = 1, N do low = min(low, py[i]) high = max(high, py[i]) end
print(string.format("%d boxes, %d joints, %d steps (%.0f s of fall): %.0f ms, %.2f ms per step, longest %.1f ms. Per step %.0f near pairs, %.0f touching, at most %d ground contacts. Heights %.1f to %.1f, sum %.9f", N, J, STEPS, STEPS / 60, all * 1000, all * 1000 / STEPS, worst * 1000, pairsTested / STEPS, touching / STEPS, contacts, low, high, px[7] + py[99] + pz[200]))

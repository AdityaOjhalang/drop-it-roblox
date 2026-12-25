-- Test of the whole game with real clients: keeps what the physics really did, lets client 1 fire and client 2 press Again.
local HTTP, Test, Players = game:GetService("HttpService"), game:GetService("StudioTestService"), game:GetService("Players")
local RepS = game:GetService("ReplicatedStorage")
local Fall = require(game:GetService("ServerScriptService"):WaitForChild("DropIt"):WaitForChild("Fall"))
local args = HTTP:JSONDecode(Test:GetTestArgs())
require(game:GetService("ServerScriptService").DropIt:WaitForChild("Takes")).fresh = args.fresh == true -- measure a new computation each time
local true_ = {}
local run = Fall.run
Fall.run = function(plan, o)
	local shot = o.onShot
	local mine = { pictures = {}, plan = #true_ + 1 }
	table.insert(true_, mine)
	o.onShot = function(t, poses)
		local s = {}
		for i, cf in poses do
			local p = cf * Vector3.new(1, 1, 1)
			s[i] = string.format("%d,%d,%d", math.round(p.X * 100), math.round(p.Y * 100), math.round(p.Z * 100))
		end
		table.insert(mine.pictures, { t = t, p = table.concat(s, " ") })
		shot(t, poses)
	end
	-- a weak server: 2 s after the button every step takes 0.12 s longer. It has already promised when the fall begins
	local slow = args.slow and task.spawn(function()
		task.wait(2)
		while true do
			local t = os.clock()
			while os.clock() - t < 0.12 do end
			task.wait()
		end
	end)
	if args.exposed then -- the variant "far away without the server camera and with a player there"
		o.parent = workspace
		local root = Players:GetPlayers()[1].Character.HumanoidRootPart
		root.Anchored = true
		root.CFrame = CFrame.new(o.origin + Vector3.new(0, 60, 80))
	end
	if args.slowstart then -- a cold server: 2.5 s before the hidden house stands
		local t = os.clock()
		while os.clock() - t < 2.5 do end
	end
	if args.boom and mine.plan == 1 then
		o.onShot = function() error("boom (test)") end
		local ok = pcall(run, plan, o)
		print("DROPIT check a failed run throws:", if not ok then "yes" else "no")
		print("DROPIT check nothing hidden stays:", if not o.parent:FindFirstChild("HiddenRun") then "yes" else "no")
		o.onShot = function(t, poses)
			local s = {}
			for i, cf in poses do
				local p = cf * Vector3.new(1, 1, 1)
				s[i] = string.format("%d,%d,%d", math.round(p.X * 100), math.round(p.Y * 100), math.round(p.Z * 100))
			end
			table.insert(mine.pictures, { t = t, p = table.concat(s, " ") })
			shot(t, poses)
		end
	end
	local r = run(plan, o)
	if slow then task.cancel(slow) end
	mine.how, mine.absent, mine.fall, mine.compute, mine.freeze, mine.freezes = r.result.how, r.absent, r.fallTime, r.computeTime, r.longestFrame, r.freezes
	return r
end
local function send(id, what)
	local s = HTTP:JSONEncode(what)
	local n = math.ceil(#s / 900)
	for k = 1, n do
		print(`DROPIT J {id} {k} {n} {s:sub(k * 900 - 899, k * 900)}`)
		if k % 40 == 0 then task.wait() end
	end
end
local net = Instance.new("RemoteEvent") net.Name = "GameTest" net.Parent = RepS
local done = 0
net.OnServerEvent:Connect(function(player, what, ...) if what == "done" then done += 1 else print("DROPIT client", player.Name, what, ...) end end)
while #Players:GetPlayers() < args.players do task.wait(0.2) end
task.wait(6)
local list = Players:GetPlayers()
table.sort(list, function(a, b) return a.Name < b.Name end)
local function round(player, what, number, second)
	done = 0
	print("DROPIT", player.Name, what, number or "", second or "")
	local t = os.clock()
	net:FireAllClients("round", player.Name, what, number, second)
	while done < #Players:GetPlayers() and os.clock() - t < 80 do task.wait(0.2) end
	if done < #Players:GetPlayers() then print("DROPIT only", done, "clients finished") end
	task.wait(1)
end
do
	local starter, hum = game:GetService("StarterPlayer"), list[1].Character:FindFirstChildOfClass("Humanoid")
	print("DROPIT check jump height as in Roblox:", if not starter.CharacterUseJumpPower and not hum.UseJumpPower and math.abs(hum.JumpHeight - 7.2) < 0.01 then "yes" else "no")
end
if args.race then
	net:FireAllClients("race", list[1].Name)
	local t = os.clock()
	while done < #list and os.clock() - t < 120 do task.wait(0.2) end
	Test:EndTest("done")
	return
end
-- entry and plan of shared/Offers. Another player than the one who fires chooses the house. Nobody can change it during a fall
local entry = 1
for n, k in args.plans do
	if k[1] ~= entry then
		done = 0
		net:FireAllClients("pick", list[#list].Name, k[1])
		local t = os.clock()
		while done < #list and os.clock() - t < 10 do task.wait(0.1) end
		print(`DROPIT check choice {k[1]} reached all players:`, if done >= #list then "yes" else "no")
		entry = k[1]
		task.wait(1)
	end
	if n <= 2 then
		task.delay(3, function() net:FireAllClients("disturb", list[#list].Name, entry) end)
	end
	local before = #true_
	round(list[1], "fire", k[1], k[2])
	send(`true{n}`, { kind = "true", number = n, run = true_[#true_] })
	round(list[math.min(2, #list)], "again")
	print(`DROPIT check fall {n} started once and could not be changed on the way:`, if #true_ == before + 1 then "yes" else "no")
end
-- the same plan again: the last one at once, and the first one after another house stood here. Nothing may be computed
if args.twice then
	for _, k in { args.plans[#args.plans], args.plans[1] } do
		if k[1] ~= entry then
			done = 0
			net:FireAllClients("pick", list[#list].Name, k[1])
			local t = os.clock()
			while done < #list and os.clock() - t < 10 do task.wait(0.1) end
			entry = k[1]
			task.wait(1)
		end
		local before = #true_
		round(list[1], "fire", k[1], k[2])
		print(`DROPIT check plan {k[1]}.{k[2]} again was not computed again:`, if #true_ == before then "yes" else "no")
	end
end
if args.rude then
	local before = #true_
	net:FireAllClients("rude", list[#list].Name, entry)
	task.wait(26)
	print("DROPIT falls started by rude messages:", #true_ - before)
end
if args.late then
	Test:AddPlayers(1)
	local t = os.clock()
	while #Players:GetPlayers() <= #list and os.clock() - t < 40 do task.wait(0.5) end
	task.wait(8)
	net:FireAllClients("look")
	task.wait(4)
end
Test:EndTest("done")

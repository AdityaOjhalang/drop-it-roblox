-- The referee for tools/party-game.mjs: starts the clients' roles, checks who is where at the bang, ends the test.
local HTTP, Test, Players, RepS = game:GetService("HttpService"), game:GetService("StudioTestService"), game:GetService("Players"), game:GetService("ReplicatedStorage")
local args = HTTP:JSONDecode(Test:GetTestArgs())
local mark = Instance.new("Folder")
mark.Name = "PartyTest"
mark:SetAttribute("slow", args.players)
mark:SetAttribute("pusher", "Player1")
mark:SetAttribute("lag", args.lag or 0) -- this player is slow during the first fall
mark:SetAttribute("idle", args.idle or 0) -- this player does nothing at all
mark:SetAttribute("tries", args.tries)
mark:SetAttribute("nonsense", args.hard and 1 or 0) -- this player's device also sends rubbish
mark.Parent = RepS
local Plans = require(RepS:WaitForChild("Party"):WaitForChild("Plans"))
local Fall = require(game:GetService("ServerScriptService"):WaitForChild("DropIt"):WaitForChild("Fall"))
local run, falls, over = Fall.run, 0, 0
local started = os.clock()
Fall.run = function(plan, o)
	falls += 1
	local n = falls
	local list = {}
	for _, c in plan.charges do table.insert(list, c.id) end
	print(`DROPIT fall {n} {plan.building} {#list} bombs after {string.format("%.1f", os.clock() - started)} s: {table.concat(list, " ")}`)
	if args.boom >= n then -- the one before the plunger, and the second try after it
		task.wait(4)
		error("boom (test)")
	end
	local r = run(plan, o)
	print(`DROPIT computed {n}: {r.result.how} {string.format("%.0f %% down, fall %.1f s in %.1f s, longest stop %.2f s, %d stops", r.result.fallenPct, r.fallTime, r.computeTime, r.longestFrame, r.freezes)}`)
	return r
end
game:GetService("LogService").MessageOut:Connect(function(text) -- the line of each round
	if text:sub(1, 12) == "Party round " then
		print("DROPIT " .. text)
		over += 1
		print(`DROPIT memory Server round {over}: {math.round(game:GetService("Stats"):GetTotalMemoryUsageMb())} MB, {#workspace:GetDescendants()} things`)
		if over >= args.rounds then
			task.wait(11)
			Test:EndTest("done")
		end
	end
end)
-- who is inside the line while pieces fall? Looked at from the server, from 0.3 s after the first bang on
local houseNo = 1
local state = game:GetService("ServerScriptService").Party.Main
state:GetAttributeChangedSignal("phase"):Connect(function()
	local phase = state:GetAttribute("phase")
	houseNo = state:GetAttribute("house")
	if phase == "place" then
		started = os.clock()
		if args.change and over == 1 then
			task.wait(6)
			local list = Players:GetPlayers()
			table.sort(list, function(a, b) return a.Name < b.Name end)
			print("DROPIT leaves:", list[#list].Name)
			list[#list]:Kick("test")
			task.wait(3)
			print("DROPIT one joins")
			Test:AddPlayers(1)
		end
	end
	if args.hard and phase == ({ "place", "plunger", "run", "fall", "result", "next" })[(over + (if phase == "result" or phase == "next" then -1 else 0)) % 6 + 1] then
		task.spawn(function() -- in every round one leaves and one comes, each time in another phase
			task.wait(1)
			local list = Players:GetPlayers()
			table.sort(list, function(a, b) return a.UserId < b.UserId end)
			for k = #list, 1, -1 do
				if list[k].Name ~= "Player1" then
					print(`DROPIT leaves: {list[k].Name} in phase {phase}`)
					list[k]:Kick("test")
					break
				end
			end
			print("DROPIT one joins, asked in phase " .. phase)
			Test:AddPlayers(1)
		end)
	end
	if phase == "fall" then
		local since = workspace:GetServerTimeNow()
		task.wait(0.4)
		local inside, site = {}, Plans.site(houseNo)
		while state:GetAttribute("phase") == "fall" do
			for _, p in Players:GetPlayers() do
				local r = p.Character and p.Character:FindFirstChild("HumanoidRootPart")
				if r and Plans.inside(site.line, r.Position, -4) then
					inside[p.Name] = (inside[p.Name] or 0) + 0.1
					print(`DROPIT {p.Name} at {r.Position}, {string.format("%.2f", workspace:GetServerTimeNow() - since)} s after the fall began`)
				end
			end
			task.wait(0.1)
		end
		local list = {}
		for name, s in inside do table.insert(list, `{name} {string.format("%.1f s", s)}`) end
		print(`DROPIT check nobody inside the line during the fall: {if #list == 0 then "yes" else "no, " .. table.concat(list, ", ")}`)
	end
end)

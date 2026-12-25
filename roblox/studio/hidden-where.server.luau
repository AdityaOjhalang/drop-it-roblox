-- Test: where can the fall be computed so that the players do not get it? Two real clients watch and report.
local HTTP, Test, Players, RS = game:GetService("HttpService"), game:GetService("StudioTestService"), game:GetService("Players"), game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("DropIt")
local Fall = require(Shared.Parent:WaitForChild("Fall"))
local plan = require(Shared.Examples).fold()
workspace.Gravity = Fall.G * Fall.K * 4
local net = Instance.new("RemoteEvent") net.Name = "WhereNet"
local echo = Instance.new("RemoteFunction") echo.Name = "WhereEcho"
echo.OnServerInvoke = function() return true end
net.Parent, echo.Parent = Shared.Parent, Shared.Parent
local reports, ready = {}, 0
net.OnServerEvent:Connect(function(player, what, data)
	if what == "ready" then ready += 1 else data.player = player.Name table.insert(reports, data) end
end)
while ready < 2 do task.wait(0.1) end
task.wait(3)
local list = Players:GetPlayers()
table.sort(list, function(a, b) return a.Name < b.Name end)
local function round(name, origin, parent, cheat, client)
	if Test:GetTestArgs() ~= "" and not name:find(Test:GetTestArgs(), 1, true) then return end
	table.clear(reports)
	print("DROPIT round", name)
	for k, p in list do net:FireClient(p, "start", { origin = origin, visit = cheat and k == 2, compute = client and k == 1 }) end
	task.wait(if cheat then 3 else 1)
	local run
	if client then
		task.wait(9)
	else
		run = Fall.run(plan, { parent = parent, origin = origin })
	end
	net:FireAllClients("stop")
	local t = os.clock()
	while #reports < 2 and os.clock() - t < 8 do task.wait(0.1) end
	local s = HTTP:JSONEncode({ name = name, reports = reports, how = run and run.result.how, compute = run and run.computeTime, longest = run and run.longestFrame, freezes = run and run.freezes })
	print(`DROPIT J {name} 1 1 {s}`)
	task.wait(2)
end
local cam = Instance.new("Camera") cam.Name = "ServerOnly" cam.Parent = workspace

round("near", Vector3.new(0, 0, -300), workspace)
round("far", Vector3.new(0, 0, 8000), workspace)
round("far-visitor", Vector3.new(0, 0, 8000), workspace, true)
round("camera", Vector3.new(0, 0, -300), cam)
round("camera-visitor", Vector3.new(0, 0, 8000), cam, true)
round("client-far", Vector3.new(0, 0, 8000), nil, false, true)
round("client-near", Vector3.new(0, 0, -300), nil, false, true)
Test:EndTest("done")

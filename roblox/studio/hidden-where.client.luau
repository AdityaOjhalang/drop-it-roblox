local RS, Stats, Players = game:GetService("RunService"), game:GetService("Stats"), game:GetService("Players")
local RepS = game:GetService("ReplicatedStorage")
local net, echo = RepS:WaitForChild("WhereNet"), RepS:WaitForChild("WhereEcho")
local on, data, last = false, nil, 0
RS.Heartbeat:Connect(function(dt)
	local now = os.clock()
	if on then
		data.frame = math.max(data.frame, now - last)
		data.frames += 1
		data.kb += Stats.DataReceiveKbps * dt
		data.physicsKb += Stats.PhysicsReceiveKbps * dt
	end
	last = now
end)
local function find()
	local most = 0
	for _, d in workspace:GetDescendants() do
		if d.Name == "HiddenRun" and not d:GetAttribute("Mine") then
			for _, p in d:GetDescendants() do if p:IsA("BasePart") then most += 1 end end
		end
	end
	return most
end
net.OnClientEvent:Connect(function(what, o)
	if what == "stop" then on = false net:FireServer("report", data) return end
	data = { frame = 0, frames = 0, kb = 0, physicsKb = 0, seen = 0, ping = 0, containers = 0 }
	on = true
	local mine = data
	task.spawn(function() while on and data == mine do mine.seen = math.max(mine.seen, find()) task.wait(0.5) end end)
	task.spawn(function() while on and data == mine do local t = os.clock() echo:InvokeServer() mine.ping = math.max(mine.ping, os.clock() - t) task.wait() end end)
	local root = Players.LocalPlayer.Character and Players.LocalPlayer.Character:FindFirstChild("HumanoidRootPart")
	if root then root.Anchored = false root.CFrame = CFrame.new(if o.visit then o.origin + Vector3.new(0, 30, 90) else Vector3.new(0, 5, 150)) root.Anchored = o.visit or false end
	if o.compute then
		local Fall = require(RepS:WaitForChild("Fall"))
		workspace.Gravity = Fall.G * Fall.K * 4
		local folder = Instance.new("Folder") folder.Parent = workspace
		folder.DescendantAdded:Connect(function(d) if d.Name == "HiddenRun" then d:SetAttribute("Mine", true) end end)
		local run = Fall.run(require(RepS.DropIt.Examples).fold(), { parent = folder, origin = o.origin, own = false })
		mine.compute = run.computeTime mine.how = run.result.how mine.longest = run.longestFrame
	end
end)
if not game:IsLoaded() then game.Loaded:Wait() end
net:FireServer("ready")

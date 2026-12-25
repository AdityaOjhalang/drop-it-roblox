-- Probe: do physics run while the screen is locked?
local RS = game:GetService("RunService")
if RS:IsRunning() then return end
task.wait(3)
print("DROPIT start edit", RS:IsEdit())
local m = Instance.new("Model") m.Name = "Probe"
local base = Instance.new("Part") base.Size = Vector3.new(400,2,400) base.Position = Vector3.new(0,-1,0) base.Anchored = true base.Parent = m
local n = 0
for x=0,7 do for z=0,7 do for y=0,9 do
	local p = Instance.new("Part") p.Size = Vector3.new(4,3,4) p.Position = Vector3.new(x*4.5+(y%2), 4+y*4, z*4.5) p.Parent = m n += 1
end end end
m.Parent = workspace
RS:Run()
local t0, beats, maxdt = os.clock(), 0, 0
local top = m:GetChildren()[11]
local y0 = top.Position.Y
while os.clock()-t0 < 8 do local dt = RS.Heartbeat:Wait() beats += 1 maxdt = math.max(maxdt, dt) end
local moved, asleep = 0, 0
for _,p in m:GetChildren() do if not p.Anchored then if p.AssemblyLinearVelocity.Magnitude > 0.1 then moved += 1 else asleep += 1 end end end
print(string.format("DROPIT parts %d beats %d in 8s (%.1f/s) maxdt %.3f top y %.1f -> %.1f moving %d resting %d physfps %.1f", n, beats, beats/8, maxdt, y0, top.Position.Y, moved, asleep, workspace:GetRealPhysicsFPS()))
RS:Stop()

-- Ends the smoke test of tools/party-smoke.mjs when the client is done.
local done = Instance.new("RemoteEvent")
done.Name = "SmokeDone"
done.Parent = game:GetService("ReplicatedStorage")
done.OnServerEvent:Connect(function()
	task.wait(1)
	game:GetService("StudioTestService"):EndTest("done")
end)

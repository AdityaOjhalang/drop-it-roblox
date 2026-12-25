--!strict
local Probe = require("../shared/Probe")
assert(Probe.sum(0.1, 0.2) == 0.1 + 0.2)
print("smoke ok")
return "done"

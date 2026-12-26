-- Step 5 fills this: built-in sounds of Studio. Until then it is silent, as it is when a file is missing.
local Sound = {}
function Sound.phase(_name, _data) end
function Sound.at(_name, _position) end
return Sound

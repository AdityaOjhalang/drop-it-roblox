#!/bin/sh
# types, tests, the game release/DropIt.rbxl (party.project.json) and the measuring place out/DropItTest.rbxl.  sh roblox/check.sh
cd "$(dirname "$0")" || exit 1
B=../tools/bin
"$B/luau/luau-analyze.exe" shared test && for t in test/*.luau; do "$B/luau/luau.exe" "$t" || exit 1; done && "$B/rojo/rojo.exe" build -o out/DropItTest.rbxl && "$B/rojo/rojo.exe" build party.project.json -o ../release/DropIt.rbxl

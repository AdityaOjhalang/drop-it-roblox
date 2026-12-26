#!/bin/sh
# types, tests, the game release/DropIt.rbxl (party.project.json) and the measuring place out/DropItTest.rbxl.  sh roblox/check.sh
# The game is built from the last commit, not from files somebody is working on.
cd "$(dirname "$0")" || exit 1
B=../tools/bin
"$B/luau/luau-analyze.exe" shared test && for t in test/*.luau; do "$B/luau/luau.exe" "$t" || exit 1; done && "$B/rojo/rojo.exe" build -o out/DropItTest.rbxl && rm -rf out/head && mkdir -p out/head && (cd .. && git archive HEAD roblox/party roblox/shared roblox/server roblox/client roblox/party.project.json) | tar -x -C out/head && "$B/rojo/rojo.exe" build out/head/roblox/party.project.json -o ../release/DropIt.rbxl

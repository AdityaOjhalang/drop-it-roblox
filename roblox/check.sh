#!/bin/sh
# types, tests, place file release/DropIt.rbxl.  sh roblox/check.sh
cd "$(dirname "$0")" || exit 1
B=../tools/bin
"$B/luau/luau-analyze.exe" shared test && for t in test/*.luau; do "$B/luau/luau.exe" "$t" || exit 1; done && "$B/rojo/rojo.exe" build -o ../release/DropIt.rbxl

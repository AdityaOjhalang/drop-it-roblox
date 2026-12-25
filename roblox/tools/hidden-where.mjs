// node roblox/tools/hidden-where.mjs [round]   a test server with two clients: who gets the hidden parts, who feels the freezes?
import fs from 'node:fs';
import path from 'node:path';
import { RAW, ROBLOX, place, studio } from './studio-lib.mjs';
const at = (f) => ({ $path: path.join(ROBLOX, f) });
const file = place('hidden-where', (t) => { t.ReplicatedStorage.Fall = at('server/Fall.luau'); t.ServerScriptService = { Test: at('studio/hidden-where.server.luau') }; t.StarterPlayer.StarterPlayerScripts = { Test: at('studio/hidden-where.client.luau') }; return t; });
const r = await studio(file, { players: 2, minutes: 5, args: process.argv[2] ?? '' });
fs.writeFileSync(path.join(RAW, `hidden-where${process.argv[2] ?? ''}.json`), JSON.stringify(r, null, 1));

for (const x of r.results) { console.log(x.name, x.how ?? '', x.compute?.toFixed(1), 's, server longest', ((x.longest ?? 0) * 1000).toFixed(0), 'ms'); for (const p of x.reports) console.log('   ', p.player, 'hidden parts seen', p.seen, 'longest frame', (p.frame * 1000).toFixed(0), 'ms, frames', p.frames, 'longest wait for the server', (p.ping * 1000).toFixed(0), 'ms, received', p.kb.toFixed(0), '+', p.physicsKb.toFixed(0), 'KB (physics)', p.how ?? '', p.compute?.toFixed(1) ?? ''); }

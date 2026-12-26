// Look, Hud, Sound and Blast of the party version in a real Studio client, without the game itself.
//   (from pro/)  node tools/turn.mjs node ../roblox/tools/party-smoke.mjs
import fs from 'node:fs';
import path from 'node:path';
import { place, studio, ROBLOX } from './studio-lib.mjs';
const at = (p) => ({ $path: path.join(ROBLOX, p) });
const file = place('party-smoke', (tree) => {
  delete tree.Lighting.Sky;
  delete tree.ServerScriptService.DropIt;
  tree.ServerScriptService.Smoke = at('studio/party-smoke.server.luau');
  const scripts = { $className: 'Folder', Smoke: at('studio/party-smoke.client.luau'), House: at('client/House.luau'), Playback: at('client/Playback.luau'), Style: at('party/shared/Style.luau') };
  for (const n of ['Look', 'Street', 'Blast', 'Sound', 'Hud', 'HudLayout']) scripts[n] = at(`party/client/${n}.luau`);
  tree.StarterPlayer.StarterPlayerScripts = { DropIt: scripts };
  return tree;
});
// the particle pictures ship with Studio: look for each one the style names
const textures = path.join(process.env.LOCALAPPDATA, 'Roblox/Versions/version-f5b76192db064e09/content/textures/particles');
const named = [...new Set([...fs.readFileSync(path.join(ROBLOX, 'party/shared/Style.luau'), 'utf8').matchAll(/tex = "(\w+)"/g)].map((m) => m[1]))];
for (const n of [...named, 'smoke_main']) if (!fs.existsSync(path.join(textures, `${n}.dds`))) console.log('MISSING texture', n);
console.log('textures named in Style:', named.join(' '));
const r = await studio(file, { players: 1, minutes: 6 });
const own = r.trouble.filter((l) => !/CoreGui|CorePackages|builtin_|cloud_/.test(l) && /PartyHud|DropIt|Look|Blast|Sound|Hud|Street|Playback|House|Smoke/.test(l));
if (own.length) console.log(own.slice(0, 20).join('\n'));
process.exitCode = r.error ? 1 : 0;

// Runs a Luau file outside Studio, with require("./X") and require("../X") like in Roblox. WebAssembly, nothing installed.
//   node --permission --allow-fs-read=.. tools/luau.mjs test/smoke.luau      (from roblox/)
// It compiles and runs. It does NOT check the --!strict types: only Studio does that.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LuauState } from 'luau-web';

const list = (file, seen = new Map()) => { // all modules, by the way they are written
  file = resolve(file); if (seen.has(file)) return seen;
  const src = readFileSync(file, 'utf8'); seen.set(file, null);
  const code = src.replace(/\brequire\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g, (_, p) => {
    const f = resolve(join(dirname(file), p + '.luau')); list(f, seen); return `__load(${JSON.stringify(f.replaceAll('\\', '/'))})`;
  });
  seen.set(file, code); return seen;
};
export async function runLuau(file, input = '') { // the file returns a string (or nothing); input is the global INPUT
  const files = list(file), state = await LuauState.createAsync({ INPUT: input });
  // each module becomes a function in one chunk: no loadstring inside Luau needed
  const parts = [...files].map(([f, code]) => `__src[${JSON.stringify(f.replaceAll('\\', '/'))}] = function()\n${code.replace(/^--!\w+.*$/gm, '')}\nend`);
  const all = `local __src, __done = {}, {}\nlocal function __load(p) if __done[p] == nil then __done[p] = { __src[p]() } end return __done[p][1] end\n${parts.join('\n')}\nreturn __load(${JSON.stringify(resolve(file).replaceAll('\\', '/'))})`;
  const out = await state.loadstring(all, 'main')();
  return Array.isArray(out) ? out[0] : out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const out = await runLuau(process.argv[2]); if (out !== undefined) console.log(out);
}

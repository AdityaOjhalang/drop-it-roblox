// index.html + src/main.js -> ../release/drop-it-pro.html: one file.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

process.chdir(dirname(fileURLToPath(import.meta.url)));
const LIMIT = 15 * 1024 * 1024, out = process.argv[2] ?? '../release/drop-it-pro.html'; // another place: for tests

// the physics, zipped: see src/unzip.js
const zipped = { name: 'zipped', setup(b) { b.onLoad({ filter: /rapier3d-deterministic-compat[\\/]dist[\\/]rapier\.mjs$/ }, ({ path }) => {
  let n = 0;
  const contents = readFileSync(path, 'utf8').replace(/([\w$]+\.toByteArray\()"(AGFzbQ[\w+/=]+)"\)\.buffer/, (_, call, text) => { n++; return `yield unzip(${call}"${gzipSync(Buffer.from(text, 'base64'), { level: 9 }).toString('base64')}"))`; });
  if (n !== 1) throw new Error('the physics looks different from what build.mjs expects');
  return { contents: `import { unzip } from '${fileURLToPath(new URL('src/unzip.js', import.meta.url)).replaceAll('\\', '/')}';\n${contents}`, loader: 'js' };
}); } };
// Everything is inside the file (three, the physics, the textures), so it opens by double click without a network.
const { outputFiles } = await build({ entryPoints: ['src/main.js'], plugins: [zipped], bundle: true, minify: !process.env.PLAIN, format: 'esm', target: 'es2022', write: false, loader: { '.jpg': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl' }, legalComments: 'none' });
const code = outputFiles[0].text.replaceAll('</script', '<\\/script');
// The licences of what is inside go with every copy, as MIT and Apache-2.0 ask.
const licences = [['three', 'licences/three.txt'], ['rapier', 'licences/rapier.txt'], ['fflate', 'licences/fflate.txt'], ['Archivo Black and Rubik (fonts)', 'assets/fonts/OFL.txt']].map(([name, file]) => `${name}\n\n${readFileSync(file, 'utf8')}`).join('\n\n----------\n\n');
// The letters too: the style sheet names the files, the built page holds them.
const faces = (html) => html.replace(/url\((assets\/fonts\/[\w-]+\.(woff2|ttf))\)/g, (_, file, kind) => `url(data:font/${kind};base64,${readFileSync(file).toString('base64')})`);
// and the first picture, so that it stands there before any code runs
const stills = (html) => html.replace(/(src|srcset)="(assets\/start_\w+\.webp)"/g, (_, at, file) => `${at}="data:image/webp;base64,${readFileSync(file).toString('base64')}"`);
const page = stills(faces(readFileSync('index.html', 'utf8'))).replace('<script type="module" src="src/main.js"></script>', () => `<script type="text/plain" id="licences">${licences}</script>\n<script type="module">await new Promise((ok) => { requestAnimationFrame(() => setTimeout(ok)); setTimeout(ok, 300); }); // the first picture is painted before the game starts\n${code}</script>`);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, page);
const size = Buffer.byteLength(page);
console.log(`${out}  ${(size / 1024).toFixed(1)} KB`);
if (size > LIMIT) throw new Error('over 15 MB');

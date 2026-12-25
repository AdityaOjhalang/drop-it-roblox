// index.html + src/main.js -> ../release/drop-it-pro.html: one file.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(dirname(fileURLToPath(import.meta.url)));
const LIMIT = 15 * 1024 * 1024, out = '../release/drop-it-pro.html';

// Everything is inside the file (three, the physics, the textures), so it opens by double click without a network.
const { outputFiles } = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, loader: { '.jpg': 'dataurl' }, legalComments: 'none' });
const code = outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = readFileSync('index.html', 'utf8').replace('<script type="module" src="src/main.js"></script>', () => `<script type="module">${code}</script>`);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, page);
const size = Buffer.byteLength(page);
console.log(`${out}  ${(size / 1024).toFixed(1)} KB`);
if (size > LIMIT) throw new Error('over 15 MB');

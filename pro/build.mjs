// index.html + src/main.js -> ../release/drop-it-pro.html: one file. Three and Rapier come from jsDelivr.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(dirname(fileURLToPath(import.meta.url)));
const LIMIT = 15 * 1024 * 1024, out = '../release/drop-it-pro.html';
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
const cdn = (pkg, file) => `https://cdn.jsdelivr.net/npm/${pkg}@${dependencies[pkg]}/${file}`;
const three = cdn('three', 'build/three.module.min.js');
const rapier = cdn('@dimforge/rapier3d-deterministic-compat', 'dist/rapier.mjs');

const plugin = {
  name: 'page',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: three, external: true }));
    b.onResolve({ filter: /^@dimforge\/rapier3d-deterministic-compat$/ }, () => ({ path: rapier, external: true }));
    b.onResolve({ filter: /^#sim$/ }, () => b.resolve('./sim/index.js', { resolveDir: 'src', kind: 'import-statement' }));
  },
};
const { outputFiles } = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, plugins: [plugin] });
const code = outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = readFileSync('index.html', 'utf8').replace('<script type="module" src="src/main.js"></script>', () => `<script type="module">${code}</script>`);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, page);
const size = Buffer.byteLength(page);
console.log(`${out}  ${(size / 1024).toFixed(1)} KB`);
if (size > LIMIT) throw new Error('over 15 MB');

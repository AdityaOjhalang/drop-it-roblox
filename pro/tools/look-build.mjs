// look.html + src/look -> release/look.html: one file that opens from disk.  node tools/look-build.mjs
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
// The Drum is not wired into view.js yet: until then this page puts src/look/drum-page.js between view.js and what builds a house
const drum = { name: 'drum', setup(b) { b.onResolve({ filter: /^\.\/(harbour|site|materials|bodies|marks)\.js$/ }, (a) => (a.importer.replaceAll('\\', '/').endsWith('/look/view.js') ? { path: fileURLToPath(new URL('../src/look/drum-page.js', import.meta.url)) } : null)); } };
const { outputFiles } = await build({ plugins: [drum], entryPoints: ['src/look/demo.js'], bundle: true, minify: !process.argv.includes('--debug'), format: 'esm', target: 'es2022', write: false, loader: { '.jpg': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl' }, logLevel: 'warning' });
const code = outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = readFileSync('look.html', 'utf8').replace('<script type="module" src="src/look/demo.js"></script>', () => `<script type="module">${code}</script>`);
mkdirSync('release', { recursive: true });
writeFileSync('release/look.html', page);
console.log(`release/look.html  ${(Buffer.byteLength(page) / 1048576).toFixed(2)} MB`);

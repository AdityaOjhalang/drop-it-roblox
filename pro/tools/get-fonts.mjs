// Downloads the faces of the lettering from Google Fonts, cut down to what the game can show (stars, ticks and arrows are ours: make-signs.mjs).
//   node tools/get-fonts.mjs     (from pro/)
import { writeFileSync } from 'node:fs';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' };
const ascii = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => 32 + i));
const text = ascii + '°·×€–—‘’“”…−‹›';
for (const [family, weight, file] of [['Barlow', 500, 'barlow-500'], ['Barlow', 700, 'barlow-700'], ['Barlow+Condensed', 700, 'barlow-condensed-700']]) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`, { headers: UA })).text();
  const data = Buffer.from(await (await fetch(css.match(/url\((https:[^)]+)\)/)[1], { headers: UA })).arrayBuffer());
  writeFileSync(`assets/fonts/${file}.woff2`, data);
  console.log(file, data.length, data.subarray(0, 4).toString());
}
const ofl = await (await fetch('https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/OFL.txt', { headers: UA })).text();
writeFileSync('assets/fonts/OFL.txt', ofl);
console.log(ofl.split('\n')[0]);

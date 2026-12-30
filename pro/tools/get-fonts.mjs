// Downloads the faces of the lettering from Google Fonts, cut down to what the game can show (stars, ticks and arrows are ours: make-signs.mjs).
//   node tools/get-fonts.mjs     (from pro/)
import { writeFileSync } from 'node:fs';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' };
const ascii = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => 32 + i));
const text = ascii + '°·×€–—‘’“”…−‹›';
for (const [family, weight, file] of [['Rubik', 500, 'rubik-500'], ['Rubik', 700, 'rubik-700'], ['Archivo+Black', 400, 'archivo-black-400']]) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`, { headers: UA })).text();
  const data = Buffer.from(await (await fetch(css.match(/url\((https:[^)]+)\)/)[1], { headers: UA })).arrayBuffer());
  writeFileSync(`assets/fonts/${file}.woff2`, data);
  console.log(file, data.length, data.subarray(0, 4).toString());
}
const [ofl, second] = await Promise.all(['rubik', 'archivoblack'].map(async (f) => (await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${f}/OFL.txt`, { headers: UA })).text()));
writeFileSync('assets/fonts/OFL.txt', `${second.split('\n')[0]}\n${ofl}`); // one licence, two owners
console.log(ofl.split('\n')[0]);

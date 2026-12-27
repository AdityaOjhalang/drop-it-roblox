// Every film of every job to its end, only for errors: plans good, bad and few, all cuts. Nothing is recorded.
//   node tools/turn.mjs --free 5 node tools/film-all.mjs --page x.html [--only pencil-strip] [--q low] [--size hd|up|tall]
import { arg, withJobs } from './film-lib.mjs';

let bad = 0, n = 0;
await withJobs({ size: arg('size', 'pc') }, async (page, [job, , , plans]) => {
  const own = /^(glass|pencil|brick|harbour)/.test(job) && arg('q') !== 'low', cuts = own ? [{ cut: 'onetake' }, { cut: 'blockbuster' }, { short: true }] : [{ take: 0 }, { take: 1 }, { take: 2 }, { short: true }];
  for (const kind of Object.keys(plans).filter((k) => plans[k] && !/^all\d/.test(k))) for (const opts of cuts) {
    const out = await page.evaluate(async ([p, opts]) => {
      let t = 0; try { const f = await window.film.start(p, opts); for (; t <= f.seconds + 0.5; t += 1 / 12) window.film.at(t, 1 / 60); const at = window.film.at(f.seconds - 0.05); if ([...at.pos, ...at.at].some((v) => !Number.isFinite(v))) throw Error('no camera'); window.film.stop(); return { s: f.seconds, shots: f.shots.map((o) => o.name).join(' ') }; }
      catch (e) { try { window.film.stop(); } catch {} return { error: `at ${t.toFixed(2)} s: ${e.stack.slice(0, 300)}` }; }
    }, [plans[kind], opts]);
    n++; if (out.error) bad++; console.log(`${out.error ? 'ERROR' : 'ok   '} ${job} ${kind} ${JSON.stringify(opts)} ${out.error ?? `${out.s.toFixed(1)} s: ${out.shots}`}`);
  }
});
console.log(`${n} films, ${bad} with an error`); process.exitCode = bad ? 1 : 0;

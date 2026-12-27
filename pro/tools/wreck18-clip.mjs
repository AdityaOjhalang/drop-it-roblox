// Puts two recordings of film-record.mjs one after the other with the words OLD and NEW: out.mp4, and out-half.mp4 at half speed.
//   node tools/wreck18-clip.mjs old.mp4 new.mp4 out.mp4
import { spawnSync } from 'node:child_process';
const [old, now, out] = process.argv.slice(2), word = (i, w, slow) => `[${i}:v]${slow ? 'setpts=2*PTS,' : ''}fps=60,drawtext=fontfile='C\\:/Windows/Fonts/arialbd.ttf':text='${w}${slow ? ' 1/2' : ''}':x=40:y=36:fontsize=44:fontcolor=white:shadowx=2:shadowy=2[v${i}${slow}];[${i}:a]${slow ? 'atempo=0.5,' : ''}aresample=48000[a${i}${slow}];`;
const run = spawnSync((process.env.FFMPEG ?? 'ffmpeg'), ['-y', '-loglevel', 'error', '-i', old, '-i', now, '-filter_complex',
  `${word(0, 'OLD', '')}${word(1, 'NEW', '')}` + `[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]`, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '192k', out], { stdio: 'inherit' });
if (run.status) process.exit(run.status);
const slow = spawnSync((process.env.FFMPEG ?? 'ffmpeg'), ['-y', '-loglevel', 'error', '-i', old, '-i', now, '-filter_complex',
  `${word(0, 'OLD', 's')}${word(1, 'NEW', 's')}[v0s][a0s][v1s][a1s]concat=n=2:v=1:a=1[v][a]`, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '192k', out.replace('.mp4', '-half.mp4')], { stdio: 'inherit' });
process.exit(slow.status ?? 1);

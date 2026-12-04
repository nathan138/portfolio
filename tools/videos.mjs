// Prépare les vidéos des écrans à partir des enregistrements bruts.
// Entrée  : assets-src/videos/<slug>.(mp4|mov|mkv|webm)
// Sortie  : public/videos/<slug>.mp4     version mur (960 px, légère)
//           public/videos/<slug>-hd.mp4  version HD chargée au clic (1920 px max)
//           public/videos/<slug>.webp    poster (affiché pendant le chargement)
//           src/content/videos.json      manifeste lu par le site (format, durée, version anti-cache)
// Usage : npm run videos [-- --force] [--start 0] [--duration 20]
//         [--only slug] [--crf 25] [--crf-hd 22] [--poster 0.4]   (réglages pour une seule vidéo : avec --only)
import ffmpegPath from 'ffmpeg-static';
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : null; };
const FORCE = args.includes('--force');
const trim = [...(opt('start') ? ['-ss', opt('start')] : []), ...(opt('duration') ? ['-t', opt('duration')] : [])];

const SRC = path.resolve('assets-src/videos'), OUT = path.resolve('public/videos');
const MANIFEST = path.resolve('src/content/videos.json');
mkdirSync(SRC, { recursive: true });
mkdirSync(OUT, { recursive: true });

const run = (argv) => {
  const r = spawnSync(ffmpegPath, ['-hide_banner', '-y', ...argv], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr.split('\n').slice(-6).join('\n'));
  return r.stderr;
};
const probe = (file) => {
  const out = spawnSync(ffmpegPath, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr;
  const dur = out.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const size = out.match(/Video: .*?(\d{2,5})x(\d{2,5})/);
  const fps = out.match(/Video: .*?([\d.]+) fps/);
  return {
    duration: dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : 0,
    w: size ? +size[1] : 0, h: size ? +size[2] : 0, fps: fps ? +fps[1] : 0,
  };
};
const mb = (f) => (statSync(f).size / 1048576).toFixed(2);
// -map_metadata -1 : pas de métadonnées héritées de l'enregistrement (logiciel, titre…) dans les fichiers publiés
const x264 = (crf) => ['-map_metadata', '-1', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-profile:v', 'high',
  '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', '-g', '60'];

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
const files = readdirSync(SRC).filter((f) => /\.(mp4|mov|mkv|webm)$/i.test(f)
  && (!opt('only') || path.parse(f).name === opt('only')));
if (!files.length) console.log('Aucun enregistrement dans assets-src/videos/ (npm run record, ou dépose un fichier).');

for (const f of files) {
  const src = path.join(SRC, f);
  const slug = path.parse(f).name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const wall = path.join(OUT, `${slug}.mp4`), hd = path.join(OUT, `${slug}-hd.mp4`), poster = path.join(OUT, `${slug}.webp`);
  const fresh = [wall, hd, poster].every((o) => existsSync(o) && statSync(o).mtimeMs > statSync(src).mtimeMs);
  if (fresh && !FORCE && manifest[slug]) { console.log(`= ${slug} (à jour)`); continue; }

  console.log(`→ ${slug}`);
  // 30 i/s max, sans accélérer une source plus lente (24 → 30 répéterait une image sur 4 : saccades)
  const srcFps = probe(src).fps, fps = srcFps > 0 && srcFps < 30 ? srcFps : 30;
  run([...trim, '-i', src, '-vf', `scale=960:-2:flags=lanczos,fps=${fps}`, ...x264(opt('crf') || 25), wall]);
  run([...trim, '-i', src, '-vf', `scale='min(1920,iw)':-2:flags=lanczos,fps=${fps}`, ...x264(opt('crf-hd') || 22), hd]);
  run([...(opt('start') ? ['-ss', opt('start')] : []), '-i', src, '-ss', opt('poster') || '0.4', '-frames:v', '1', '-vf', 'scale=960:-2:flags=lanczos', '-map_metadata', '-1', '-c:v', 'libwebp', '-quality', '82', poster]);

  const info = probe(wall);
  const v = createHash('md5').update(readFileSync(wall)).digest('hex').slice(0, 8);
  manifest[slug] = { w: info.w, h: info.h, duration: Math.round(info.duration * 10) / 10, v };
  console.log(`  mur ${mb(wall)} Mo · HD ${mb(hd)} Mo · poster ${(statSync(poster).size / 1024).toFixed(0)} Ko · ${info.w}×${info.h} · ${manifest[slug].duration} s`);
  if (+mb(wall) > 3) console.log('  ⚠ version mur > 3 Mo : raccourcis la vidéo (--duration) pour un chargement plus rapide');
  if (+mb(hd) > 24) console.log('  ⚠ version HD > 24 Mo : trop lourd pour Cloudflare Pages (25 Mo max)');
}
// on retire du manifeste les vidéos dont la source a disparu
for (const slug of Object.keys(manifest)) if (!existsSync(path.join(OUT, `${slug}.mp4`))) delete manifest[slug];
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
console.log(`Manifeste : ${Object.keys(manifest).length} vidéo(s) → src/content/videos.json`);

// Filme un site en ligne : 1920×1080, scroll fluide de haut en bas, sans barre de navigateur.
// Usage : npm run record -- <url> <slug> [--duration 14] [--wait 3] [--headful]
//   --duration  durée de la descente en secondes (défaut 14), + 2 s de pause en haut et 1 s en bas
//   --wait      secondes d'attente après le chargement (animations d'entrée, défaut 3)
//   --headful   ouvre une vraie fenêtre : pratique pour fermer un bandeau cookies avant l'enregistrement
// Résultat : assets-src/videos/<slug>.webm, à passer ensuite dans `npm run videos`.
import puppeteer from 'puppeteer-core';
import ffmpegPath from 'ffmpeg-static';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? Number(args[i + 1]) : def; };
const [url, rawSlug] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--headful'));
if (!url || !rawSlug) {
  console.log('Usage : npm run record -- https://monsite.fr mon-projet [--duration 14] [--wait 3] [--headful]');
  process.exit(1);
}
const slug = rawSlug.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const DURATION = opt('duration', 14), WAIT = opt('wait', 3), HEADFUL = args.includes('--headful');
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = path.resolve('assets-src/videos');
mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, `${slug}.webm`);

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: !HEADFUL,
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
  args: ['--window-size=1920,1200', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
try {
  const page = await browser.newPage();
  console.log(`Chargement de ${url}…`);
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important;scrollbar-width:none}::-webkit-scrollbar{display:none}' });

  // pré-scroll rapide pour déclencher les images en chargement différé, puis retour en haut
  await page.evaluate(async () => {
    const max = () => document.documentElement.scrollHeight - innerHeight;
    for (let y = 0; y < max(); y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
    scrollTo(0, 0);
  });
  if (HEADFUL) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    await rl.question('Ferme les bandeaux (cookies…) dans la fenêtre, puis appuie sur Entrée pour lancer l\'enregistrement. ');
    rl.close();
    await page.evaluate(() => scrollTo(0, 0));
  }
  await new Promise((r) => setTimeout(r, WAIT * 1000));

  console.log(`Enregistrement (${DURATION + 3} s)…`);
  const recorder = await page.screencast({ path: file, ffmpegPath, fps: 30, quality: 20 });
  await page.evaluate(async (ms) => {
    const sleep = (t) => new Promise((r) => setTimeout(r, t));
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    await sleep(2000);                                   // pause en haut
    const max = document.documentElement.scrollHeight - innerHeight;
    await new Promise((done) => {
      const t0 = performance.now();
      const step = (now) => {
        const t = Math.min((now - t0) / ms, 1);
        scrollTo(0, max * ease(t));
        if (t < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    await sleep(1000);                                   // pause en bas
  }, DURATION * 1000);
  await recorder.stop();
  console.log(`OK → ${path.relative(process.cwd(), file)}\nÉtape suivante : npm run videos`);
} finally {
  await browser.close();
}

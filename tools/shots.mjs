// Captures automatiques à plusieurs positions du scroll (desktop + mobile).
// Usage : npm run shots [-- 0,0.5,1] [--out dossier]
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const list = args.find((a) => /^[\d.,]+$/.test(a));
const outIdx = args.indexOf('--out');
const OUT = outIdx >= 0 ? args[outIdx + 1] : path.resolve('dev-assets/shots');
const val = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const WAIT = Number(val('wait') || 400);          // ms d'attente avant la capture (vidéos)
const GRAB = val('grab');
const QUERY = val('q') ? '&' + val('q') : '';     // paramètres en plus, ex. --q "cam=side&t=3"
const TAG = val('tag') || '';                          // "0.5,0.4" : clique l'écran à cette position avant la capture
const PS = list ? list.split(',').map(Number) : [0, 0.22, 0.46, 0.72, 1];
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const VIEWPORTS = args.includes('--desktop') ? [['desktop', 1440, 900, 1, false]]
  : [['desktop', 1440, 900, 1, false], ['mobile', 390, 844, 2, true]];

mkdirSync(OUT, { recursive: true });
const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await puppeteer.launch({
  executablePath: EDGE, headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
let errors = 0;
try {
  for (const [name, w, h, dpr, mobile] of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
    page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log(`[${name}] console: ${m.text()}`); } });
    page.on('pageerror', (e) => { errors++; console.log(`[${name}] erreur: ${e.message}`); });
    for (const p of PS) {
      await page.goto(`http://localhost:5199/?shot&debug&p=${p}${QUERY}`, { waitUntil: 'load' });
      await page.waitForFunction('window.__ready === true', { timeout: 30000 });
      await new Promise((r) => setTimeout(r, WAIT));
      if (GRAB) {
        const [gx, gy] = GRAB.split(',').map(Number);
        const ok = await page.evaluate((x, y) => window.__grab(innerWidth * x, innerHeight * y), gx, gy);
        if (!ok) console.log('  (aucun écran à cette position)');
        await new Promise((r) => setTimeout(r, 2500));
      }
      const file = path.join(OUT, `${name}-${String(p).replace('.', '_')}${GRAB ? '-grab' : ''}${TAG ? '-' + TAG : ''}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(errors ? `${errors} erreur(s)` : 'aucune erreur console');
process.exit(errors ? 1 : 0);

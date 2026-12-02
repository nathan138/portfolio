// Faux sites dessinés en canvas : affichés sur les écrans tant qu'un projet n'a pas de vidéo.
import * as THREE from 'three';

export const SITES = [
  { name: 'Lumen', kind: 'Boulangerie', hero: 'split', serif: true,
    bg: '#f3ece0', fg: '#2a1c10', card: '#e8dccb', accent: '#c4692a', accent2: '#ecc28c',
    title: ['Le pain', 'du matin.'], cta: 'Commander' },
  { name: 'Volta', kind: 'Vélos électriques', hero: 'wheel', serif: true, dark: true,
    bg: '#0b1347', fg: '#ffffff', card: '#18227a', accent: '#ffb33e', accent2: '#5d47ff',
    title: ['Roule', 'plus loin.'], cta: 'Essayer' },
  { name: 'Atelier Nord', kind: 'Architecture', hero: 'bigtype', obj: 'building', serif: false,
    bg: '#f3f3ef', fg: '#121212', card: '#e2e2dc', accent: '#e23b2c', accent2: '#9aa0a6',
    title: ['Bâtir', 'calme.'], cta: 'Projets' },
  { name: 'Pétale', kind: 'Fleuriste', hero: 'flower', serif: true,
    bg: '#fff0f2', fg: '#3b0f22', card: '#fbdde3', accent: '#e4457a', accent2: '#79b86f',
    title: ['Des fleurs,', 'chaque jour.'], cta: 'Composer' },
  { name: 'Forno', kind: 'Pizzeria', hero: 'bigtype', obj: 'pizza', serif: false, dark: true,
    bg: '#c4241c', fg: '#fff6e8', card: '#a91c15', accent: '#ffcf3f', accent2: '#2f7a32',
    title: ['Au feu', 'de bois.'], cta: 'Réserver' },
  { name: 'Foulée', kind: 'Club de course', hero: 'route', serif: false,
    bg: '#f5f3ff', fg: '#1c1540', card: '#e7e2fd', accent: '#6a4cff', accent2: '#ff5a8a',
    title: ['Courir', 'ensemble.'], cta: 'Rejoindre' },
  { name: 'Verger', kind: 'Jus pressés', hero: 'image', serif: true,
    bg: '#ebf4e3', fg: '#14321a', card: '#d5e8c9', accent: '#2e8c45', accent2: '#f39b2c',
    sky: ['#bfe3a6', '#3f8f4a'], sun: '#f6a23a', hills: ['#5aa35a', '#2f7a3f', '#1f5a2e'],
    title: ['Pressé', 'ce matin.'], cta: 'Goûter' },
  { name: 'Kairo', kind: 'Logiciel', hero: 'grid', serif: false, dark: true,
    bg: '#07080d', fg: '#e9edff', card: '#141826', accent: '#35efbf', accent2: '#5b6cff',
    title: ['Vos données,', 'en clair.'], cta: 'Démo' },
  { name: 'Sable', kind: 'Voyages', hero: 'image', serif: true,
    bg: '#fff3e8', fg: '#3b1a0b', card: '#f6dfca', accent: '#ff6128', accent2: '#ffb46b',
    sky: ['#ffc37a', '#e24a6c'], sun: '#fff0c6', hills: ['#f08a4b', '#c95a3a', '#8f3a2c'],
    title: ['Partir', 'léger.'], cta: 'Réserver' },
];

export const PW = 512, PH = 1536; // taille d'une page (3 écrans de haut)
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';

function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function bars(g, x, y, w, n, color, alpha, rand, h = 8, gap = 16) { // faux paragraphes
  g.save(); g.globalAlpha = alpha; g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const lw = i === n - 1 && n > 1 ? w * (0.35 + rand() * 0.3) : w * (0.82 + rand() * 0.18);
    rr(g, x, y + i * gap, lw, h, h / 2); g.fill();
  }
  g.restore();
}
function pill(g, x, y, w, h, bg, label, fg) {
  g.fillStyle = bg; rr(g, x, y, w, h, h / 2); g.fill();
  if (!label) return;
  g.fillStyle = fg; g.font = `600 15px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, x + w / 2, y + h / 2 + 1);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}
function title(g, s, x, y, maxW, size, color = s.fg) {
  const fam = s.serif ? SERIF : SANS, wgt = s.serif ? 400 : 800;
  let sz = size;
  const widest = () => { g.font = `${wgt} ${sz}px ${fam}`; return Math.max(...s.title.map((t) => g.measureText(t).width)); };
  while (widest() > maxW && sz > 18) sz -= 2;
  g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  s.title.forEach((t, i) => g.fillText(t, x, y + i * sz * 1.02));
  return sz;
}

const HEROES = {
  split(g, s, rand) {
    const sz = title(g, s, 28, 170, 230, 64);
    bars(g, 28, 196 + sz * 1.1, 215, 4, s.fg, 0.22, rand);
    pill(g, 28, 290 + sz * 1.1, 128, 42, s.accent, s.cta, '#fff');
    const x = 276, y = 80, w = 208, h = 460;
    const grd = g.createLinearGradient(x, y, x, y + h);
    grd.addColorStop(0, s.accent2); grd.addColorStop(1, s.accent);
    g.fillStyle = grd; rr(g, x, y, w, h, 24); g.fill();
    g.save(); g.translate(x + w / 2, y + h * 0.56); g.rotate(-0.35);
    const rg = g.createRadialGradient(-30, -30, 8, 0, 0, 110);
    rg.addColorStop(0, '#ffe2b0'); rg.addColorStop(0.6, '#d98c45'); rg.addColorStop(1, '#8a4a1c');
    g.fillStyle = rg; g.beginPath(); g.ellipse(0, 0, 92, 58, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,235,200,0.75)'; g.lineWidth = 6; g.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 34 - 14, -30); g.lineTo(i * 34 + 14, 30); g.stroke(); }
    g.restore();
  },
  wheel(g, s, rand) {
    const grd = g.createLinearGradient(0, 56, 0, 600);
    grd.addColorStop(0, s.bg); grd.addColorStop(1, s.card);
    g.fillStyle = grd; g.fillRect(0, 56, PW, 544);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `rgba(93,71,255,${0.2 + rand() * 0.3})`;
      rr(g, -40 + rand() * 120, 330 + i * 26, 160 + rand() * 120, 6, 3); g.fill();
    }
    const cx = 352, cy = 370;
    g.save(); g.shadowColor = s.accent; g.shadowBlur = 40;
    g.strokeStyle = s.accent; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, 128, 0, Math.PI * 2); g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118); g.stroke();
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.fill();
    const sz = title(g, s, 28, 150, 300, 60, '#fff');
    bars(g, 28, 168 + sz * 1.1, 200, 3, '#fff', 0.3, rand);
    pill(g, 28, 240 + sz * 1.1, 118, 42, s.accent, s.cta, s.bg);
  },
  bigtype(g, s, rand) {
    const sz = title(g, s, 26, 170, PW - 52, 124);
    const y0 = 170 + sz * 1.02 + 34;
    if (s.obj === 'building') {
      const x = 26, y = y0, w = PW - 52, h = 580 - y0;
      const grd = g.createLinearGradient(0, y, 0, y + h); grd.addColorStop(0, '#d9dde2'); grd.addColorStop(1, '#aeb4bb');
      g.fillStyle = grd; rr(g, x, y, w, h, 18); g.fill();
      g.fillStyle = '#f7f7f5'; g.fillRect(x + 150, y + 30, 150, h - 30);
      g.fillStyle = '#c9ced4'; g.fillRect(x + 300, y + 70, 70, h - 70);
      g.fillStyle = 'rgba(30,40,50,0.18)';
      for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) g.fillRect(x + 166 + c * 34, y + 48 + r * 34, 18, 20);
      g.fillStyle = s.accent; g.fillRect(PW - 74, 88, 40, 40);
    } else {
      const cx = PW - 150, cy = y0 + 150;
      g.fillStyle = '#e8b45c'; g.beginPath(); g.arc(cx, cy, 150, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d4381f'; g.beginPath(); g.arc(cx, cy, 128, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 14; i++) {
        g.fillStyle = 'rgba(255,240,200,0.92)'; g.beginPath();
        g.ellipse(cx + (rand() - 0.5) * 190, cy + (rand() - 0.5) * 190, 16 + rand() * 12, 12 + rand() * 8, rand() * 3, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 7; i++) {
        g.fillStyle = s.accent2; g.beginPath();
        g.ellipse(cx + (rand() - 0.5) * 180, cy + (rand() - 0.5) * 180, 10, 6, rand() * 3, 0, Math.PI * 2); g.fill();
      }
      bars(g, 26, y0 + 20, 150, 5, s.fg, 0.4, rand);
      pill(g, 26, y0 + 120, 130, 44, s.accent, s.cta, s.bg);
    }
  },
  flower(g, s, rand) {
    const sz = title(g, s, 28, 160, 250, 58);
    bars(g, 28, 186 + sz * 1.1, 210, 4, s.fg, 0.22, rand);
    pill(g, 28, 280 + sz * 1.1, 128, 42, s.accent, s.cta, '#fff');
    const x = 290, y = 84, w = 196, h = 470;
    g.fillStyle = s.card; rr(g, x, y, w, h, 24); g.fill();
    const flowers = [[x + 70, y + 150, 34], [x + 135, y + 225, 42], [x + 80, y + 300, 28]];
    g.strokeStyle = s.accent2; g.lineWidth = 6; g.lineCap = 'round';
    flowers.forEach(([fx, fy]) => { g.beginPath(); g.moveTo(fx, fy); g.quadraticCurveTo(fx + 10, fy + 120, x + w / 2, y + h - 40); g.stroke(); });
    flowers.forEach(([fx, fy, r], k) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + k;
        g.fillStyle = k === 1 ? s.accent : '#f7a1bd';
        g.beginPath(); g.ellipse(fx + Math.cos(a) * r * 0.7, fy + Math.sin(a) * r * 0.7, r * 0.62, r * 0.36, a, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(fx, fy, r * 0.32, 0, Math.PI * 2); g.fill();
    });
  },
  route(g, s, rand) {
    const sz = title(g, s, 28, 150, PW - 56, 72);
    bars(g, 28, 170 + sz * 1.1, 300, 2, s.fg, 0.25, rand);
    const x = 28, y = 236 + sz * 1.1, w = PW - 56, h = 584 - y;
    g.fillStyle = s.card; rr(g, x, y, w, h, 20); g.fill();
    g.save(); rr(g, x, y, w, h, 20); g.clip();
    g.strokeStyle = 'rgba(28,21,64,0.08)'; g.lineWidth = 1;
    for (let i = 0; i < 20; i++) {
      g.beginPath(); g.moveTo(x + i * 26, y); g.lineTo(x + i * 26, y + h); g.stroke();
      g.beginPath(); g.moveTo(x, y + i * 26); g.lineTo(x + w, y + i * 26); g.stroke();
    }
    g.strokeStyle = s.accent; g.lineWidth = 8; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x + 40, y + h - 40);
    g.bezierCurveTo(x + 120, y + 20, x + 220, y + h, x + 300, y + 70);
    g.bezierCurveTo(x + 340, y + 20, x + 420, y + 60, x + w - 40, y + h * 0.45);
    g.stroke();
    g.fillStyle = s.accent2; g.beginPath(); g.arc(x + 40, y + h - 40, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = s.fg; g.beginPath(); g.arc(x + w - 40, y + h * 0.45, 11, 0, Math.PI * 2); g.fill();
    g.restore();
    pill(g, x + 16, y + 16, 118, 36, '#fff', '12,4 km', s.fg);
  },
  image(g, s) {
    const x = 18, y = 64, w = PW - 36, h = 520;
    g.save(); rr(g, x, y, w, h, 24); g.clip();
    const grd = g.createLinearGradient(0, y, 0, y + h); grd.addColorStop(0, s.sky[0]); grd.addColorStop(1, s.sky[1]);
    g.fillStyle = grd; g.fillRect(x, y, w, h);
    g.fillStyle = s.sun; g.beginPath(); g.arc(x + w * 0.68, y + h * 0.36, 70, 0, Math.PI * 2); g.fill();
    s.hills.forEach((c, i) => {
      g.fillStyle = c; g.beginPath(); g.moveTo(x, y + h);
      const base = y + h * (0.55 + i * 0.12);
      for (let k = 0; k <= 32; k++) g.lineTo(x + (k / 32) * w, base + Math.sin(k * 0.45 + i * 2.1) * (22 - i * 4));
      g.lineTo(x + w, y + h); g.closePath(); g.fill();
    });
    const shade = g.createLinearGradient(0, y + h * 0.5, 0, y + h);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = shade; g.fillRect(x, y, w, h);
    g.restore();
    const sz = title(g, s, x + 26, y + h - 150, w - 52, 66, '#fff');
    pill(g, x + 26, y + h - 150 + sz * 1.02 + 10, 124, 40, '#fff', s.cta, s.fg);
  },
  grid(g, s, rand) {
    g.fillStyle = s.bg; g.fillRect(0, 56, PW, 544);
    const hy = 360;
    const glow = g.createLinearGradient(0, hy - 80, 0, hy + 10);
    glow.addColorStop(0, 'rgba(53,239,191,0)'); glow.addColorStop(1, 'rgba(53,239,191,0.35)');
    g.fillStyle = glow; g.fillRect(0, hy - 80, PW, 90);
    g.strokeStyle = 'rgba(53,239,191,0.55)'; g.lineWidth = 1.5;
    for (let i = -12; i <= 12; i++) { g.beginPath(); g.moveTo(PW / 2 + i * 12, hy); g.lineTo(PW / 2 + i * 90, 600); g.stroke(); }
    for (let k = 0; k < 9; k++) { const yy = hy + Math.pow(k / 8, 2) * 240; g.beginPath(); g.moveTo(0, yy); g.lineTo(PW, yy); g.stroke(); }
    const sz = title(g, s, 28, 140, PW - 56, 56);
    bars(g, 28, 152 + sz * 1.1, 200, 2, s.fg, 0.3, rand);
    const cx = 250, cy = 250, cw = 236, ch = 150;
    g.fillStyle = 'rgba(20,24,38,0.94)'; rr(g, cx, cy, cw, ch, 14); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 1; rr(g, cx, cy, cw, ch, 14); g.stroke();
    g.strokeStyle = s.accent; g.lineWidth = 3; g.beginPath();
    for (let i = 0; i <= 10; i++) { const px = cx + 16 + i * 20, py = cy + 96 - Math.sin(i * 0.8) * 20 - i * 5; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    for (let i = 0; i < 6; i++) { g.fillStyle = s.accent2; const bh = 12 + rand() * 26; g.fillRect(cx + 20 + i * 34, cy + ch - 10 - bh, 18, bh); }
    pill(g, 28, 470, 110, 40, s.accent, s.cta, s.bg);
  },
};

const FEATURE_TITLES = ["Ce qu'on fait", 'Nos services', 'Le savoir-faire'];
const BANNER = ['Nouveau.', 'Sur mesure.', 'Depuis 2014.'];

export function drawPage(s, seed) {
  const c = document.createElement('canvas');
  c.width = PW; c.height = PH;
  const g = c.getContext('2d');
  const rand = rng(seed);
  const fam = s.serif ? SERIF : SANS;
  g.fillStyle = s.bg; g.fillRect(0, 0, PW, PH);

  // navigation
  g.fillStyle = s.fg; g.font = `700 20px ${fam}`; g.textBaseline = 'middle'; g.fillText(s.name, 26, 30);
  g.textBaseline = 'alphabetic';
  g.save(); g.globalAlpha = 0.45; g.fillStyle = s.fg;
  for (let i = 0; i < 3; i++) { rr(g, PW - 236 + i * 50, 26, 36, 7, 3.5); g.fill(); }
  g.restore();
  pill(g, PW - 84, 15, 60, 30, s.accent);

  // hero
  g.save(); g.beginPath(); g.rect(0, 56, PW, 544); g.clip();
  HEROES[s.hero](g, s, rand);
  g.restore();

  // cartes
  let y = 640;
  g.fillStyle = s.accent; g.fillRect(26, y, 28, 4);
  g.fillStyle = s.fg; g.font = `${s.serif ? 400 : 700} 30px ${fam}`; g.fillText(FEATURE_TITLES[seed % 3], 26, y + 46);
  for (let i = 0; i < 3; i++) {
    const cx = 26 + i * 156, cy = y + 76;
    g.fillStyle = s.card; rr(g, cx, cy, 144, 220, 16); g.fill();
    g.fillStyle = i === 1 ? s.accent : s.accent2; g.beginPath(); g.arc(cx + 30, cy + 34, 16, 0, Math.PI * 2); g.fill();
    bars(g, cx + 16, cy + 74, 100, 1, s.fg, 0.7, rand, 11);
    bars(g, cx + 16, cy + 104, 112, 5, s.fg, 0.22, rand, 7, 14);
  }

  // bandeau
  y = 980;
  const bg2 = g.createLinearGradient(26, y, PW - 26, y + 250);
  bg2.addColorStop(0, s.accent); bg2.addColorStop(1, s.accent2);
  g.fillStyle = bg2; rr(g, 26, y, PW - 52, 250, 22); g.fill();
  g.save(); rr(g, 26, y, PW - 52, 250, 22); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.arc(PW - 90, y + 70, 120, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = '#fff'; g.font = `${s.serif ? 400 : 800} 40px ${fam}`; g.fillText(BANNER[seed % 3], 50, y + 150);
  bars(g, 50, y + 178, 220, 2, '#fff', 0.6, rand);

  // chiffres
  y = 1290;
  ['12', '98 %', '4,9'].forEach((n, i) => {
    g.fillStyle = s.fg; g.font = `${s.serif ? 400 : 800} 44px ${fam}`; g.fillText(n, 26 + i * 160, y + 40);
    bars(g, 26 + i * 160, y + 60, 110, 2, s.fg, 0.22, rand, 7, 14);
  });

  // pied de page
  y = 1420;
  g.fillStyle = s.dark ? '#000' : s.fg; g.fillRect(0, y, PW, PH - y);
  g.fillStyle = s.dark ? s.fg : s.bg; g.font = `700 20px ${fam}`; g.fillText(s.name, 26, y + 46);
  for (let i = 0; i < 3; i++) bars(g, 220 + i * 96, y + 32, 70, 3, s.dark ? s.fg : s.bg, 0.35, rand, 6, 14);
  return c;
}

// défilement « enregistré » : on reste sur le haut de page, on descend par
// paliers, petite pause en bas, puis retour en haut (boucle)
export function recording(t, period) {
  const x = (t % period) / period;
  if (x < 0.28) return 0;
  if (x > 0.92) return 1;
  const s = ((x - 0.28) / 0.64) * 4, k = Math.floor(s);
  return Math.min((k + THREE.MathUtils.smootherstep(s - k, 0.35, 1)) / 4, 1);
}

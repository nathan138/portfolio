// Le puits : chaque anneau est un Group qui tourne sur lui-même.
// Un écran = une portion de cylindre (géométrie partagée par tous).
import * as THREE from 'three';
import { CFG } from './config.js';

export function panelGeometry(R, arc, h, seg = 20) {
  // centré sur sa propre origine, face vers +Z, bords recourbés vers le spectateur
  const pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, a = (u - 0.5) * arc;
      pos.push(R * Math.sin(a), (j - 0.5) * h, R - R * Math.cos(a));
      nor.push(-Math.sin(a), 0, Math.cos(a));
      uv.push(u, j);
    }
  }
  for (let i = 0; i < seg; i++) {
    const a = i, b = i + 1, c = i + seg + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

/** Contenus des P écrans de l'anneau k (n contenus) : chaque contenu revient le moins souvent possible, ses copies
    sont réparties régulièrement autour de l'anneau (2 copies = face à face), et deux écrans voisins ne montrent
    jamais la même chose. Chaque anneau reprend la suite là où le précédent s'est arrêté : tous les contenus ont
    autant d'écrans, et le contenu en double change d'un anneau à l'autre (anneau du fond : le 1er projet). */
export function ringLayout(k, P, n) {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  let step = 2;
  while (gcd(step, n) !== 1) step++;                    // pas premier avec n : tous les contenus y passent
  const slots = [];
  for (let j = 0; j < n; j++) {
    const c = ((k * P + j) * step) % n;                 // j-ième contenu de cet anneau
    const copies = Math.floor(P / n) + (j < P % n ? 1 : 0);
    for (let r = 0; r < copies; r++) slots.push({ c, a: (r + j / n) / copies }); // place visée, en tours
  }
  return slots.sort((x, y) => x.a - y.a).map((s) => s.c);
}

export const ringShift = (k) => (k % 2) / 2;          // anneaux impairs décalés d'un demi-écran

/** Contenus de tout le mur : wall[k][i] = contenu de l'écran i de l'anneau k (n contenus). Chaque anneau (sauf
    celui du fond) est tourné pour que ses écrans soient le plus loin possible de leurs copies sur les anneaux du
    dessous : au chargement, pas de doublon côte à côte, en diagonale ou juste au-dessus. */
export function wallLayout(n) {
  const P = CFG.perRing;
  const rowH = (CFG.panelH + CFG.gapY) / ((CFG.R * Math.PI * 2) / P); // écart entre anneaux, en pas d'écran
  const wall = [];
  for (let k = 0; k < CFG.rings; k++) {
    const L = ringLayout(k, P, n);
    let best = L, bestDist = -1;
    for (let rot = 0; k > 0 && rot < P; rot++) {
      const ring = L.map((_, i) => L[(i + rot) % P]);
      let dist = Infinity;                              // écran le plus proche d'une de ses copies en dessous
      for (let k2 = 0; k2 < k; k2++) wall[k2].forEach((c, j) => ring.forEach((d, i) => {
        if (c !== d) return;
        const x = Math.abs(i + ringShift(k) - j - ringShift(k2)) % P;
        dist = Math.min(dist, Math.hypot(Math.min(x, P - x), (k - k2) * rowH));
      }));
      if (dist > bestDist) { best = ring; bestDist = dist; }
    }
    wall.push(best);
  }
  return wall;
}

export function createWell(scene, mats) {
  const geo = panelGeometry(CFG.R, CFG.arc, CFG.panelH);
  const rings = [], panels = [];
  const wall = wallLayout(mats.length);
  for (let k = 0; k < CFG.rings; k++) {
    const ring = new THREE.Group();
    ring.position.y = CFG.baseY + k * (CFG.panelH + CFG.gapY) + CFG.panelH / 2;
    // sens alterné ; les anneaux du bas tournent plus vite (jusqu'à ×1,9 pour le plus profond)
    ring.userData.speed = (k % 2 ? -1 : 1) * (0.035 + (k % 3) * 0.01) * (1 + 0.9 * (1 - k / (CFG.rings - 1)));
    const offset = ringShift(k) * ((Math.PI * 2) / CFG.perRing);      // anneaux décalés
    for (let i = 0; i < CFG.perRing; i++) {
      const theta = offset + (i / CFG.perRing) * Math.PI * 2;
      const siteIdx = wall[k][i];
      const mesh = new THREE.Mesh(geo, mats[siteIdx].base);
      mesh.position.set(CFG.R * Math.sin(theta), 0, CFG.R * Math.cos(theta));
      mesh.rotation.y = theta + Math.PI; // l'écran regarde l'axe du puits
      mesh.userData.siteIdx = siteIdx;
      ring.add(mesh);
      panels.push(mesh);
    }
    scene.add(ring);
    rings.push(ring);
  }
  return { rings, panels };
}

export function updateWell(rings, dt, speed, reduceMotion) {
  const spin = reduceMotion ? 0.25 : 1;
  rings.forEach((r) => { r.rotation.y += r.userData.speed * (1 + speed * 25) * spin * dt; });
}

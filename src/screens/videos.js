// Vidéos des écrans : téléchargées entièrement (Blob) puis jouées en boucle, muettes.
// Le Blob évite les soucis de Safari avec les requêtes partielles, quel que soit l'hébergeur.
import * as THREE from 'three';
import { TIER } from '../config.js';

const MAX_WALL = TIER === 'high' ? 16 : 6; // vidéos actives sur le mur (au-delà : poster fixe)
const MAX_FETCH = 3;                        // téléchargements simultanés
const wallVideos = new Set();
const queue = [];
let fetching = 0, wallCount = 0;

function pump() {
  while (fetching < MAX_FETCH && queue.length) {
    const job = queue.shift();
    fetching++;
    job().finally(() => { fetching--; pump(); });
  }
}

/** Télécharge une vidéo et renvoie un <video> prêt à jouer */
export function makeVideo(url) {
  return fetch(url)
    .then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); })
    .then((blob) => new Promise((resolve, reject) => {
      const v = document.createElement('video');
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.addEventListener('loadeddata', () => resolve(v), { once: true });
      v.addEventListener('error', () => reject(v.error), { once: true });
      v.src = URL.createObjectURL(blob);
      v.load();
    }));
}

export function videoTexture(video) {
  const tex = new THREE.VideoTexture(video);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (TIER === 'high') { // mipmaps : écrans lointains sans scintillement
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  return tex;
}

export function play(v) { const p = v.play(); if (p) p.catch(() => {}); }

/** Vidéo du mur (file d'attente + plafond). Résout null si plafond atteint ou erreur. */
export function loadWallVideo(url) {
  if (wallCount >= MAX_WALL) return Promise.resolve(null);
  wallCount++;
  return new Promise((resolve) => {
    queue.push(() => makeVideo(url)
      .then((v) => { wallVideos.add(v); if (!document.hidden) play(v); resolve(v); })
      .catch((e) => { wallCount--; console.warn('Vidéo indisponible :', e.message || e); resolve(null); }));
    pump();
  });
}

// iPhone en mode économie d'énergie : la lecture automatique est bloquée → on relance au premier geste
const kick = () => wallVideos.forEach((v) => { if (v.paused && !document.hidden) play(v); });
['pointerdown', 'touchend', 'keydown'].forEach((e) => addEventListener(e, kick, { passive: true }));
// onglet caché : tout en pause
document.addEventListener('visibilitychange', () => wallVideos.forEach((v) => (document.hidden ? v.pause() : play(v))));

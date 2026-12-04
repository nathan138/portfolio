// Démarrage : moteur, scène, boucle de rendu, gestion automatique de la qualité
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './style.css';
import * as THREE from 'three';
import { DEBUG, SHOT, TIER, params, reduceMotion } from './config.js';
import { createContents, updateContents } from './screens/material.js';
import { createWell, updateWell } from './well.js';
import { createDecor } from './decor.js';
import { createCharacter } from './character.js';
import {
  STAGES, scroll, readScroll, updateScroll, updateCamera, goToStage, stepStage, playIntro, updateIntro, navTarget, camState, intro, lenis,
} from './camera-rig.js';
import { createInteraction } from './interaction.js';
import { createParticles } from './particles.js';
import { createUI } from './ui.js';

const $ = (s) => document.querySelector(s);
const SHOT_T = Number(params.get('t')) || 12;

/* ---------- Niveaux de qualité ----------
   On démarre au plus beau que l'appareil peut supporter (bureau : 4, téléphone : 1), puis si les images
   n'arrivent pas à temps, on descend d'un cran : moins de pixels, moins d'effets. Jamais de saccades durables. */
const QUALITY = [
  { post: 0, dpr: 1, shadow: 1024 },                          // 0 : secours (appareils faibles)
  { post: 0, dpr: TIER === 'low' ? 1.5 : 1.25, shadow: 1024 }, // 1 : direct, sans effet (téléphones)
  { post: 1, dpr: 1.25, shadow: 2048 },                       // 2 : + grain
  { post: 2, dpr: 1.5, shadow: 2048 },                        // 3 : + halo des écrans
  { post: 3, dpr: 1.75, shadow: 2048 },                       // 4 : + flou de profondeur (ordinateurs)
];
const forcedQ = params.has('q') ? Math.min(Math.max(parseInt(params.get('q'), 10) || 0, 0), 4) : null;
let quality = forcedQ ?? (TIER === 'high' ? 4 : 1);
// Les effets (bibliothèque postprocessing, ~15 % du JS) ne servent qu'aux niveaux ≥ 2 et la qualité ne fait que
// descendre : sur téléphone (niveau 1 au départ) on ne les télécharge pas du tout. Ailleurs, téléchargement lancé
// tout de suite, en parallèle de la création de la scène.
const postModule = QUALITY[quality].post > 0 ? import('./post.js') : null;

/** rendu direct, sans chaîne d'effets (même interface que createPost dans post.js) */
function createDirectRender(renderer, scene, camera) {
  return {
    render() { renderer.setRenderTarget(null); renderer.render(scene, camera); },
    setLevel() {}, setSize() {}, warmup() {},
    precompile() { renderer.compile(scene, camera); },
  };
}

/* ---------- Moteur ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  $('#nogl').style.display = 'grid';
  throw err;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#050404');
scene.matrixWorldAutoUpdate = false; // positions recalculées une seule fois par image (dans tick), pas à chaque rendu
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 220);

/* ---------- Scène ---------- */
const contents = createContents(renderer);
const { rings, panels } = createWell(scene, contents);
const decor = createDecor(scene);
const dust = createParticles(scene);
const hero = createCharacter(scene);
const interaction = createInteraction({ scene, camera, panels, contents });
let post = createDirectRender(renderer, scene, camera);
if (postModule) {
  try { post = (await postModule).createPost(renderer, scene, camera); }
  catch (err) { console.warn('Effets indisponibles, rendu direct :', err); }
}
const ui = createUI(STAGES, { onStage: goToStage, onStep: stepStage });
if (DEBUG) Object.assign(window, { __grab: (x, y) => interaction.grabAt(x, y), __lenis: lenis, __hero: hero, __renderer: renderer, __intro: intro, __camera: camera });

let baseFov = 50, dpr = 1;
function resize() {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  post.setSize();
  camera.aspect = aspect;
  baseFov = aspect < 1 ? THREE.MathUtils.clamp(50 / Math.pow(aspect, 0.55), 50, 78) : 50; // portrait : champ plus large
  dust.setSize(h * dpr, baseFov);
  readScroll();
}
function setQuality(q) {
  quality = q;
  const Q = QUALITY[q];
  post.setLevel(Q.post);
  decor.setShadowSize(Q.shadow);
  dpr = Math.min(window.devicePixelRatio || 1, Q.dpr);
  resize();
  if (DEBUG) window.__quality = q;
}
addEventListener('resize', resize);
setQuality(quality);

/* Mesure : médiane de la durée des images (insensible à un à-coup isolé). Trop lente → un cran plus bas. */
const times = [];
let qClock = 0;
function adapt(dt) {
  if (SHOT || forcedQ !== null || quality === 0) return;
  times.push(dt * 1000);
  if (times.length > 90) times.shift();
  qClock += dt;
  if (qClock < 1 || times.length < 60) return;
  qClock = 0;
  const med = [...times].sort((a, b) => a - b)[times.length >> 1];
  if (med > 21) { setQuality(quality - 1); times.length = 0; qClock = -1; } // < 48 images/s : on allège
}

/* ---------- Boucle ---------- */
const debugEl = DEBUG ? Object.assign(document.body.appendChild(document.createElement('div')), {
  style: 'position:fixed;top:56px;right:16px;font:12px ui-monospace,monospace;opacity:.8;pointer-events:none;z-index:9',
}) : null;
const capsEl = $('#caps');
let last = performance.now(), frame = 0, fpsAcc = 0, fpsN = 0, capsOp = '';
const _seen = new THREE.Vector3();

/* Démarrage : la scène tourne d'abord cachée sous l'écran de chargement. Les premières images sont lentes
   (compilation des shaders, arrivée du perso : 100 à 400 ms d'un coup) ; on ne montre la scène, et l'intro ne part,
   qu'une fois tout compilé et quelques images de suite à l'heure. Sinon la chute de la caméra saute en avant. */
const boot = { t0: 0, warmAt: 0, calm: 0, shown: 0 };
/** après le rendu de l'image ; ms : durée de cette image */
function bootStep(now, ms) {
  if (frame === 1) boot.t0 = now;
  if (frame === 2) { // effets et matières compilés avant qu'on en ait besoin (pas de gel en cours de route)
    post.warmup(hero.focus);
    hero.loaded.then(() => { post.precompile(); boot.warmAt = performance.now(); }); // perso (ou mannequin) en place
  }
  // images « à l'heure » : sous 45 ms (un appareil lent à 30 i/s compte, un gel de compilation non)
  boot.calm = boot.warmAt && ms < 45 ? boot.calm + 1 : 0;
  const ok = boot.calm >= 6
    || (boot.warmAt && now - boot.warmAt > 1500) // jamais régulier : on n'attend pas plus
    || now - boot.t0 > 7000;                     // perso très lent à venir : il se compilera en cours de route
  if (!ok) return;
  boot.shown = frame;
  $('#gl').classList.add('ready');
  $('#nogl').style.display = 'none';
  playIntro();
}

function tick(now) {
  requestAnimationFrame(tick);
  const ms = now - last;
  const dt = Math.min(ms / 1000, 0.05);
  last = now;
  const t = SHOT ? SHOT_T : now / 1000; // captures : temps figé
  frame++;

  updateScroll(now, dt);
  updateIntro(dt);
  // au fond : le perso regarde l'écran que tu survoles
  hero.watch(interaction.hovered ? interaction.hovered.getWorldPosition(_seen) : null);
  hero.update(dt, t, scroll.p);
  decor.update(hero.state);
  updateCamera(camera, scroll.p, t, baseFov, hero.focus, scroll.speed);
  updateWell(rings, SHOT ? 0 : dt, scroll.speed, reduceMotion);
  updateContents(contents, t, SHOT ? 0 : dt, scroll.speed); // le scroll accélère la lecture des sites
  dust.update(reduceMotion ? 0 : t);
  scene.updateMatrixWorld();
  interaction.update(dt, frame, scroll.p > 0.9 && intro.t >= 1); // écrans cliquables une fois en bas

  const f = interaction.focus;
  ui.update(scroll.p, f.mesh ? 1 - f.t : 1, camState.y, intro.t > 0.45, navTarget());
  const op = f.mesh ? (1 - f.t).toFixed(2) : '1';
  if (op !== capsOp) { capsEl.style.opacity = op; capsOp = op; } // (le DOM ne change que si besoin)
  // flou de profondeur au fond du puits (net sur le perso, les écrans restent nets), coupé quand un écran est ouvert
  const dofAmount = THREE.MathUtils.smoothstep(scroll.p, 0.8, 0.97) * (f.mesh ? 1 - f.t : 1);
  post.render(dt, reduceMotion ? 0 : Math.min(scroll.speed * 0.35, 0.16), dofAmount, hero.focus);

  if (!boot.shown) bootStep(now, ms);
  else if (frame === boot.shown + 4) window.__ready = true; // pour les captures automatiques
  if (boot.shown && frame > boot.shown + 30) adapt(dt);    // (les gels du démarrage ne comptent pas)
  if (debugEl) {
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) {
      debugEl.textContent = `${Math.round(fpsN / fpsAcc)} fps · qualité ${quality} · DPR ${dpr}`;
      fpsAcc = 0; fpsN = 0;
    }
  }
}
requestAnimationFrame(tick);

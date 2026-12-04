// Caméra pilotée par le scroll.
// Descente : la caméra plonge dans l'axe du puits en gardant le perso au centre
// (les écrans ne sont que le décor qui défile autour), avec une lente rotation.
// Au fond : elle pivote vers le mur d'écrans, le perso reste au premier plan.
import * as THREE from 'three';
import Lenis from 'lenis';
import { FORCED_P, SHOT, HERO, reduceMotion, params } from './config.js';
const CAM = import.meta.env.DEV ? params.get('cam') : null; // vue de test, seulement en dev

/* Accueil : le puits est décalé dans l'image (à droite en paysage, vers le bas en portrait) pour laisser le titre
   sur le noir ; il revient au centre dès qu'on descend. Seule l'image glisse (setViewOffset) : la caméra ne bouge
   pas, et le clic sur les écrans reste juste (le décalage est dans la matrice de projection). */
export const HERO_SHIFT = { x: 0.2, y: 0.11 }; // fraction de la largeur (paysage) / de la hauteur (portrait)

const ON_HERO = [HERO.x, HERO.chest, HERO.z];
// pos/tgt : position et point visé · roll : rotation de l'image en tours · zoom : resserre le champ
export const STAGES = [
  { p: 0.00, pos: [0, 46, 0.01], tgt: ON_HERO, roll: 0.5, zoom: 1 },        // 01 au-dessus du puits
  { p: 0.25, pos: [0, 31, 0.01], tgt: ON_HERO, roll: 0.34, zoom: 1 },       // 02 on entre
  { p: 0.50, pos: [0, 18, 0.01], tgt: ON_HERO, roll: 0.18, zoom: 1 },       // 03 on descend
  { p: 0.75, pos: [0, 8.5, 0.6], tgt: ON_HERO, roll: 0.04, zoom: 1 },       // 04 presque au fond
  { p: 1.00, pos: [0.8, 1.75, 4.7], tgt: [0, 2.3, -6], roll: 0, zoom: 1.12 }, // 05 face aux écrans
];

const v3 = (a) => new THREE.Vector3(...a);
const posCurve = new THREE.CatmullRomCurve3(STAGES.map((k) => v3(k.pos)), false, 'centripetal');
const tgtCurve = new THREE.CatmullRomCurve3(STAGES.map((k) => v3(k.tgt)), false, 'centripetal');

/* Courbe monotone (Fritsch–Carlson) : passe par chaque valeur sans dépasser */
function monotone(values) {
  const n = values.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push(values[i + 1] - values[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (s) => {
    const i = Math.min(Math.max(Math.floor(s), 0), n - 2), t = s - i, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * values[i] + (t3 - 2 * t2 + t) * m[i]
      + (-2 * t3 + 3 * t2) * values[i + 1] + (t3 - t2) * m[i + 1];
  };
}
const rollCurve = monotone(STAGES.map((k) => (reduceMotion ? 0 : k.roll)));
const zoomCurve = monotone(STAGES.map((k) => k.zoom));

/** progression du scroll (0 → 1) → position « en étapes » (0 → 4), ralentie à chaque étape */
function stageT(p) {
  for (let i = 0; i < STAGES.length - 1; i++) {
    const a = STAGES[i].p, b = STAGES[i + 1].p;
    if (p <= b) {
      const f = (p - a) / (b - a);
      return i + THREE.MathUtils.lerp(f, f * f * (3 - 2 * f), 0.7);
    }
  }
  return STAGES.length - 1;
}
/** inverse de stageT : position « en étapes » → progression du scroll (par dichotomie, la courbe est croissante) */
function stageP(s) {
  const n = STAGES.length - 1;
  s = THREE.MathUtils.clamp(s, 0, n);
  const i = Math.min(Math.floor(s), n - 1), g = s - i;
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) {
    const f = (lo + hi) / 2;
    if (THREE.MathUtils.lerp(f, f * f * (3 - 2 * f), 0.7) < g) lo = f; else hi = f;
  }
  return STAGES[i].p + (STAGES[i + 1].p - STAGES[i].p) * (lo + hi) / 2;
}

/* ---------- Scroll : Lenis (fluide) + lissage léger ---------- */
export const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);

export const scroll = { p: 0, prev: 0, vel: 0, speed: 0 };
export function readScroll() { lenis.resize(); }
export function updateScroll(now, dt) {
  lenis.raf(now);
  if (FORCED_P !== null) { scroll.p = scroll.prev = FORCED_P; scroll.vel = scroll.speed = 0; return; }
  const target = lenis.limit > 0 ? THREE.MathUtils.clamp(lenis.scroll / lenis.limit, 0, 1) : 0;
  // lissage du scroll, sauf pendant une plongée : son animation est déjà douce, et lisser la progression (et non
  // la caméra) la freinerait d'un coup à chaque étape traversée
  scroll.p = dive ? target : scroll.p + (target - scroll.p) * (1 - Math.exp(-dt * 9));
  // pendant une plongée (plusieurs étapes d'un coup), vitesse mesurée sur la caméra et non sur le scroll :
  // sinon flou, secousses et champ élargi battraient à chaque étape traversée
  const v = (dive ? (stageT(scroll.p) - stageT(scroll.prev)) / (STAGES.length - 1) : scroll.p - scroll.prev) / Math.max(dt, 1e-3);
  scroll.prev = scroll.p;
  scroll.vel += (v - scroll.vel) * 0.15;
  scroll.speed = Math.abs(scroll.vel);
}
// Destination de la navigation en cours (clavier, jauge, indication). Pendant un scrollTo, Lenis fait suivre
// targetScroll à la position animée : sans ça, chaque appui viserait de nouveau la même étape.
let navP = null, dive = false, pendingStage = null;
const endNav = () => { navP = null; dive = false; };
['wheel', 'touchstart'].forEach((t) => addEventListener(t, endNav, { passive: true })); // l'utilisateur reprend la main
/** progression visée par la navigation en cours (null : pas de navigation) — les légendes traversées restent cachées */
export const navTarget = () => navP;

/** saut animé vers une étape (jauge de profondeur, clavier, indication « descendre ») */
export function goToStage(i) {
  if (lenis.isStopped) { if (intro.t < 1) pendingStage = i; return; } // intro en cours : on y va dès qu'elle finit
  if (!(lenis.limit > 0)) return;
  const p0 = lenis.animatedScroll / lenis.limit, p1 = STAGES[i].p;
  const s0 = stageT(p0), ds = i - s0;
  navP = p1;
  dive = Math.abs(ds) > 1.05;
  if (!dive) {
    lenis.scrollTo(p1 * lenis.limit, { duration: 2.2, easing: (x) => 1 - Math.pow(1 - x, 4), onComplete: endNav });
    return;
  }
  // plusieurs étapes d'un coup : le mouvement est réglé sur la caméra (en étapes), pas sur le scroll, sinon elle
  // ralentirait à chaque étape traversée (stageT) → une seule plongée continue, douce au départ et à l'arrivée
  lenis.scrollTo(p1 * lenis.limit, {
    duration: 1.6 + 0.65 * Math.abs(ds),
    easing: (x) => (stageP(s0 + ds * (1 - Math.cos(Math.PI * x)) / 2) - p0) / (p1 - p0),
    onComplete: endNav,
  });
}
/** étape suivante (dir = 1) ou précédente (-1), à partir de là où le scroll se dirige : les appuis s'enchaînent */
export function stepStage(dir) {
  if (!(lenis.limit > 0)) return;
  const p = navP ?? lenis.targetScroll / lenis.limit, eps = 0.01;
  let i = -1;
  if (dir > 0) i = STAGES.findIndex((s) => s.p > p + eps);
  else for (let k = STAGES.length - 1; k >= 0 && i < 0; k--) if (STAGES[k].p < p - eps) i = k;
  if (i >= 0) goToStage(i);
}

/* Clavier : ↓ / Page suivante / Espace = étape suivante ; ↑ / Page précédente / Maj+Espace = précédente ;
   Début / Fin = première / dernière étape. (Sans ça, une flèche ne descend que de ~40 px sur 760vh.)
   ←/→ et Échap restent pour la fiche projet (interaction.js). */
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target instanceof Element ? e.target : null;
  if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
  let go;
  switch (e.key) {
    case 'ArrowDown': case 'PageDown': go = () => stepStage(1); break;
    case 'ArrowUp': case 'PageUp': go = () => stepStage(-1); break;
    case ' ':
      if (el?.closest('button, a')) return; // Espace active le bouton qui a le focus
      go = () => stepStage(e.shiftKey ? -1 : 1); break;
    case 'Home': go = () => goToStage(0); break;
    case 'End': go = () => goToStage(STAGES.length - 1); break;
    default: return;
  }
  e.preventDefault();      // pas de défilement natif (même touche maintenue)
  if (!e.repeat) go();     // touche maintenue : une seule étape
});

/* ---------- Intro : la caméra tombe du ciel jusqu'à l'étape 01 ----------
   Elle avance image par image (au plus 1/30 s par image), pas à l'horloge : une image qui tarde (chargement d'une
   vidéo, compilation…) la met en pause un instant au lieu de la faire bondir en avant. */
export const intro = { t: SHOT || reduceMotion ? 1 : 0 };
let introRun = null;
export function playIntro(duration = 3.6) {
  if (intro.t >= 1) return Promise.resolve();
  lenis.stop();
  return new Promise((resolve) => { introRun = { duration, resolve }; });
}
/** à appeler à chaque image, avant updateCamera */
export function updateIntro(dt) {
  if (!introRun) return;
  intro.t = Math.min(intro.t + Math.min(dt, 1 / 30) / introRun.duration, 1);
  if (intro.t < 1) return;
  const { resolve } = introRun;
  introRun = null;
  lenis.start();
  resolve();
  if (pendingStage !== null) { const i = pendingStage; pendingStage = null; goToStage(i); } // clic pendant l'intro
}

const _pos = new THREE.Vector3(), _tgt = new THREE.Vector3(), _dir = new THREE.Vector3();
const _h = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
export const camState = { y: 0 };
let lastFov = 0, lastAspect = 0, lastOx = 0, lastOy = 0;

const _follow = new THREE.Vector3();
let lastT = 0, energy = 0;
/** speed : vitesse du scroll (progression / s), pour la caméra « à l'épaule » */
export function updateCamera(camera, p, t, baseFov, heroFocus, speed = 0) {
  const dt = Math.min(Math.max(t - lastT, 0), 0.05);
  lastT = t;
  const s = stageT(p), ct = s / (STAGES.length - 1);
  posCurve.getPoint(ct, _pos);
  tgtCurve.getPoint(ct, _tgt);
  if (heroFocus) { // pendant la descente, on garde le perso au centre de l'image
    _follow.copy(heroFocus).sub(v3(ON_HERO)).multiplyScalar(1 - THREE.MathUtils.smoothstep(p, 0.72, 0.95));
    _tgt.add(_follow);
  }
  if (CAM === 'side' && heroFocus) { // vue de côté pour vérifier l'animation (?cam=side)
    _pos.set(heroFocus.x + 4.2, 1.1, heroFocus.z + 0.4);
    _tgt.copy(heroFocus).setY(0.95);
  }

  // intro : départ très haut, qui ralentit en arrivant
  const k = 1 - Math.pow(1 - intro.t, 4);
  _pos.y += (1 - k) * 60;
  const roll = (rollCurve(s) + (1 - k) * 0.25) * Math.PI * 2;

  if (!SHOT) { // léger flottement
    _pos.x += Math.sin(t * 0.35) * 0.05;
    _pos.y += Math.sin(t * 0.5) * 0.04;
  }
  camera.position.copy(_pos);

  // « haut » de l'image : horizontal et tournant quand on regarde vers le bas,
  // vertical quand on regarde le mur (roll = 0 ⇒ le haut de l'image pointe vers le mur du fond)
  _dir.subVectors(_tgt, _pos).normalize();
  _h.set(-Math.sin(roll), 0, -Math.cos(roll));
  const w = THREE.MathUtils.smoothstep(_dir.y, -0.92, -0.35);
  camera.up.copy(_h).lerp(_Y, w).normalize();
  camera.lookAt(_tgt);

  // caméra « à l'épaule » pendant la descente : petits mouvements vivants, plus forts (et plus nerveux)
  // quand on scrolle vite ; le champ s'élargit un peu avec la vitesse. Au fond, tout se calme.
  let kick = 0;
  if (!SHOT && !reduceMotion) {
    const want = Math.min(speed * 2.2, 1);
    energy += (want - energy) * (1 - Math.exp(-dt * (want > energy ? 6 : 1.4)));
    const A = (1 - THREE.MathUtils.smoothstep(p, 0.72, 0.92)) * k;
    const amp = A * (0.08 + 0.3 * energy), fast = energy * A;
    const nx = Math.sin(t * 1.3) + 0.6 * Math.sin(t * 2.7 + 1.7) + 0.35 * Math.sin(t * 5.1 + 0.4) + 0.5 * fast * Math.sin(t * 11.3 + 0.9);
    const ny = Math.sin(t * 1.1 + 2.1) + 0.6 * Math.sin(t * 2.3 + 0.8) + 0.35 * Math.sin(t * 4.7 + 2.9) + 0.5 * fast * Math.sin(t * 12.7 + 2.2);
    const nr = Math.sin(t * 0.9 + 0.5) + 0.5 * Math.sin(t * 2.1 + 1.2) + 0.4 * fast * Math.sin(t * 9.1);
    camera.translateX(nx * amp * 0.5);
    camera.translateY(ny * amp * 0.5);
    camera.rotateZ(nr * A * (0.012 + 0.03 * energy));
    kick = 8 * energy * A;
  }

  const fov = baseFov / zoomCurve(s) + kick;
  const shift = 1 - THREE.MathUtils.smoothstep(p, 0.015, 0.12); // décalage plein en haut, nul dès qu'on descend
  const land = camera.aspect >= 1;
  const ox = land ? HERO_SHIFT.x * shift : 0, oy = land ? 0 : HERO_SHIFT.y * shift;
  // projection recalculée si le champ, le format (redimensionnement) ou le décalage change
  if (Math.abs(fov - lastFov) > 1e-3 || camera.aspect !== lastAspect || Math.abs(ox - lastOx) > 1e-5 || Math.abs(oy - lastOy) > 1e-5) {
    camera.fov = fov;
    const a = camera.aspect;
    if (ox || oy) camera.setViewOffset(a, 1, -ox * a, -oy, a, 1); // (unités : largeur = a, hauteur = 1)
    else camera.clearViewOffset();                                // les deux recalculent la projection
    lastFov = fov; lastAspect = a; lastOx = ox; lastOy = oy;
  }
  camera.updateMatrixWorld();
  camState.y = camera.position.y;
}

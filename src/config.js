// Réglages globaux + paramètres de test passés dans l'URL
export const params = new URLSearchParams(location.search);
// paramètres de test (?debug, ?shot, ?p) : seulement en dev (npm run dev, outils de capture). En ligne, ?p=1
// bloquerait la caméra au fond, et ?debug exposerait des fonctions internes. (?q et ?tier restent : dépannage.)
const DEV = import.meta.env.DEV;
export const DEBUG = DEV && params.has('debug');
export const SHOT = DEV && params.has('shot');    // captures : temps figé, pas d'intro
export const FORCED_P = DEV && params.has('p') ? Math.min(Math.max(parseFloat(params.get('p')) || 0, 0), 1) : null;
export const isTouch = matchMedia('(hover: none)').matches;
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Puits ---------- */
export const CFG = { R: 6, rings: 10, perRing: 10, panelH: 2.1, gapY: 0.36, gapA: 0.07, baseY: 0.3 };
CFG.arc = (Math.PI * 2) / CFG.perRing - CFG.gapA; // angle occupé par un écran
CFG.panelW = CFG.R * CFG.arc;                       // largeur le long de l'arc
CFG.aspect = CFG.panelW / CFG.panelH;               // ≈ 16:10
CFG.wellH = CFG.baseY + CFG.rings * (CFG.panelH + CFG.gapY);

/* ---------- Niveau de qualité ---------- */
const forced = params.get('tier');
export const TIER = forced === 'low' || forced === 'high' ? forced : (isTouch ? 'low' : 'high');


/* ---------- Personnage : position fixe au fond, face au mur (-z) ---------- */
export const HERO = { x: 0, z: -1.2, chest: 1.0 };

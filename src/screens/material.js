// Contenus des écrans + leur shader.
// Un « contenu » = un de tes projets (vidéo, ou titre en attendant) ou un faux site de démo.
// Shader : coins arrondis, barre de navigateur, contour au survol, reflet de vitre, brume de profondeur.
import * as THREE from 'three';
import { CFG } from '../config.js';
import { SITES, PW, PH, drawPage, recording } from './placeholders.js';
import { PROJECTS, MIN_SCREENS } from '../content/projects.js';
import { SITE } from '../content/site.js';
import VIDEOS from '../content/videos.json';
import { loadWallVideo, makeVideo, videoTexture, play } from './videos.js';

export const BAR = 0.075;                                     // hauteur de la barre de navigateur
const PAGE_VIEW = (PW * (1 - BAR) / CFG.aspect) / PH;         // part de la page visible à l'écran
const CONTENT_ASPECT = CFG.aspect / (1 - BAR);                // format de la zone sous la barre (≈ 16:9)

// uFlat : 0 = écran courbe (sur le mur), 1 = déroulé à plat (écran ouvert, devant la caméra)
export const panelVert = /* glsl */ `
  uniform float uFlat;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    float a = (uv.x - 0.5) * ${CFG.arc.toFixed(5)};
    vec3 p = mix(position, vec3(${CFG.R.toFixed(3)} * a, position.y, 0.0), uFlat);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const panelFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uMode, uScroll, uView, uAspect, uHover, uFog, uVideo;
  uniform float uBarOn, uProgress;   // écran ouvert : barre de progression de la vidéo (0 = cachée) et avancement (0 → 1)
  uniform vec2 uCrop;
  uniform vec3 uEdge, uBar;
  varying vec2 vUv;
  varying float vDepth;
  const float BAR = ${BAR.toFixed(3)};

  float sdBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float d = sdBox(p, vec2(uAspect * 0.5, 0.5), 0.07);
    float aa = fwidth(d);
    float alpha = 1.0 - smoothstep(-aa, aa, d);
    if (alpha < 0.01) discard;

    float cy = vUv.y / (1.0 - BAR);
    vec3 col;
    if (uMode > 0.5) {
      // vidéo / image : cadrage « cover » centré
      vec4 tx = texture2D(uMap, (vec2(vUv.x, cy) - 0.5) * uCrop + 0.5);
      // three.js garde les VideoTexture en sRGB (il ne les décode que dans ses propres matériaux) : décodage ici,
      // sinon la vidéo sort délavée (gamma appliqué deux fois)
      col = (uVideo > 0.5 ? sRGBTransferEOTF(tx) : tx).rgb;
    } else {
      // faux site : la page défile dans la fenêtre, comme une capture vidéo
      float v = 1.0 - (uScroll * (1.0 - uView) + (1.0 - cy) * uView);
      col = texture2D(uMap, vec2(vUv.x, v)).rgb;
    }

    // écran ouvert : barre de progression de la vidéo, en bas, sur un léger dégradé sombre (lisible sur une vidéo claire)
    if (uBarOn > 0.001) {
      col *= 1.0 - 0.45 * uBarOn * (1.0 - smoothstep(0.0, 0.2, vUv.y));
      float halfW = uAspect * 0.5 - 0.07;                        // marges latérales, à l'écart des coins arrondis
      float ht = max(0.005, aa * 1.4);                           // demi-épaisseur (au moins ~1,5 px sur petit écran)
      vec2 q = p - vec2(0.0, -0.445);                            // centre de la barre, juste au-dessus du bord bas
      float xEnd = -halfW + 2.0 * halfW * clamp(uProgress, 0.0, 1.0);
      float track = 1.0 - smoothstep(-aa, aa, sdBox(q, vec2(halfW, ht), ht));
      float done = 1.0 - smoothstep(-aa, aa, q.x - xEnd);
      float knob = 1.0 - smoothstep(-aa, aa, length(q - vec2(xEnd, 0.0)) - ht * 2.4);
      vec3 red = vec3(1.0, 0.0, 0.0);                            // rouge YouTube #ff0000 (identique en linéaire)
      col = mix(col, mix(mix(col, vec3(1.0), 0.3), red, done), track * uBarOn);
      col = mix(col, red, knob * uBarOn);
    }

    // barre de navigateur : 3 pastilles + champ d'adresse
    vec2 b = vec2(vUv.x * uAspect, vUv.y - (1.0 - BAR * 0.5));
    vec3 bar = uBar;
    for (int i = 0; i < 3; i++) {
      float dd = length(b - vec2(0.075 + float(i) * 0.045, 0.0));
      bar = mix(bar, uBar * 0.7, 1.0 - smoothstep(0.011, 0.015, dd));
    }
    float url = sdBox(b - vec2(uAspect * 0.5, 0.0), vec2(uAspect * 0.18, 0.016), 0.016);
    bar = mix(bar, vec3(1.0), (1.0 - smoothstep(-0.002, 0.002, url)) * 0.7);
    col = mix(col, bar, step(1.0 - BAR, vUv.y));

    // reflet de vitre très léger (coin haut droit)
    col += 0.035 * smoothstep(0.75, 1.35, vUv.x * 0.7 + vUv.y * 0.75);

    // contour électrique (permanent) + léger halo intérieur, plus intense au survol
    float edgeW = max(0.008, aa * 1.5) * (1.0 + uHover);
    float edge = 1.0 - smoothstep(edgeW - aa, edgeW + aa, -d);
    col += uEdge * exp(d * 36.0) * (0.18 + 0.55 * uHover);
    col = mix(col, uEdge * (1.3 + 0.7 * uHover), edge);
    col *= 1.0 + 0.06 * uHover;

    // brume de profondeur : les écrans lointains se fondent dans le noir
    col = mix(col, vec3(0.0), smoothstep(16.0, 58.0, vDepth) * 0.75 * uFog);

    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }`;

const EDGE = new THREE.Color(SITE.screenEdge || '#4f6dff');
const make = (u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: panelVert, fragmentShader: panelFrag, alphaToCoverage: true });
/** uniforms propres à un matériau d'écran ouvert (jamais partagés) : sans brume, déroulé, barre de progression */
const focusUniforms = () => ({ uFog: { value: 0 }, uFlat: { value: 0 }, uBarOn: { value: 0 }, uProgress: { value: 0 } });

/** échelle « cover » pour une image de format w/h dans la zone d'écran */
function cropFor(w, h) {
  const a = w / h;
  return a > CONTENT_ASPECT ? new THREE.Vector2(CONTENT_ASPECT / a, 1) : new THREE.Vector2(1, a / CONTENT_ASPECT);
}

/** écran d'attente d'un projet sans vidéo : son titre sur fond sombre */
function drawTitleCard(c) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 576;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(780, 140, 20, 700, 220, 760);
  grd.addColorStop(0, c.accent); grd.addColorStop(0.35, '#151735'); grd.addColorStop(1, '#07070c');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 576);
  g.fillStyle = 'rgba(255,255,255,.62)'; g.font = '500 26px system-ui, sans-serif';
  g.fillText(c.kind || 'Projet', 64, 380);
  g.fillStyle = '#fff'; g.font = '400 92px "Instrument Serif", Georgia, serif';
  g.fillText(c.title, 64, 470, 900);
  g.fillStyle = 'rgba(255,255,255,.4)'; g.font = '500 22px system-ui, sans-serif';
  g.fillText('Vidéo à venir', 64, 520);
  return cv;
}

export function createContents(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const contents = PROJECTS.map((p) => ({ type: 'project', ...p, accent: p.accent || '#7d95ff', video: VIDEOS[p.slug] || null }));
  for (let k = 0; contents.length < MIN_SCREENS && k < SITES.length; k++) {
    const s = SITES[k];
    contents.push({ type: 'demo', title: s.name, kind: s.kind, accent: s.accent, site: s, seed: k * 97 + 13,
      period: 15 + (k % 4) * 2.5, phase: k * 3.7 });
  }

  const loader = new THREE.TextureLoader();
  contents.forEach((c) => {
    const u = {
      uMap: { value: null }, uMode: { value: 1 }, uScroll: { value: 0 }, uView: { value: PAGE_VIEW },
      uAspect: { value: CFG.aspect }, uHover: { value: 0 }, uFog: { value: 1 }, uVideo: { value: 0 }, uCrop: { value: new THREE.Vector2(1, 1) },
      uEdge: { value: EDGE }, uBar: { value: new THREE.Color('#e7e7ea') },
    };
    const setMap = (tex) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso; u.uMap.value = tex; };

    if (c.type === 'demo') {
      setMap(new THREE.CanvasTexture(drawPage(c.site, c.seed)));
      u.uMode.value = 0;
    } else if (c.video) {
      const base = `/videos/${c.slug}`, q = `?v=${c.video.v}`;
      u.uCrop.value = cropFor(c.video.w, c.video.h);
      setMap(loader.load(base + '.webp' + q));                                   // poster d'abord
      loadWallVideo(base + '.mp4' + q).then((v) => { if (v) { c.wallVideo = v; u.uMap.value = videoTexture(v); u.uVideo.value = 1; } });
      c.hdUrl = base + '-hd.mp4' + q;
    } else {
      setMap(new THREE.CanvasTexture(drawTitleCard(c)));
      u.uCrop.value = cropFor(1024, 576);
      document.fonts?.ready.then(() => { u.uMap.value.image = drawTitleCard(c); u.uMap.value.needsUpdate = true; });
    }

    c.uniforms = u;
    // Tous les écrans partagent le même programme GPU, et three.js n'envoie que les uniforms présents dans le matériau :
    // ceux du mur fixent donc uFlat / uBarOn à 0, sinon ils hériteraient des valeurs de l'écran ouvert (aplati, barre).
    const wall = { uFlat: { value: 0 }, uBarOn: { value: 0 }, uProgress: { value: 0 } };
    c.base = make({ ...u, ...wall });
    c.hover = make({ ...u, ...wall, uHover: { value: 1 } });
    c.focusMat = make({ ...u, ...focusUniforms() }); // au premier plan : sans brume, se déroule (HD si dispo)
  });
  return contents;
}

/** Version HD d'un projet, chargée au premier clic. onReady(material) quand prête. */
export function requestHD(c, onReady) {
  if (!c.hdUrl) return;
  if (c.hdMat) { if (c.hdVideo.paused) { syncTime(c); play(c.hdVideo); } onReady(c.hdMat); return; }
  if (c.hdLoading) return;
  c.hdLoading = true;
  makeVideo(c.hdUrl).then((v) => {
    c.hdVideo = v;
    c.hdMat = make({ ...c.uniforms, ...focusUniforms(), uMap: { value: videoTexture(v) }, uVideo: { value: 1 } });
    syncTime(c);
    play(v);
    onReady(c.hdMat);
  }).catch((e) => console.warn('HD indisponible :', e.message || e));
}
function syncTime(c) { if (c.wallVideo && c.hdVideo) c.hdVideo.currentTime = c.wallVideo.currentTime % (c.hdVideo.duration || 1e9); }
export function pauseHD(c) { if (c?.hdVideo) c.hdVideo.pause(); }

/** Fait défiler les sites « enregistrés » ; le scroll accélère la lecture (faux sites et vidéos du mur).
    dt = 0 (captures) : lecture figée à l'instant t. */
let clock = null;
export function updateContents(contents, t, dt = 0, speed = 0) {
  const k = 1 + Math.min(speed, 1.2) * 6;
  clock = clock === null ? t : clock + dt * k;
  const rate = Math.min(k, 4);
  contents.forEach((c) => {
    if (c.type === 'demo') c.uniforms.uScroll.value = recording(clock + c.phase, c.period);
    else if (c.wallVideo && Math.abs(c.wallVideo.playbackRate - rate) > 0.2) c.wallVideo.playbackRate = rate;
  });
}

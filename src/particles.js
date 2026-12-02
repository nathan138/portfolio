// Poussière lumineuse qui flotte au fond du puits (comme sur la référence) : petits points doux et additifs,
// qui montent lentement en ondulant et scintillent un peu.
import * as THREE from 'three';
import { CFG, TIER } from './config.js';

const H = 5.5; // hauteur de la couche de poussière (m)

export function createParticles(scene) {
  const n = TIER === 'high' ? 420 : 160;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(Math.random()) * (CFG.R - 0.6), a = Math.random() * Math.PI * 2;
    pos.set([Math.cos(a) * r, Math.random() * H, Math.sin(a) * r], i * 3);
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uColor: { value: new THREE.Color('#e4e6ff') } },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime, uScale;
      varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.04 + 0.06 * seed), ${H.toFixed(1)});  // monte lentement, puis repart d'en bas
        p.x += sin(uTime * 0.3 + seed * 40.0) * 0.12;
        p.z += cos(uTime * 0.27 + seed * 23.0) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(mix(0.006, 0.022, seed * seed) * uScale / max(-mv.z, 0.3), 1.0);
        float fade = smoothstep(0.0, 0.6, p.y) * smoothstep(${H.toFixed(1)}, ${(H - 1.4).toFixed(1)}, p.y);
        vA = fade * (0.3 + 0.7 * fract(seed * 7.13)) * (0.65 + 0.35 * sin(uTime * (0.8 + seed) + seed * 50.0));
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA;
        gl_FragColor = vec4(uColor, a); // fondu additif : couleur × a
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return {
    update(t) { mat.uniforms.uTime.value = t; },
    /** taille à l'écran : pixels par mètre à 1 m de distance */
    setSize(heightPx, fovDeg) { mat.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)); },
  };
}

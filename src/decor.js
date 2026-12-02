// Décor : mur noir derrière les écrans, sol, lumières. Ambiance pénombre : la seule vraie lumière vient des écrans.
// Sol : presque noir, avec une flaque de lumière bleue qui suit le perso, une ombre de contact sous ses pieds
// et une ombre au pied du mur. Son ombre portée part vers la caméra (lumière venue des écrans, derrière lui).
import * as THREE from 'three';
import { CFG } from './config.js';

export const LIGHT_DIR = new THREE.Vector3(-0.3, 1.0, -0.85).normalize(); // vient du mur d'écrans du fond

export function createDecor(scene) {
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(CFG.R + 0.08, CFG.R + 0.08, CFG.wellH + 0.6, 112, 1, true),
    new THREE.MeshBasicMaterial({ color: '#050404', side: THREE.BackSide }),
  );
  wall.position.y = (CFG.wellH + 0.6) / 2 - 0.3;
  scene.add(wall);

  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      uPool: { value: new THREE.Color('#1f3fd6') },  // cœur de la flaque de lumière
      uMid: { value: new THREE.Color('#081a63') },
      uEdge: { value: new THREE.Color('#010208') },  // vers le mur : presque noir
      uHero: { value: new THREE.Vector2() },
      uR: { value: CFG.R },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uPool, uMid, uEdge;
      uniform vec2 uHero;
      uniform float uR;
      varying vec3 vW;
      void main() {
        float r = length(vW.xz) / uR;                     // 0 au centre du puits, 1 au mur
        float d = length(vW.xz - uHero);                  // distance au perso
        vec3 col = mix(uEdge, uMid, smoothstep(1.0, 0.2, r));
        col = mix(col, uPool, exp(-d * d / 4.0));         // flaque de lumière autour de lui
        col *= mix(1.0, 0.25, smoothstep(0.72, 1.0, r));  // ombre au pied du mur
        col *= 1.0 - 0.6 * exp(-d * d / 0.08);            // ombre de contact sous les pieds
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(CFG.R + 0.08, 128), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // très peu de lumière d'ambiance : le perso reste dans la pénombre (ses bords sont éclairés dans sa matière)
  scene.add(new THREE.HemisphereLight('#5d63b8', '#0a1a7a', 0.3));
  const sun = new THREE.DirectionalLight('#c3c9ff', 0.6); // sert surtout à l'ombre portée
  sun.target.position.set(0, 0, 0.3);
  sun.position.copy(sun.target.position).addScaledVector(LIGHT_DIR, 12);
  sun.castShadow = true;                           // seul le perso projette une ombre
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  const catcher = new THREE.Mesh(new THREE.CircleGeometry(CFG.R, 96), new THREE.ShadowMaterial({ color: '#000106', opacity: 0.8 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = 0.003;
  catcher.receiveShadow = true;
  scene.add(catcher);
  return {
    wall, floor, sun,
    /** la flaque de lumière suit le perso */
    update(hero) { floorMat.uniforms.uHero.value.set(hero.x, hero.z); },
    /** ombre plus légère quand la qualité baisse */
    setShadowSize(n) {
      if (sun.shadow.mapSize.x === n) return;
      sun.shadow.mapSize.set(n, n);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
  };
}

// Rendu selon le niveau d'effets (choisi et ajusté par la gestion de qualité, dans main.js) :
// 0 : direct, sans effet (le plus rapide)
// 1 : chaîne `postprocessing` : grain de film + zoom blur quand on scrolle vite
// 2 : + halo lumineux (bloom) : les écrans éclairent vraiment
// 3 : + flou de profondeur au fond du puits (perso net ; les écrans restent toujours nets)
// Règle : la structure de la chaîne ne change jamais en cours de route (seules des passes s'allument ou
// s'éteignent), sinon des shaders se recompilent et l'image se fige 80 à 150 ms.
import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, DepthOfFieldEffect, BloomEffect, NoiseEffect, BlendFunction,
  Effect, EffectAttribute,
} from 'postprocessing';
import { CFG, TIER } from './config.js';

class ZoomBlurEffect extends Effect { // « objectif de vitesse » : flou radial quand on scrolle vite
  constructor() {
    super('ZoomBlurEffect', /* glsl */ `
      uniform float strength;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        if (strength < 0.003) { outputColor = inputColor; return; } // pas de zoom : simple recopie
        vec2 dir = uv - 0.5;
        vec4 acc = vec4(0.0); float tot = 0.0;
        for (int i = 0; i < 16; i++) {
          float t = float(i) / 15.0, w = 1.0 - 0.65 * t;
          acc += texture2D(inputBuffer, 0.5 + dir * (1.0 - strength * t)) * w;
          tot += w;
        }
        outputColor = acc / tot;
      }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([['strength', new THREE.Uniform(0)]]) });
  }
}

class SharpWallEffect extends Effect { // après le flou de profondeur : remet net tout ce qui est sur le mur d'écrans
  constructor(camera) {
    super('SharpWallEffect', /* glsl */ `
      uniform mat4 uInvProj, uCamWorld;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec3 w = (uCamWorld * vec4(v.xyz / v.w, 1.0)).xyz;   // position du point dans le monde
        float wall = smoothstep(${(CFG.R - 0.75).toFixed(2)}, ${(CFG.R - 0.45).toFixed(2)}, length(w.xz));
        outputColor = mix(inputColor, texture2D(inputBuffer, uv), wall);
      }`, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([['uInvProj', new THREE.Uniform(new THREE.Matrix4())], ['uCamWorld', new THREE.Uniform(new THREE.Matrix4())]]),
    });
    this.cam = camera;
  }
  update() {
    this.uniforms.get('uInvProj').value.copy(this.cam.projectionMatrixInverse);
    this.uniforms.get('uCamWorld').value.copy(this.cam.matrixWorld);
  }
}

function grain() {
  const g = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
  g.blendMode.opacity.value = 0.1;
  return g;
}

export function createPost(renderer, scene, camera) {
  const floatOK = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
  const composer = new EffectComposer(renderer, {
    frameBufferType: floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType,
    multisampling: TIER === 'high' ? 4 : 0,
  });
  composer.addPass(new RenderPass(scene, camera));
  const dof = new DepthOfFieldEffect(camera, { focusDistance: 6, focusRange: 1.8, bokehScale: 0, resolutionScale: 0.5 });
  const dofPass = new EffectPass(camera, dof, new SharpWallEffect(camera));
  const zoomA = new ZoomBlurEffect(), zoomB = new ZoomBlurEffect();
  const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.82, luminanceSmoothing: 0.18, intensity: 0.45, radius: 0.7 });
  const finalBloom = new EffectPass(camera, zoomA, bloom, grain()); // niveaux 2 et 3
  const finalLite = new EffectPass(camera, zoomB, grain());          // niveau 1
  [dofPass, finalBloom, finalLite].forEach((ps) => composer.addPass(ps));
  dofPass.renderToScreen = false;
  finalBloom.renderToScreen = finalLite.renderToScreen = true; // une seule des deux est allumée à la fois
  let level = 3, focusDist = 0, dofWasOn = false;

  function render(dt, blur, dofAmount, focusPoint) {
    if (level === 0) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      dofWasOn = false;
      return;
    }
    const useDof = level >= 3 && dofAmount > 0.01;
    dofPass.enabled = useDof;
    if (useDof) {
      const d = camera.position.distanceTo(focusPoint);
      focusDist = dofWasOn ? focusDist + (d - focusDist) * (1 - Math.exp(-dt * 5)) : d; // mise au point douce
      dof.cocMaterial.focusDistance = focusDist;
      dof.bokehScale = 3 * dofAmount;
    }
    dofWasOn = useDof;
    finalBloom.enabled = level >= 2;
    finalLite.enabled = level < 2;
    zoomA.uniforms.get('strength').value = zoomB.uniforms.get('strength').value = blur;
    composer.render(dt);
  }

  return {
    render,
    get level() { return level; },
    setLevel(l) { level = l; },
    setSize() { composer.setSize(); }, // après renderer.setSize : reprend sa taille (pixel ratio compris)
    /** compile à l'avance les shaders de chaque niveau (sinon gel à leur première apparition).
        Valeurs minuscules : l'image produite est identique à une image normale. */
    warmup(focusPoint) {
      const keep = level;
      for (const l of [1, 2, 3]) { level = l; render(0, 0.004, 0.02, focusPoint); }
      level = keep;
      dofWasOn = false;
    },
    /** compile les matières de la scène pour les deux chemins (écran direct / chaîne d'effets : ce ne sont pas
        les mêmes shaders), sans rien dessiner. À rappeler quand un objet arrive (ex. le perso chargé). */
    precompile() {
      renderer.setRenderTarget(composer.inputBuffer);
      renderer.compile(scene, camera);
      renderer.setRenderTarget(null);
      renderer.compile(scene, camera);
    },
  };
}

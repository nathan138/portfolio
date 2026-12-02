// Survol et clic sur les écrans (seulement une fois arrivé au fond du puits).
// Clic : l'écran vient devant la caméra + fiche projet ; ←/→ change de projet ; Échap repose.
// Seuls les écrans de tes projets réagissent : les faux sites de démo ne sont que du décor.
import * as THREE from 'three';
import { CFG, isTouch } from './config.js';
import { requestHD, pauseHD } from './screens/material.js';

export function createInteraction({ scene, camera, panels, contents }) {
  const $ = (s) => document.querySelector(s);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const nowEl = $('#now'), nowBox = $('.now');
  const card = $('#card'), cardMeta = $('#cardMeta'), cardTitle = $('#cardTitle'), cardDesc = $('#cardDesc'), cardLink = $('#cardLink');
  const focus = { mesh: null, slot: null, ring: null, t: 0, target: 0, scrollY: 0, shown: -1 };
  let hovered = null, nowIdx = -1, enabled = false;

  const isProject = (i) => contents[i].type !== 'demo';
  const clickable = panels.filter((m) => isProject(m.userData.siteIdx)); // un rayon ne touche qu'un écran du mur
  const projectIds = contents.map((_, i) => i).filter(isProject);        // ordre de ←/→ dans la fiche

  function pick(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(clickable, false)[0];
    return hit && hit.object !== focus.mesh ? hit.object : null;
  }
  function setNow(i) {
    if (i === nowIdx) return;
    nowIdx = i;
    nowEl.textContent = contents[i].title;
  }
  function setHover(m) {
    if (m === hovered) return;
    if (hovered) hovered.material = contents[hovered.userData.siteIdx].base;
    hovered = m;
    if (hovered) { hovered.material = contents[hovered.userData.siteIdx].hover; setNow(hovered.userData.siteIdx); }
    document.body.style.cursor = hovered ? 'pointer' : '';
  }

  /* ---------- Fiche projet ---------- */
  function show(i) {
    const prev = contents[focus.shown];
    if (prev && focus.shown !== i) pauseHD(prev);
    focus.shown = i;
    const c = contents[i];
    focus.mesh.material = c.focusMat;
    requestHD(c, (mat) => { if (focus.mesh && focus.shown === i) focus.mesh.material = mat; });
    cardMeta.textContent = [c.kind, c.year].filter(Boolean).join(' · ');
    cardTitle.textContent = c.title;
    cardDesc.textContent = c.description || '';
    cardLink.hidden = !c.url;
    if (c.url) cardLink.href = c.url;
    setNow(i);
  }
  function step(dir) {
    if (!focus.mesh || focus.target !== 1) return;
    const k = projectIds.indexOf(focus.shown), n = projectIds.length;
    show(projectIds[(k + dir + n) % n]);
  }

  function grab(mesh) {
    setHover(null);
    const ring = mesh.parent;
    const slot = new THREE.Object3D(); // garde la place de l'écran dans l'anneau
    slot.position.copy(mesh.position);
    slot.quaternion.copy(mesh.quaternion);
    ring.add(slot);
    scene.attach(mesh);
    Object.assign(focus, { mesh, slot, ring, t: 0, target: 1, scrollY: window.scrollY });
    show(mesh.userData.siteIdx);
    card.classList.add('on');
    card.setAttribute('aria-hidden', 'false');
  }
  function release() {
    focus.target = 0;
    card.classList.remove('on');
    card.setAttribute('aria-hidden', 'true');
    pauseHD(contents[focus.shown]);
  }
  function focusDistance() { // distance pour que l'écran remplisse la vue (en laissant la place à la fiche)
    const th = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    return Math.max(CFG.panelW / (0.82 * 2 * th * camera.aspect), CFG.panelH / (0.56 * 2 * th));
  }

  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3();
  const _qa = new THREE.Quaternion();
  function updateFocus(dt) {
    if (!focus.mesh) return;
    focus.t += (focus.target - focus.t) * (1 - Math.exp(-dt * 6));
    const e = focus.t;
    focus.slot.getWorldPosition(_a);
    focus.slot.getWorldQuaternion(_qa);
    const dist = focusDistance();
    _b.set(0, 0, -dist).applyQuaternion(camera.quaternion).add(camera.position);
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _b.addScaledVector(_up, dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 0.17); // un peu plus haut que la fiche
    _up.multiplyScalar(Math.sin(Math.PI * e) * 0.5);
    focus.mesh.position.lerpVectors(_a, _b, e).add(_up);
    focus.mesh.quaternion.slerpQuaternions(_qa, camera.quaternion, e);
    const flat = focus.mesh.material.uniforms?.uFlat; // l'écran se déroule à plat en venant vers toi
    if (flat) flat.value = e;
    focus.mesh.updateMatrixWorld(); // déplacé après la mise à jour générale des positions
    if (focus.target === 1 && Math.abs(window.scrollY - focus.scrollY) > 60) release();
    if (focus.target === 0 && e < 0.003) { // de retour : on le remet dans son anneau, avec son contenu
      focus.ring.add(focus.mesh);
      focus.mesh.position.copy(focus.slot.position);
      focus.mesh.quaternion.copy(focus.slot.quaternion);
      focus.mesh.material = contents[focus.mesh.userData.siteIdx].base;
      focus.mesh.updateMatrixWorld();
      focus.ring.remove(focus.slot);
      focus.mesh = null;
    }
  }

  /* ---------- Événements ---------- */
  const pointer = { x: 0, y: 0, moved: false, inside: false };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    Object.assign(pointer, { x: e.clientX, y: e.clientY, moved: true, inside: true });
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { pointer.inside = false; setHover(null); });
  addEventListener('click', (e) => {
    if (e.target.closest('a, button, .card')) return;
    if (focus.mesh) { if (focus.target === 1) release(); return; }
    if (!enabled) return;
    const m = pick(e.clientX, e.clientY);
    if (m) grab(m);
  });
  addEventListener('keydown', (e) => {
    if (!focus.mesh) return;
    if (e.key === 'Escape') release();
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  });
  $('#cardPrev').addEventListener('click', () => step(-1));
  $('#cardNext').addEventListener('click', () => step(1));
  $('#cardClose').addEventListener('click', () => { if (focus.mesh && focus.target === 1) release(); });

  const PROBES = [[0.5, 0.5], [0.5, 0.22], [0.72, 0.5], [0.5, 0.78], [0.28, 0.5]];
  return {
    focus,
    get hovered() { return hovered; }, // écran survolé (la mise au point bascule dessus)
    /** on : les écrans ne sont interactifs qu'une fois arrivé au fond */
    update(dt, frame, on) {
      updateFocus(dt);
      if (on !== enabled) { enabled = on; nowBox.classList.toggle('on', on); if (!on) setHover(null); }
      if (!enabled) return;
      if (!isTouch && pointer.inside && (pointer.moved || frame % 8 === 0)) {
        pointer.moved = false;
        setHover(focus.mesh ? null : pick(pointer.x, pointer.y));
      }
      if (!hovered && !focus.mesh && frame % 45 === 0) { // « À l'écran » : un écran près du centre
        const [px, py] = PROBES[(frame / 45) % PROBES.length];
        const m = pick(innerWidth * px, innerHeight * py);
        if (m) setNow(m.userData.siteIdx);
      }
    },
    grabAt(x, y) { const m = pick(x, y); if (m) grab(m); return !!m; }, // pour les tests
  };
}

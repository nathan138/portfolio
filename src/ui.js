// Textes par-dessus la 3D : grand titre de l'accueil (étape 01), légendes en bas à gauche (étapes 02 à 05).
// Ils s'écrivent et s'effacent lettre par lettre, rapidement, à chaque étape.
// + compteur, jauge de profondeur, indication « descendre » et liens de contact.
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { SITE } from './content/site.js';
import { reduceMotion, SHOT, CFG, isTouch } from './config.js';

gsap.registerPlugin(SplitText);
const pad = (n) => String(n).padStart(2, '0');

export function createUI(stages, { onStage, onStep } = {}) {
  const $ = (s) => document.querySelector(s);
  $('#brand').textContent = SITE.brand;

  const wrap = $('#caps');
  const h = SITE.hero;
  const c = SITE.contact;
  wrap.innerHTML = `
    <section class="hero"><h1>${h.title}</h1><div class="hero-by">${h.by}</div><p>${h.subtitle}</p></section>
    ${SITE.captions.map((cap, i) => `
    <section class="cap"><div class="num">${pad(i + 2)}</div><h2>${cap.title}</h2><p>${cap.text}</p>${
      cap.cta ? `<div class="cta-row"><a class="cta" data-mail>${c.label}</a><button class="cta-copy" type="button">Copier l’adresse</button></div>` : ''}</section>`).join('')}`;
  const blocks = [...wrap.querySelectorAll('.hero, .cap')]; // un bloc par étape

  /* Contact : l'adresse n'est assemblée qu'ici, à l'exécution */
  const email = [c.user, c.domain].join('@');
  [$('#contactLink'), ...wrap.querySelectorAll('[data-mail]')].forEach((a) => { a.href = `mailto:${email}`; });
  wrap.querySelectorAll('.cta-copy').forEach((btn) => {
    let timer = 0;
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(email);
        btn.textContent = 'Adresse copiée ✓';
      } catch {
        btn.textContent = email; // presse-papiers refusé : l'adresse s'affiche, à copier à la main
      }
      clearTimeout(timer);
      timer = setTimeout(() => { btn.textContent = 'Copier l’adresse'; }, 2600);
    });
  });

  /* Indication « descendre » : visible en haut, après l'intro ; clic = plongée d'un coup jusqu'au fond (les projets) */
  const countEl = $('#count'), hint = $('#hint');
  $('#hintText').textContent = isTouch ? 'Glisse pour descendre' : 'Scrolle ou ↓ pour descendre';
  hint.addEventListener('click', () => onStage?.(stages.length - 1));

  /* Jauge de profondeur : une graduation par étape, cliquable */
  const gauge = document.createElement('nav');
  gauge.className = 'gauge';
  gauge.setAttribute('aria-label', 'Étapes de la descente');
  gauge.innerHTML = `<div class="gauge-track"><div class="gauge-fill"></div></div>
    ${stages.map((s, i) => `<button class="gauge-tick" style="top:${s.p * 100}%" data-i="${i}" aria-label="Aller à l'étape ${pad(i + 1)}"><span>${pad(i + 1)}</span></button>`).join('')}
    <div class="gauge-depth">0 m</div>`;
  document.body.appendChild(gauge);
  const fill = gauge.querySelector('.gauge-fill'), depthEl = gauge.querySelector('.gauge-depth');
  const ticks = [...gauge.querySelectorAll('.gauge-tick')];
  gauge.addEventListener('click', (e) => {
    const b = e.target.closest('.gauge-tick');
    if (b && onStage) onStage(+b.dataset.i);
  });

  /* Découpage en lettres (après chargement des polices, pour des largeurs justes) */
  const letters = new Map();
  let fontsOk = false;
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    blocks.forEach((el) => {
      const parts = [...el.querySelectorAll('.num, h1, .hero-by, h2, p')];
      const chars = parts.flatMap((p) => SplitText.create(p, { type: 'words,chars' }).chars);
      gsap.set(chars, { opacity: 0 });
      letters.set(el, { chars, cta: el.querySelector('.cta-row') });
    });
    fontsOk = true;
  });

  const tweens = new Map();
  function show(el) {
    const L = letters.get(el);
    tweens.get(el)?.kill();
    gsap.set(el, { visibility: 'visible' });
    if (SHOT || reduceMotion) { gsap.set(L.chars, { opacity: 1 }); if (L.cta) gsap.set(L.cta, { opacity: 1 }); return; }
    const tl = gsap.timeline();
    tl.to(L.chars, { opacity: 1, duration: 0.05, ease: 'none', stagger: { each: Math.min(0.016, 0.7 / L.chars.length) } });
    if (L.cta) tl.fromTo(L.cta, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, '-=0.2');
    tweens.set(el, tl);
  }
  function hide(el) {
    const L = letters.get(el);
    tweens.get(el)?.kill();
    const tl = gsap.timeline({ onComplete: () => gsap.set(el, { visibility: 'hidden' }) });
    if (L.cta) tl.to(L.cta, { opacity: 0, duration: 0.15 }, 0);
    // les lettres s'effacent une par une, de la dernière à la première, vite
    tl.to(L.chars, { opacity: 0, duration: 0.03, ease: 'none', stagger: { each: Math.min(0.008, 0.35 / L.chars.length), from: 'end' } }, 0);
    tweens.set(el, tl);
  }

  let active = -1, lastCount = '';
  const dom = { fill: '', depth: '', hint: null };
  return {
    /** p : progression du scroll ; fade : 0 quand un écran est au premier plan ; camY : hauteur caméra ; ready : intro jouée ;
        navTo : progression visée par un saut en cours (null sinon) */
    update(p, fade, camY, ready = true, navTo = null) {
      let near = 0;
      stages.forEach((s, i) => { if (Math.abs(p - s.p) < Math.abs(p - stages[near].p)) near = i; });
      const win = near === 0 ? 0.03 : 0.045; // le titre s'efface dès qu'on commence à descendre
      const passing = navTo !== null && Math.abs(stages[near].p - navTo) > 1e-3; // étape traversée pendant un saut : sans texte
      const want = fontsOk && ready && fade > 0.5 && !passing && Math.abs(p - stages[near].p) < win ? near : -1;
      if (want !== active) {
        if (active >= 0) hide(blocks[active]);
        if (want >= 0) show(blocks[want]);
        active = want;
      }

      const txt = `${pad(near + 1)} / ${pad(stages.length)}`;
      if (txt !== lastCount) {
        countEl.textContent = txt; lastCount = txt;
        ticks.forEach((t, i) => t.classList.toggle('on', i === near));
      }
      // le DOM n'est touché que si la valeur affichée change (sinon le navigateur redessine à chaque image)
      const tf = `scaleY(${p.toFixed(3)})`;
      if (tf !== dom.fill) { fill.style.transform = tf; dom.fill = tf; }
      const dtxt = `−${Math.max(0, CFG.wellH + 0.3 - camY).toFixed(1).replace('.', ',')} m`;
      if (dtxt !== dom.depth) { depthEl.textContent = dtxt; dom.depth = dtxt; }
      const hintOn = ready && p <= 0.02;
      if (hintOn !== dom.hint) { hint.classList.toggle('on', hintOn); hint.tabIndex = hintOn ? 0 : -1; dom.hint = hintOn; }
    },
  };
}

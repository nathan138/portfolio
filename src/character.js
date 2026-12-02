// Personnage du fond, animé dans le code (sans fichier d'animation) :
// - pendant la descente, il marche lentement en rond au fond du puits, un peu voûté, en regardant les écrans,
//   et lève de temps en temps la tête vers toi ;
// - en approchant du fond, il va se placer face au mur d'écrans, les parcourt du regard, se balance d'une jambe
//   sur l'autre et jette parfois un coup d'œil vers toi par-dessus l'épaule ;
// - si tu remontes, il se remet aussitôt à marcher.
// Le bas du manteau (os coat_*) bouge en ressort : il traîne derrière quand il avance, s'écarte dans les virages,
// et les jambes le poussent.
// Rendu « contre-jour » : noir mat + liseré lavande calculé dans la matière (la lumière des écrans derrière lui).
// Modèle : SITE.character.src (.glb avec squelette, voir tools/perso_mhr.py). S'il manque : mannequin simple.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { HERO, FORCED_P } from './config.js';
import { SITE } from './content/site.js';

const CIRCLE = { x: HERO.x, z: HERO.z + 1.5, r: 1.5 }; // le cercle de marche passe par la place devant le mur
const SPOT = new THREE.Vector2(HERO.x, HERO.z);
const WALK_SPEED = 0.68, STRIDE = 1.2, TURN_RATE = 1.9; // m/s, m par cycle (2 pas), rad/s : marche lente
const GO_TO_WALL = 0.72;                                  // progression du scroll à partir de laquelle il va au mur
const FINGERS = ['index1', 'index2', 'middle1', 'middle2', 'ring1', 'ring2', 'pinky1', 'pinky2'];

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const clamp = (v, m) => Math.min(Math.max(v, -m), m);
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

/* Silhouette en contre-jour : noir mat, et un liseré lavande sur les bords (plus la surface est vue de biais,
   plus elle s'allume), comme si les écrans l'éclairaient par derrière. Réglages partagés : RIM. */
const RIM = { color: { value: new THREE.Color('#9d92ff') }, strength: { value: 1.6 }, power: { value: 4.8 } };
function silhouetteMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ // presque noir : dans la pénombre, seuls les bords prennent la lumière
    color: '#020203', roughness: 0.82, metalness: 0,
    sheen: 0.05, sheenRoughness: 0.6, sheenColor: new THREE.Color('#5e52ff'),
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRimColor: RIM.color, uRimStrength: RIM.strength, uRimPower: RIM.power });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength, uRimPower;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimF = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += uRimColor * (uRimStrength * pow(rimF, uRimPower));`);
  };
  m.customProgramCacheKey = () => 'silhouette-rim';
  return m;
}

/* Pose par os : rotations exprimées dans le repère du modèle (X = côté gauche du perso, Y = haut,
   Z = devant), appliquées par-dessus la pose de repos. Indépendant des axes internes des os. */
class Rig {
  constructor(model) {
    model.updateMatrixWorld(true);
    const rootInv = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.b = {};
    model.traverse((o) => {
      if (!o.isBone) return;
      const modelQ = rootInv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
      const parentQ = rootInv.clone().multiply(o.parent.getWorldQuaternion(new THREE.Quaternion()));
      this.b[o.name] = {
        bone: o, local: o.quaternion.clone(), pos: o.position.clone(),
        inv: modelQ.invert(), up: Y.clone().applyQuaternion(parentQ.invert()), acc: new THREE.Quaternion(),
      };
    });
    this._ax = new THREE.Vector3(); this._q = new THREE.Quaternion();
  }
  begin() { for (const k in this.b) this.b[k].acc.identity(); }
  rot(name, axis, angle) {
    const r = this.b[name];
    if (!r || !angle) return;
    this._q.setFromAxisAngle(this._ax.copy(axis).applyQuaternion(r.inv), angle);
    r.acc.multiply(this._q);
  }
  apply(hipsLift) {
    for (const k in this.b) {
      const r = this.b[k];
      r.bone.quaternion.copy(r.local).multiply(r.acc);
    }
    const h = this.b.hips;
    if (h) h.bone.position.copy(h.pos).addScaledVector(h.up, hipsLift);
  }
}

function makeMannequin() { // secours, immobile, si le modèle ne se charge pas
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#15151c', roughness: 0.6 });
  const add = (geo, x, y) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); m.castShadow = true; root.add(m); };
  add(new THREE.CylinderGeometry(0.19, 0.26, 1.0, 18), 0, 0.95);
  add(new THREE.SphereGeometry(0.12, 20, 16), 0, 1.7);
  add(new THREE.CapsuleGeometry(0.07, 0.5, 4, 10), -0.1, 0.3);
  add(new THREE.CapsuleGeometry(0.07, 0.5, 4, 10), 0.1, 0.3);
  return root;
}

export function createCharacter(scene) {
  const root = new THREE.Group();
  scene.add(root);
  let rig = null, coat = [], setLoaded;
  const loaded = new Promise((resolve) => { setLoaded = resolve; }); // perso (ou mannequin de secours) en place
  const fallback = makeMannequin();
  root.add(fallback);

  // liseré de lumière venant du mur d'écrans
  const rim = new THREE.DirectionalLight('#a196ff', 1.4);
  rim.position.set(HERO.x - 1.5, 3.5, HERO.z - 6);
  rim.target.position.set(HERO.x, 1, HERO.z);
  scene.add(rim, rim.target);

  const cfg = SITE.character || {};
  if (cfg.src) {
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(cfg.src, (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      model.scale.setScalar((cfg.height || 1.8) / box.getSize(new THREE.Vector3()).y); // bonne taille
      box.setFromObject(model);
      const c = box.getCenter(new THREE.Vector3());
      model.position.set(-c.x, -box.min.y, -c.z);                                     // posé au sol
      const holder = new THREE.Group();
      holder.rotation.y = cfg.rotationY ?? 0;
      holder.add(model);
      model.traverse((o) => {
        if (!o.isMesh) return;
        if (cfg.look !== 'original') {
          const m = silhouetteMaterial();
          if (o.material?.normalMap) m.normalMap = o.material.normalMap; // garde les plis des vêtements
          o.material = m;
        }
        o.castShadow = true;
        o.frustumCulled = false;
      });
      const r = new Rig(model);
      rig = Object.keys(r.b).length ? r : null; // modèle sans squelette : reste immobile
      if (rig) { // pans du manteau : où se trouve chaque os autour du corps (repère du modèle)
        const inv = model.matrixWorld.clone().invert();
        coat = Object.keys(rig.b).filter((n) => n.startsWith('coat_')).map((name) => {
          const p = rig.b[name].bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
          return { name, left: p.x > 0, front: p.z / (Math.hypot(p.x, p.z) || 1), ax: 0, vx: 0, az: 0, vz: 0 };
        });
      }
      root.remove(fallback);
      root.add(holder);
      setLoaded();
    }, undefined, () => { console.info('Perso 3D absent : mannequin affiché à la place.'); setLoaded(); });
  } else setLoaded();

  /* ---------- État : position, direction, marche, regard ---------- */
  const startAtWall = (FORCED_P ?? 0) > GO_TO_WALL;
  const startUp = (FORCED_P ?? 0) < 0.55;
  const a0 = 0.9;
  const st = {
    x: startAtWall ? SPOT.x : CIRCLE.x + Math.sin(a0) * CIRCLE.r,
    z: startAtWall ? SPOT.y : CIRCLE.z + Math.cos(a0) * CIRCLE.r,
    heading: startAtWall ? Math.PI : Math.atan2(Math.cos(a0), -Math.sin(a0)),
    speed: 0, phase: 0, goWall: startAtWall, atWall: startAtWall, still: startAtWall ? 1 : 0, glance: 0, glanceClock: 3,
    turnVel: 0, accel: 0, yaw: 0, lookUp: startUp ? 1 : 0, upClock: startUp ? 2.5 : 4,
    watch: 0, wYaw: 0, wPitch: 0,
  };
  const focus = new THREE.Vector3();
  let watchPt = null; // écran survolé : il le regarde

  function steer(dt, p, t) {
    const heading0 = st.heading, speed0 = st.speed;
    // il va au mur en approchant du fond, et repart dès qu'on remonte
    // (petit écart entre les deux seuils pour éviter les allers-retours au moindre mouvement)
    if (p > GO_TO_WALL) st.goWall = true;
    else if (p < GO_TO_WALL - 0.04) st.goWall = false;
    let tx, tz, wanted = WALK_SPEED;
    const dWall = Math.hypot(SPOT.x - st.x, SPOT.y - st.z);
    if (st.goWall) {
      if (st.atWall || dWall < 0.05) { st.atWall = true; wanted = 0; }
      else { tx = SPOT.x; tz = SPOT.y; wanted = WALK_SPEED * Math.max(0.3, Math.min(1, dWall * 1.6)); }
    } else {
      st.atWall = false;                                             // on remonte : il se remet à marcher
      const a = Math.atan2(st.x - CIRCLE.x, st.z - CIRCLE.z) + 0.55; // un point un peu plus loin sur le cercle
      tx = CIRCLE.x + Math.sin(a) * CIRCLE.r;
      tz = CIRCLE.z + Math.cos(a) * CIRCLE.r;
    }
    const want = st.atWall ? Math.PI : Math.atan2(tx - st.x, tz - st.z); // au mur : face aux écrans (-z)
    const diff = wrap(want - st.heading);
    st.heading += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, diff));
    st.speed += (wanted - st.speed) * (1 - Math.exp(-dt * 3));
    const move = st.speed * dt * Math.max(0, Math.cos(diff)); // ralentit dans les virages serrés
    st.x += Math.sin(st.heading) * move;
    st.z += Math.cos(st.heading) * move;
    st.phase = (st.phase + (move / STRIDE) * TAU) % TAU;

    // vitesse de rotation et accélération (pour l'inertie du manteau)
    const k = 1 - Math.exp(-dt * 6), dts = Math.max(dt, 1e-3);
    st.turnVel += (wrap(st.heading - heading0) / dts - st.turnVel) * k;
    st.accel += ((st.speed - speed0) / dts - st.accel) * k;

    // au mur : immobile, face aux écrans
    const still = st.atWall && Math.abs(wrap(Math.PI - st.heading)) < 0.3 && st.speed < 0.15;
    st.still += ((still ? 1 : 0) - st.still) * (1 - Math.exp(-dt * 3));

    // au mur : il tourne la tête (et un peu le buste) vers l'écran que tu survoles
    let ww = 0;
    if (watchPt && st.still > 0.5) {
      const vx = watchPt.x - st.x, vy = watchPt.y - 1.62, vz = watchPt.z - st.z, h = st.heading;
      const lx = vx * Math.cos(h) - vz * Math.sin(h), lz = vx * Math.sin(h) + vz * Math.cos(h); // repère du perso
      const kw = 1 - Math.exp(-dt * 3.5);
      st.wYaw += (clamp(Math.atan2(lx, lz), 1.3) - st.wYaw) * kw;
      st.wPitch += (clamp(Math.atan2(vy, Math.hypot(lx, lz)), 0.6) - st.wPitch) * kw;
      ww = 1;
    }
    st.watch += (ww - st.watch) * (1 - Math.exp(-dt * 2.5));

    // regard vers la caméra, de temps en temps, quand il est au mur (pas pendant qu'il regarde un écran)
    st.glanceClock -= dt;
    if (st.glanceClock < 0) st.glanceClock = still ? 6 + Math.random() * 3 : 2;
    const g = still && !ww && st.glanceClock < 1.8 ? Math.sin((st.glanceClock / 1.8) * Math.PI) : 0;
    st.glance += (g - st.glance) * (1 - Math.exp(-dt * 6));

    // pendant la descente : il lève la tête vers toi quelques secondes, puis retourne aux écrans
    st.upClock -= dt;
    if (st.upClock < 0) st.upClock = 6 + Math.random() * 3;
    const wantUp = (1 - smooth(0.55, 0.8, p)) * (st.upClock < 2.8 ? 1 : 0) * (1 - st.still);
    st.lookUp += (wantUp - st.lookUp) * (1 - Math.exp(-dt * 2.2));

    // en marchant, il tourne la tête vers le mur d'écrans le plus proche (et balaie un peu)
    const toWall = wrap(Math.atan2(st.x, st.z) - st.heading);
    const wantYaw = clamp(toWall, 0.6) * (0.65 + 0.35 * Math.sin(t * 0.37)) * clamp01(st.speed / WALK_SPEED) * (1 - st.lookUp);
    st.yaw += (wantYaw - st.yaw) * (1 - Math.exp(-dt * 2));
  }

  function pose(t, p, dt) {
    rig.begin();
    const w = clamp01(st.speed / WALK_SPEED); // poids de la marche
    const th = st.phase, s = Math.sin(th), c = Math.cos(th);
    const sl = st.still, up = st.lookUp;

    /* posture : dos un peu voûté, épaules relâchées (basses, légèrement vers l'avant), tête portée en avant */
    rig.rot('spine', X, 0.03 + 0.03 * w - 0.03 * up);
    rig.rot('chest', X, 0.05);
    rig.rot('neck', X, 0.13);
    rig.rot('head', X, -0.06);
    rig.rot('clav_L', Y, -0.04);
    rig.rot('clav_R', Y, 0.04);
    rig.rot('clav_L', Z, -0.06);
    rig.rot('clav_R', Z, 0.06);

    /* marche lente : grands pas souples, bras détendus */
    const legL = -0.36 * s * w, legR = 0.36 * s * w; // angle des cuisses (négatif = vers l'avant)
    if (w > 0.01) {
      const knee = (o) => 0.1 + 0.8 * Math.max(0, Math.cos(th + o + 0.35)) ** 2;
      rig.rot('thigh_L', X, legL - 0.04 * w);
      rig.rot('thigh_R', X, legR - 0.04 * w);
      rig.rot('shin_L', X, knee(0) * w);
      rig.rot('shin_R', X, knee(Math.PI) * w);
      rig.rot('foot_L', X, (0.1 - 0.22 * s) * w);
      rig.rot('foot_R', X, (0.1 + 0.22 * s) * w);
      rig.rot('hips', Y, 0.08 * s * w);   // le bassin tourne avec la jambe qui avance…
      rig.rot('hips', Z, 0.03 * c * w);   // …et bascule un peu d'un côté à l'autre (les jambes restent droites)
      rig.rot('thigh_L', Z, -0.03 * c * w);
      rig.rot('thigh_R', Z, -0.03 * c * w);
      rig.rot('spine', Z, -0.025 * c * w);
      rig.rot('spine', Y, -0.06 * s * w); // épaules en opposition
      rig.rot('chest', Y, -0.05 * s * w);
      rig.rot('upperarm_L', X, 0.22 * s * w);
      rig.rot('upperarm_R', X, -0.22 * s * w);
      rig.rot('upperarm_L', Z, 0.04 * w);
      rig.rot('upperarm_R', Z, -0.04 * w);
      rig.rot('forearm_L', X, -(0.2 + 0.16 * Math.max(0, -s)) * w);
      rig.rot('forearm_R', X, -(0.2 + 0.16 * Math.max(0, s)) * w);
      rig.rot('head', Y, 0.06 * s * w);   // la tête reste stable
    }

    /* respiration */
    const br = Math.sin(t * 1.6);
    rig.rot('chest', X, -0.012 * br);
    rig.rot('clav_L', Z, 0.012 * br);
    rig.rot('clav_R', Z, -0.012 * br);

    /* regard : les écrans en marchant, et toi de temps en temps pendant la descente */
    rig.rot('neck', Y, 0.35 * st.yaw);
    rig.rot('head', Y, 0.65 * st.yaw);
    rig.rot('head', X, -0.5 * up);
    rig.rot('neck', X, -0.28 * up);

    /* au mur : il parcourt les écrans du regard, se balance d'une jambe sur l'autre, bouge un peu les mains */
    const wa = st.watch, scan = sl * (1 - wa);
    if (sl > 0.001) {
      rig.rot('head', X, (-0.2 - 0.08 * Math.sin(t * 0.23)) * scan * (1 - st.glance));
      rig.rot('head', Y, 0.3 * Math.sin(t * 0.31) * scan);
      rig.rot('neck', Y, 0.12 * Math.sin(t * 0.31 - 0.5) * scan);
      const sway = Math.sin(t * 0.45);
      rig.rot('hips', Z, 0.035 * sway * sl);
      rig.rot('thigh_L', Z, -0.035 * sway * sl);
      rig.rot('thigh_R', Z, -0.035 * sway * sl);
      rig.rot('spine', Z, -0.03 * sway * sl);
      rig.rot('thigh_L', X, -0.04 * Math.max(0, sway) * sl);  // le genou de la jambe libre se plie un peu
      rig.rot('shin_L', X, 0.09 * Math.max(0, sway) * sl);
      rig.rot('thigh_R', X, -0.04 * Math.max(0, -sway) * sl);
      rig.rot('shin_R', X, 0.09 * Math.max(0, -sway) * sl);
      rig.rot('forearm_L', X, (-0.14 - 0.03 * Math.sin(t * 0.7)) * sl);
      rig.rot('forearm_R', X, (-0.14 - 0.03 * Math.sin(t * 0.63 + 1)) * sl);
    }
    const curl = 0.06 + 0.05 * Math.sin(t * 0.7) + 0.08 * w; // doigts : à peine repliés, un peu plus en marchant
    for (const f of FINGERS) { rig.rot(`l_${f}`, Z, -curl); rig.rot(`r_${f}`, Z, curl); }

    /* il regarde l'écran survolé : surtout la tête, un peu le cou et le buste */
    if (wa > 0.001) {
      rig.rot('spine', Y, 0.15 * st.wYaw * wa);
      rig.rot('chest', Y, 0.2 * st.wYaw * wa);
      rig.rot('neck', Y, 0.25 * st.wYaw * wa);
      rig.rot('head', Y, 0.4 * st.wYaw * wa);
      rig.rot('neck', X, -0.4 * st.wPitch * wa);
      rig.rot('head', X, -0.6 * st.wPitch * wa);
    }

    /* coup d'œil par-dessus l'épaule, vers la caméra */
    const gl = st.glance;
    rig.rot('spine', Y, -0.15 * gl);
    rig.rot('chest', Y, -0.3 * gl);
    rig.rot('neck', Y, -0.5 * gl);
    rig.rot('head', Y, -0.7 * gl);

    /* bas du manteau : un ressort par pan. Cible = traînée (il avance, il accélère) + jambes qui poussent
       les pans devant ou derrière + virages qui les envoient vers l'extérieur ; le ressort ajoute le retard
       et le petit rebond du tissu. */
    if (coat.length) {
      const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      const lean = clamp(0.08 * w + 0.25 * st.accel, 0.3);
      const out = clamp(-0.5 * st.speed * st.turnVel, 0.3);
      for (const k of coat) {
        const leg = k.left ? legL : legR;
        const fwd = Math.max(0, k.front), bwd = Math.max(0, -k.front);
        const tx = lean + leg * (leg < 0 ? 0.15 + 0.75 * fwd : 0.1 + 0.6 * bwd);
        for (let i = 0; i < n; i++) {
          k.vx += ((tx - k.ax) * 55 - k.vx * 5.5) * h;
          k.ax += k.vx * h;
          k.vz += ((out - k.az) * 40 - k.vz * 4.5) * h;
          k.az += k.vz * h;
        }
        rig.rot(k.name, X, k.ax);
        rig.rot(k.name, Z, k.az);
      }
    }

    rig.apply(0.018 * Math.cos(2 * th) * w - 0.014 * w);
  }

  return {
    focus, // point regardé par la caméra pendant la descente (et point net du flou de profondeur)
    state: st,
    loaded,
    /** point (monde) que le perso regarde quand il est au mur, ou null */
    watch(p) { watchPt = p; },
    update(dt, t, p) {
      const h = Math.min(dt, 0.05);
      steer(h, p, t);
      root.position.set(st.x, 0, st.z);
      root.rotation.y = st.heading;
      if (rig) pose(t, p, h);
      focus.set(st.x, HERO.chest, st.z);
    },
  };
}

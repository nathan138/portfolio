# Personnage du fond à partir du corps humain MHR (Momentum Human Rig, Meta, licence Apache 2.0) :
# vrai corps + vrai squelette (celui qu'utilise SAM 3D Body), habillé par script :
# long manteau ouvert en bas, manches amples, pantalon droit, chaussures, cheveux courts.
# Les os principaux sont renommés comme ceux de tools/silhouette.py : l'animation de src/character.js marche telle quelle.
#
# Prérequis : assets-src/mhr/assets/lod3.fbx
#   (archive https://github.com/facebookresearch/MHR/releases/download/v1.0.1/assets.zip : seuls les lod*.fbx servent)
# Lancement : npm run perso   → public/models/perso-mhr.glb + aperçus dev-assets/perso-mhr-*.png
# Repère Blender : Z vers le haut, le personnage regarde vers -Y (sa gauche est en +X), unités en mètres.
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC = os.path.abspath(argv[0] if argv else 'assets-src/mhr/assets/lod3.fbx')
OUT = os.path.abspath(argv[1] if len(argv) > 1 else 'public/models/perso-mhr.glb')
PREVIEW = os.path.abspath(argv[2]) if len(argv) > 2 else None

IDENTITY = {0: -0.9, 1: -1.6}  # formes MHR : 0 = corpulence (− mince), 1 = masculin (−) / féminin (+)
HEM = 0.34                     # hauteur de l'ourlet du manteau (m) : mi-mollet


def log(*a):
    print('PERSO:', *a)


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def activate(*obs):
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


# ---------------------------------------------------------------- import du corps MHR
if not os.path.exists(SRC):
    print(f'PERSO: Error fichier introuvable : {SRC}')
    print('PERSO: télécharge https://github.com/facebookresearch/MHR/releases/download/v1.0.1/assets.zip '
          'et extrais assets/lod3.fbx dans assets-src/mhr/')
    sys.exit(1)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.fbx(filepath=SRC)
for o in list(scene.objects):
    if o.type == 'EMPTY':  # volumes de collision, inutiles ici
        bpy.data.objects.remove(o, do_unlink=True)
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
body = next(o for o in scene.objects if o.type == 'MESH')
arm.name, body.name = 'squelette', 'perso'

# tout en mètres, Z en haut, sans transformation d'objet
mw = body.matrix_world.copy()
body.parent = None
body.matrix_world = mw
for m in list(body.modifiers):
    body.modifiers.remove(m)
activate(body)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
activate(arm)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# silhouette : formes d'identité appliquées une fois pour toutes (pas de morph targets dans le .glb)
kb = body.data.shape_keys.key_blocks
for k in kb[1:]:
    k.value = 0
for i, v in IDENTITY.items():
    kb[f'shape_{i}'].slider_min = -10
    kb[f'shape_{i}'].value = v
activate(body)
bpy.ops.object.shape_key_remove(all=True, apply_mix=True)

body.parent = arm
mod = body.modifiers.new('squelette', 'ARMATURE')
mod.object = arm
log(f'corps : {len(body.data.vertices)} sommets, {len(arm.data.bones)} os')

# ---------------------------------------------------------------- A-pose → pose de repos naturelle
bpy.context.view_layer.update()
activate(arm)
bpy.ops.object.mode_set(mode='POSE')
PB = arm.pose.bones


def upd():
    bpy.context.view_layer.update()


def turn(name, axis, angle):
    """tourne l'os autour d'un axe du monde passant par sa tête"""
    upd()
    T = Matrix.Translation(PB[name].head.copy())
    PB[name].matrix = T @ Matrix.Rotation(angle, 4, Vector(axis).normalized()) @ T.inverted() @ PB[name].matrix
    upd()


def aim(name, child, target):
    """oriente l'os pour que la direction (sa tête → tête de child) devienne target"""
    upd()
    h, c = PB[name].head.copy(), PB[child].head.copy()
    q = (c - h).normalized().rotation_difference(Vector(target).normalized())
    T = Matrix.Translation(h)
    PB[name].matrix = T @ q.to_matrix().to_4x4() @ T.inverted() @ PB[name].matrix
    upd()


feet0 = {s: PB[f'{s}_foot'].matrix.copy() for s in 'lr'}
for s, sx in (('l', 1), ('r', -1)):
    aim(f'{s}_upleg', f'{s}_lowleg', (0.035 * sx, 0.0, -1))     # jambes presque verticales
    aim(f'{s}_lowleg', f'{s}_foot', (0.012 * sx, 0.075, -1))
    M = feet0[s].copy()                                         # pieds à plat, comme au départ
    M.translation = PB[f'{s}_foot'].matrix.translation
    PB[f'{s}_foot'].matrix = M
    upd()
    aim(f'{s}_uparm', f'{s}_lowarm', (0.13 * sx, 0.035, -1))     # bras le long du corps, un peu écartés
    aim(f'{s}_lowarm', f'{s}_wrist', (0.05 * sx, -0.2, -1))      # coude à peine fléchi
    # doigts légèrement repliés vers la paume (la paume regarde la cuisse)
    w = PB[f'{s}_wrist'].head
    palm = (PB[f'{s}_index1'].head - w).cross(PB[f'{s}_pinky1'].head - w).normalized()
    if palm.x * sx > 0:
        palm = -palm
    for finger, curl in (('index', (0.2, 0.3, 0.2)), ('middle', (0.25, 0.35, 0.22)),
                         ('ring', (0.3, 0.38, 0.24)), ('pinky', (0.34, 0.4, 0.26))):
        for j, a in enumerate(curl, 1):
            n = f'{s}_{finger}{j}'
            nxt = f'{s}_{finger}{j + 1}' if j < 3 else f'{s}_{finger}_null'
            upd()
            f = (PB[nxt].head - PB[n].head).normalized()
            turn(n, f.cross(palm), a)
    upd()
    f = (PB[f'{s}_thumb2'].head - PB[f'{s}_thumb1'].head).normalized()
    turn(f'{s}_thumb1', f.cross(palm), 0.18)

bpy.ops.object.mode_set(mode='OBJECT')
activate(body)
bpy.ops.object.modifier_apply(modifier='squelette')
activate(arm)
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='OBJECT')
mod = body.modifiers.new('squelette', 'ARMATURE')
mod.object = arm
upd()

B = {b.name: b.head_local.copy() for b in arm.data.bones}  # repères (repos)
Z_EYE, Y_EYE = B['l_eye'].z, B['l_eye'].y
Z_TOP = B['c_head_null'].z
Z_NECK, Y_NECK = B['c_neck'].z, B['c_neck'].y
Z_WAIST = B['c_spine1'].z
Z_HIP = B['root'].z
Z_CHEST = Z_NECK - 0.11   # à partir du haut de la poitrine et des omoplates, le manteau tombe droit
log(f'repères : yeux {Z_EYE:.3f}, cou {Z_NECK:.3f}, taille {Z_WAIST:.3f}, bassin {Z_HIP:.3f}')

# ---------------------------------------------------------------- vêtements façonnés à partir de la peau
# Chaque sommet garde ses poids de peau : les vêtements suivent donc le squelette sans réglage.


def category(bone):
    if bone == 'root' or bone.startswith('c_spine') or 'clavicle' in bone:
        return 'torso'
    for key in ('uparm', 'lowarm', 'upleg', 'lowleg'):
        if key in bone:
            return key
    if 'wrist' in bone or any(f in bone for f in ('thumb', 'index', 'middle', 'ring', 'pinky')):
        return 'hand'
    if any(f in bone for f in ('foot', 'talocrural', 'subtalar', 'transversetarsal', 'ball')):
        return 'foot'
    if 'neck' in bone:
        return 'neck'
    return 'head'


me = body.data
GN = {g.index: g.name for g in body.vertex_groups}
VW = [{GN[e.group]: e.weight for e in v.groups if e.weight > 1e-4} for v in me.vertices]
CAT = [{} for _ in VW]
for i, ws in enumerate(VW):
    tot = sum(ws.values()) or 1.0
    for b, w in ws.items():
        c = category(b)
        CAT[i][c] = CAT[i].get(c, 0) + w / tot                          # 'uparm', 'torso'…
        if b[:2] in ('l_', 'r_'):
            CAT[i][b[:2] + c] = CAT[i].get(b[:2] + c, 0) + w / tot      # 'l_uparm'… (un seul côté)


def share(i, *cats):
    return sum(CAT[i].get(c, 0) for c in cats)


def hair(co, i):
    """masque des cheveux : au-dessus d'une ligne qui descend du front vers la nuque"""
    t = max(0.0, min(1.0, (co.y - Y_EYE) / 0.17))
    zth = (Z_EYE + 0.06) * (1 - t) + (Z_EYE - 0.075) * t
    return smooth(zth - 0.003, zth + 0.008, co.z) * share(i, 'head')


def tube(p, pts, rad, extra):
    """écarte p de la polyligne pts : distance au moins rad(u) (u = 0 → 1 le long de la ligne), sinon +extra"""
    lens = [(pts[k + 1] - pts[k]).length for k in range(len(pts) - 1)]
    tot, acc, best = sum(lens), 0.0, None
    for k in range(len(pts) - 1):
        a, ab = pts[k], pts[k + 1] - pts[k]
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        c = a + ab * t
        dist = (p - c).length
        if best is None or dist < best[0]:
            best = (dist, c, (acc + t * lens[k]) / tot)
        acc += lens[k]
    dist, c, u = best
    if dist < 1e-6:
        return p
    return c + (p - c) / dist * max(dist + extra, rad(u))


bm = bmesh.new()
bm.from_mesh(me)
bm.verts.ensure_lookup_table()
bm.normal_update()
n = len(bm.verts)
nbr = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
nor = [v.normal.copy() for v in bm.verts]
pos, smo = [], []
for i, v in enumerate(bm.verts):
    co = v.co.copy()
    # haut du manteau, col de blouse (monte derrière et sur les côtés du cou, bord net), cuisses du pantalon,
    # cheveux courts avec un peu de volume sur le devant
    col = (smooth(Z_NECK - 0.03, Z_NECK + 0.005, co.z) * smooth(Z_NECK + 0.06, Z_NECK + 0.045, co.z)
           * smooth(-0.045, -0.005, co.y - Y_NECK) * share(i, 'neck', 'torso'))
    hm = hair(co, i)
    quiff = hm * smooth(Y_EYE + 0.1, Y_EYE + 0.02, co.y) * smooth(Z_EYE + 0.04, Z_TOP - 0.02, co.z)
    # haut du dos et des épaules (trapèzes) moins rembourré : sinon les épaules ont l'air haussées
    trap = 1 - 0.55 * smooth(Z_NECK - 0.11, Z_NECK - 0.03, co.z)
    dd = 0.017 * trap * share(i, 'torso') + 0.011 * share(i, 'upleg') + 0.002 * share(i, 'neck') + 0.013 * col
    dd += hm * (0.013 + 0.012 * smooth(Z_EYE, Z_TOP, co.z)) + 0.008 * quiff
    pos.append(co + nor[i] * dd)
    smo.append(min(1.0, share(i, 'torso') + 0.5 * share(i, 'upleg') + 0.7 * hm + 0.25 * col))

for s in 'lr':
    sleeve = [B[f'{s}_uparm'], B[f'{s}_lowarm'], B[f'{s}_wrist']]
    shin = [B[f'{s}_lowleg'], B[f'{s}_foot']]
    for i in range(n):
        k = smooth(0.25, 0.6, share(i, s + '_uparm', s + '_lowarm'))  # manche ample, coupée net au poignet
        if k > 0:
            # pas de rayon imposé au sommet de l'épaule (sinon la manche fait une boule qui remonte)
            pos[i] = pos[i].lerp(tube(pos[i], sleeve, lambda u: (0.056 - 0.01 * u) * smooth(0.03, 0.16, u), 0.009), k)
        k = smooth(0.3, 0.7, share(i, s + '_lowleg'))                # jambe de pantalon droite
        if k > 0:
            pos[i] = pos[i].lerp(tube(pos[i], shin, lambda u: 0.063 - 0.007 * u, 0.01), k)
    # chaussure : le pied devient son enveloppe convexe (plus d'orteils, semelle plate)
    hb = bmesh.new()
    for i in range(n):
        if share(i, s + '_foot') > 0.5:
            hb.verts.new(pos[i])
    bmesh.ops.convex_hull(hb, input=hb.verts[:])
    bmesh.ops.delete(hb, geom=[v for v in hb.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(hb, faces=hb.faces[:])
    shoe = BVHTree.FromBMesh(hb)
    for i in range(n):
        f = smooth(0.15, 0.6, share(i, s + '_foot'))
        if f > 0:
            loc, normal, _, _ = shoe.find_nearest(pos[i])
            if loc is not None:
                pos[i] = pos[i].lerp(loc + normal * 0.007, f)
                smo[i] = max(smo[i], 0.5 * f)
    hb.free()

for it in range(25):  # lissage de Taubin : efface les muscles sous le tissu sans faire fondre le volume
    for lam in (0.5, -0.53):
        new = []
        for i in range(n):
            if smo[i] <= 0 or not nbr[i]:
                new.append(pos[i])
                continue
            avg = sum((pos[j] for j in nbr[i]), Vector()) / len(nbr[i])
            new.append(pos[i] + (avg - pos[i]) * lam * smo[i])
        pos = new

# revers : encolure en V, la chemise apparaît en retrait sur la poitrine
for i in range(n):
    co = pos[i]
    tor = share(i, 'torso')
    if tor <= 0 or co.y > Y_NECK - 0.03:
        continue
    vw = 0.085 * smooth(Z_NECK - 0.2, Z_NECK + 0.01, co.z)
    vm = smooth(vw, vw - 0.008, abs(co.x)) * smooth(Z_NECK - 0.21, Z_NECK - 0.18, co.z) * tor
    pos[i] = co - nor[i] * 0.016 * vm
for i, v in enumerate(bm.verts):
    v.co = pos[i]
bm.normal_update()
bm.to_mesh(me)
for p in me.polygons:
    p.use_smooth = True
me.update()

# ---------------------------------------------------------------- pans du manteau : tombent droit, s'évasent en bas
# contour du corps habillé mesuré sans les bras (ils pendent le long des hanches, hors du manteau)
arms = [share(i, 'uparm', 'lowarm', 'hand') > 0.3 for i in range(n)]
kd = KDTree(n - sum(arms))
for i, v in enumerate(bm.verts):
    if not arms[i]:
        kd.insert(v.co, i)
kd.balance()
bmesh.ops.delete(bm, geom=[v for i, v in enumerate(bm.verts) if arms[i]], context='VERTS')
bvh = BVHTree.FromBMesh(bm)
bm.free()


def hull(points):
    pts = sorted(set((round(p[0], 5), round(p[1], 5)) for p in points))
    if len(pts) < 3:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def section(z, c):
    """contour convexe du corps habillé à la hauteur z (rayons tirés de l'extérieur vers le centre c)"""
    pts = []
    for k in range(180):
        a = 2 * math.pi * k / 180
        dr = Vector((math.cos(a), math.sin(a), 0))
        hit = bvh.ray_cast(Vector((c.x, c.y, z)) + dr * 1.5, -dr, 1.5)
        if hit[0] is not None:
            pts.append((hit[0].x, hit[0].y))
    return hull(pts)


def radius(poly, c, a):
    """distance du centre c au contour poly dans la direction a"""
    dx, dy = math.cos(a), math.sin(a)
    best = 0.0
    for k in range(len(poly)):
        (x1, y1), (x2, y2) = poly[k], poly[(k + 1) % len(poly)]
        ex, ey = x2 - x1, y2 - y1
        den = dx * ey - dy * ex
        if abs(den) < 1e-9:
            continue
        t = ((x1 - c.x) * ey - (y1 - c.y) * ex) / den
        u = ((x1 - c.x) * dy - (y1 - c.y) * dx) / den
        if t > 0 and -1e-6 <= u <= 1 + 1e-6:
            best = max(best, t)
    return best


Z_FIT = Z_HIP - 0.07                    # jusqu'ici le pan suit le corps (sans jamais rentrer), ensuite il s'évase
hip = section(Z_FIT, Vector((0, 0.02, 0)))
C = Vector((sum(p[0] for p in hip) / len(hip), sum(p[1] for p in hip) / len(hip), 0))
FRONT = -math.pi / 2                    # angle du milieu devant (le perso regarde vers -Y), 0 = son côté gauche
# poches plaquées : (angle du centre, demi-largeur en m, haut, bas)
POCKETS = [(FRONT + 0.95, 0.085, Z_HIP - 0.03, Z_HIP - 0.21),        # poche basse gauche
           (FRONT - 0.95, 0.085, Z_HIP - 0.03, Z_HIP - 0.21),        # poche basse droite
           (FRONT + 0.62, 0.05, Z_NECK - 0.15, Z_NECK - 0.25)]       # poche de poitrine (gauche)
ZS = [Z_CHEST, Z_CHEST - 0.025]
while ZS[-1] - 0.045 > Z_FIT:
    ZS.append(ZS[-1] - 0.045)
ZS.append(Z_FIT)
while ZS[-1] - 0.05 > HEM:
    ZS.append(ZS[-1] - 0.05)
ZS.append(HEM)
for _, _, zt, zb in POCKETS:            # anneaux en plus pour des bords de poche nets
    ZS += [zt + 0.005, zt - 0.005, zb + 0.005, zb - 0.005]
ZS = sorted(set(round(z, 4) for z in ZS), reverse=True)
NSEG = 112


def angdiff(a, b):
    return math.atan2(math.sin(a - b), math.cos(a - b))


grid, prev, base = [], None, None
for z in ZS:
    # demi-ouverture devant (rad) : revers en V sur la poitrine, boutonné à la taille, ouvert en bas
    lapel = math.atan2(0.085 * smooth(Z_NECK - 0.2, Z_NECK + 0.01, z), 0.14)
    gap = max(0.012, lapel, 0.15 * smooth(Z_WAIST, HEM, z))
    a0, a1 = FRONT + gap, FRONT + 2 * math.pi - gap
    angles = [a0 + (a1 - a0) * j / NSEG for j in range(NSEG + 1)]
    if z >= Z_FIT - 1e-6:
        poly = section(z, C)
        # en haut, le pan part de sous le haut du manteau, puis s'en détache peu à peu
        clear = -0.012 + 0.016 * smooth(Z_CHEST, Z_CHEST - 0.07, z) + 0.008 * smooth(Z_CHEST - 0.07, Z_FIT, z)
        rs = [radius(poly, C, a) + clear for a in angles]
        if prev:
            rs = [max(r, p) for r, p in zip(rs, prev)]  # le tissu tombe : il ne rentre jamais sous ce qui est au-dessus
        base = rs
    else:
        f = (Z_FIT - z) / (Z_FIT - HEM)
        rs = [r + (0.045 + 0.03 * abs(math.sin(a))) * f ** 1.15 for r, a in zip(base, angles)]
    prev = rs
    fold = smooth(Z_HIP, HEM, z)
    lapel_h = 0.006 * smooth(Z_WAIST - 0.03, Z_WAIST + 0.06, z)  # revers et bords de devant un peu relevés
    ring = []
    for a, r in zip(angles, rs):
        r *= 1 + 0.03 * fold * (0.55 * math.sin(7 * a + 1.3) + 0.3 * math.sin(13 * a + 0.4) + 0.15 * math.sin(3 * a + 2.0))
        edge = min(a - a0, a1 - a)
        r += lapel_h * smooth(0.3, 0.14, edge)
        for pa, hw, zt, zb in POCKETS:
            d = abs(angdiff(a, pa)) * r
            r += 0.0045 * smooth(hw, hw - 0.006, d) * smooth(zt + 0.003, zt - 0.003, z) * smooth(zb - 0.003, zb + 0.003, z)
        ring.append(Vector((C.x + r * math.cos(a), C.y + r * math.sin(a), z + 0.008 * fold * math.sin(5 * a))))
    grid.append(ring)

sbm = bmesh.new()
vs = [[sbm.verts.new(p) for p in ring] for ring in grid]
for i in range(len(vs) - 1):
    for j in range(NSEG):
        sbm.faces.new((vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]))
bmesh.ops.recalc_face_normals(sbm, faces=sbm.faces[:])
sme = bpy.data.meshes.new('pans')
sbm.to_mesh(sme)
sbm.free()
coat = bpy.data.objects.new('pans', sme)
scene.collection.objects.link(coat)
for p in sme.polygons:
    p.use_smooth = True
activate(coat)
sol = coat.modifiers.new('epaisseur', 'SOLIDIFY')
sol.thickness, sol.offset, sol.use_even_offset = 0.006, -1, True
bpy.ops.object.modifier_apply(modifier='epaisseur')


# os des pans : 8 chaînes d'un os autour du bas du manteau (animées en ressort dans src/character.js),
# aucune pile au milieu devant pour que les deux pans de l'ouverture restent indépendants
NCH = 8
CH_A = [FRONT + (k + 0.5) * 2 * math.pi / NCH for k in range(NCH)]


def ring_point(z, a):
    ring = grid[min(range(len(ZS)), key=lambda k: abs(ZS[k] - z))]
    return min(ring, key=lambda p: abs(angdiff(math.atan2(p.y - C.y, p.x - C.x), a)))


activate(arm)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm.data.edit_bones
for k, a in enumerate(CH_A):
    top, bot = ring_point(Z_HIP - 0.02, a), ring_point(HEM, a)
    b = eb.new(f'coat_{k}')
    b.head = Vector((C.x + (top.x - C.x) * 0.92, C.y + (top.y - C.y) * 0.92, top.z))
    b.tail = Vector((C.x + (bot.x - C.x) * 0.92, C.y + (bot.y - C.y) * 0.92, bot.z))
    b.parent = eb['root']
bpy.ops.object.mode_set(mode='OBJECT')


def coat_weights(co):
    # en haut : mêmes poids que le corps juste dessous ; plus bas : bassin, puis les os des pans
    # (les deux plus proches) et un peu la cuisse du même côté, pour qu'elle ne traverse jamais le tissu
    _, idx, _ = kd.find(co)
    side = 'l' if co.x > C.x else 'r'
    u = ((math.atan2(co.y - C.y, co.x - C.x) - CH_A[0]) % (2 * math.pi)) / (2 * math.pi / NCH)
    k0, f = int(u) % NCH, u - int(u)
    k1 = (k0 + 1) % NCH
    if k0 == NCH - 1:  # de part et d'autre de l'ouverture : chaque pan ne suit que son côté
        k0 = k1 = 0 if side == 'l' else NCH - 1
    back = smooth(0.0, 0.1, co.y - C.y)
    hang = 0.82 * smooth(Z_HIP + 0.02, Z_HIP - 0.18, co.z)
    lw = 0.26 * smooth(Z_HIP, HEM, co.z) * smooth(0.015, 0.09, abs(co.x - C.x)) * (1 - 0.6 * back)
    own = {'root': max(0.0, 1 - lw - hang), f'{side}_upleg': lw}
    own[f'coat_{k0}'] = own.get(f'coat_{k0}', 0) + hang * (1 - f)
    own[f'coat_{k1}'] = own.get(f'coat_{k1}', 0) + hang * f
    t = smooth(Z_WAIST, Z_HIP - 0.04, co.z)
    w = {}
    for b, x in VW[idx].items():
        w[b] = w.get(b, 0) + x * (1 - t)
    for b, x in own.items():
        w[b] = w.get(b, 0) + x * t
    top = sorted(w.items(), key=lambda kv: -kv[1])[:4]  # 4 influences au plus (glTF)
    tot = sum(x for _, x in top)
    return {b: x / tot for b, x in top if x / tot > 0.01}


groups = {}
for v in sme.vertices:
    for b, x in coat_weights(v.co).items():
        if b not in groups:
            groups[b] = coat.vertex_groups.new(name=b)
        groups[b].add([v.index], x, 'REPLACE')

activate(body, coat)
bpy.ops.object.join()
fig = bpy.context.active_object

# ---------------------------------------------------------------- noms d'os attendus par src/character.js
RENAME = {'root': 'hips', 'c_spine1': 'spine', 'c_spine3': 'chest', 'c_neck': 'neck', 'c_head': 'head'}
for s, S in (('l', 'L'), ('r', 'R')):
    RENAME.update({f'{s}_clavicle': f'clav_{S}', f'{s}_uparm': f'upperarm_{S}', f'{s}_lowarm': f'forearm_{S}',
                   f'{s}_wrist': f'hand_{S}', f'{s}_upleg': f'thigh_{S}', f'{s}_lowleg': f'shin_{S}',
                   f'{s}_foot': f'foot_{S}'})
for old, new in RENAME.items():
    arm.data.bones[old].name = new
    g = fig.vertex_groups.get(old)
    if g:
        g.name = new

mat = bpy.data.materials.new('noir')
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value = (0.02, 0.02, 0.025, 1)
bsdf.inputs['Roughness'].default_value = 0.5
fig.data.materials.clear()
fig.data.materials.append(mat)
tris = sum(len(p.vertices) - 2 for p in fig.data.polygons)
log(f'{tris} triangles, {len(fig.vertex_groups)} groupes de sommets')

os.makedirs(os.path.dirname(OUT), exist_ok=True)
activate(arm, fig)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False,
                          export_yup=True, export_texcoords=False, export_animations=False, export_skins=True,
                          export_morph=False)
log(f'exporté → {OUT}')

# ---------------------------------------------------------------- aperçus : volumes (3 vues + pas de marche) et ombres chinoises
if PREVIEW:
    os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)
    world = bpy.data.worlds.new('fond')
    scene.world = world
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    cam.data.lens = 50
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 560, 760
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading

    def look(flat):
        world.color = (0.86, 0.87, 0.9) if flat else (0.045, 0.045, 0.055)
        sh.light, sh.color_type = ('FLAT' if flat else 'STUDIO'), 'SINGLE'
        sh.single_color = (0.0, 0.0, 0.0) if flat else (0.55, 0.55, 0.6)

    def shot(name, loc):
        cam.location = loc
        cam.rotation_euler = (Vector((0, 0, 0.95)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{PREVIEW}-{name}.png'
        bpy.ops.render.render(write_still=True)

    look(False)
    shot('face', (1.9, -3.6, 1.35))
    shot('profil', (4.0, -0.05, 1.2))
    shot('dos', (-1.9, 3.6, 1.35))
    activate(arm)
    bpy.ops.object.mode_set(mode='POSE')
    PB = arm.pose.bones
    turn('thigh_L', (1, 0, 0), -0.42)
    turn('shin_L', (1, 0, 0), 0.25)
    turn('thigh_R', (1, 0, 0), 0.38)
    turn('shin_R', (1, 0, 0), 0.55)
    turn('upperarm_L', (1, 0, 0), 0.3)
    turn('upperarm_R', (1, 0, 0), -0.3)
    turn('spine', (1, 0, 0), 0.06)
    turn('head', (1, 0, 0), 0.12)
    for k, ang in {0: -0.32, 1: -0.14, 4: 0.24, 5: 0.12, 2: 0.04, 3: 0.08}.items():  # pans poussés par les jambes
        turn(f'coat_{k}', (1, 0, 0), ang)
    bpy.ops.object.mode_set(mode='OBJECT')
    shot('marche', (4.0, -0.6, 1.2))
    look(True)
    shot('ombre', (4.0, -0.6, 1.2))
    log('aperçus rendus')

# Personnage du fond, modélisé par script dans Blender : homme en long manteau + squelette.
# Pose de repos neutre (bras le long du corps). La marche et le geste « attraper » sont animés dans le site.
# Lancement : npm run silhouette   → public/models/perso.glb + aperçus dev-assets/silhouette-*.png
# Repère Blender : Z vers le haut, le personnage regarde vers -Y, unités en mètres.
import bpy, bmesh, math, sys, os
from mathutils import Vector
from mathutils.geometry import intersect_point_line

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/models/perso.glb')
PREVIEW = os.path.abspath(argv[1]) if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def link(ob):
    scene.collection.objects.link(ob)
    return ob


def activate(ob):
    for o in scene.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


def bake(ob):
    """remplace l'objet par une copie avec ses modificateurs appliqués"""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    new = link(bpy.data.objects.new(ob.name + '_m', me))
    new.matrix_world = ob.matrix_world.copy()
    bpy.data.objects.remove(ob)
    return new


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- articulations (pose de repos)
J = {'pelvis': (0, 0, 0.98), 'waist': (0, 0.012, 1.13), 'chest': (0, 0, 1.31),
     'neck': (0, 0.004, 1.50), 'headbase': (0, -0.004, 1.575)}
HEADTOP = (0, -0.004, 1.78)
FINGERS = [(-0.024, 0.830, 0.770), (-0.008, 0.824, 0.757), (0.008, 0.826, 0.761), (0.023, 0.832, 0.776)]
for s, sx in (('L', 1), ('R', -1)):
    J.update({'sh' + s: (0.178 * sx, 0.02, 1.445), 'el' + s: (0.212 * sx, 0.045, 1.18),
              'cu' + s: (0.222 * sx, 0.025, 0.955), 'wr' + s: (0.224 * sx, 0.02, 0.92), 'pa' + s: (0.226 * sx, 0.012, 0.866),
              'thb' + s: (0.214 * sx, -0.02, 0.878), 'tht' + s: (0.208 * sx, -0.045, 0.842),
              'hip' + s: (0.094 * sx, 0, 0.93), 'kn' + s: (0.1 * sx, -0.012, 0.52), 'ca' + s: (0.102 * sx, 0.005, 0.33),
              'he' + s: (0.104 * sx, 0.025, 0.12), 'an' + s: (0.105 * sx, 0.035, 0.085),
              'hl' + s: (0.105 * sx, 0.068, 0.042), 'to' + s: (0.113 * sx, -0.155, 0.034)})
    for k, (dy, zb, zt) in enumerate(FINGERS, 1):  # doigts vers le bas, paume tournée vers la cuisse
        J[f'f{k}b' + s] = (0.228 * sx, 0.012 + dy, zb)
        J[f'f{k}t' + s] = (0.226 * sx, 0.012 + dy * 1.15, zt)

E = [('pelvis', 'waist'), ('waist', 'chest'), ('chest', 'neck'), ('neck', 'headbase')]
RAD = {'pelvis': 0.152, 'waist': 0.132, 'chest': 0.172, 'neck': 0.05, 'headbase': 0.048}
RAD2 = {'pelvis': 0.112, 'waist': 0.097, 'chest': 0.114}  # profondeur du tronc (rayon y)
for s in 'LR':
    E += [('chest', 'sh' + s), ('sh' + s, 'el' + s), ('el' + s, 'cu' + s), ('cu' + s, 'wr' + s), ('wr' + s, 'pa' + s),
          ('pa' + s, 'thb' + s), ('thb' + s, 'tht' + s),
          ('pelvis', 'hip' + s), ('hip' + s, 'kn' + s), ('kn' + s, 'ca' + s), ('ca' + s, 'he' + s), ('he' + s, 'an' + s),
          ('an' + s, 'to' + s), ('an' + s, 'hl' + s)]
    E += [x for k in '1234' for x in [('pa' + s, f'f{k}b' + s), (f'f{k}b' + s, f'f{k}t' + s)]]
    RAD.update({'sh' + s: 0.071, 'el' + s: 0.058, 'cu' + s: 0.048, 'wr' + s: 0.026, 'pa' + s: 0.033,
                'thb' + s: 0.012, 'tht' + s: 0.0095, 'hip' + s: 0.095, 'kn' + s: 0.072, 'ca' + s: 0.07,
                'he' + s: 0.064, 'an' + s: 0.043, 'hl' + s: 0.041, 'to' + s: 0.037})
    for k in '1234':
        RAD[f'f{k}b' + s], RAD[f'f{k}t' + s] = 0.0105, 0.0085

# ---------------------------------------------------------------- squelette
BONES = [('hips', 'pelvis', 'waist', None), ('spine', 'waist', 'chest', 'hips'), ('chest', 'chest', 'neck', 'spine'),
         ('neck', 'neck', 'headbase', 'chest'), ('head', 'headbase', 'HEADTOP', 'neck')]
for s in 'LR':
    BONES += [(f'clav_{s}', 'chest', 'sh' + s, 'chest'), (f'upperarm_{s}', 'sh' + s, 'el' + s, f'clav_{s}'),
              (f'forearm_{s}', 'el' + s, 'wr' + s, f'upperarm_{s}'), (f'hand_{s}', 'wr' + s, 'pa' + s, f'forearm_{s}'),
              (f'thumb_{s}', 'thb' + s, 'tht' + s, f'hand_{s}')]
    BONES += [(f'finger{k}_{s}', f'f{k}b' + s, f'f{k}t' + s, f'hand_{s}') for k in '1234']
    BONES += [(f'thigh_{s}', 'hip' + s, 'kn' + s, 'hips'), (f'shin_{s}', 'kn' + s, 'an' + s, f'thigh_{s}'),
              (f'foot_{s}', 'an' + s, 'to' + s, f'shin_{s}')]
P = dict(J, HEADTOP=HEADTOP)
SEG = [(name, Vector(P[h]), Vector(P[t]), RAD.get(h, 0.05), RAD.get(t, 0.05)) for name, h, t, _ in BONES]


def weights_body(co):
    """poids d'un sommet du corps : os les plus proches, distance rapportée à l'épaisseur du membre"""
    best = []
    for name, a, b, ra, rb in SEG:
        p, t = intersect_point_line(co, a, b)
        t = max(0.0, min(1.0, t))
        d = (co - a.lerp(b, t)).length / (ra + (rb - ra) * t)
        best.append((d, name))
    best.sort()
    w = [(1.0 / max(d, 1e-3) ** 8, n) for d, n in best[:3]]
    tot = sum(x for x, _ in w)
    return {n: x / tot for x, n in w if x / tot > 0.01}


def weights_coat(co):
    """le manteau suit le tronc ; ses épaules suivent un peu les bras, son bas un peu les cuisses"""
    x, y, z = co
    side = 'L' if x > 0 else 'R'
    if z < 1.0:
        legw = 0.4 * smooth(0.02, 0.16, abs(x)) * smooth(0.98, 0.55, z)
        w = {'hips': 1 - legw, f'thigh_{side}': legw}
    elif z < 1.25:
        t = smooth(1.0, 1.25, z)
        w = {'hips': 1 - t, 'spine': t}
    else:
        t = smooth(1.25, 1.45, z)
        w = {'spine': 1 - t, 'chest': t}
        sh = smooth(0.13, 0.23, abs(x)) * smooth(1.33, 1.46, z)
        if sh > 0:
            w = {k: v * (1 - 0.3 * sh) for k, v in w.items()}
            w[f'upperarm_{side}'] = 0.3 * sh
    return {k: v for k, v in w.items() if v > 0.01}


def assign(ob, fn):
    groups = {}
    for v in ob.data.vertices:
        for name, wt in fn(ob.matrix_world @ v.co).items():
            if name not in groups:
                groups[name] = ob.vertex_groups.new(name=name)
            groups[name].add([v.index], wt, 'REPLACE')


# ---------------------------------------------------------------- corps (modificateur Skin)
names = list(J)
idx = {n: i for i, n in enumerate(names)}
me = bpy.data.meshes.new('corps')
me.from_pydata([J[n] for n in names], [(idx[a], idx[b]) for a, b in E], [])
me.update()
body = link(bpy.data.objects.new('corps', me))
activate(body)
bpy.ops.object.modifier_add(type='SKIN')
sv = me.skin_vertices[0].data
for n in names:
    sv[idx[n]].radius = (RAD[n], RAD2.get(n, RAD[n]))
    sv[idx[n]].use_root = n == 'pelvis'
body.modifiers[-1].use_smooth_shade = True
bpy.ops.object.modifier_add(type='SUBSURF')
body.modifiers[-1].levels = 2
body = bake(body)
assign(body, weights_body)
parts = [body]


# ---------------------------------------------------------------- tête (ellipsoïdes), droite au repos
def ellipsoid(name, center, radii):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=1, location=center)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = radii
    bpy.ops.object.shade_smooth()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    assign(ob, lambda co: {'head': 1.0})
    return ob

H = Vector((0, -0.004, 1.668))
parts += [ellipsoid('crane', H, (0.081, 0.096, 0.106)),
          ellipsoid('cheveux', H + Vector((0, 0.014, 0.028)), (0.085, 0.097, 0.092)),
          ellipsoid('machoire', H + Vector((0, -0.05, -0.05)), (0.058, 0.054, 0.052)),
          ellipsoid('oreilleL', H + Vector((0.08, 0.006, -0.006)), (0.01, 0.022, 0.03)),
          ellipsoid('oreilleR', H + Vector((-0.08, 0.006, -0.006)), (0.01, 0.022, 0.03))]

# ---------------------------------------------------------------- long manteau (anneaux reliés)
RINGS = [  # hauteur, demi-largeur, demi-profondeur, décalage avant/arrière
    (1.540, 0.068, 0.064, 0.010),   # col
    (1.505, 0.135, 0.098, 0.015),
    (1.455, 0.224, 0.120, 0.020),   # épaules
    (1.380, 0.212, 0.130, 0.020),
    (1.240, 0.197, 0.134, 0.020),
    (1.100, 0.184, 0.130, 0.020),   # taille
    (0.970, 0.198, 0.138, 0.022),
    (0.800, 0.208, 0.148, 0.026),
    (0.620, 0.218, 0.157, 0.030),
    (0.450, 0.228, 0.166, 0.034),   # ourlet, sous les genoux
]
N = 64
bm = bmesh.new()
grid = []
for z, a, b, yc in RINGS:
    fold = max(0.0, min(1.0, (1.15 - z) / 0.7))  # plis de plus en plus marqués vers le bas
    ring = []
    for k in range(N):
        t = 2 * math.pi * k / N
        f = 1 + 0.04 * fold * (0.55 * math.sin(7 * t + 1.3) + 0.3 * math.sin(13 * t + 0.4) + 0.15 * math.sin(3 * t + 2.0))
        ring.append(bm.verts.new((a * f * math.cos(t), yc + b * f * math.sin(t), z + 0.012 * fold * math.sin(5 * t))))
    grid.append(ring)
for i in range(len(grid) - 1):
    for k in range(N):
        bm.faces.new((grid[i][k], grid[i][(k + 1) % N], grid[i + 1][(k + 1) % N], grid[i + 1][k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
cme = bpy.data.meshes.new('manteau')
bm.to_mesh(cme)
bm.free()
coat = link(bpy.data.objects.new('manteau', cme))
activate(coat)
bpy.ops.object.shade_smooth()
bpy.ops.object.modifier_add(type='SOLIDIFY')
coat.modifiers[-1].thickness = 0.012
bpy.ops.object.modifier_add(type='SUBSURF')
coat.modifiers[-1].levels = 2
coat = bake(coat)
assign(coat, weights_coat)
parts.append(coat)

# ---------------------------------------------------------------- assemblage, matériau
mat = bpy.data.materials.new('noir')
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value = (0.02, 0.02, 0.025, 1)
bsdf.inputs['Roughness'].default_value = 0.45
for o in parts:
    o.data.materials.clear()
    o.data.materials.append(mat)
activate(parts[0])
for o in parts[1:]:
    o.select_set(True)
bpy.ops.object.join()
fig = bpy.context.active_object
fig.name = 'silhouette'
tris = sum(len(p.vertices) - 2 for p in fig.data.polygons)
print(f'SILHOUETTE: {tris} triangles, {len(fig.vertex_groups)} groupes de sommets')

# ---------------------------------------------------------------- squelette + liaison
arm_data = bpy.data.armatures.new('squelette')
arm = link(bpy.data.objects.new('squelette', arm_data))
activate(arm)
bpy.ops.object.mode_set(mode='EDIT')
for name, h, t, _ in BONES:
    b = arm_data.edit_bones.new(name)
    b.head, b.tail, b.roll = P[h], P[t], 0.0
for name, _, _, parent in BONES:
    if parent:
        arm_data.edit_bones[name].parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
fig.parent = arm
mod = fig.modifiers.new('squelette', 'ARMATURE')
mod.object = arm
print(f'SILHOUETTE: {len(BONES)} os')

os.makedirs(os.path.dirname(OUT), exist_ok=True)
activate(arm)
fig.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=False,
                          export_yup=True, export_texcoords=False, export_animations=False, export_skins=True)
print(f'SILHOUETTE: exporté → {OUT}')

# ---------------------------------------------------------------- aperçus : repos + pose test (bras levé, pas en avant)
if PREVIEW:
    os.makedirs(os.path.dirname(PREVIEW), exist_ok=True)
    world = bpy.data.worlds.new('fond')
    world.color = (0.045, 0.045, 0.055)
    scene.world = world
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    cam.data.lens = 50
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 560, 760
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading
    sh.light, sh.color_type, sh.single_color = 'STUDIO', 'SINGLE', (0.55, 0.55, 0.6)

    def shot(name, loc):
        cam.location = loc
        cam.rotation_euler = (Vector((0, 0, 1.0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{PREVIEW}-{name}.png'
        bpy.ops.render.render(write_still=True)

    shot('repos', (2.4, -3.4, 1.4))
    pb = arm.pose.bones
    for n, r in {'upperarm_L': (-2.7, 0, 0.15), 'thigh_R': (-0.45, 0, 0), 'shin_R': (0.5, 0, 0),
                 'thigh_L': (0.3, 0, 0), 'head': (-0.4, 0, 0)}.items():
        pb[n].rotation_mode = 'XYZ'
        pb[n].rotation_euler = r
    shot('pose', (4.2, -0.6, 1.3))
    print('SILHOUETTE: aperçus rendus')

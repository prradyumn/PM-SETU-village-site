# A neem tree grown in Blender, and its octahedral impostor: the tree photographed from 64 directions over the upper
# hemisphere into one atlas, so the page draws each tree as a single card that still shows the right side of the tree
# from wherever the camera is (street level, the roofs, straight down from the drone).
#   blender -b --factory-startup -P neem.py -- --mode preview --out DIR       two perspective renders to judge the tree
#   blender -b --factory-startup -P neem.py -- --mode bake --out DIR          the atlases (frames, then tiled by ffmpeg)
# Coordinates are Blender/survey (z up). The page converts with toThree(x, y, z) = (x, z, -y).
# Bake outputs (all sRGB-encoded PNG, as the page samples them through sRGB textures):
#   albedo: leaf/bark colour, alpha = coverage                                   (frame px F)
#   light:  R = sun light (n.l, self-shadowed, leaf translucency) for a white leaf, G = sky light (occlusion), B = 0
# Everything is procedural: no third-party assets.
import bpy, bmesh, sys, os, math, json, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(k, d): return argv[argv.index('--' + k) + 1] if '--' + k in argv else d
MODE = arg('mode', 'preview'); OUT = arg('out', '/tmp/neem'); os.makedirs(OUT, exist_ok=True)
N = int(arg('n', 8)); F = int(arg('f', 512)); FL = int(arg('fl', 256)); SEED = int(arg('seed', 7)); SAMPLES = int(arg('samples', 48))
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
meta = json.load(open(os.path.join(ROOT, 'source', 'data', 'meta.json')))
rng = np.random.default_rng(SEED)
UP = np.array([0., 0., 1.])

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ---------------------------------------------------------------- skeleton
# A short trunk splitting low into 4-5 thick limbs, then three more orders of branching; branch tips held inside a
# rounded crown envelope (neem: dense, broad-oval crown on a short bole).
CROWN_C = np.array([0., 0., 5.9]); CROWN_R = np.array([4.9, 4.9, 3.7])
branches = []          # (points Kx3, radii K, depth)
tips = []              # (position, direction, branch radius) where leaf clusters go
def norm(v): return v / (np.linalg.norm(v) + 1e-9)
def inside(p): return np.sum(((p - CROWN_C) / CROWN_R) ** 2)
def perp(d):
    a = np.array([1., 0., 0.]) if abs(d[0]) < .9 else np.array([0., 1., 0.])
    u = norm(np.cross(d, a)); return u, np.cross(d, u)
def grow(p0, d0, length, r0, depth):
    seg = max(3, int(length / (0.32 if depth < 2 else 0.18)))
    pts, rad = [p0], [r0]; d = d0.copy()
    trop = [0.0, 0.05, 0.035, 0.0, -0.02][depth]          # limbs lean up, twigs droop a little
    for i in range(1, seg + 1):
        d = norm(d + rng.normal(0, [0.05, 0.10, 0.14, 0.18, 0.2][depth], 3) + UP * trop)
        p = pts[-1] + d * length / seg
        if depth >= 1 and inside(p) > 1.0:                  # bend back into the crown instead of poking out
            d = norm(d - norm(p - CROWN_C) * 0.6); p = pts[-1] + d * length / seg
            if inside(p) > 1.12: break
        pts.append(p); rad.append(r0 * (1 - (0.42 if depth == 0 else 0.72) * i / seg))
    if len(pts) < 2: return
    pts, rad = np.array(pts), np.array(rad)
    branches.append((pts, rad, depth))
    if depth == 3:                                          # neem leaves crowd the outer twigs and their parents' ends
        for k in range(max(1, len(pts) - 2), len(pts)): tips.append((pts[k], norm(pts[k] - pts[k - 1]), rad[k]))
    if depth == 4 or len(pts) < 3:
        for k in range(max(1, len(pts) - 3), len(pts)): tips.append((pts[k], norm(pts[k] - pts[k - 1]), rad[k]))
        return
    nkids = [6, 5, 5, 4][depth]; golden = 2.39996
    phase = rng.uniform(0, 6.28)
    for c in range(nkids):
        t = rng.uniform(0.35, 0.95) if depth else rng.uniform(0.88, 1.0)
        k = min(len(pts) - 1, max(1, int(round(t * (len(pts) - 1)))))
        base, dpar = pts[k], norm(pts[k] - pts[k - 1])
        u, w = perp(dpar); a = phase + c * golden if depth else phase + (c + rng.uniform(-.2, .2)) * 6.283 / nkids
        spread = math.radians(rng.uniform(*[(44, 62), (35, 58), (35, 60), (30, 60)][depth]))
        dk = norm(dpar * math.cos(spread) + (u * math.cos(a) + w * math.sin(a)) * math.sin(spread))
        if depth == 0: dk = norm(dk + UP * 0.12)
        L = [4.6, 2.6, 1.4, 0.7][depth] * rng.uniform(0.8, 1.15) * (1 - 0.35 * (t if depth else 0))
        grow(base, dk, L, max(0.012, rad[k] * [0.62, 0.55, 0.5, 0.5][depth]), depth + 1)
grow(np.array([0., 0., -0.3]), norm(np.array([0.04, 0.02, 1.])), 2.5, 0.36, 0)

# ---------------------------------------------------------------- branch mesh (tubes)
def tubes(blist):
    V, Fc = [], []; vo = 0
    for pts, rad, depth in blist:
        sides = [10, 8, 6, 5, 4][depth]
        u, w = perp(norm(pts[1] - pts[0]))
        for i, p in enumerate(pts):
            d = norm(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
            u = norm(u - d * np.dot(u, d)); w = np.cross(d, u)           # parallel transport
            r = rad[i] * (1 + (0.35 * max(0, 1 - (p[2] + 0.3) / 0.8) if depth == 0 else 0))   # flared foot
            for s in range(sides):
                a = 6.283 * s / sides; V.append(p + (u * math.cos(a) + w * math.sin(a)) * r)
        for i in range(len(pts) - 1):
            for s in range(sides):
                a, b = vo + i * sides + s, vo + i * sides + (s + 1) % sides
                Fc.append((a, b, b + sides, a + sides))
        vo += len(pts) * sides
    return np.array(V), Fc
def mesh_obj(name, V, Fc, attrs=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], Fc); me.update()
    for k, (domain, vals) in (attrs or {}).items():
        at = me.attributes.new(k, 'FLOAT_COLOR' if vals.ndim == 2 else 'FLOAT', domain)
        if vals.ndim == 2: at.data.foreach_set('color', vals.astype(np.float32).ravel())
        else: at.data.foreach_set('value', vals.astype(np.float32))
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); return ob
bV, bF = tubes(branches)
bark = mesh_obj('bark', bV, bF)
for p in bark.data.polygons: p.use_smooth = True

# ---------------------------------------------------------------- leaves
# neem: a pinnate compound leaf (rachis 20-35 cm) of 9-15 sickle-shaped, toothed leaflets, crowded at the twig ends
def leaflet(L, W):
    st = 7; V = []
    for i in range(st + 1):
        t = i / st; x = t * L; wd = W * (math.sin(math.pi * min(1, t * 1.08)) ** 0.75) * (1 - 0.25 * t)
        bend = 0.18 * L * t * t                               # falcate: the blade curves sideways
        z = -0.35 * L * t * t                                 # and droops
        V += [(x, bend - wd, z + wd * 0.25), (x, bend, z), (x, bend + wd, z + wd * 0.25)]
    Fc = []
    for i in range(st):
        a = i * 3; Fc += [(a, a + 3, a + 4, a + 1), (a + 1, a + 4, a + 5, a + 2)]
    return np.array(V), Fc
def compound():
    n = int(rng.integers(5, 8)); R = rng.uniform(0.2, 0.33); V, Fc = [], []; vo = 0
    for i in range(n * 2 + 1):
        t = 0.18 + 0.82 * (i // 2) / n if i < n * 2 else 1.0
        side = 1 if i % 2 else -1
        if i == n * 2: side = 0
        L = 0.075 * (0.65 + 0.6 * math.sin(math.pi * min(1, t * 0.95))) * rng.uniform(0.85, 1.1); W = L * 0.16
        lv, lf = leaflet(L, W)
        ang = math.radians(90 - 35 * t) * side if side else 0.0
        c, s = math.cos(ang), math.sin(ang); rot = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        x = t * R; z = -0.25 * R * t * t
        lv = lv @ rot.T + np.array([x, side * 0.004, z])
        V.append(lv); Fc += [tuple(v + vo for v in f) for f in lf]; vo += len(lv)
    return np.vstack(V), Fc
TEMPL = [compound() for _ in range(6)]
LV, LF, LC, LA = [], [], [], []; vo = 0
base_cols = np.array([[0.042, 0.060, 0.022], [0.070, 0.090, 0.034], [0.115, 0.135, 0.048], [0.19, 0.17, 0.06], [0.085, 0.088, 0.058]])   # deep, mid, fresh, yellowing, dusty (winter, before the rains)
for p, d, r in tips:
    for _ in range(int(rng.integers(6, 11))):
        u, w = perp(d); a = rng.uniform(0, 6.283); sp = math.radians(rng.uniform(20, 75))
        ax = norm(d * math.cos(sp) + (u * math.cos(a) + w * math.sin(a)) * math.sin(sp) + UP * 0.15)
        side = norm(np.cross(UP, ax)); upv = np.cross(ax, side)
        roll = rng.uniform(-0.6, 0.6); cr, sr = math.cos(roll), math.sin(roll)
        side, upv = side * cr + upv * sr, -side * sr + upv * cr
        M = np.stack([ax, side, upv], 1) * rng.uniform(0.85, 1.2)
        tv, tf = TEMPL[int(rng.integers(len(TEMPL)))]
        LV.append(tv @ M.T + p + d * rng.uniform(-0.05, 0.05))
        LF += [tuple(v + vo for v in f) for f in tf]
        k = rng.choice(5, p=[0.36, 0.34, 0.12, 0.06, 0.12]); col = base_cols[k] * rng.uniform(0.85, 1.15)
        LC.append(np.tile(np.append(col, 1.0), (len(tv), 1))); vo += len(tv)
LV = np.vstack(LV); LC = np.vstack(LC)
leaves = mesh_obj('leaves', LV, LF, {'col': ('POINT', LC)})
print(f'tree: {len(branches)} branches, {len(tips)} tips, {len(LF)} leaf quads, {len(bF)} bark quads', flush=True)

# ---------------------------------------------------------------- materials (two modes: true colour / white for light)
def SI(node, name, typ='RGBA'): return next(x for x in node.inputs if x.name == name and (x.type == typ or name == 'Factor' and x.type == 'VALUE'))
def SO(node, typ='RGBA'): return next(x for x in node.outputs if x.type == typ)
def node_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    return m, nt, nt.nodes.new('ShaderNodeOutputMaterial')
leafM, lnt, lout = node_mat('leaf'); barkM, bnt, bout = node_mat('bark')
lattr = lnt.nodes.new('ShaderNodeAttribute'); lattr.attribute_name = 'col'
lpr = lnt.nodes.new('ShaderNodeBsdfPrincipled'); lnt.links.new(lattr.outputs['Color'], lpr.inputs['Base Color'])
lpr.inputs['Roughness'].default_value = 0.42
ltr = lnt.nodes.new('ShaderNodeBsdfTranslucent'); ltint = lnt.nodes.new('ShaderNodeMix'); ltint.data_type = 'RGBA'
SI(ltint, 'Factor').default_value = 0.5; SI(ltint, 'B').default_value = (0.30, 0.28, 0.05, 1)
lnt.links.new(lattr.outputs['Color'], SI(ltint, 'A')); lnt.links.new(SO(ltint), ltr.inputs['Color'])
lmix = lnt.nodes.new('ShaderNodeMixShader'); lmix.inputs['Fac'].default_value = 0.3
lnt.links.new(lpr.outputs[0], lmix.inputs[1]); lnt.links.new(ltr.outputs[0], lmix.inputs[2])
lemit = lnt.nodes.new('ShaderNodeEmission'); lnt.links.new(lattr.outputs['Color'], lemit.inputs['Color'])
lwd = lnt.nodes.new('ShaderNodeBsdfDiffuse'); lwd.inputs['Color'].default_value = (1, 1, 1, 1)
lwt = lnt.nodes.new('ShaderNodeBsdfTranslucent'); lwt.inputs['Color'].default_value = (1, 1, 1, 1)
lwm = lnt.nodes.new('ShaderNodeMixShader'); lwm.inputs['Fac'].default_value = 0.3
lnt.links.new(lwd.outputs[0], lwm.inputs[1]); lnt.links.new(lwt.outputs[0], lwm.inputs[2])
# bark: grey-brown, furrowed (noise + stretched voronoi), darker in the cracks
tc = bnt.nodes.new('ShaderNodeTexCoord'); mp = bnt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 9, 2.2)
bnt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
vo_ = bnt.nodes.new('ShaderNodeTexVoronoi'); vo_.feature = 'DISTANCE_TO_EDGE'; bnt.links.new(mp.outputs[0], vo_.inputs['Vector'])
nz = bnt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 14; bnt.links.new(mp.outputs[0], nz.inputs['Vector'])
ramp = bnt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (0.035, 0.028, 0.022, 1); ramp.color_ramp.elements[1].color = (0.16, 0.135, 0.11, 1)
ramp.color_ramp.elements[0].position = 0.02; ramp.color_ramp.elements[1].position = 0.12
bnt.links.new(vo_.outputs['Distance'], ramp.inputs['Fac'])
bmul = bnt.nodes.new('ShaderNodeMix'); bmul.data_type = 'RGBA'; bmul.blend_type = 'MULTIPLY'; SI(bmul, 'Factor').default_value = 0.35
bnt.links.new(ramp.outputs['Color'], SI(bmul, 'A')); bnt.links.new(nz.outputs['Color'], SI(bmul, 'B'))
bpr = bnt.nodes.new('ShaderNodeBsdfPrincipled'); bpr.inputs['Roughness'].default_value = 0.9
bnt.links.new(SO(bmul), bpr.inputs['Base Color'])
bemit = bnt.nodes.new('ShaderNodeEmission'); bnt.links.new(SO(bmul), bemit.inputs['Color'])
bwd = bnt.nodes.new('ShaderNodeBsdfDiffuse'); bwd.inputs['Color'].default_value = (1, 1, 1, 1)
leaves.data.materials.append(leafM); bark.data.materials.append(barkM)
def mode(m):
    for nt, out, true, alb, white in ((lnt, lout, lmix, lemit, lwm), (bnt, bout, bpr, bemit, bwd)):
        nt.links.new({'true': true, 'albedo': alb, 'white': white}[m].outputs[0], out.inputs['Surface'])

# ---------------------------------------------------------------- light, world, render settings
az, el = math.radians(meta['sun']['az']), math.radians(meta['sun']['el'])
SUN = np.array([math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)])
sunL = bpy.data.lights.new('sun', 'SUN'); sunL.angle = math.radians(1.2)
sun = bpy.data.objects.new('sun', sunL); sc.collection.objects.link(sun)
sun.rotation_euler = Vector(tuple(-SUN)).to_track_quat('-Z', 'Y').to_euler()
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True; wnt = world.node_tree; wnt.nodes.clear()
wout = wnt.nodes.new('ShaderNodeOutputWorld'); wbg = wnt.nodes.new('ShaderNodeBackground'); wnt.links.new(wbg.outputs[0], wout.inputs[0])
wgeo = wnt.nodes.new('ShaderNodeTexCoord'); wsep = wnt.nodes.new('ShaderNodeSeparateXYZ'); wnt.links.new(wgeo.outputs['Generated'], wsep.inputs[0])
wmr = wnt.nodes.new('ShaderNodeMapRange'); wnt.links.new(wsep.outputs['Z'], wmr.inputs[0])
wmr.inputs[1].default_value = -0.02; wmr.inputs[2].default_value = 0.02; wmr.inputs[3].default_value = 0.25; wmr.inputs[4].default_value = 1.0
wcol = wnt.nodes.new('ShaderNodeMix'); wcol.data_type = 'RGBA'; wnt.links.new(wmr.outputs[0], SI(wcol, 'Factor'))
wnt.links.new(SO(wcol), wbg.inputs['Color'])
def lighting(m):     # 'show': warm sun + blue sky; 'sun': sun only, irradiance pi; 'sky': sky only (1 above, .25 below); 'none'
    sun.hide_render = m in ('sky', 'none'); sunL.energy = math.pi if m == 'sun' else 4.2; sunL.color = (1, 1, 1) if m == 'sun' else tuple(meta['sun']['color'])
    lo, hi = {'show': ((0.10, 0.09, 0.07, 1), (0.42, 0.55, 0.85, 1)), 'sky': ((1, 1, 1, 1), (1, 1, 1, 1))}.get(m, ((0, 0, 0, 1), (0, 0, 0, 1)))
    SI(wcol, 'A').default_value = lo; SI(wcol, 'B').default_value = hi
    wbg.inputs['Strength'].default_value = 1.0 if m != 'show' else 0.9
    wmr.inputs[3].default_value = 0.25 if m == 'sky' else 1.0
sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for dv in pr.devices: dv.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('GPU setup failed, CPU', e)
sc.cycles.use_denoising = True; sc.render.use_persistent_data = True
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'
cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
def render(path, samples, transparent=True):
    sc.cycles.samples = samples; sc.render.film_transparent = transparent; sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

# bounding sphere of the whole tree (the card size the page uses)
allV = np.vstack([bV, LV]); C = (allV.min(0) + allV.max(0)) / 2; R = float(np.max(np.linalg.norm(allV - C, axis=1))) * 1.01
info = {'center_z': float(C[2]), 'center_xy': [float(C[0]), float(C[1])], 'radius': R, 'n': N, 'frame': F, 'frame_light': FL,
        'height': float(allV[:, 2].max()), 'crown': [float(np.ptp(allV[:, 0])), float(np.ptp(allV[:, 1]))]}
print('impostor', json.dumps(info), flush=True)

if MODE == 'preview':
    sc.render.resolution_x = sc.render.resolution_y = int(arg('res', 900)); mode('true'); lighting('show')
    cam_d.type = 'PERSP'; cam_d.lens = 40
    for name, pos, look in (('side', (16, -15, 2.2), (0, 0, 4.6)), ('top', (0.01, -6, 26), (0, 0, 4)), ('back', (-15, 16, 1.8), (0, 0, 4.6))):
        cam.location = pos; cam.rotation_euler = (Vector(look) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        render(os.path.join(OUT, f'preview_{name}.png'), SAMPLES, transparent=False)
    sys.exit(0)

if MODE == 'assemble':
    def _skip(): pass
# ---------------------------------------------------------------- bake: N x N hemi-octahedral frames
# frame (i, j) looks from direction D(i, j) (three.js space, y up); the page uses the same decode and the same basis:
#   uv = (i, j) / (N - 1); x' = 2u - 1, z' = 2v - 1; p = ((x' + z') / 2, (x' - z') / 2); D = normalize(p.x, 1 - |p.x| - |p.y|, p.y)
#   right = normalize(cross(UP, D)), up = cross(D, right)
def t2b(v): return np.array([v[0], -v[2], v[1]])     # three.js -> Blender
cam_d.type = 'ORTHO'; cam_d.ortho_scale = 2 * R; cam_d.clip_start = 0.1; cam_d.clip_end = 4 * R + 10
fdir = os.path.join(OUT, 'frames'); os.makedirs(fdir, exist_ok=True)
t0 = time.time()
for pas, res, samples in ((('albedo', F, 16), ('sun', FL, SAMPLES), ('sky', FL, SAMPLES)) if MODE == 'bake' else ()):
    sc.render.resolution_x = sc.render.resolution_y = res
    mode('albedo' if pas == 'albedo' else 'white'); lighting('none' if pas == 'albedo' else pas)
    for j in range(N):
        for i in range(N):
            u, v = i / (N - 1), j / (N - 1); xx, zz = 2 * u - 1, 2 * v - 1
            px, pz = (xx + zz) / 2, (xx - zz) / 2; D = np.array([px, 1 - abs(px) - abs(pz), pz]); D /= np.linalg.norm(D)
            Rt = np.cross([0, 1, 0], D); Rt = Rt / np.linalg.norm(Rt) if np.linalg.norm(Rt) > 1e-6 else np.array([1., 0, 0]); Ut = np.cross(D, Rt)
            Db, Ub = t2b(D), t2b(Ut)
            cam.location = Vector(tuple(C + Db * (2 * R + 2)))
            fwd = Vector(tuple(-Db)); upv = Vector(tuple(Ub)); rgt = fwd.cross(upv)
            cam.matrix_world = Matrix((rgt, upv, -fwd)).transposed().to_4x4() @ Matrix.Identity(4)
            cam.location = Vector(tuple(C + Db * (2 * R + 2)))
            k = (N - 1 - j) * N + i                     # ffmpeg tiles row by row from the top: frame row j = N-1-j from top
            render(os.path.join(fdir, f'{pas}_{k:03d}.png'), samples, transparent=(pas == 'albedo'))
    print(f'{pas} done {time.time() - t0:.0f}s', flush=True)
json.dump(info, open(os.path.join(OUT, 'impostor.json'), 'w'), indent=1)

# ---------------------------------------------------------------- assemble the atlases (also: --mode assemble, re-uses the frames)
def assemble(out_dir, dest):
    fdir = os.path.join(out_dir, 'frames')
    def load(pas, k):
        im = bpy.data.images.load(os.path.join(fdir, f'{pas}_{k:03d}.png')); w, h = im.size
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)
    def atlas(pas, fr):
        A = np.zeros((N * fr, N * fr, 4), np.float32)
        for k in range(N * N):
            row_top, col = divmod(k, N); j = N - 1 - row_top           # pixel rows count from the bottom in Blender
            A[j * fr:(j + 1) * fr, col * fr:(col + 1) * fr] = load(pas, k)
        return A
    def save(A, path, fmt):
        h, w = A.shape[:2]; im = bpy.data.images.new('atlas', w, h, alpha=(fmt == 'PNG'))
        im.pixels.foreach_set(np.ascontiguousarray(A, np.float32).ravel()); im.filepath_raw = path; im.file_format = fmt
        if fmt == 'JPEG': sc.render.image_settings.quality = 95
        im.save(); bpy.data.images.remove(im)
    alb = atlas('albedo', F)
    # spread leaf colour into the empty pixels around it (16 passes), so filtering never blends in black
    a = alb[..., 3] > 0.02; col = alb[..., :3] * a[..., None]; wsum = a.astype(np.float32)
    for _ in range(16):
        acc = np.zeros_like(col); cnt = np.zeros_like(wsum)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            acc += np.roll(np.roll(col, dy, 0), dx, 1); cnt += np.roll(np.roll(wsum, dy, 0), dx, 1)
        grow = (wsum == 0) & (cnt > 0)
        col[grow] = acc[grow] / cnt[grow, None]; wsum[grow] = 1
    alb[..., :3] = np.where(a[..., None], alb[..., :3], col)
    save(alb, os.path.join(dest, 'albedo.png'), 'PNG')
    sunA, skyA = atlas('sun', FL), atlas('sky', FL)
    L = np.zeros_like(sunA); L[..., 0] = sunA[..., 0]; L[..., 1] = skyA[..., 0]; L[..., 3] = 1
    save(L, os.path.join(dest, 'light.jpg'), 'JPEG')
    print('atlases', alb.shape, L.shape, flush=True)
if MODE in ('bake', 'assemble'): assemble(OUT, OUT)

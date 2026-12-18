# PM-SETU V2 · the finished river bridge between the village and the works, built procedurally (Blender 5.2, headless):
#   blender -b --factory-startup -P source/story2/scripts/bridge.py -- [--preview] [--export]
# Modelled on an ordinary Indian two-lane PSC I-girder bridge of the PWD / PMGSY kind (references: IRC-style DPR drawings,
# photographs of rural river bridges): 4 simply supported spans of ~22.5 m, 4 precast I-girders per span at 2.4 m centres,
# 220 mm deck slab, 65 mm bituminous wearing coat, 7.5 m carriageway between New-Jersey crash barriers (8.4 m overall),
# elastomeric bearings on pedestals, strip-seal expansion joints over every support, wall piers with rounded cutwaters on
# well caps, hammerhead pier caps, abutments with stone-pitched quadrant cones. Village approach: an embankment with
# stone-pitched side slopes at 1:12; works approach: a reinforced-earth (RE) wall ramp that turns north along the yard.
# No text, no logos. Built in the village's own coordinates (Blender metres, Z up), so the GLB sits in place with no transform.
# Street-light lenses use material lamp_street (emissive, exported at strength 0; the film raises it at dusk).
import bpy, bmesh, math, os, sys
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(SITE, 'source', 'life', 'scripts'))
import lib
from lib import box, cyl, rod, join, mat
lib.TEXD = os.path.join(SITE, 'source', 'story2', 'tex')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.join(SITE, 'source', 'story2', 'models'); os.makedirs(OUT, exist_ok=True)
PREV = os.path.join(SITE, 'source', 'story2', 'previews'); os.makedirs(PREV, exist_ok=True)
T = lambda n: n if os.path.exists(os.path.join(lib.TEXD, n)) else None

# ---------------------------------------------------------------- the site (probed from the running village)
AY = 60.0                       # bridge axis (y); the river runs north-south
ROAD = 6.0                      # road level on the bridge (top of the wearing coat)
WC, SLAB, GD = 0.065, 0.22, 1.30   # wearing coat, deck slab, girder depth
HW = 4.2                        # half the overall deck width (7.5 carriageway + 2 x 0.45 barriers)
CW = 3.75                       # half the carriageway
BRG = 0.28                      # pedestal + bearing
SOFFIT = ROAD - WC - SLAB - GD  # girder bottom
CAPTOP = SOFFIT - BRG           # pier-cap / abutment-seat top
XA, XB = 36.9, 127.1            # bearing lines at the two abutments
N_SPAN = 4
SUP = [XA + (XB - XA) * i / N_SPAN for i in range(N_SPAN + 1)]   # support lines: abutment, 3 piers, abutment
GIRDERS = [AY - 3.6, AY - 1.2, AY + 1.2, AY + 3.6]
ENDA, ENDB = XA - 0.4, XB + 0.4  # back faces of the deck (the dirt walls stand just behind)
GROUND_V, GROUND_Y = 3.6, 3.92  # village ground, works yard finish
GRADE = 1 / 12.0

lib.reset(); lib.set_coll('bridge')

# ---------------------------------------------------------------- materials
conc = mat('concrete', (1, 1, 1) if T('girder.jpg') else (0.62, 0.61, 0.58), rough=0.85, tex=T('girder.jpg'), nor=T('girder_n.jpg'), nor_str=.35, tile=3.0)
conc_old = mat('concrete_old', (0.93, 0.91, 0.87) if T('barrier.jpg') else (0.55, 0.54, 0.5), rough=0.9, tex=T('barrier.jpg'), nor=T('barrier_n.jpg'), nor_str=.35, tile=3.5)
barrier = mat('barrier', (1, 1, 1) if T('girder.jpg') else (0.7, 0.7, 0.68), rough=0.8, tex=T('girder.jpg'), nor=T('girder_n.jpg'), nor_str=.3, tile=2.2)
asph = mat('asphalt', (1, 1, 1) if T('asphalt.jpg') else (0.2, 0.2, 0.2), rough=0.92, tex=T('asphalt.jpg'), nor=T('asphalt_n.jpg'), nor_str=.4, tile=4.0)
pitch = mat('pitching', (1, 1, 1) if T('pitching.jpg') else (0.45, 0.42, 0.38), rough=0.95, tex=T('pitching.jpg'), nor=T('pitching_n.jpg'), nor_str=.8, tile=2.6)
earth = mat('shoulder', (0.47, 0.40, 0.31), rough=0.97)
rubber = mat('rubber_black', (0.03, 0.03, 0.03), rough=0.8)
steel = mat('steel_galv', (0.58, 0.60, 0.61), rough=0.45, metal=0.85)
paint = mat('road_paint', (0.86, 0.86, 0.82), rough=0.6)
pvc = mat('pvc', (0.32, 0.32, 0.31), rough=0.6)
lamp = mat('lamp_street', (0.85, 0.85, 0.8), rough=0.15, emit=(1.0, 0.86, 0.62), emit_str=0.0)
parts = []
def P(o): parts.append(o); return o

# ---------------------------------------------------------------- a loft: a cross-section swept along a path
# path: list of (x, y, z, hx, hy) with (hx, hy) the unit heading; prof: list of (u, dz) — u to the left of the heading,
# dz relative to the path height, or (u, 'abs', z) for an absolute height (an embankment toe below the ground)
def loft(path, prof, m, closed=False, caps=False, name='loft'):
    bm = bmesh.new(); rings = []
    for x, y, z, hx, hy in path:
        lx, ly = -hy, hx; ring = []
        for p in prof:
            u = p[0]; zz = p[2] if len(p) == 3 else z + p[1]
            ring.append(bm.verts.new((x + lx * u, y + ly * u, zz)))
        rings.append(ring)
    n = len(prof)
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            bm.faces.new([r0[i], r0[j], r1[j], r1[i]])
    if caps:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bm.normal_update()
    lib.bm_uv_box(bm, lib._tile(m))
    return P(lib._obj_from_bm(bm, name, m))

def straight(x0, x1, z0, z1=None, y=AY, step=2.0):
    z1 = z0 if z1 is None else z1; n = max(1, int(math.ceil(abs(x1 - x0) / step))); h = 1 if x1 > x0 else -1
    return [(x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n, h, 0) for i in range(n + 1)]

# ---------------------------------------------------------------- superstructure, span by span
GIR = [(-.5, 0), (.5, 0), (.5, -.15), (.12, -.25), (.12, -(GD - .37)), (.325, -(GD - .22)), (.325, -GD), (-.325, -GD), (-.325, -(GD - .22)), (-.12, -(GD - .37)), (-.12, -.25), (-.5, -.15)]
GIR = [(u, v) for u, v in GIR][::-1]       # wound so the faces point out along +x
SLAB_TOP = ROAD - WC
NJ = [(0, -WC - .02), (.45, -WC - .02), (.45, .075), (.24, .33), (.175, .9), (0, .9)]   # New-Jersey barrier: (inward offset from the outer edge, height above the road)

def barrier_run(path, side, rail=True):
    # side +1: the left (north for a +x heading) edge; the profile measured inward from the outer edge
    prof = [(side * (HW - d), h) for d, h in NJ]
    if side < 0: prof = prof[::-1]
    loft(path, prof, barrier, closed=True, caps=True, name='barrier')
    if rail:   # a galvanised pipe rail on short posts along the barrier top
        u = side * (HW - .09)
        pts = [(x + (-hy) * u, y + hx * u, z + 1.22) for x, y, z, hx, hy in path]
        P(lib.sweep(pts, .03, m=steel, n=6, name='rail'))
        L = sum(math.dist(path[i][:3], path[i + 1][:3]) for i in range(len(path) - 1)); k = max(1, int(L / 2.0))
        for i in range(k + 1):
            t = i / k * (len(path) - 1); a = int(min(t, len(path) - 2)); f = t - a
            x, y, z = [path[a][c] * (1 - f) + path[a + 1][c] * f for c in range(3)]; hx, hy = path[a][3], path[a][4]
            P(cyl(.025, .34, loc=(x + (-hy) * u, y + hx * u, z + 1.06), m=steel, n=6, name='post'))

for k in range(N_SPAN):
    x0 = ENDA if k == 0 else SUP[k] + .02
    x1 = ENDB if k == N_SPAN - 1 else SUP[k + 1] - .02
    for gy in GIRDERS:   # precast I-girders
        loft(straight(x0 + .03, x1 - .03, SLAB_TOP - SLAB, y=gy), GIR, conc, closed=True, caps=True, name='girder')
    # deck slab (with a drip groove line under each cantilever)
    loft(straight(x0, x1, SLAB_TOP), [(-HW, 0), (HW, 0), (HW, -SLAB), (HW - .5, -SLAB), (-HW + .5, -SLAB), (-HW, -SLAB)][::-1], conc, closed=True, caps=True, name='slab')
    # diaphragms: end cross-girders and one at mid-span, between the girders
    for xc, t in ((x0 + .35, .3), (x1 - .35, .3), ((x0 + x1) / 2, .22)):
        P(box((t, GIRDERS[-1] - GIRDERS[0] - .2, GD - .35), loc=(xc, AY, SLAB_TOP - SLAB - (GD - .35) / 2), m=conc, bev=.01, name='diaphragm'))
    # wearing coat
    loft(straight(x0, x1, ROAD), [(-CW - .25, 0), (CW + .25, 0)][::-1], asph, name='wearing')
    # crash barriers with pipe rails
    for s in (1, -1): barrier_run(straight(x0, x1, ROAD, step=4.0), s)
    # drainage spouts through the cantilever, every 4.5 m both sides
    n = int((x1 - x0) / 4.5)
    for i in range(1, n + 1):
        xx = x0 + (x1 - x0) * i / (n + 1)
        for s in (1, -1): P(cyl(.055, .62, loc=(xx, AY + s * (CW + .08), SLAB_TOP - .2), m=pvc, n=8, name='spout'))

# expansion joints over every support: steel edge angles + the black strip seal across the carriageway and kerbs
for xs in [ENDA] + SUP[1:-1] + [ENDB]:
    P(box((.09, 2 * CW + .5, .012), loc=(xs, AY, ROAD + .004), m=steel, bev=0, name='joint_steel'))
    P(box((.04, 2 * CW + .5, .014), loc=(xs, AY, ROAD + .005), m=rubber, bev=0, name='joint_seal'))

# ---------------------------------------------------------------- substructure
def stadium(rx, ry, z0, z1, m, name, n=10):
    # plan: a rectangle with semicircular ends along y (the cutwaters face the flow)
    pts = []
    for side in (1, -1):
        cy = side * (ry - rx)
        for i in range(n + 1):
            a = math.pi * i / n
            pts.append((rx * math.cos(a) * side, cy + side * rx * math.sin(a)))
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in pts]; hi = [bm.verts.new((x, y, z1)) for x, y in pts]
    k = len(pts)
    for i in range(k):
        j = (i + 1) % k; bm.faces.new([lo[i], lo[j], hi[j], hi[i]])
    bm.faces.new(hi); bm.faces.new(list(reversed(lo)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update(); lib.bm_uv_box(bm, lib._tile(m))
    return lib._obj_from_bm(bm, name, m)

def bearings(xs, dirs):
    for gy in GIRDERS:
        for d in dirs:
            P(box((.6, .7, .2), loc=(xs + d * .5, gy, CAPTOP + .1), m=conc, bev=.01, name='pedestal'))
            P(box((.4, .5, .08), loc=(xs + d * .5, gy, CAPTOP + .24), m=rubber, bev=.005, name='bearing'))

for xs in SUP[1:-1]:   # piers
    o = stadium(.6, 2.3, -2.6, CAPTOP - 1.15, conc_old, 'pier_stem'); o.location = (xs, AY, 0); lib.apply_xf(o); P(o)
    o = stadium(1.15, 3.0, -2.6, 1.55, conc_old, 'well_cap'); o.location = (xs, AY, 0); lib.apply_xf(o); P(o)
    # hammerhead cap: full width at the top, tapering to the stem
    cap = [(-4.6, 0), (4.6, 0), (4.6, -.5), (2.35, -1.2), (-2.35, -1.2), (-4.6, -.5)]
    loft([(xs - .9, AY, CAPTOP, 1, 0), (xs + .9, AY, CAPTOP, 1, 0)], [(-u, v) for u, v in cap][::-1], conc, closed=True, caps=True, name='pier_cap')
    bearings(xs, (-1, 1))

for xs, d in ((XA, 1), (XB, -1)):   # abutments: wall + seat, dirt wall behind the girder ends, bearings on the river side
    back = xs - d * .6                                     # the seat runs from back to the face
    face = xs + d * .6
    P(box((1.2, 9.2, CAPTOP + 1.5), loc=((back + face) / 2, AY, (CAPTOP - 1.5) / 2), m=conc_old, bev=.02, name='abutment'))
    dw = xs - d * .55                                      # dirt (ballast) wall up to the road, behind the deck end
    P(box((.3, 9.2, ROAD - WC - CAPTOP), loc=(dw - d * .15 - d * .05, AY, (ROAD - WC + CAPTOP) / 2), m=conc_old, bev=.01, name='dirt_wall'))
    bearings(xs, (0,))

# street lights over the piers, both sides, arms over the road
for xs in SUP[1:-1]:
    for s in (1, -1):
        bx, by = xs, AY + s * (HW - .12); z0 = ROAD + .9
        P(box((.3, .3, .03), loc=(bx, by, z0 + .015), m=steel, bev=.005, name='pole_base'))
        P(cyl(.085, 8.0, loc=(bx, by, z0 + 4.0), m=steel, n=8, r2=.055, name='pole'))
        arm = [(bx, by, z0 + 7.7), (bx, by - s * .4, z0 + 8.05), (bx, by - s * 1.6, z0 + 8.2)]
        P(lib.sweep(arm, .04, m=steel, n=6, name='arm'))
        P(box((.32, .62, .12), loc=(bx, by - s * 1.85, z0 + 8.18), m=steel, bev=.02, name='luminaire'))
        P(box((.24, .48, .02), loc=(bx, by - s * 1.85, z0 + 8.11), m=lamp, bev=0, name='lens'))

# ---------------------------------------------------------------- approaches
def road_cross(path, outer, toe=None, wall=False):
    # asphalt, barriers, then either pitched side slopes down to absolute z=0 (toe) or vertical RE walls
    loft(path, [(-CW - .25, 0), (CW + .25, 0)][::-1], asph, name='approach_road')
    for s in (1, -1): barrier_run(path, s, rail=False)
    for s in (1, -1):
        if wall:
            prof = [(s * (HW + .05), -WC - .02), (s * (HW + .05), 'abs', 0.0)]
            loft(path, prof if s > 0 else prof[::-1], conc_old, name='re_wall')
            loft(path, [(s * (HW + .1), .0), (s * (HW - .02), .0)] if s > 0 else [(s * (HW - .02), .0), (s * (HW + .1), .0)], conc, name='coping')
        else:
            sh = [(s * HW, -WC - .02), (s * (HW + .5), -WC - .02)]
            loft(path, sh if s < 0 else sh[::-1], earth, name='shoulder')
            sl = []
            for x, y, z, hx, hy in path:
                sl.append(None)
            # slope: from the shoulder edge down at 1:1.5 to z = 0 (under the ground)
            bm = bmesh.new(); top, bot = [], []
            for x, y, z, hx, hy in path:
                lx, ly = -hy, hx; u0 = s * (HW + .5); u1 = s * (HW + .5 + 1.5 * (z - WC))
                top.append(bm.verts.new((x + lx * u0, y + ly * u0, z - WC - .02))); bot.append(bm.verts.new((x + lx * u1, y + ly * u1, 0.0)))
            for i in range(len(path) - 1):
                f = [top[i], top[i + 1], bot[i + 1], bot[i]]
                bm.faces.new(f if s > 0 else f[::-1])
            bm.normal_update(); lib.bm_uv_box(bm, lib._tile(pitch)); P(lib._obj_from_bm(bm, 'slope', pitch))

def cone(cx, cy, ztop, a0, a1, m=pitch, n=12):
    # a quadrant of stone pitching around an abutment corner: apex at the road edge, 1:1.5 down to z=0
    bm = bmesh.new(); apex = bm.verts.new((cx, cy, ztop)); r = 1.5 * ztop; rim = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n); rim.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), 0.0)))
    for i in range(n): bm.faces.new([apex, rim[i], rim[i + 1]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    bm.normal_update(); lib.bm_uv_box(bm, lib._tile(m)); return P(lib._obj_from_bm(bm, 'cone', m))

# village side: straight west from the dirt wall at 1:12 until it meets the ground (then dips under it)
xa0 = ENDA - .3
x_meet = xa0 - (ROAD - GROUND_V) / GRADE
vil = straight(xa0, x_meet - 2.0, ROAD, GROUND_V - 2.0 * GRADE, step=1.5)
road_cross(vil, None)
cone(xa0, AY + HW + .5, ROAD - WC, 0, 90); cone(xa0, AY - HW - .5, ROAD - WC, -90, 0)
# works side: east from the dirt wall, a left turn (radius 6.5) to head north along the yard edge, at 1:12 to the yard
xb0 = ENDB + .3; R = 6.5; cx, cy = xb0, AY + R
far = []; s = 0.0
for i in range(10):   # the arc: heading +x turning to +y
    a = -math.pi / 2 + (math.pi / 2) * i / 9
    x, y = cx + R * math.cos(a), cy + R * math.sin(a); hx, hy = -math.sin(a), math.cos(a)
    if i: s += math.dist((x, y), far[-1][:2])
    far.append((x, y, ROAD - s * GRADE, hx, hy))
yy = cy
while True:
    yy += 1.5; s += 1.5; z = ROAD - s * GRADE
    far.append((cx + R, yy, z, 0.0, 1.0))
    if z < GROUND_Y - .25: break
road_cross(far, None, wall=True)
cone(xb0, AY - HW - .5, ROAD - WC, 180, 270)
P(box((.6, 2 * HW + .2, ROAD - WC + .1), loc=(xb0 + .3, AY - .0, (ROAD - WC) / 2 - .05), m=conc_old, bev=.01, name='re_return'))   # the ramp's end wall
print('VILLAGE approach meets the ground at x', round(x_meet, 2), 'path end', round(vil[-1][0], 2))
print('FAR route (x, y, z):', [(round(p[0], 2), round(p[1], 2), round(p[2], 3)) for p in far[::3]])

# lane markings: a dashed centre line and solid edge lines, on the bridge and both approaches
def marks(path, dash=3.0, gap=4.5):
    for s in (1, -1): loft(path, [(s * (CW - .25), .006), (s * (CW - .1), .006)] if s < 0 else [(s * (CW - .1), .006), (s * (CW - .25), .006)], paint, name='edge_line')
    acc, run, cur = 0.0, True, [path[0]]
    for a, b in zip(path, path[1:]):
        d = math.dist(a[:3], b[:3]); t = 0.0
        while t < d:
            left = (dash if run else gap) - acc; step = min(left, d - t)
            t += step; acc += step; f = t / d
            p = tuple(a[c] * (1 - f) + b[c] * f for c in range(3)) + a[3:]
            if run: cur.append(p)
            if acc >= (dash if run else gap) - 1e-6:
                if run and len(cur) > 1: loft(cur, [(.06, .006), (-.06, .006)], paint, name='centre_dash')
                run = not run; acc = 0.0; cur = [p]
marks(straight(ENDA, ENDB, ROAD, step=1.0))
marks(vil); marks(far)

# ---------------------------------------------------------------- join, shade, AO
for o in parts:
    if o.name not in lib.COLL.objects:
        try: lib.COLL.objects.link(o)
        except Exception: pass
for o in parts:
    if o.data.materials and o.data.materials[0] in (conc, conc_old, barrier, pitch, asph, earth): lib.subdiv_long(o, maxlen=2.2, passes=4)
groups = {}
for o in parts: groups.setdefault(o.data.materials[0].name if o.data.materials else 'none', []).append(o)
names = {'concrete': 'deck', 'barrier': 'deck', 'asphalt': 'deck', 'rubber_black': 'deck', 'steel_galv': 'deck', 'road_paint': 'deck', 'pvc': 'deck',
         'concrete_old': 'substructure', 'pitching': 'earthworks', 'shoulder': 'earthworks', 'lamp_street': 'deck'}
byname = {}
for k, os_ in groups.items(): byname.setdefault(names.get(k, 'deck'), []).extend(os_)
objs = [join(v, 'bridge_' + k) for k, v in byname.items()]
for o in objs: lib.shade(o, 40)
print('tris', {o.name: lib.tris(o) for o in objs}, 'total', sum(lib.tris(o) for o in objs))

if '--preview' in ARGS or '--export' in ARGS:
    lib.bake_ao(objs, occluders=objs, samples=32, dist=2.5, domain='CORNER')

if '--preview' in ARGS:
    # a rough stand-in for the terrain: the village bank, the river bed, the yard
    bm = bmesh.new(); xs_ = [-20, 24, 30, 38, 45, 115, 122, 126, 128, 160]; zs_ = [3.6, 3.6, 3.3, 1.0, -2.0, -2.0, 0.0, 1.4, 3.92, 3.92]
    rows = []
    for yv in (-20, 140):
        rows.append([bm.verts.new((x, yv, z)) for x, z in zip(xs_, zs_)])
    for i in range(len(xs_) - 1): bm.faces.new([rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]])
    lib.TEXD = os.path.join(SITE, 'source', 'life', 'tex')
    g = lib._obj_from_bm(bm, '_terrain', mat('_terr', (0.5, 0.42, 0.32), 0.95, tex='ground_mud_512.jpg', tile=3.0))
    bm2 = bmesh.new(); bm2 = None
    w = lib.quad(400, 400, loc=(80, 60, 1.37), rot=(0, 0, 0), m=mat('_water', (0.12, 0.16, 0.15), 0.08), name='_water')
    lib.preview_env(sun_strength=4.0, sky=0.8)
    cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); bpy.context.scene.collection.objects.link(cam); bpy.context.scene.camera = cam
    cam.data.lens_unit = 'FOV'; cam.data.clip_end = 2000
    def shoot(name, loc, tgt, fov):
        cam.location = loc; d = Vector(tgt) - Vector(loc); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov)
        lib.render_to(os.path.join(PREV, f'bridge_{name}.png'), res=(1280, 720), samples=32)
    shoot('side', (70, 5, 3.0), (85, 62, 4.5), 58)
    shoot('deck', (16, 53, 5.3), (80, 61, 6.4), 34)
    shoot('under', (44, 52, 2.4), (75, 64, 4.4), 62)
    shoot('far', (150, 100, 12), (118, 60, 5), 45)

if '--export' in ARGS:
    for o in bpy.context.scene.objects: o.select_set(o in objs)
    out = os.path.join(OUT, 'bridge.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True,
                              export_vertex_color='NAME', export_vertex_color_name='AO', export_all_vertex_colors=False,
                              export_cameras=False, export_lights=False, export_yup=True, export_image_format='JPEG', export_image_quality=82, export_extras=False)
    print('EXPORTED', out, os.path.getsize(out))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'bridge.blend'))

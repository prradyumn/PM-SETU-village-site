# PM-SETU V2 · three new factory sheds for the works, built procedurally (Blender 5.2, headless):
#   blender -b --factory-startup -P source/story2/scripts/sheds.py -- [--preview] [--export]
# Pre-engineered steel buildings as they go up in any Indian industrial area: steel portal frames at ~6.5 m bays with Z purlins,
# a 1.2 m plastered brick dado all round, colour-coated trapezoidal sheet above it (off-white, a darker band under the eaves
# and in the gables, matching flashings at the corners, sill and openings), a 1:10 pitched galvalume roof with a ridge cap,
# turbo ventilators and a few translucent FRP sheets, eave gutters and downpipes, roller shutters with hoods and guides on the
# long side, a steel man-door, a strip of windows on the back, a concrete floor that runs out as an apron in front.
# Weathered: rust streaks from the wall fasteners (in the texture), dust and splash at the foot, darker apron where trucks turn.
# Convention: metres, Z up. Each shed is ONE object/node, shed_0 / shed_1 / shed_2, in its own frame: origin at the centre of
# its footprint at floor level (z = 0 = floor and apron top), length along X, width along Y, the shutter side facing -Y.
# Below z = 0 there is only the apron's 0.3 m edge (a foundation skirt, to z = -0.3). Exported at the origin (all three overlap).
# Textures: source/story2/tex/{clad,clad_n,roof,slat,slat_n}.jpg (scripts/maketex_works.cjs), source/life/tex plaster/concrete.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix, noise
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(SITE, 'source', 'life', 'scripts'))
import lib
from lib import box, cyl, join, mat
lib.TEXD = os.path.join(SITE, 'source', 'story2', 'tex')
LT = lambda n: os.path.join(SITE, 'source', 'life', 'tex', n)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.join(SITE, 'source', 'story2', 'models'); os.makedirs(OUT, exist_ok=True)
PREV = os.path.join(SITE, 'source', 'story2', 'previews'); os.makedirs(PREV, exist_ok=True)

# ---------------------------------------------------------------- the three sheds
# shutters: (x centre, width, height, curtain bottom: 0 = closed); door: x of the man-door; band: which flashing colour
SPECS = [
    dict(name='shed_0', L=34.0, W=18.0, H=7.0, band='slate', shutters=[(-8.0, 5.0, 5.5, 0.0), (5.5, 5.0, 5.5, 3.1)], door=-3.2, canopy=False, interior=True, off=(0, 0)),
    dict(name='shed_1', L=26.0, W=16.0, H=8.5, band='grey', shutters=[(-2.5, 6.0, 6.5, 0.0)], door=4.6, canopy=True, interior=False, off=(36, -4)),
    dict(name='shed_2', L=40.0, W=14.0, H=7.0, band='slate', shutters=[(-11.0, 4.5, 5.0, 0.0), (6.0, 4.5, 5.0, 0.0)], door=-5.0, canopy=False, interior=False, off=(18, 18)),
]
PITCH = 0.10          # roof slope 1:10
DADO = 1.2            # brick dado height
OV, OG = 0.45, 0.30   # roof overhang at the eaves and at the gables
BAND = 1.1            # depth of the darker band under the eaves

lib.reset(); lib.set_coll('sheds')

# ---------------------------------------------------------------- materials (shared by all three)
clad = mat('clad', (.80, .78, .72), rough=.45, metal=.1, tex='clad.jpg', nor='clad_n.jpg', nor_str=1.0, tile=4.0)
band_s = mat('clad_band', (.10, .155, .22), rough=.45, metal=.1, tex='clad.jpg', nor='clad_n.jpg', nor_str=1.0, tile=4.0)
band_g = mat('clad_band_grey', (.15, .155, .16), rough=.45, metal=.1, tex='clad.jpg', nor='clad_n.jpg', nor_str=1.0, tile=4.0)
roofm = mat('roof_sheet', (.62, .63, .62), rough=.42, metal=.45, tex='roof.jpg', nor='clad_n.jpg', nor_str=1.0, tile=4.0)
sky = mat('roof_skylight', (.46, .50, .44), rough=.3, nor='clad_n.jpg', nor_str=1.0, tile=4.0)      # FRP sheets (opaque from outside)
dado = mat('dado', (.42, .41, .385), rough=.9, tex=LT('plaster_512.jpg'), nor=LT('plaster_n_512.jpg'), nor_str=.6, tile=2.0)
apron = mat('apron', (.60, .58, .54), rough=.9, tex=LT('concrete_512.jpg'), nor=LT('plaster_n_512.jpg'), nor_str=.5, tile=3.5)
shut = mat('shutter', (.78, .80, .81), rough=.5, metal=.1, tex='slat.jpg', nor='slat_n.jpg', nor_str=1.0, tile=0.64)
trim_s = mat('trim', (.085, .13, .185), rough=.5, metal=.2)
trim_g = mat('trim_grey', (.13, .135, .14), rough=.5, metal=.2)
frame = mat('steel_frame', (.28, .30, .31), rough=.6, metal=.2)
galv = mat('galv', (.62, .64, .65), rough=.32, metal=.9)
glass = mat('glass_dark', (.05, .065, .08), rough=.06, spec=.7)
inner = mat('interior', (.32, .31, .29), rough=.9)
inner.use_backface_culling = True          # a lining seen only from inside (through an open shutter)

def rib_uv(o, off=(0.0, 0.0)):
    """World-scale box UVs with no random offset (fastener rows and ribs line up from panel to panel and round corners)."""
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.verify(); bm.normal_update()
    for f in bm.faces:
        m = me.materials[f.material_index] if len(me.materials) else None
        t = lib._tile(m); n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            co = l.vert.co
            if ax == 0: u, v = co.y * (1 if n.x > 0 else -1), co.z
            elif ax == 1: u, v = co.x * (-1 if n.y > 0 else 1), co.z
            else: u, v = co.x, co.y
            l[uv].uv = (u / t + off[0], v / t + off[1])
    bm.to_mesh(me); bm.free()

def obox(c, X, Y, Z, size, m, name='obox'):
    """A box centred at c with its own axes X, Y, Z (unit vectors) and size along each."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    M = Matrix(((X[0] * size[0], Y[0] * size[1], Z[0] * size[2], c[0]), (X[1] * size[0], Y[1] * size[1], Z[1] * size[2], c[1]),
                (X[2] * size[0], Y[2] * size[1], Z[2] * size[2], c[2]), (0, 0, 0, 1)))
    bm.transform(M); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update(); lib.bm_uv_box(bm, lib._tile(m), off=(0, 0))
    return lib._obj_from_bm(bm, name, m)

def member(p0, p1, d, bf, up, m, tw=.008, tf=.012):
    """An I-section between p0 and p1: depth d along 'up' (projected square to the axis), flange width bf."""
    p0, p1 = Vector(p0), Vector(p1); t = (p1 - p0).normalized(); n = (Vector(up) - t * Vector(up).dot(t)).normalized(); b = t.cross(n)
    c = (p0 + p1) / 2; L = (p1 - p0).length
    return [obox(c, t, b, n, (L, tw, d - 2 * tf), m, 'web'), obox(c + n * (d / 2 - tf / 2), t, b, n, (L, bf, tf), m, 'flange'),
            obox(c - n * (d / 2 - tf / 2), t, b, n, (L, bf, tf), m, 'flange')]

def breaks(a, b, step, extra=()):
    n = max(1, int(math.ceil((b - a) / step))); xs = {round(a + (b - a) * i / n, 4) for i in range(n + 1)}
    xs |= {round(e, 4) for e in extra if a - 1e-6 <= e <= b + 1e-6}
    return sorted(xs)

def panel(name, o, U, V, us, vs, mfn, mats, skip=None, vclip=None):
    """A grid of quads on the plane o + u U + v V (U x V = the outward normal); cells with skip(uc, vc) are holes;
    vclip(u) caps v (gable tops); mfn(uc, vc) -> material index."""
    o, U, V = Vector(o), Vector(U), Vector(V); bm = bmesh.new(); cache = {}
    def vert(u, v):
        k = (round(u, 4), round(v, 4))
        if k not in cache: cache[k] = bm.verts.new(o + U * u + V * v)
        return cache[k]
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            uc, vc = (us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2
            if skip and skip(uc, vc): continue
            cs = [(us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1])]
            if vclip:
                if vs[j] >= max(vclip(us[i]), vclip(us[i + 1])) - 1e-4: continue
                cs = [(u, min(v, vclip(u))) for u, v in cs]
            uniq = []
            for c in cs:
                if not any(abs(c[0] - q[0]) < 1e-4 and abs(c[1] - q[1]) < 1e-4 for q in uniq): uniq.append(c)
            if len(uniq) < 3: continue
            f = bm.faces.new([vert(*c) for c in uniq]); f.material_index = mfn(uc, vc)
    bm.normal_update()
    ob = lib._obj_from_bm(bm, name, mats[0])
    for m in mats[1:]: ob.data.materials.append(m)
    return ob

# ---------------------------------------------------------------- one shed
def build(S):
    L, W, H = S['L'], S['W'], S['H']; hx, hy = L / 2, W / 2
    band = band_s if S['band'] == 'slate' else band_g
    trim = trim_s if S['band'] == 'slate' else trim_g
    ext, inn, shell = [], [], []
    E = lambda o: (ext.append(o), o)[1]          # details: flashings, gutters, pipes, doors, vents
    I = lambda o: (inn.append(o), o)[1]          # the inside: lining, frames, floor
    Sh = lambda o: (shell.append(o), o)[1]       # the big surfaces: walls, roof, apron (baked without the small details)
    RT = H + 0.22                                     # roof sheet height over the wall line (eave strut + purlin)
    def zr(y): return RT + (hy - abs(y)) * PITCH      # top of the roof sheets
    ridge = zr(0)
    nb = max(3, round(L / 6.5)); FR = [-hx + L * i / nb for i in range(nb + 1)]     # frame lines
    # openings: (wall, u0, u1, v0, v1); u measured along the panel's U from its origin
    holes = {'front': [], 'back': [], 'left': [], 'right': []}
    for xc, w, h, z0 in S['shutters']: holes['front'].append((xc - w / 2 + hx, xc + w / 2 + hx, 0.0, h))
    holes['front'].append((S['door'] - .5 + hx, S['door'] + .5 + hx, 0.0, 2.15))
    wins = []   # back wall: a window in each bay; gables: two each
    for i in range(nb):
        xc = (FR[i] + FR[i + 1]) / 2; wins.append(('back', hx - xc - 1.2, hx - xc + 1.2, 2.7, 3.9))
    for g in ('left', 'right'):
        for yc in (-hy * .45, hy * .45): wins.append((g, hy + yc - 1.0, hy + yc + 1.0, 2.7, 3.9))
    for wnm, u0, u1, v0, v1 in wins: holes[wnm].append((u0, u1, v0, v1))
    walls = {'front': ((-hx, -hy, 0), (1, 0, 0), L), 'back': ((hx, hy, 0), (-1, 0, 0), L),
             'right': ((hx, -hy, 0), (0, 1, 0), W), 'left': ((-hx, hy, 0), (0, -1, 0), W)}
    for wn, (o, U, span) in walls.items():
        hl = holes[wn]; gable = wn in ('left', 'right')
        nrm = Vector(U).cross(Vector((0, 0, 1)))
        inside = lambda uc, vc, hl=hl: any(a < uc < b and c < vc < d for a, b, c, d in hl)
        ue = [e for a, b, _, _ in hl for e in (a, b)]; ve = [e for _, _, c, d in hl for e in (c, d)]
        if gable:
            top = lambda u: zr(-hy + u) - 0.04
            us = breaks(0, span, 1.8, ue + [hy]); vs = breaks(DADO, ridge, 1.3, ve + [H - BAND, H])
        else:
            top = None; us = breaks(0, span, 1.8, ue); vs = breaks(DADO, zr(hy) - 0.04, 1.3, ve + [H - BAND])
        Sh(panel('clad', o, U, (0, 0, 1), us, vs, lambda uc, vc: 1 if vc > H - BAND else 0, [clad, band], skip=inside, vclip=top))
        # the dado, 40 mm proud of the sheeting, carried 40 mm past the corners so the two faces meet
        od = Vector(o) + nrm * 0.04 - Vector(U) * 0.04
        hd = [(a + .04, b + .04, c, d) for a, b, c, d in hl]
        insd = lambda uc, vc, hd=hd: any(a < uc < b and c < vc < d for a, b, c, d in hd)
        Sh(panel('dado', od, U, (0, 0, 1), breaks(0, span + .08, 1.8, [e for a, b, _, _ in hd for e in (a, b)]), [0.0, .3, .7, DADO], lambda uc, vc: 0, [dado], skip=insd))
        # sill flashing on the dado, broken at the openings
        cuts = sorted([(a, b) for a, b, c, d in hl if c < DADO])
        segs, cur = [], -0.04
        for a, b in cuts: segs.append((cur, a)); cur = b
        segs.append((cur, span + .04))
        for a, b in segs:
            if b - a < .05: continue
            mid = Vector(o) + Vector(U) * ((a + b) / 2) + nrm * 0.035 + Vector((0, 0, DADO + .02))
            E(obox(mid, Vector(U), nrm, Vector((0, 0, 1)), (b - a, .09, .04), trim, 'sill'))
        # interior lining, 50 mm inside, the same openings (seen only through them: built only where a shutter stands open)
        if not S['interior']: continue
        oi = Vector(o) - nrm * 0.05 + Vector(U) * span; Ui = -Vector(U)
        hi = [(span - b, span - a, c, d) for a, b, c, d in hl]
        insi = lambda uc, vc, hi=hi: any(a < uc < b and c < vc < d for a, b, c, d in hi)
        topi = (lambda u: zr(-hy + (span - u)) - 0.06) if gable else None
        I(panel('lining', oi, Ui, (0, 0, 1), breaks(0, span, 4.0, [e for a, b, _, _ in hi for e in (a, b)] + ([hy] if gable else [])),
                breaks(0, ridge if gable else zr(hy) - 0.06, 2.5, [e for _, _, c, d in hi for e in (c, d)]), lambda uc, vc: 0, [inner], skip=insi, vclip=topi))
    # corner flashings
    for sx in (-1, 1):
        for sy in (-1, 1):
            E(box((.1, .1, zr(hy) - DADO - .02), loc=(sx * hx, sy * hy, (zr(hy) + DADO) / 2 - .01), m=trim, bev=.004, name='corner'))
    # ---------------- roof: sheets (with FRP strips), ridge cap, barge flashings, gutters, downpipes
    ex = hx + OG; ey = hy + OV
    skys = []
    for i in range(nb):
        xc = (FR[i] + FR[i + 1]) / 2 + (.8 if i % 2 else -.8)
        for side in ((-1, 1) if i % 2 == 0 else (1,)):
            skys.append((xc - .53, xc + .53, side, 1.6, hy - 1.4))     # one 1.06 m sheet, from 1.6 m below the ridge to 1.4 m above the eave
    def in_sky(x, y):
        return any(a < x < b and s * y > 0 and c < abs(y) < d for a, b, s, c, d in skys)
    xs = breaks(-ex, ex, 3.4, [e for a, b, _, _, _ in skys for e in (a, b)] + FR)
    ys = breaks(-ey, ey, 2.6, [s * e for _, _, s, c, d in skys for e in (c, d)] + [0.0, -hy, hy])
    bm = bmesh.new(); grid = [[bm.verts.new((x, y, zr(y))) for x in xs] for y in ys]
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            f = bm.faces.new([grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]])
            f.material_index = 1 if in_sky((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) else 0
    bm.normal_update(); ro = lib._obj_from_bm(bm, 'roof', roofm); ro.data.materials.append(sky); Sh(ro)
    # ridge cap: a bent flashing 0.3 m each side
    bm = bmesh.new(); a0 = [bm.verts.new((x, -.3, zr(-.3) + .012)) for x in (-ex - .02, ex + .02)]
    a1 = [bm.verts.new((x, 0, ridge + .05)) for x in (-ex - .02, ex + .02)]; a2 = [bm.verts.new((x, .3, zr(.3) + .012)) for x in (-ex - .02, ex + .02)]
    bm.faces.new([a0[0], a0[1], a1[1], a1[0]]); bm.faces.new([a1[0], a1[1], a2[1], a2[0]]); bm.faces.new([a0[0], a1[0], a2[0]]); bm.faces.new([a2[1], a1[1], a0[1]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update(); Sh(lib._obj_from_bm(bm, 'ridge', roofm))
    ang = math.atan(PITCH); Ls = ey / math.cos(ang)
    for sx in (-1, 1):   # barge flashings down both slopes of each gable
        for sy in (-1, 1):
            t = Vector((0, sy * math.cos(ang), -math.sin(ang))); c = Vector((sx * (ex + .015), sy * ey / 2, (zr(0) + zr(ey)) / 2 + .02))
            E(obox(c, t, Vector((1, 0, 0)), t.cross(Vector((1, 0, 0))) * -sy, (Ls, .03, .22), trim, 'barge'))
    for sy in (-1, 1):   # eave gutters: a box section hung under the sheet edge, closed at the ends
        gz = zr(ey) - .1
        E(box((2 * ex + .04, .2, .16), loc=(0, sy * (ey - .04), gz), m=trim, bev=.01, name='gutter'))
        # downpipes: near both ends and at the middle frame, clear of openings
        for xp in (-hx + .7, FR[nb // 2] + .35, hx - .7):
            if sy < 0 and any(a - .4 < xp + hx < b + .4 for a, b, _, _ in holes['front']): xp += 1.6
            yw = sy * (hy + .14); yg = sy * (ey - .04)
            pts = [(xp, yg, gz - .05), (xp, yg, gz - .35), (xp, yw, gz - .75), (xp, yw, .45), (xp, yw + sy * .12, .2), (xp, yw + sy * .3, .1)]
            E(lib.sweep(pts, .052, m=trim, n=8, name='downpipe'))
            for zc in [z for z in (1.6, 3.6, 5.6, 7.4) if z < gz - 1]:
                E(box((.16, .2, .05), loc=(xp, sy * (hy + .07), zc), m=trim, bev=.005, name='clamp'))
    # turbo ventilators on the ridge, one per bay
    for i in range(nb):
        xc = (FR[i] + FR[i + 1]) / 2
        E(box((.62, .62, .04), loc=(xc, 0, ridge + .03), m=galv, bev=.01, name='vent_base'))
        E(lib.lathe([(.2, .0), (.2, .3), (.31, .34), (.34, .5), (.27, .68), (.0, .76)], m=galv, n=12, loc=(xc, 0, ridge + .04), name='turbo'))
    # ---------------- shutters, man-door, windows, canopy
    for xc, w, h, z0 in S['shutters']:
        yf = -hy - .10
        E(box((w + .1, .04, h - z0), loc=(xc, yf, (h + z0) / 2), m=shut, bev=0, name='curtain'))
        E(box((w + .1, .07, .09), loc=(xc, yf - .01, z0 + .045), m=trim, bev=.008, name='bottom_bar'))
        for s in (-1, 1): E(box((.1, .16, h + .1), loc=(xc + s * (w / 2 + .06), -hy - .08, (h + .1) / 2), m=trim, bev=.008, name='guide'))
        E(box((w + .42, .55, .62), loc=(xc, -hy - .3, h + .33), m=trim, bev=.03, name='hood'))
        E(box((w + .5, .12, .06), loc=(xc, -hy - .06, h + .67), m=trim, bev=.01, name='hood_flash'))
        if S['canopy']:   # a cantilevered canopy over the shutter on two brackets
            cz = h + 1.25
            c = box((w + 1.6, 1.6, .05), loc=(xc, -hy - .8, cz), rot=(-5, 0, 0), m=trim, bev=.01, name='canopy'); E(c)
            E(box((w + 1.6, .06, .18), loc=(xc, -hy - 1.6, cz - .1), m=trim, bev=.01, name='canopy_fascia'))
            for s in (-1, 1):
                E(lib.sweep([(xc + s * (w / 2 + .5), -hy - .02, cz - 1.0), (xc + s * (w / 2 + .5), -hy - 1.5, cz - .08)], .04, m=trim, n=6, name='bracket'))
                E(box((w + 1.5, .08, .1), loc=(xc, -hy - .05, cz - .06), m=trim, bev=.01, name='canopy_back'))
    xd = S['door']
    E(box((1.0, .05, 2.12), loc=(xd, -hy - .03, 1.06), m=trim, bev=.006, name='door'))
    E(box((.06, .03, .2), loc=(xd + .38, -hy - .07, 1.0), m=galv, bev=.005, name='door_handle'))
    for s in (-1, 1): E(box((.07, .09, 2.2), loc=(xd + s * .535, -hy - .04, 1.1), m=trim, bev=.006, name='door_frame'))
    E(box((1.14, .09, .07), loc=(xd, -hy - .04, 2.185), m=trim, bev=.006, name='door_frame'))
    E(box((1.5, .6, .05), loc=(xd, -hy - .3, 2.36), rot=(-4, 0, 0), m=trim, bev=.006, name='door_hood'))
    for wn, u0, u1, v0, v1 in wins:
        o, U, span = walls[wn]; nrm = Vector(U).cross(Vector((0, 0, 1))); Uv = Vector(U)
        c = Vector(o) + Uv * ((u0 + u1) / 2)
        w, h = u1 - u0, v1 - v0; zc = (v0 + v1) / 2
        E(obox(c - nrm * .04 + Vector((0, 0, zc)), Uv, nrm, Vector((0, 0, 1)), (w, .02, h), glass, 'glass'))
        for dz in (-1, 1): E(obox(c + nrm * .02 + Vector((0, 0, zc + dz * (h / 2 + .03))), Uv, nrm, Vector((0, 0, 1)), (w + .14, .1, .06), trim, 'win_frame'))
        for du in (-1, 1): E(obox(c + Uv * (du * (w / 2 + .03)) + nrm * .02 + Vector((0, 0, zc)), Uv, nrm, Vector((0, 0, 1)), (.06, .1, h + .06), trim, 'win_frame'))
        E(obox(c + Uv * 0 + nrm * .0 + Vector((0, 0, zc)), Uv, nrm, Vector((0, 0, 1)), (.04, .06, h), trim, 'mullion'))
    # gable louvre: a small rectangular ventilator high in each gable
    for wn in ('left', 'right'):
        o, U, span = walls[wn]; nrm = Vector(U).cross(Vector((0, 0, 1))); c = Vector(o) + Vector(U) * hy + Vector((0, 0, H + .35))
        E(obox(c + nrm * .06, Vector(U), nrm, Vector((0, 0, 1)), (1.4, .12, .8), trim, 'louvre_box'))
        for k in range(5): E(obox(c + nrm * .13 + Vector((0, 0, -.3 + k * .15)), Vector(U), Vector(nrm), Vector((0, 0, 1)), (1.3, .02, .1), galv, 'louvre_blade'))
    # ---------------- the steel inside: portal frames, purlins (seen through an open shutter; closed sheds have none)
    for k, x in (enumerate(FR) if S['interior'] else ()):
        xx = x + (.25 if k == 0 else -.25 if k == nb else 0)
        for sy in (-1, 1):
            yc = sy * (hy - .3)
            for o_ in member((xx, yc, .05), (xx, yc, H - .1), .45, .22, (0, -sy, 0), frame): I(o_)
            for o_ in member((xx, yc, H - .3), (xx, 0, zr(0) - .45), .55, .2, (0, 0, 1), frame): I(o_)
            I(box((.5, .5, .12), loc=(xx, yc, .06), m=frame, bev=.01, name='base_plate'))
    for sy in ((-1, 1) if S['interior'] else ()):
        for k in range(1, int(hy / 1.45) + 1):
            y = sy * (hy - .2 - (k - 1) * 1.45)
            if abs(y) < .3: continue
            I(box((L - .1, .065, .2), loc=(0, y, zr(y) - .14), m=frame, bev=0, name='purlin'))
    # the lining's ceiling, just under the sheets (faces down)
    if S['interior']: I(panel('ceiling', (-hx, hy, 0), (1, 0, 0), (0, -1, 0), breaks(0, L, 4.0, [x + hx for x in FR]), breaks(0, W, 3.0, [hy]), lambda uc, vc: 0, [inner]))
    if S['interior']:
        for v in inn[-1].data.vertices: v.co.z = zr(v.co.y) - .03
    # ---------------- the floor slab, running out as the apron (top at z = 0; its edge is the 0.3 m skirt)
    ax0, ax1, ay0, ay1 = -hx - 1.2, hx + 1.2, -hy - 6.0, hy + 1.2
    sh_edges = [e for xc, w, h, z0 in S['shutters'] for e in (xc - w / 2 - .5, xc + w / 2 + .5)]
    fp = lambda uc, vc: -hx < ax0 + uc < hx and -hy < ay0 + vc < hy           # inside the footprint
    ub = breaks(0, ax1 - ax0, 2.6, [e - ax0 for e in sh_edges + [-hx, hx]]); vb = breaks(0, ay1 - ay0, 2.4, [-hy - ay0, hy - ay0, -hy - 2.5 - ay0, -hy - .8 - ay0, hy + .8 - ay0])
    Sh(panel('apron', (ax0, ay0, 0), (1, 0, 0), (0, 1, 0), ub, vb, lambda uc, vc: 0, [apron], skip=fp))
    if S['interior']: I(panel('floor', (ax0, ay0, 0), (1, 0, 0), (0, 1, 0), ub, vb, lambda uc, vc: 0, [apron], skip=lambda uc, vc: not fp(uc, vc)))
    for (cx, cy, sx, sy) in (((ax0 + ax1) / 2, ay0, ax1 - ax0, .01), ((ax0 + ax1) / 2, ay1, ax1 - ax0, .01), (ax0, (ay0 + ay1) / 2, .01, ay1 - ay0), (ax1, (ay0 + ay1) / 2, .01, ay1 - ay0)):
        Sh(box((sx + .0, sy + .0, .3), loc=(cx, cy, -.15), m=apron, bev=0, name='skirt'))
    # ---------------- finish
    for o in ext + inn + shell:
        rib_uv(o)
    for o in shell:
        if o.name.startswith(('clad', 'dado')): lib.subdiv_long(o, maxlen=2.0, passes=3)
    return shell, ext, inn

# ---------------------------------------------------------------- weathering, multiplied into the baked AO
def grime(o, S):
    hx, hy, H = S['L'] / 2, S['W'] / 2, S['H']; me = o.data; ca = me.color_attributes['AO']; mats = [m.name for m in me.materials]
    nv, nl, npo = len(me.vertices), len(me.loops), len(me.polygons)
    co = [0.0] * (nv * 3); me.vertices.foreach_get('co', co)
    lv = [0] * nl; me.loops.foreach_get('vertex_index', lv)
    pn = [0.0] * (npo * 3); me.polygons.foreach_get('normal', pn)
    ps = [0] * npo; me.polygons.foreach_get('loop_start', ps)
    pt = [0] * npo; me.polygons.foreach_get('loop_total', pt)
    pm = [0] * npo; me.polygons.foreach_get('material_index', pm)
    col = [0.0] * (nl * 4); ca.data.foreach_get('color', col)
    sh = [(xc - w / 2 - 1.0, xc + w / 2 + 1.0) for xc, w, h, z0 in S['shutters']]
    for p in range(npo):
        mn = mats[pm[p]]; nz = pn[p * 3 + 2]
        for li in range(ps[p], ps[p] + pt[p]):
            v = lv[li]; x, y, z = co[v * 3:v * 3 + 3]; g = 1.0
            if mn in ('dado',): g *= (1 - .42 * math.exp(-max(0, z) / .28)) * (.92 + .08 * noise.noise(Vector((x * .4, y * .4, 3.1))))
            elif mn in ('clad', 'clad_band', 'clad_band_grey'):
                g *= 1 - .14 * math.exp(-max(0, z - DADO) / .35)
                g *= .94 + .06 * noise.noise(Vector((x * .15, y * .15, z * .3)))
            elif mn == 'apron' and nz > .5:
                d = max(abs(x) - hx, abs(y) - hy)
                if d > 0: g *= 1 - .32 * math.exp(-d / .7)
                if y < -hy and any(a < x < b for a, b in sh): g *= .8 + .08 * min(1, (-hy - y) / 6)
                edge = min(x + hx + 1.2, hx + 1.2 - x, y + hy + 6.0, hy + 1.2 - y)
                g *= 1 - .2 * math.exp(-max(0, edge) / .6)
                g *= .9 + .1 * noise.noise(Vector((x * .3, y * .3, 0)))
            elif mn in ('roof_sheet', 'roof_skylight') and nz > .5:
                g *= 1 - .18 * math.exp(-max(0, hy + OV - abs(y)) / 1.2)
                g *= .9 + .1 * noise.noise(Vector((x * .12, y * .25, 1.7)))
            for k in range(3): col[li * 4 + k] *= g
    ca.data.foreach_set('color', col)

objs = []
for S in SPECS:
    shell, ext, inn = build(S)
    parts = [join(shell, S['name'] + '_shell'), join(ext, S['name'] + '_det')] + ([join(inn, S['name'] + '_int')] if inn else [])
    for o in parts: lib.shade(o, 35)
    objs.append((S, parts))
    print('TRIS', S['name'], {o.name: lib.tris(o) for o in parts})

final = []
if '--preview' in ARGS or '--export' in ARGS:
    occ = lib.ground_occluder(160, -0.02)
    for S, parts in objs:
        sh, de = parts[0], parts[1]
        lib.bake_ao([sh], occluders=[occ, sh], samples=64, dist=2.5, domain='CORNER')            # walls and roof: only themselves and the ground
        lib.bake_ao([de], occluders=[occ, sh, de], samples=64, dist=1.5, domain='CORNER')        # details: everything outside
        if len(parts) > 2: lib.bake_ao([parts[2]], occluders=parts, samples=96, dist=40.0, domain='CORNER')   # inside: the whole hall
    bpy.data.objects.remove(occ)
for S, parts in objs:
    o = join(parts, S['name']); lib.shade(o, 35)
    if '--preview' in ARGS or '--export' in ARGS: grime(o, S)
    final.append((S, o))
print('TRIS total', sum(lib.tris(o) for S, o in final), {o.name: lib.tris(o) for S, o in final})

if '--export' in ARGS:
    for o in bpy.context.scene.objects: o.select_set(any(o == f for _, f in final))
    out = os.path.join(OUT, 'sheds.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True,
                              export_vertex_color='NAME', export_vertex_color_name='AO', export_all_vertex_colors=False,
                              export_cameras=False, export_lights=False, export_yup=True, export_image_format='JPEG', export_image_quality=85, export_extras=False)
    print('EXPORTED', out, os.path.getsize(out))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'sheds.blend'))

# ---------------------------------------------------------------- previews: laid out as on the site (offsets from shed_0)
def preview_ao():
    for m in bpy.data.materials:
        nt = m.node_tree
        if not nt: continue
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is None: continue
        at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'AO'
        sq = nt.nodes.new('ShaderNodeMath'); sq.operation = 'SQRT'; nt.links.new(at.outputs['Color'], sq.inputs[0])
        ma = nt.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = .88; ma.inputs[2].default_value = .12
        nt.links.new(sq.outputs[0], ma.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
        inp = bsdf.inputs['Base Color']
        if inp.links: nt.links.new(inp.links[0].from_socket, mx.inputs[6])
        else: mx.inputs[6].default_value = inp.default_value
        nt.links.new(ma.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], inp)

if '--preview' in ARGS:
    preview_ao()
    for S, o in final: o.location = (S['off'][0], S['off'][1], 0)
    lib.TEXD = os.path.join(SITE, 'source', 'life', 'tex')
    lib.SUN_DIR = Vector((0.877, -0.354, 0.326)).normalized()     # ESE, 19 deg up (the sheds keep the village's axes)
    lib.preview_env(sun_strength=4.0, sky=0.9); g = lib.preview_ground(400, -0.02)
    sc = bpy.context.scene
    cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens_unit = 'FOV'; cam.data.clip_start = 0.1; cam.data.clip_end = 2000
    def shoot(name, loc, tgt, fov, res=(1280, 720)):
        cam.location = loc; d = Vector(tgt) - Vector(loc); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov)
        lib.render_to(os.path.join(PREV, f'sheds_{name}.png'), res=res, samples=48)
    shots = {'eye34': ((-30, -40, 1.7), (10, 2, 5), 52), 'eye34r': ((72, -36, 1.7), (24, 4, 5), 50),
             'aerial': ((-45, -75, 48), (18, 8, 0), 42), 'shutters': ((-2, -25, 1.7), (-1, -9, 3.2), 58),
             'roof': ((12, -26, 24), (0, 0, 7), 50), 'back': ((10, 60, 4), (18, 10, 4), 55)}
    only = [a.split('=')[1] for a in ARGS if a.startswith('--shots=')]
    for k, v in shots.items():
        if only and k not in only[0].split(','): continue
        shoot(k, *v)

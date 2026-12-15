# Vehicles: bicycle, motorbike, e-rickshaw, tractor  (front = -Y, rider's right = -X)
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from lib import *
from kmats import M

rnd = random.Random(21)
LOD = 0   # 1 = lighter wheels for the house scene


def tyre(center, Ro, w, h=None, m=None, n=32, lugs=0, lug_m=None, axis='X'):
    """Tyre as revolved rounded section; axis X. Ro outer radius, w width, h section height."""
    h = h or w * 0.95
    Rc = Ro - h / 2
    pr = []
    for k in range(10):
        t = 2 * math.pi * k / 10
        r = Rc + h / 2 * math.cos(t)
        z = w / 2 * math.sin(t) * (1.0 if math.cos(t) > -0.5 else 0.8)
        pr.append((r, z))
    o = lathe(pr, m or M('rubber'), n=n, closed=True)
    parts = [o]
    if lugs:
        for i in range(lugs):
            a = 2 * math.pi * i / lugs
            for side in (-1, 1):
                l = box((0.045, 0.07, w * 0.44), loc=((Ro - 0.004) * math.cos(a), (Ro - 0.004) * math.sin(a), side * w * 0.24),
                        rot=(0, 0, math.degrees(a)), m=lug_m or M('rubber'), bev=0)
                # chevron: skew each half
                l.data.transform(Matrix.Translation((Ro * math.cos(a), Ro * math.sin(a), side * w * 0.24)) @
                                 Matrix.Rotation(side * 0.5, 4, Vector((math.cos(a), math.sin(a), 0))) @
                                 Matrix.Translation((-Ro * math.cos(a), -Ro * math.sin(a), -side * w * 0.24)))
                parts.append(l)
    t = join(parts, 'tyre')
    t.data.transform(Matrix.Translation(Vector(center)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    return t


def spoked_wheel(center, Ro=0.355, tw=0.04, rim_r=0.318, nsp=36, hub_w=0.06, m_rim=None, m_spoke=None):
    parts = []
    if LOD:
        nsp = min(nsp, 16)
    parts.append(tyre((0, 0, 0), Ro, tw, n=16 if LOD else 24))
    t = parts[-1]; t.data.transform(Matrix.Translation(-Vector(center)) if False else Matrix())
    rim = lathe([(rim_r - 0.012, -0.011), (rim_r + 0.004, -0.013), (rim_r + 0.006, -0.009), (rim_r - 0.003, -0.006),
                 (rim_r - 0.003, 0.006), (rim_r + 0.006, 0.009), (rim_r + 0.004, 0.013), (rim_r - 0.012, 0.011)],
                m_rim or M('chrome'), n=16 if LOD else 24, closed=True)
    rim.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    parts.append(rim)
    parts.append(cyl(0.022, hub_w * 0.6, rot=(0, 90, 0), m=M('steel'), n=10))
    for sx in (-1, 1):
        parts.append(cyl(0.03, 0.004, loc=(sx * hub_w / 2, 0, 0), rot=(0, 90, 0), m=M('steel'), n=12))
    parts.append(cyl(0.006, hub_w + 0.05, rot=(0, 90, 0), m=M('steel_dull'), n=6))
    for i in range(nsp):
        side = 1 if i % 2 else -1
        a_h = 2 * math.pi * i / nsp
        a_r = a_h + (0.35 if (i // 2) % 2 else -0.35)
        p1 = (side * hub_w / 2, 0.028 * math.cos(a_h), 0.028 * math.sin(a_h))
        p2 = (side * 0.004, (rim_r - 0.01) * math.cos(a_r), (rim_r - 0.01) * math.sin(a_r))
        parts.append(rod(p1, p2, 0.0011, m_spoke or M('steel'), n=3, caps=False))
    w = join(parts, 'wheel')
    w.data.transform(Matrix.Translation(Vector(center)))
    return w


def fender(center, R, width, phi0, phi1, m, n=18, depth=0.012):
    """Shell over a wheel in YZ plane; phi measured from top (+Z) toward +Y (rear), degrees."""
    bm = bmesh.new()
    cols = [(-width / 2, -depth), (-width / 4, -depth * 0.25), (0, 0), (width / 4, -depth * 0.25), (width / 2, -depth)]
    grid = []
    for i in range(n + 1):
        ph = math.radians(phi0 + (phi1 - phi0) * i / n)
        row = []
        for x, dr in cols:
            rr = R + dr
            row.append(bm.verts.new((x, rr * math.sin(ph), rr * math.cos(ph))))
        grid.append(row)
    for i in range(n):
        for j in range(len(cols) - 1):
            bm.faces.new([grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.transform(Matrix.Translation(Vector(center)))
    bm.normal_update()
    bm_uv_box(bm, 0.5)
    o = bpy.data.meshes.new('fender')
    bm.to_mesh(o); bm.free()
    ob = bpy.data.objects.new('fender', o); link(ob); o.materials.append(m)
    return ob


def hull2d(circles, n=16):
    """Convex outline (list of (x,y)) of circles [(cx,cy,r)]."""
    pts = []
    for cx, cy, r in circles:
        for k in range(n):
            a = 2 * math.pi * k / n
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    pts = sorted(set(pts))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]

# ------------------------------------------------------------------ bicycle


def bicycle_roadster():
    P = []
    Rw = 0.355
    F = Vector((0, -0.56, Rw)); Rr = Vector((0, 0.56, Rw))
    BB = Vector((0, 0.10, 0.27))
    ST = Vector((0, 0.29, 0.82)); HTt = Vector((0, -0.40, 0.85)); HTb = Vector((0, -0.445, 0.69))
    fr = M('black_paint'); ch = M('chrome')
    P.append(spoked_wheel(F)); P.append(spoked_wheel(Rr))
    tube = lambda a, b, r=0.0145: P.append(rod(a, b, r, fr, n=8))
    tube(BB, ST + Vector((0, 0.0, 0.0)), 0.016)
    tube(ST + Vector((0, 0.005, -0.02)), HTt + Vector((0, 0, -0.01)))
    tube(BB, HTb, 0.017)
    P.append(rod(HTb - Vector((0, 0.01, 0.02)), HTt + Vector((0, 0.01, 0.03)), 0.02, fr, n=10))   # head tube
    # second (parallel) top tube typical of heavy roadsters
    tube(ST + Vector((0, -0.015, -0.12)), HTb + Vector((0, 0.01, 0.06)), 0.012)
    for sx in (-1, 1):
        tube(BB + Vector((sx * 0.025, 0.02, 0)), Rr + Vector((sx * 0.06, 0, 0)), 0.011)        # chain stays
        tube(ST + Vector((sx * 0.02, 0.0, -0.03)), Rr + Vector((sx * 0.06, 0, 0.01)), 0.0095)  # seat stays
        # fork blades with forward curve at the bottom
        top = HTb + Vector((sx * 0.045, 0, -0.03))
        mid = top.lerp(F + Vector((sx * 0.05, 0, 0)), 0.75) + Vector((0, 0.005, 0))
        P.append(sweep([top, mid, F + Vector((sx * 0.05, -0.025, 0.01))], 0.011, fr, n=8))
    P.append(box((0.11, 0.05, 0.03), loc=HTb + Vector((0, 0, -0.03)), m=fr, bev=0.008))       # fork crown
    P.append(cyl(0.025, 0.07, loc=BB, rot=(0, 90, 0), m=fr, n=12))                           # BB shell
    # seat post + saddle with springs
    sp = ST + Vector((0, 0.025, 0.1))
    P.append(rod(ST, sp, 0.012, ch, n=8))
    sad = ico(1.0, loc=(0, 0, 0), m=M('leather'), sub=2, scl=(0.1, 0.14, 0.035))
    for v in sad.data.vertices:
        t = (v.co.y + 0.14) / 0.28  # 0 front .. 1 rear
        v.co.x *= 0.35 + 0.65 * t
        if v.co.z < 0:
            v.co.z *= 0.4
    sad.data.transform(Matrix.Translation(sp + Vector((0, 0.03, 0.065))))
    P.append(sad)
    for sx in (-1, 1):
        pts = []
        for k in range(25):
            a = k * 0.9
            pts.append(sp + Vector((sx * 0.05 + 0.012 * math.cos(a), 0.10 + 0.012 * math.sin(a), -0.02 + k * 0.003)))
        P.append(sweep(pts, 0.0025, ch, n=4))
        P.append(rod(sp + Vector((0, -0.08, 0.04)), sp + Vector((sx * 0.05, 0.1, -0.02)), 0.004, ch, n=4))
    # handlebar (swept back) + grips + rod-brake levers
    stem_top = HTt + Vector((0, 0.01, 0.13))
    P.append(rod(HTt, stem_top, 0.012, ch, n=8))
    bar = [(-0.29, -0.17, 1.02), (-0.26, -0.28, 1.0), (-0.15, -0.38, 0.99), (0, -0.395, 0.985),
           (0.15, -0.38, 0.99), (0.26, -0.28, 1.0), (0.29, -0.17, 1.02)]
    bar = [Vector(b) + Vector((0, 0, stem_top.z - 0.985)) for b in bar]
    P.append(sweep(bar, 0.011, ch, n=8))
    for sx in (-1, 1):
        g0 = bar[0] if sx < 0 else bar[-1]
        P.append(rod(g0 + Vector((0, -0.005, 0)), g0 + Vector((sx * 0.01, 0.1, 0.01)), 0.016, M('plastic_black'), n=8))
        P.append(rod(g0 + Vector((-sx * 0.01, -0.03, -0.035)), g0 + Vector((sx * 0.01, 0.09, -0.03)), 0.005, ch, n=4))
    # brake rods: front down to the stirrup, rear along the down tube & chain stay
    P.append(rod(stem_top + Vector((0.02, -0.02, -0.04)), HTb + Vector((0.03, -0.04, -0.05)), 0.0035, ch, n=4))
    P.append(rod(HTt + Vector((-0.03, 0.03, -0.04)), BB + Vector((-0.03, -0.05, 0.05)), 0.0035, ch, n=4))
    P.append(rod(BB + Vector((-0.03, -0.05, 0.05)), Rr + Vector((-0.04, -0.2, 0.06)), 0.0035, ch, n=4))
    for c, s in ((F, -1), (Rr, 1)):
        pts = [c + Vector((-0.045, 0.06 * s, Rw - 0.06)), c + Vector((-0.03, 0.02 * s, Rw + 0.01)),
               c + Vector((0.03, 0.02 * s, Rw + 0.01)), c + Vector((0.045, 0.06 * s, Rw - 0.06))]
        P.append(sweep(pts, 0.004, ch, n=4))
    # mudguards + stays
    P.append(fender(F, Rw + 0.025, 0.06, -110, 60, fr))
    P.append(fender(Rr, Rw + 0.025, 0.06, -40, 125, fr))
    for c, phis in ((F, (-80,)), (Rr, (95,))):
        for ph in phis:
            for sx in (-1, 1):
                a = math.radians(ph)
                P.append(rod(c + Vector((sx * 0.05, 0, 0)), c + Vector((sx * 0.03, (Rw + 0.02) * math.sin(a), (Rw + 0.02) * math.cos(a))), 0.003, fr, n=4))
    # carrier
    zc = 0.74
    for sx in (-1, 1):
        P.append(rod((sx * 0.07, 0.30, zc), (sx * 0.07, 0.86, zc), 0.006, fr, n=6))
        P.append(rod((sx * 0.07, 0.80, zc), Rr + Vector((sx * 0.07, 0, 0)), 0.006, fr, n=6))
        P.append(rod((sx * 0.07, 0.55, zc), Rr + Vector((sx * 0.07, 0.0, 0.0)), 0.005, fr, n=6))
    for y in (0.36, 0.48, 0.60, 0.72, 0.84):
        P.append(rod((-0.07, y, zc), (0.07, y, zc), 0.005, fr, n=6))
    P.append(box((0.06, 0.008, 0.035), loc=(0, 0.87, zc - 0.02), m=M('plastic_red'), bev=0.004))
    # full chain case on the drive (right = -X) side, chainring, cranks, pedals
    outline = hull2d([(BB.y, BB.z, 0.125), (Rr.y, Rr.z, 0.055)])
    cc = poly_extrude(outline, 0.012, m=fr, bev=0.002)
    cc.data.transform(Matrix.Translation((-0.06, 0, 0)) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    P.append(cc)
    for sx, ang in ((-1, -25), (1, 155)):
        a = math.radians(ang)
        pe = BB + Vector((sx * 0.1, 0.165 * math.cos(a), 0.165 * math.sin(a)))
        P.append(rod(BB + Vector((sx * 0.075, 0, 0)), pe, 0.009, ch, n=6))
        P.append(box((0.095, 0.06, 0.024), loc=pe + Vector((sx * 0.06, 0, 0)), m=M('rubber'), bev=0.004))
    # rear stand (deployed): U from the rear axle down behind to the ground
    for sx in (-1, 1):
        P.append(rod(Rr + Vector((sx * 0.072, 0, 0)), (sx * 0.085, 0.70, 0.012), 0.007, fr, n=6))
    P.append(rod((-0.085, 0.70, 0.012), (0.085, 0.70, 0.012), 0.008, fr, n=6))
    # bell
    P.append(lathe([(0, 0.0), (0.028, 0.0), (0.026, 0.015), (0.015, 0.025), (0, 0.027)], ch, n=12, loc=bar[1] + Vector((0.03, -0.01, 0.015))))
    o = join(P, 'bicycle_roadster')
    return finalize(o, 40)

# ------------------------------------------------------------------ motorbike


def alloy_wheel(center, Ro, tw, rim_r, spokes=5, drum=True):
    P = [tyre((0, 0, 0), Ro, tw, h=tw * 0.95, n=24)]
    rim = lathe([(rim_r - 0.02, -0.03), (rim_r + 0.005, -0.033), (rim_r + 0.01, -0.028), (rim_r - 0.006, -0.02),
                 (rim_r - 0.006, 0.02), (rim_r + 0.01, 0.028), (rim_r + 0.005, 0.033), (rim_r - 0.02, 0.03)], M('plastic_black'), n=24, closed=True)
    rim.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    P.append(rim)
    P.append(cyl(0.075, 0.09, rot=(0, 90, 0), m=M('alu'), n=16, bev=0.01))
    for i in range(spokes):
        a = 2 * math.pi * i / spokes
        P.append(box((0.025, rim_r - 0.07, 0.03), loc=(0, (0.07 + rim_r) / 2 * math.cos(a), (0.07 + rim_r) / 2 * math.sin(a)),
                     rot=(math.degrees(a) - 90, 0, 0), m=M('plastic_black'), bev=0.006, taper=(0.6, 0.8)))
    P.append(cyl(0.012, 0.2, rot=(0, 90, 0), m=M('chrome'), n=8))
    w = join(P, 'awheel')
    w.data.transform(Matrix.Translation(Vector(center)))
    return w


def motorbike_commuter():
    P = []
    Rw = 0.31
    F = Vector((0, -0.62, Rw)); Rr = Vector((0, 0.62, Rw))
    P.append(alloy_wheel(F, Rw, 0.08, 0.235)); P.append(alloy_wheel(Rr, Rw, 0.09, 0.235))
    blk = M('black_paint'); ch = M('chrome'); pl = M('plastic_black')
    tank_m = M('grey_paint')
    fdir = Vector((0, 0.438, 0.899))
    for sx in (-1, 1):
        P.append(rod(F + Vector((sx * 0.085, 0, 0)), F + Vector((sx * 0.085, 0, 0)) + fdir * 0.3, 0.026, M('alu'), n=10))
        P.append(rod(F + Vector((sx * 0.085, 0, 0)) + fdir * 0.25, F + Vector((sx * 0.085, 0, 0)) + fdir * 0.62, 0.017, ch, n=10))
    top = F + fdir * 0.6
    P.append(box((0.22, 0.06, 0.035), loc=top, rot=(26, 0, 0), m=blk, bev=0.01))
    P.append(box((0.22, 0.06, 0.03), loc=F + fdir * 0.45, rot=(26, 0, 0), m=blk, bev=0.01))
    # headlight with cowl, speedo
    hl = top + Vector((0, -0.12, 0.02))
    P.append(lathe([(0, -0.08), (0.08, -0.08), (0.09, -0.04), (0.085, 0.0), (0.07, 0.03), (0, 0.04)], blk, n=16, loc=hl, rot=(90, 0, 0)))
    P.append(cyl(0.075, 0.01, loc=hl + Vector((0, -0.085, 0)), rot=(90, 0, 0), m=M('glass'), n=16))
    P.append(cyl(0.07, 0.005, loc=hl + Vector((0, -0.078, 0)), rot=(90, 0, 0), m=M('chrome'), n=16))
    cowl = box((0.26, 0.2, 0.2), loc=hl + Vector((0, 0.02, 0.06)), rot=(-15, 0, 0), m=blk, bev=0.05, seg=2, taper=(0.75, 0.6))
    P.append(cowl)
    P.append(box((0.16, 0.06, 0.09), loc=top + Vector((0, 0.0, 0.14)), rot=(-30, 0, 0), m=pl, bev=0.015))
    P.append(cyl(0.035, 0.01, loc=top + Vector((-0.035, -0.03, 0.165)), rot=(60, 0, 0), m=M('glass'), n=12))
    for sx in (-1, 1):
        P.append(box((0.03, 0.02, 0.02), loc=hl + Vector((sx * 0.15, 0.05, 0.02)), m=M('plastic_orange'), bev=0.005))
    # handlebar, grips, levers, mirrors
    hb = top + Vector((0, 0.06, 0.12))
    bar = [hb + Vector((-0.36, 0.05, 0.03)), hb + Vector((-0.15, 0.0, 0.0)), hb, hb + Vector((0.15, 0.0, 0.0)), hb + Vector((0.36, 0.05, 0.03))]
    P.append(sweep(bar, 0.011, ch, n=8))
    for sx in (-1, 1):
        e = bar[0] if sx < 0 else bar[-1]
        P.append(rod(e + Vector((-sx * 0.12, -0.01, 0)), e + Vector((sx * 0.01, 0, 0)), 0.017, pl, n=8))
        P.append(box((0.06, 0.05, 0.04), loc=e + Vector((-sx * 0.15, 0, 0)), m=pl, bev=0.01))
        P.append(rod(e + Vector((-sx * 0.15, -0.03, 0)), e + Vector((-sx * 0.02, -0.06, -0.005)), 0.006, M('alu'), n=5))
        mb = e + Vector((-sx * 0.13, 0.0, 0.02))
        mt = mb + Vector((sx * 0.06, -0.02, 0.28))
        P.append(rod(mb, mt, 0.005, ch, n=5))
        P.append(cyl(0.05, 0.015, loc=mt + Vector((sx * 0.02, 0, 0.03)), rot=(80, 0, 0), m=blk, n=12, bev=0.004))
    # frame backbone, down tube
    head = Vector((0, -0.36, 0.84))
    P.append(rod(head, Vector((0, 0.05, 0.72)), 0.025, blk, n=8))
    P.append(rod(head + Vector((0, 0.02, -0.04)), Vector((0, -0.14, 0.42)), 0.022, blk, n=8))
    for sx in (-1, 1):
        P.append(rod((sx * 0.1, 0.05, 0.72), (sx * 0.1, 0.78, 0.8), 0.014, blk, n=6))
    # tank
    tank = box((0.30, 0.48, 0.21), loc=(0, -0.10, 0.86), rot=(-6, 0, 0), m=tank_m, bev=0.07, seg=3, taper=(0.75, 0.88))
    jitter(tank, 0.003, 4)
    P.append(tank)
    for sx in (-1, 1):
        P.append(box((0.006, 0.26, 0.07), loc=(sx * 0.13, -0.08, 0.84), rot=(-6, 0, 0), m=M('steel'), bev=0.003))  # chrome side strip (no logo)
    P.append(cyl(0.035, 0.012, loc=(0, -0.14, 0.97), m=ch, n=12))
    # seat, side panels, tail
    seat = box((0.27, 0.62, 0.10), loc=(0, 0.42, 0.88), rot=(-3, 0, 0), m=M('rexine_black'), bev=0.04, seg=3, taper=(0.92, 0.95))
    P.append(seat)
    for sx in (-1, 1):
        P.append(box((0.03, 0.26, 0.17), loc=(sx * 0.13, 0.26, 0.72), m=tank_m, bev=0.02))
    tail = box((0.22, 0.32, 0.12), loc=(0, 0.83, 0.82), rot=(-12, 0, 0), m=tank_m, bev=0.04, seg=2, taper=(0.7, 0.8))
    P.append(tail)
    P.append(box((0.12, 0.04, 0.05), loc=(0, 1.0, 0.82), rot=(-12, 0, 0), m=M('plastic_red'), bev=0.012))
    P.append(fender(Rr, Rw + 0.04, 0.12, 20, 120, pl, n=10))
    P.append(box((0.18, 0.006, 0.12), loc=(0, 1.04, 0.62), rot=(-10, 0, 0), m=M('white_paint'), bev=0.004))  # blank plate
    pts = [(-0.12, 0.62, 0.86), (-0.13, 0.85, 0.87), (-0.06, 0.97, 0.88), (0.06, 0.97, 0.88), (0.13, 0.85, 0.87), (0.12, 0.62, 0.86)]
    P.append(sweep(pts, 0.011, ch, n=6))
    # front fender
    P.append(fender(F, Rw + 0.035, 0.11, -55, 70, tank_m, n=12))
    # engine
    P.append(cyl(0.15, 0.24, loc=(0, -0.02, 0.36), rot=(0, 90, 0), m=M('alu'), n=20, bev=0.02))
    P.append(cyl(0.11, 0.06, loc=(0.14, 0.08, 0.34), rot=(0, 90, 0), m=M('alu'), n=16, bev=0.015))     # left cover
    P.append(cyl(0.12, 0.06, loc=(-0.14, -0.05, 0.36), rot=(0, 90, 0), m=M('alu'), n=16, bev=0.015))   # clutch cover
    cyl_dir = Vector((0, -0.75, 0.66)).normalized()
    cb = Vector((0, -0.12, 0.42))
    for k in range(6):
        p = cb + cyl_dir * (0.03 + k * 0.03)
        P.append(box((0.17, 0.14, 0.012), loc=p, rot=(math.degrees(math.atan2(-cyl_dir.y, cyl_dir.z)), 0, 0), m=M('steel_dull'), bev=0.003))
    P.append(rod(cb, cb + cyl_dir * 0.21, 0.055, blk, n=10))
    P.append(box((0.10, 0.08, 0.06), loc=cb + cyl_dir * 0.24, m=M('alu'), bev=0.01))
    # exhaust (right side = -X)
    hdr = [cb + cyl_dir * 0.12 + Vector((0, -0.08, -0.02)), Vector((-0.05, -0.27, 0.32)), Vector((-0.09, -0.15, 0.17)),
           Vector((-0.13, 0.15, 0.2)), Vector((-0.16, 0.38, 0.28))]
    P.append(sweep(hdr, 0.02, ch, n=8))
    P.append(lathe([(0, 0), (0.05, 0.01), (0.055, 0.05), (0.055, 0.42), (0.045, 0.5), (0.02, 0.52), (0, 0.52)], ch, n=14,
                   loc=(-0.17, 0.36, 0.3), rot=(-95, 0, 0)))
    P.append(box((0.02, 0.3, 0.07), loc=(-0.22, 0.55, 0.32), rot=(5, 0, 0), m=blk, bev=0.008))
    # swingarm, shocks, chain case (left = +X)
    for sx in (-1, 1):
        P.append(box((0.03, 0.52, 0.045), loc=(sx * 0.1, 0.37, 0.34), rot=(5, 0, 0), m=blk, bev=0.008))
        P.append(rod((sx * 0.12, 0.56, 0.33), (sx * 0.12, 0.5, 0.75), 0.018, ch, n=8))
        P.append(rod((sx * 0.12, 0.555, 0.40), (sx * 0.12, 0.51, 0.70), 0.028, blk, n=8))
    P.append(box((0.02, 0.58, 0.11), loc=(0.13, 0.36, 0.38), rot=(4, 0, 0), m=blk, bev=0.02))
    # foot pegs, side stand (left = +X, deployed)
    for sx in (-1, 1):
        P.append(rod((sx * 0.1, 0.05, 0.3), (sx * 0.22, 0.05, 0.3), 0.012, pl, n=6))
        P.append(rod((sx * 0.1, 0.42, 0.42), (sx * 0.2, 0.45, 0.42), 0.01, pl, n=6))
    P.append(rod((0.12, 0.1, 0.28), (0.31, 0.12, -0.03), 0.012, blk, n=6))
    P.append(rod((0.15, -0.05, 0.3), (0.16, 0.18, 0.3), 0.008, M('steel_dull'), n=5))   # gear lever
    P.append(rod((-0.15, 0.1, 0.3), (-0.16, -0.12, 0.28), 0.008, M('steel_dull'), n=5))  # brake pedal
    o = join(P, 'motorbike_commuter')
    # lean onto the side stand (toward +X), pivot on the tyre contact line
    o.data.transform(Matrix.Rotation(math.radians(8), 4, 'Y'))
    return finalize(o, 40)

# ------------------------------------------------------------------ e-rickshaw


def e_rickshaw():
    P = []
    Rw = 0.265
    green = M('green_paint'); yel = M('yellow_paint'); ch = M('steel'); blk = M('black_paint')
    Fw = Vector((0, -1.05, Rw))
    for c in (Fw, Vector((0.48, 0.78, Rw)), Vector((-0.48, 0.78, Rw))):
        P.append(tyre(c, Rw, 0.1, n=24))
        P.append(cyl(0.13, 0.08, loc=c, rot=(0, 90, 0), m=M('steel_dull'), n=16, bev=0.01))
    # front fork + mudguard
    for sx in (-1, 1):
        P.append(rod(Fw + Vector((sx * 0.07, 0, 0)), Fw + Vector((sx * 0.06, 0.12, 0.45)), 0.02, blk, n=8))
    P.append(fender(Fw, Rw + 0.04, 0.16, -40, 80, yel, n=10))
    # chassis floor + lower body (green panels), rear mudguards yellow
    P.append(box((1.0, 1.75, 0.08), loc=(0, 0.35, 0.42), m=blk, bev=0.01))
    for sx in (-1, 1):
        P.append(box((0.03, 1.2, 0.3), loc=(sx * 0.5, 0.5, 0.6), m=green, bev=0.015))
        P.append(fender(Vector((sx * 0.48, 0.78, Rw)), Rw + 0.05, 0.16, -70, 80, yel, n=10))
    P.append(box((1.0, 0.03, 0.42), loc=(0, 1.22, 0.62), m=green, bev=0.015))   # rear panel
    for sx in (-1, 1):
        P.append(box((0.12, 0.02, 0.07), loc=(sx * 0.36, 1.24, 0.72), m=M('plastic_red'), bev=0.01))
    # front cowl (driver section)
    cowl = box((0.86, 0.5, 0.7), loc=(0, -0.85, 0.82), m=yel, bev=0.08, seg=2, taper=(0.85, 0.7))
    jitter(cowl, 0.004, 3)
    P.append(cowl)
    P.append(box((0.9, 0.06, 0.18), loc=(0, -0.62, 1.12), m=blk, bev=0.02))      # dashboard top
    P.append(cyl(0.065, 0.05, loc=(0, -1.1, 0.95), rot=(90, 0, 0), m=M('chrome'), n=14, bev=0.01))  # headlight
    P.append(cyl(0.058, 0.01, loc=(0, -1.13, 0.95), rot=(90, 0, 0), m=M('glass'), n=14))
    # windscreen frame + glass
    P.append(quad(0.86, 0.55, loc=(0, -0.68, 1.48), rot=(80, 0, 0), m=M('glass'), uv01=True))
    # handlebar
    P.append(rod((0, -0.68, 0.9), (0, -0.55, 1.28), 0.02, blk, n=8))
    P.append(sweep([(-0.32, -0.45, 1.3), (-0.15, -0.53, 1.29), (0.15, -0.53, 1.29), (0.32, -0.45, 1.3)], 0.012, M('chrome'), n=6))
    for sx in (-1, 1):
        P.append(rod((sx * 0.32, -0.45, 1.3), (sx * 0.34, -0.36, 1.31), 0.017, M('plastic_black'), n=6))
    # seats: driver, rear forward bench, rear-facing bench
    P.append(box((0.55, 0.32, 0.1), loc=(0, -0.38, 0.84), m=M('rexine_black'), bev=0.03, seg=2))
    P.append(box((0.5, 0.25, 0.4), loc=(0, -0.38, 0.6), m=blk, bev=0.02))
    P.append(box((0.94, 0.42, 0.12), loc=(0, 0.25, 0.78), m=M('rexine_black'), bev=0.035, seg=2))
    P.append(box((0.94, 0.1, 0.42), loc=(0, 0.47, 1.02), rot=(-8, 0, 0), m=M('rexine_black'), bev=0.03, seg=2))
    P.append(box((0.94, 0.36, 0.12), loc=(0, 0.85, 0.74), m=M('rexine_black'), bev=0.035, seg=2))
    P.append(box((0.94, 0.08, 0.32), loc=(0, 0.6, 0.94), rot=(8, 0, 0), m=M('rexine_black'), bev=0.03, seg=2))
    P.append(box((0.9, 0.7, 0.25), loc=(0, 0.6, 0.58), m=blk, bev=0.02))   # battery box under seats
    # canopy roof on poles
    roof = box((1.1, 2.3, 0.08), loc=(0, 0.1, 1.86), m=M('rexine_black'), bev=0.03, seg=2)
    for v in roof.data.vertices:
        v.co.z += 0.05 * (1 - (v.co.x / 0.55) ** 2)
    P.append(roof)
    P.append(box((1.12, 2.32, 0.1), loc=(0, 0.1, 1.79), m=green, bev=0.01))   # roof valance band
    for sx in (-1, 1):
        for y in (-0.7, 0.05, 1.18):
            P.append(rod((sx * 0.5, y, 0.45), (sx * 0.5, y, 1.8), 0.016, ch, n=8))
        # side grab rails
        P.append(rod((sx * 0.51, 0.05, 1.05), (sx * 0.51, 1.18, 1.05), 0.013, ch, n=6))
        P.append(rod((sx * 0.51, 0.05, 1.35), (sx * 0.51, 1.18, 1.35), 0.013, ch, n=6))
        P.append(rod((sx * 0.51, -0.62, 1.15), (sx * 0.51, 0.05, 1.15), 0.013, ch, n=6))
        # side mirror
        P.append(rod((sx * 0.43, -0.75, 1.2), (sx * 0.58, -0.78, 1.35), 0.006, ch, n=5))
        P.append(box((0.1, 0.02, 0.07), loc=(sx * 0.6, -0.78, 1.38), m=M('plastic_black'), bev=0.01))
    # foot step
    P.append(box((0.3, 0.2, 0.03), loc=(0.55, -0.1, 0.36), m=ch, bev=0.005))
    o = join(P, 'e_rickshaw')
    return finalize(o, 40)

# ------------------------------------------------------------------ tractor


def tractor():
    P = []
    red = M('red_tractor'); grey = M('grey_paint'); blk = M('black_paint')
    Rr = Vector((0, 0.55, 0.72)); Ff = Vector((0, -1.35, 0.38))
    for sx in (-1, 1):
        c = Rr + Vector((sx * 0.72, 0, 0))
        P.append(tyre(c, 0.72, 0.36, h=0.3, n=28, lugs=16))
        P.append(cyl(0.43, 0.2, loc=c + Vector((sx * 0.02, 0, 0)), rot=(0, 90, 0), m=M('grey_paint'), n=20, bev=0.02))
        P.append(cyl(0.14, 0.3, loc=c - Vector((sx * 0.1, 0, 0)), rot=(0, 90, 0), m=grey, n=12, bev=0.02))
        cf = Ff + Vector((sx * 0.62, 0, 0))
        P.append(tyre(cf, 0.38, 0.15, h=0.15, n=24, lugs=0))
        P.append(cyl(0.2, 0.1, loc=cf, rot=(0, 90, 0), m=M('grey_paint'), n=16, bev=0.01))
        # rear fender with flat top
        P.append(fender(c + Vector((sx * 0.0, 0, 0)), 0.79, 0.46, -95, 70, red, n=14, depth=0.03))
        P.append(box((0.48, 0.7, 0.025), loc=c + Vector((0, -0.18, 0.78)), m=red, bev=0.008))
        P.append(box((0.02, 0.8, 0.5), loc=c + Vector((-sx * 0.24, 0.0, 0.42)), m=red, bev=0.008))
        P.append(cyl(0.06, 0.04, loc=c + Vector((0, -0.55, 0.62)), rot=(90, 0, 0), m=M('plastic_red'), n=10))
    # rear axle housing / gearbox
    P.append(box((1.0, 0.8, 0.55), loc=(0, 0.35, 0.72), m=grey, bev=0.05, seg=2))
    P.append(rod((-0.75, 0.55, 0.72), (0.75, 0.55, 0.72), 0.12, grey, n=12))
    # platform/footboards
    P.append(box((1.0, 0.75, 0.04), loc=(0, -0.05, 0.86), m=M('steel_dull'), bev=0.008))
    # engine block + bonnet + grille
    P.append(box((0.5, 1.4, 0.45), loc=(0, -0.9, 0.62), m=grey, bev=0.04, seg=2))
    bon = box((0.62, 1.55, 0.5), loc=(0, -0.95, 1.08), m=red, bev=0.1, seg=3, taper=(0.9, 1.0))
    P.append(bon)
    P.append(box((0.52, 0.06, 0.45), loc=(0, -1.74, 1.04), m=blk, bev=0.03))
    for k in range(7):
        P.append(box((0.5, 0.02, 0.018), loc=(0, -1.775, 0.86 + k * 0.055), m=M('steel_dull'), bev=0.004))
    for sx in (-1, 1):
        P.append(cyl(0.07, 0.06, loc=(sx * 0.24, -1.76, 1.2), rot=(90, 0, 0), m=M('chrome'), n=14, bev=0.01))
        P.append(cyl(0.062, 0.01, loc=(sx * 0.24, -1.795, 1.2), rot=(90, 0, 0), m=M('glass'), n=14))
    # front axle, weight frame, bumper
    P.append(box((1.25, 0.12, 0.1), loc=(0, -1.35, 0.42), m=grey, bev=0.02))
    P.append(box((0.62, 0.3, 0.28), loc=(0, -1.92, 0.62), m=blk, bev=0.03))
    for k in range(4):
        P.append(box((0.6, 0.05, 0.24), loc=(0, -2.08 + k * 0.0, 0.62), m=grey, bev=0.01) if k == 0 else None)
    # dashboard, steering, seat
    P.append(box((0.55, 0.18, 0.45), loc=(0, -0.18, 1.12), rot=(-10, 0, 0), m=red, bev=0.04, seg=2))
    P.append(rod((0, -0.18, 1.3), (0, -0.05, 1.55), 0.022, blk, n=8))
    P.append(lathe([(0.19, -0.012), (0.2, 0.0), (0.19, 0.012), (0.18, 0.0)], M('plastic_black'), n=24, closed=True, loc=(0, -0.04, 1.56), rot=(-35, 0, 0)))
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.5
        p = Vector((0.18 * math.cos(a), 0.18 * math.sin(a), 0))
        p.rotate(Matrix.Rotation(math.radians(-35), 3, 'X'))
        P.append(rod(Vector((0, -0.04, 1.56)), Vector((0, -0.04, 1.56)) + p, 0.008, M('plastic_black'), n=4))
    P.append(rod((0, 0.5, 0.95), (0, 0.55, 1.12), 0.03, blk, n=8))
    P.append(box((0.42, 0.36, 0.08), loc=(0, 0.55, 1.15), m=M('rexine_black'), bev=0.03, seg=2))
    P.append(box((0.4, 0.06, 0.22), loc=(0, 0.74, 1.27), rot=(12, 0, 0), m=M('rexine_black'), bev=0.025, seg=2))
    # exhaust stack + air cleaner
    P.append(rod((-0.22, -1.25, 1.2), (-0.22, -1.25, 2.05), 0.035, blk, n=10))
    P.append(cyl(0.05, 0.08, loc=(-0.22, -1.25, 2.08), m=blk, n=10))
    P.append(rod((0.22, -1.35, 1.25), (0.22, -1.35, 1.65), 0.03, blk, n=8))
    P.append(cyl(0.08, 0.2, loc=(0.22, -1.35, 1.72), m=M('steel_dull'), n=12, bev=0.01))
    # hydraulic lift arms + drawbar
    for sx in (-1, 1):
        P.append(rod((sx * 0.3, 0.75, 0.6), (sx * 0.35, 1.25, 0.45), 0.025, grey, n=6))
        P.append(rod((sx * 0.15, 0.7, 1.0), (sx * 0.25, 1.05, 1.05), 0.03, grey, n=6))
    P.append(box((0.12, 0.6, 0.05), loc=(0, 1.0, 0.42), m=grey, bev=0.01))
    o = join(P, 'tractor')
    return finalize(o, 40)


BUILDERS = {
    'bicycle_roadster': bicycle_roadster,
    'motorbike_commuter': motorbike_commuter,
    'e_rickshaw': e_rickshaw,
    'tractor': tractor,
}

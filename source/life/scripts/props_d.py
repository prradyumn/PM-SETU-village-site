# Misc + construction: flag, street lamp, meter box, solar panel, cooler, bag, radio, crane, form traveller, scaffold, rebar, ply
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from lib import *
from kmats import M

rnd = random.Random(41)


def flag_pennant():
    pole = rod((0, 0, 0), (0.01, 0, 3.6), 0.028, M('bamboo'), n=8, r2=0.02)
    jitter(pole, 0.004, 2)
    pole = join([pole], 'flag_pennant')
    finalize(pole, 50)
    # cloth: triangle, 16 segments along its length (+X), 4 across; UV u along length (0 at the pole)
    bm = bmesh.new()
    L, Hh = 0.95, 0.62
    nu, nv = 16, 4
    rows = []
    for i in range(nu + 1):
        u = i / nu
        hh = Hh * (1 - u) * 0.96 + 0.02
        row = []
        for j in range(nv + 1):
            v = j / nv
            x = u * L
            z = (v - 0.5) * hh
            y = 0.04 * math.sin(u * 5.5) * u + 0.01 * math.sin(v * 3 + u * 9)
            z -= 0.06 * u * u    # gravity droop toward the tip
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    uvl = bm.loops.layers.uv.verify()
    for i in range(nu):
        for j in range(nv):
            f = bm.faces.new([rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]])
            for l, (a, b) in zip(f.loops, [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]):
                l[uvl].uv = (a / nu, b / nv)
    me = bpy.data.meshes.new('flag_pennant_cloth'); bm.to_mesh(me); bm.free()
    cl = bpy.data.objects.new('flag_pennant_cloth', me); link(cl)
    me.materials.append(M('saffron_cloth'))
    me.shade_smooth()
    cl.parent = pole
    cl.location = (0.025, 0, 3.6 - Hh / 2 - 0.05)
    # tie cords
    t1 = rod((0.0, 0, 3.6 - 0.06), (0.03, 0, 3.6 - 0.06), 0.004, M('twine'), n=3)
    t2 = rod((0.0, 0, 3.6 - Hh - 0.03), (0.03, 0, 3.6 - Hh - 0.03), 0.004, M('twine'), n=3)
    join([pole, t1, t2], 'flag_pennant')
    return pole


def street_lamp_led():
    P = []
    P.append(box((0.3, 0.3, 0.02), loc=(0, 0, 0.01), m=M('galv'), bev=0.004))
    for sx in (-1, 1):
        for sy in (-1, 1):
            P.append(cyl(0.015, 0.05, loc=(sx * 0.11, sy * 0.11, 0.035), m=M('rust'), n=6))
    P.append(lathe([(0.075, 0.0), (0.075, 0.25), (0.07, 0.3), (0.045, 6.0), (0, 6.02)], M('galv'), n=8))
    arm = [Vector((0, 0, 5.6)), Vector((0, -0.25, 5.82)), Vector((0, -0.7, 5.98)), Vector((0, -1.2, 6.05))]
    P.append(sweep(arm, 0.025, M('galv'), n=6))
    P.append(rod((0, -0.02, 5.2), (0, -0.45, 5.9), 0.015, M('galv'), n=6))
    hd = box((0.24, 0.55, 0.07), loc=(0, -1.38, 6.05), rot=(-5, 0, 0), m=M('grey_paint'), bev=0.02, seg=2, taper=(0.85, 0.9))
    P.append(hd)
    P.append(quad(0.2, 0.46, loc=(0, -1.39, 6.012), rot=(180 - 5, 0, 0), m=M('led_emit'), uv01=True))
    P.append(box((0.16, 0.1, 0.24), loc=(0, -0.1, 2.6), m=M('grey_paint'), bev=0.01))
    P.append(sweep([(0, -0.1, 2.48), (0.02, -0.06, 2.2), (0.03, -0.075, 0.4), (0.0, -0.08, 0.2)], 0.008, M('plastic_black'), n=5))
    o = join(P, 'street_lamp_led')
    return finalize(o, 40)


def electric_meter_box():
    P = []
    BW, BH = 0.42, 0.55
    P.append(box((BW, 0.02, BH), loc=(0, -0.01, BH / 2), m=M('ply'), bev=0.004))
    mt = Vector((-0.08, -0.02, 0.32))
    P.append(box((0.14, 0.07, 0.21), loc=mt + Vector((0, -0.035, 0)), m=M('plastic_grey'), bev=0.012))
    P.append(box((0.1, 0.004, 0.06), loc=mt + Vector((0, -0.071, 0.04)), m=M('glass'), bev=0.002))
    P.append(box((0.07, 0.003, 0.02), loc=mt + Vector((0, -0.069, 0.045)), m=M('plastic_black'), bev=0.001))
    P.append(quad(0.105, 0.035, loc=mt + Vector((0, -0.0712, -0.05)), rot=(90, 0, 0), m=decal('meter_label', (0.75, 0.75, 0.72)), uv01=True))
    fc = Vector((0.11, -0.02, 0.38))
    P.append(box((0.09, 0.05, 0.11), loc=fc + Vector((0, -0.025, 0)), m=M('porcelain'), bev=0.008))
    P.append(box((0.1, 0.06, 0.12), loc=(0.11, -0.05, 0.17), m=M('plastic_black'), bev=0.01))
    P.append(box((0.02, 0.02, 0.04), loc=(0.11, -0.085, 0.18), m=M('plastic_red'), bev=0.004))
    for x, z0 in ((-0.1, 0.43), (-0.06, 0.43), (0.11, 0.44)):
        P.append(sweep([(x, -0.03, z0), (x + 0.01, -0.04, BH + 0.05), (x + 0.03, -0.035, BH + 0.4)], 0.006, M('plastic_black'), n=5))
    P.append(sweep([(0.11, -0.03, 0.11), (0.1, -0.035, 0.02), (0.08, -0.03, -0.25)], 0.006, M('plastic_red'), n=5))
    P.append(sweep([(-0.08, -0.04, 0.21), (0.05, -0.04, 0.2), (0.11, -0.04, 0.23)], 0.004, M('plastic_red'), n=4))
    for sx in (-1, 1):
        for sz in (0.05, BH - 0.05):
            P.append(cyl(0.006, 0.006, loc=(sx * (BW / 2 - 0.03), -0.022, sz), rot=(90, 0, 0), m=M('iron'), n=6))
    o = join(P, 'electric_meter_box')
    shade(o, 40)
    ymax = max(v.co.y for v in o.data.vertices)
    zmin = min(v.co.z for v in o.data.vertices)
    o.data.transform(Matrix.Translation((0, -ymax, -zmin)))
    return o


def solar_panel_small():
    P = []
    W, D, tilt = 1.48, 0.67, 25
    c = Vector((0, 0, 0.62))
    R = Matrix.Rotation(math.radians(tilt), 4, 'X')
    pnl = box((W, D, 0.035), m=M('alu'), bev=0.004)
    pnl.data.transform(Matrix.Translation(c) @ R)
    P.append(pnl)
    face = quad(W - 0.04, D - 0.04, loc=(0, 0, 0.0185), rot=(0, 0, 0), m=M('solar'), uv01=True)
    face.data.transform(Matrix.Translation(c) @ R @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix())
    # rotate uv so v runs along the long side
    uvl = face.data.uv_layers.active.data
    for l in uvl:
        l.uv = (l.uv[1], l.uv[0])
    P.append(face)
    jb = box((0.1, 0.06, 0.03), loc=(0, 0, -0.03), m=M('plastic_black'), bev=0.005)
    jb.data.transform(Matrix.Translation(c) @ R); P.append(jb)
    # angle-iron frame
    lo = D / 2 * math.cos(math.radians(tilt)); hz = D / 2 * math.sin(math.radians(tilt))
    for sx in (-0.6, 0.6):
        fz = c.z - hz - 0.03; bz = c.z + hz - 0.03
        P.append(box((0.035, 0.035, fz), loc=(sx, -lo + 0.03, fz / 2), m=M('galv'), bev=0.002))
        P.append(box((0.035, 0.035, bz), loc=(sx, lo - 0.03, bz / 2), m=M('galv'), bev=0.002))
        P.append(rod((sx, -lo + 0.03, 0.05), (sx, lo - 0.03, bz - 0.05), 0.012, M('galv'), n=4))
        P.append(box((0.08, 2 * lo + 0.08, 0.035), loc=(sx, 0, 0.0175), m=M('galv'), bev=0.002))
        P.append(rod((sx, -lo, fz), (sx, lo, bz), 0.016, M('galv'), n=4))
    P.append(rod((-0.62, lo - 0.03, 0.3), (0.62, lo - 0.03, 0.3), 0.012, M('galv'), n=4))
    P.append(sweep([(0.05, 0.05, 0.6), (0.2, 0.3, 0.35), (0.3, 0.45, 0.02), (0.6, 0.6, 0.01)], 0.005, M('plastic_black'), n=4))
    o = join(P, 'solar_panel_small')
    return finalize(o, 40)


def air_cooler():
    P = []
    W, D, H = 0.64, 0.56, 0.8
    b = box((W, D, H), loc=(0, 0, 0.05 + H / 2), m=M('plastic_cream'), bev=0.02, seg=2)
    P.append(b)
    # front louvres (-Y)
    P.append(box((W - 0.1, 0.01, H - 0.22), loc=(0, -D / 2 - 0.003, 0.05 + H / 2 + 0.04), m=M('plastic_grey'), bev=0.004))
    for k in range(10):
        P.append(box((W - 0.12, 0.04, 0.012), loc=(0, -D / 2 - 0.02, 0.2 + k * 0.055), rot=(-30, 0, 0), m=M('plastic_cream'), bev=0.003))
    # side pads with slotted grills
    for sx in (-1, 1):
        P.append(box((0.006, D - 0.1, H - 0.2), loc=(sx * (W / 2 + 0.002), 0, 0.05 + H / 2 + 0.03), m=M('cooler_pad'), bev=0.0))
        for k in range(12):
            P.append(box((0.012, D - 0.12, 0.01), loc=(sx * (W / 2 + 0.008), 0, 0.17 + k * 0.047), m=M('plastic_cream'), bev=0.002))
    P.append(box((W - 0.1, 0.006, H - 0.2), loc=(0, D / 2 + 0.002, 0.05 + H / 2 + 0.03), m=M('cooler_pad'), bev=0.0))
    for k in range(12):
        P.append(box((W - 0.12, 0.012, 0.01), loc=(0, D / 2 + 0.008, 0.17 + k * 0.047), m=M('plastic_cream'), bev=0.002))
    P.append(box((W + 0.03, D + 0.03, 0.04), loc=(0, 0, 0.05 + H + 0.01), m=M('plastic_cream'), bev=0.015))
    P.append(box((W + 0.01, D + 0.01, 0.1), loc=(0, 0, 0.1), m=M('rust'), bev=0.01))   # rusty water tank base
    # angle iron window stand
    for sx in (-1, 1):
        P.append(box((0.035, D + 0.2, 0.035), loc=(sx * (W / 2 - 0.05), 0.08, 0.0175), m=M('rust'), bev=0.002))
        P.append(rod((sx * (W / 2 - 0.05), D / 2 + 0.15, 0.03), (sx * (W / 2 - 0.05), D / 2 + 0.15, -0.35), 0.015, M('rust'), n=4))
        P.append(rod((sx * (W / 2 - 0.05), -D / 2 + 0.05, 0.03), (sx * (W / 2 - 0.05), D / 2 + 0.15, -0.3), 0.012, M('rust'), n=4))
    P.append(box((0.04, 0.03, 0.08), loc=(W / 2 - 0.08, -D / 2 - 0.01, 0.75), m=M('plastic_black'), bev=0.008))
    P.append(sweep([(W / 2 - 0.05, D / 2, 0.8), (W / 2 + 0.05, D / 2 + 0.1, 0.6), (W / 2 + 0.05, D / 2 + 0.2, -0.3)], 0.004, M('plastic_white'), n=4))
    o = join(P, 'air_cooler')
    shade(o, 40)
    # origin: bottom centre of the cooler body (stand legs reach below z=0 to rest on the sill/wall)
    return o


def school_bag():
    P = []
    b = box((0.3, 0.14, 0.38), loc=(0, 0, 0.19), m=M('cloth_bag'), bev=0.05, seg=3)
    for v in b.data.vertices:
        v.co.y *= 1 - 0.25 * max(0, v.co.z - 0.25) / 0.13
        v.co.x *= 1 - 0.1 * max(0, v.co.z - 0.3) / 0.08
    jitter(b, 0.006, 6); P.append(b)
    pk = box((0.24, 0.06, 0.17), loc=(0, -0.085, 0.12), m=M('cloth_bag'), bev=0.025, seg=2)
    jitter(pk, 0.004, 8); P.append(pk)
    P.append(box((0.22, 0.004, 0.006), loc=(0, -0.116, 0.2), m=M('plastic_black'), bev=0.0))
    P.append(box((0.26, 0.004, 0.006), loc=(0, -0.071, 0.33), m=M('plastic_black'), bev=0.0))
    P.append(box((0.03, 0.01, 0.04), loc=(0.09, -0.118, 0.19), m=M('steel'), bev=0.002))
    P.append(sweep([(-0.05, 0.0, 0.37), (-0.03, 0.0, 0.42), (0.03, 0.0, 0.42), (0.05, 0.0, 0.37)], 0.008, M('plastic_black'), n=5))
    for sx in (-1, 1):
        P.append(sweep([(sx * 0.07, 0.07, 0.35), (sx * 0.09, 0.1, 0.25), (sx * 0.1, 0.1, 0.12), (sx * 0.11, 0.075, 0.04)], 0.012, M('plastic_black'), n=4))
    o = join(P, 'school_bag')
    return finalize(o, 40)


def transistor_radio():
    P = []
    P.append(box((0.24, 0.075, 0.15), loc=(0, 0, 0.075), m=M('leather'), bev=0.015, seg=2))
    P.append(box((0.13, 0.006, 0.11), loc=(-0.045, -0.038, 0.075), m=M('steel_dull'), bev=0.004))
    for k in range(8):
        P.append(box((0.12, 0.004, 0.004), loc=(-0.045, -0.042, 0.03 + k * 0.012), m=M('plastic_black'), bev=0.0))
    P.append(box((0.07, 0.005, 0.035), loc=(0.07, -0.038, 0.1), m=M('plastic_cream'), bev=0.003))
    for z in (0.045, 0.02):
        P.append(cyl(0.013, 0.012, loc=(0.07, -0.042, z + 0.01), rot=(90, 0, 0), m=M('plastic_black'), n=12, bev=0.002))
    P.append(rod((0.1, 0.0, 0.15), (0.2, 0.05, 0.55), 0.0035, M('chrome'), n=5, r2=0.002))
    P.append(sweep([(-0.115, 0, 0.13), (-0.08, 0, 0.21), (0.08, 0, 0.21), (0.115, 0, 0.13)], 0.006, M('leather'), n=4))
    o = join(P, 'transistor_radio')
    return finalize(o, 40)

# ---------------------------------------------------------------- construction


def lattice(p0, p1, w0, w1, nb, m, up=Vector((0, 0, 1)), chord_r=0.06, lace_r=0.025):
    """Rectangular lattice boom from p0 to p1; width tapers w0->w1->w0 style handled by caller."""
    p0, p1 = Vector(p0), Vector(p1)
    d = (p1 - p0).normalized()
    x = d.cross(up).normalized()
    n = x.cross(d).normalized()
    P = []
    corners = lambda t, w: [p0.lerp(p1, t) + x * sx * w / 2 + n * sn * w / 2 for sx, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    wid = lambda t: w0 + (w1 - w0) * (1 - abs(2 * t - 1)) if True else w0
    for k in range(4):
        pts = [corners(i / nb, wid(i / nb))[k] for i in range(nb + 1)]
        P.append(sweep(pts, chord_r, m, n=6))
    for i in range(nb):
        a = corners(i / nb, wid(i / nb)); b = corners((i + 1) / nb, wid((i + 1) / nb))
        for k in range(4):
            k2 = (k + 1) % 4
            P.append(rod(a[k], a[k2], lace_r, m, n=4, caps=False))
            if (i + k) % 2:
                P.append(rod(a[k], b[k2], lace_r, m, n=4, caps=False))
            else:
                P.append(rod(a[k2], b[k], lace_r, m, n=4, caps=False))
    return P


def crawler_crane():
    P = []
    y = M('yellow_crane'); blk = M('black_paint'); g = M('grey_paint'); irn = M('iron')
    for sx in (-1, 1):
        tr = box((0.9, 5.6, 1.0), loc=(sx * 1.7, 0, 0.5), m=irn, bev=0.35, seg=3)
        P.append(tr)
        for k in range(24):
            P.append(box((0.92, 0.08, 0.05), loc=(sx * 1.7, -2.5 + k * 0.217, 1.0), m=irn, bev=0.0))
        P.append(box((0.5, 4.6, 0.5), loc=(sx * 1.7 - sx * 0.3, 0, 0.55), m=y, bev=0.04))
    P.append(box((2.6, 2.6, 0.5), loc=(0, 0, 1.15), m=y, bev=0.05))
    P.append(cyl(1.3, 0.3, loc=(0, 0, 1.55), m=g, n=24, bev=0.03))
    P.append(box((3.2, 6.0, 1.3), loc=(0, 0.6, 2.35), m=y, bev=0.08, seg=2))
    P.append(box((3.25, 1.3, 1.5), loc=(0, 3.5, 2.2), m=g, bev=0.06, seg=2))     # counterweight
    for k in range(3):
        P.append(box((3.27, 0.02, 1.4), loc=(0, 3.0 + k * 0.4, 2.2), m=blk, bev=0.0))
    cab = box((1.0, 1.7, 1.6), loc=(-1.15, -2.2, 3.0), m=y, bev=0.06, seg=2)
    P.append(cab)
    P.append(quad(0.9, 1.0, loc=(-1.15, -3.055, 3.25), rot=(90, 0, 0), m=M('glass'), uv01=True))
    P.append(quad(1.5, 0.9, loc=(-1.655, -2.2, 3.25), rot=(90, 0, 90), m=M('glass'), uv01=True))
    P.append(box((1.9, 3.0, 1.0), loc=(0.55, 1.0, 3.5), m=y, bev=0.06, seg=2))   # machinery house
    # gantry A-frame
    apex = Vector((0, 1.2, 6.2))
    for sx in (-1, 1):
        P.append(rod((sx * 1.2, 2.6, 3.0), apex + Vector((sx * 0.4, 0, 0)), 0.1, y, n=6))
        P.append(rod((sx * 1.2, -0.2, 3.0), apex + Vector((sx * 0.4, 0, 0)), 0.1, y, n=6))
    P.append(rod(apex + Vector((-0.5, 0, 0)), apex + Vector((0.5, 0, 0)), 0.15, y, n=8))
    # boom
    foot = Vector((0, -1.9, 2.9))
    ang = math.radians(62)
    d = Vector((0, -math.cos(ang), math.sin(ang)))
    tip = foot + d * 30.0
    P += lattice(foot, tip, 0.9, 1.5, 20, y, up=Vector((1, 0, 0)).cross(d).normalized() * -1 if False else Vector((0, 0, 1)), chord_r=0.07, lace_r=0.03)
    for sx in (-1, 1):
        P.append(cyl(0.45, 0.12, loc=tip + Vector((sx * 0.2, 0, 0)), rot=(0, 90, 0), m=g, n=16, bev=0.02))
        P.append(rod(apex + Vector((sx * 0.3, 0, 0)), tip + Vector((sx * 0.35, 0.3, 0.3)), 0.035, blk, n=4))
    P.append(box((0.8, 1.2, 0.6), loc=tip + Vector((0, 0.15, 0.1)), m=y, bev=0.05))
    o = join(P, 'crawler_crane')
    vs = [v.co for v in o.data.vertices]
    c0 = Vector(((min(v.x for v in vs) + max(v.x for v in vs)) / 2, (min(v.y for v in vs) + max(v.y for v in vs)) / 2, min(v.z for v in vs)))
    finalize(o, 40)
    tip = tip - c0
    # hook block (separate child) + rope (separate child, 1 m long downward from the tip, origin at top: scale Z = rope length)
    hp = []
    hp.append(box((0.5, 0.35, 0.7), loc=(0, 0, -0.35), m=y, bev=0.06, seg=2))
    for sx in (-1, 1):
        hp.append(cyl(0.22, 0.06, loc=(sx * 0.12, 0, -0.25), rot=(0, 90, 0), m=g, n=14))
    hp.append(cyl(0.06, 0.2, loc=(0, 0, -0.8), m=blk, n=8))
    hk = []
    for k in range(10):
        a = math.radians(-90 + k * 27)
        hk.append(Vector((0.18 * math.cos(a) + 0.0, 0, -1.08 + 0.18 * math.sin(a))))
    hk = [Vector((0, 0, -0.9))] + hk
    hp.append(sweep(hk, 0.045, blk, n=6, rfun=lambda t: 1 - 0.5 * t))
    h = join(hp, 'crawler_crane_hook')
    shade(h, 40)
    h.parent = o
    h.location = (tip.x, tip.y - 0.4, 12.0)
    rp = rod((0, 0, 0), (0, 0, -1.0), 0.02, blk, n=6)
    rp = join([rp, rod((0.12, 0, 0), (0.12, 0, -1.0), 0.02, blk, n=6)], 'crawler_crane_rope')
    rp.parent = o
    rp.location = (tip.x, tip.y - 0.4, tip.z - 0.45)
    rp.scale = (1, 1, (tip.z - 0.45) - 12.0)
    o['tip'] = list(tip)
    return o


def form_traveller():
    P = []
    st = M('orange_paint'); blk = M('black_paint')
    for sx in (-1, 1):
        x = sx * 2.4
        P.append(box((0.35, 4.0, 0.3), loc=(x, 1.8, 0.15), m=blk, bev=0.02))                      # rail/sleeper
        P.append(box((0.3, 8.0, 0.4), loc=(x, -0.8, 0.5), m=st, bev=0.02))                        # bottom chord
        P.append(box((0.3, 0.3, 4.0), loc=(x, 0.2, 2.5), m=st, bev=0.02))                          # front post
        P.append(rod((x, 3.0, 0.7), (x, 0.2, 4.5), 0.14, st, n=6))                                 # rear diagonal
        P.append(rod((x, 0.2, 4.5), (x, -4.7, 4.3), 0.14, st, n=6))                                # top chord (cantilever)
        P.append(rod((x, -4.7, 4.3), (x, -4.7, 0.7), 0.12, st, n=6))
        for k in range(3):
            yy = -0.9 - k * 1.3
            P.append(rod((x, yy, 0.7), (x, yy - 1.3, 4.3), 0.07, st, n=4))
            P.append(rod((x, yy, 0.7), (x, yy, 4.35), 0.06, st, n=4))
        P.append(box((0.5, 0.6, 0.6), loc=(x, 3.4, 0.6), m=M('concrete'), bev=0.03))             # anchor block
    for yy in (-4.7, 0.2):
        P.append(box((5.4, 0.35, 0.45), loc=(0, yy, 4.5), m=st, bev=0.02))
    # hangers + bottom formwork platform below the deck edge
    for sx in (-1, 1):
        for yy in (-4.6, -0.6):
            P.append(rod((sx * 2.6, yy, 4.3), (sx * 2.6, yy, -2.6), 0.035, M('rebar'), n=5))
    P.append(box((6.0, 4.6, 0.25), loc=(0, -2.6, -2.7), m=st, bev=0.02))
    P.append(box((5.6, 4.4, 0.05), loc=(0, -2.6, -2.55), m=M('ply_film'), bev=0.01))
    for sx in (-1, 1):
        P.append(box((0.05, 4.4, 1.0), loc=(sx * 2.85, -2.6, -2.0), m=M('ply_film'), bev=0.005))
        for yy in (-4.7, -3.6, -2.5, -1.4, -0.4):
            P.append(rod((sx * 3.0, yy, -2.55), (sx * 3.0, yy, -1.45), 0.025, M('galv'), n=4))
        P.append(rod((sx * 3.0, -4.8, -1.45), (sx * 3.0, -0.3, -1.45), 0.025, M('galv'), n=4))
    o = join(P, 'form_traveller')
    shade(o, 40)
    return o   # origin: deck edge, deck top level (z=0); platform hangs to z=-2.8 off the edge toward -Y


def scaffold_bay():
    P = []
    S, Hh = 2.0, 4.0
    cs = [(-S / 2, -S / 2), (S / 2, -S / 2), (S / 2, S / 2), (-S / 2, S / 2)]
    for (x, y) in cs:
        base = Vector((x, y, 0)); top = Vector((x + rnd.uniform(-0.05, 0.05), y + rnd.uniform(-0.05, 0.05), Hh + 0.2))
        P.append(sweep([base, base.lerp(top, 0.5) + Vector((rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.03), 0)), top], 0.045, M('bamboo'), n=7))
    for z in (1.0, 2.0, 3.0, 3.9):
        for k in range(4):
            a, b = Vector((*cs[k], z)), Vector((*cs[(k + 1) % 4], z + rnd.uniform(-0.04, 0.04)))
            dv = (b - a).normalized()
            off = Vector((-dv.y, dv.x, 0)) * 0.07
            P.append(rod(a - dv * 0.25 + off, b + dv * 0.25 + off, 0.035, M('bamboo'), n=6))
            for p in (a + off * 0.5, b + off * 0.5):
                P.append(cyl(0.06, 0.06, loc=p, m=M('twine'), n=6))
    for k in (0, 2):
        a, b = cs[k], cs[(k + 1) % 4]
        P.append(rod((a[0], a[1], 0.2), (b[0], b[1], 3.8), 0.03, M('bamboo'), n=6))
    for i in range(3):
        x = -0.6 + i * 0.6
        pl = box((0.25, S + 0.3, 0.035), loc=(x, 0, 2.05 + 0.04), m=M('wood_raw'), bev=0.005)
        jitter(pl, 0.006, 2); P.append(pl)
    o = join(P, 'scaffold_bay')
    return finalize(o, 40)


def rebar_bundle():
    P = []
    L = 6.0
    k = 0
    for row in range(4):
        n = 6 - (row % 2)
        for i in range(n):
            y = (i - (n - 1) / 2) * 0.034
            z = 0.12 + 0.018 + row * 0.03
            sag = rnd.uniform(0.0, 0.03)
            pts = [Vector((-L / 2, y + rnd.uniform(-0.01, 0.01), z)), Vector((-1.5, y, z - sag)), Vector((1.5, y, z - sag)),
                   Vector((L / 2, y + rnd.uniform(-0.02, 0.02), z + rnd.uniform(-0.01, 0.03)))]
            if k % 7 == 0:
                pts.append(pts[-1] + Vector((0.12, 0, 0.1)))
            P.append(sweep(pts, 0.008, M('rebar'), n=5))
            k += 1
    for x in (-2.0, 0.0, 2.0):
        P.append(lathe([(0.14, -0.012), (0.15, 0.0), (0.14, 0.012), (0.13, 0.0)], M('iron'), n=10, closed=True, loc=(x, 0, 0.18), rot=(0, 90, 0)))
    for x in (-1.8, 1.8):
        P.append(box((0.12, 0.6, 0.12), loc=(x, 0, 0.06), m=M('wood_raw'), bev=0.01))
    o = join(P, 'rebar_bundle')
    return finalize(o, 40)


def shuttering_plywood_stack():
    P = []
    for x in (-0.9, 0.0, 0.9):
        P.append(box((0.08, 1.3, 0.08), loc=(x, 0, 0.04), m=M('wood_raw'), bev=0.008))
    for k in range(10):
        z = 0.08 + 0.009 + k * 0.0185
        s = box((2.44, 1.22, 0.018), loc=(rnd.uniform(-0.04, 0.04), rnd.uniform(-0.03, 0.03), z), rot=(0, 0, rnd.uniform(-1.5, 1.5)),
                m=M('ply_film'), bev=0.003)
        s.data.materials.append(M('ply'))
        for p in s.data.polygons:
            if abs(p.normal.z) < 0.5:
                p.material_index = 1
        P.append(s)
    # concrete splatter patches on the top sheet
    for i in range(7):
        P.append(ico(rnd.uniform(0.06, 0.18), loc=(rnd.uniform(-1.1, 1.1), rnd.uniform(-0.5, 0.5), 0.08 + 10 * 0.0185 + 0.002), m=M('concrete'),
                     sub=1, scl=(1, 0.7, 0.03), jit=0.4))
    o = join(P, 'shuttering_plywood_stack')
    return finalize(o, 40)


BUILDERS = {
    'flag_pennant': flag_pennant,
    'street_lamp_led': street_lamp_led,
    'electric_meter_box': electric_meter_box,
    'solar_panel_small': solar_panel_small,
    'air_cooler': air_cooler,
    'school_bag': school_bag,
    'transistor_radio': transistor_radio,
    'crawler_crane': crawler_crane,
    'form_traveller': form_traveller,
    'scaffold_bay': scaffold_bay,
    'rebar_bundle': rebar_bundle,
    'shuttering_plywood_stack': shuttering_plywood_stack,
}

# Household props: chairs, charpai, LPG, chulha, firewood, dung cakes, tulsi, pots, bucket, drum, planter
import bpy, math, random
from mathutils import Vector, Matrix
from lib import *
from kmats import M

rnd = random.Random(11)


def _ph_recolor(o, name, tint, rough=None, img512=True):
    """Duplicate PH material with a tint multiply and downsized textures."""
    src = o.data.materials[0]
    m = src.copy(); m.name = name
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    link = bsdf.inputs['Base Color'].links
    if link and tint is not None:
        tex_out = link[0].from_socket
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
        mx.inputs['Factor'].default_value = 1.0
        nt.links.new(tex_out, mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1)
        nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])
    # drop the scanned roughness/metal map (keeps size down); keep a plain roughness value
    for l in list(bsdf.inputs['Roughness'].links) + list(bsdf.inputs['Metallic'].links):
        nt.links.remove(l)
    bsdf.inputs['Roughness'].default_value = 0.55 if rough is None else rough
    bsdf.inputs['Metallic'].default_value = 0.0
    m['tile'] = 1.0
    o.data.materials[0] = m
    return m


def monobloc(color='white'):
    o = ph_model('plastic_monobloc_chair_01')[0]
    # PH chair front is +Y?  rotate so seat front faces -Y (checked in preview)
    o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    if color == 'white':
        _ph_recolor(o, 'monobloc_white', (0.96, 0.95, 0.92))
    else:
        _ph_recolor(o, 'monobloc_red', (0.78, 0.10, 0.07))
    decimate(o, 1900)
    o.name = 'monobloc_chair_' + color
    return finalize(o, angle=50)


def turned_leg(h, r=0.035, loc=(0, 0, 0), m=None):
    pr = [(0, 0), (r * 0.8, 0), (r * 0.9, 0.03), (r * 1.15, 0.06), (r * 0.75, 0.12), (r * 0.8, h * 0.45),
          (r * 1.2, h * 0.55), (r * 1.25, h * 0.62), (r * 1.0, h * 0.68), (r * 1.05, h - 0.02), (r * 0.7, h), (0, h)]
    return lathe(pr, m or M('wood_dark'), n=10, loc=loc)


def charpai():
    W, Lg, H = 0.92, 1.9, 0.44
    parts = []
    rail_h = 0.075; rail_w = 0.06
    zr = H - 0.06
    for sx in (-1, 1):
        r = box((rail_w, Lg - 0.04, rail_h), loc=(sx * (W / 2 - rail_w / 2), 0, zr), m=M('wood_dark'), bev=0.012)
        jitter(r, 0.006, 1.5); bend_sag(r, 1, 0.012)
        parts.append(r)
    for sy in (-1, 1):
        r = box((W - 0.1, rail_w * 0.9, rail_h * 0.9), loc=(0, sy * (Lg / 2 - rail_w / 2 - 0.02), zr), m=M('wood_dark'), bev=0.01)
        jitter(r, 0.005, 2)
        parts.append(r)
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(turned_leg(H + 0.05, 0.036, loc=(sx * (W / 2 - 0.035), sy * (Lg / 2 - 0.035), 0)))
    # woven rope bed: subdivided plane sagging in the middle
    web = quad(W - 0.1, Lg - 0.14, loc=(0, 0, zr + 0.01), rot=(0, 0, 0), m=M('rope'), uv01=False, segs=(6, 12))
    for v in web.data.vertices:
        tx = v.co.x / ((W - 0.1) / 2); ty = v.co.y / ((Lg - 0.14) / 2)
        v.co.z -= 0.055 * (1 - tx * tx) * (1 - ty * ty)
    me = web.data
    uvl = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uvl[li].uv = (co.x / 0.45, co.y / 0.45)
    parts.append(web)
    # underside of the web (so it reads from below/side)
    web2 = dup(web)
    for v in web2.data.vertices:
        v.co.z -= 0.012
    web2.data.flip_normals()
    parts.append(web2)
    # rope wraps around the rails
    for sx in (-1, 1):
        for i in range(24):
            y = -Lg / 2 + 0.12 + i * (Lg - 0.24) / 23
            parts.append(rod((sx * (W / 2 - rail_w - 0.005), y, zr + 0.03), (sx * (W / 2 + 0.005), y + 0.01, zr + 0.025), 0.008, M('twine'), n=4))
    # foot-end tension cords (adwain)
    for i in range(9):
        x = -W / 2 + 0.12 + i * (W - 0.24) / 8
        parts.append(rod((x, Lg / 2 - 0.12, zr + 0.0), (x, Lg / 2 - 0.02, zr + 0.0), 0.007, M('twine'), n=4))
    o = join(parts, 'charpai')
    return finalize(o)


def lpg_cylinder():
    parts = []
    R0 = 0.158
    body = [(0, 0.055), (0.11, 0.058), (0.145, 0.075), (R0, 0.11), (R0, 0.50), (0.15, 0.54), (0.125, 0.575),
            (0.075, 0.595), (0.03, 0.6), (0, 0.6)]
    b = lathe(body, M('red_paint'), n=28)
    jitter(b, 0.0015, 6)
    parts.append(b)
    # weld seam ring
    parts.append(lathe([(R0 + 0.002, 0.30), (R0 + 0.004, 0.305), (R0 + 0.002, 0.31)], M('red_paint'), n=28))
    # foot ring (with rust at the bottom edge)
    parts.append(lathe([(0.14, 0.0), (0.145, 0.0), (0.145, 0.07), (0.138, 0.07), (0.138, 0.005)], M('rust'), n=24, closed=True))
    parts.append(lathe([(0.1455, 0.012), (0.1462, 0.012), (0.1462, 0.07), (0.1455, 0.07)], M('red_paint'), n=24, closed=True))
    # collar / guard ring with three cut-out windows approximated by three posts + top band
    parts.append(lathe([(0.105, 0.56), (0.11, 0.56), (0.11, 0.70), (0.104, 0.70)], M('red_paint'), n=24, closed=True))
    parts.append(lathe([(0.111, 0.66), (0.116, 0.665), (0.116, 0.705), (0.111, 0.705)], M('red_paint'), n=24, closed=True))
    # valve + regulator
    parts.append(cyl(0.022, 0.05, loc=(0, 0, 0.62), m=M('brass'), n=12))
    parts.append(cyl(0.03, 0.012, loc=(0, 0, 0.648), m=M('plastic_black'), n=12, bev=0.003))
    reg = lathe([(0, 0.655), (0.038, 0.655), (0.042, 0.67), (0.04, 0.715), (0.028, 0.73), (0, 0.735)], M('plastic_black'), n=16)
    parts.append(reg)
    parts.append(box((0.03, 0.02, 0.022), loc=(0, -0.04, 0.705), m=M('plastic_orange'), bev=0.004))  # knob
    parts.append(cyl(0.008, 0.06, loc=(0.045, 0, 0.69), rot=(0, 90, 0), m=M('brass'), n=8))
    # orange hose from regulator outlet, loops down to the floor toward +X
    pts = [(0.075, 0, 0.69), (0.12, 0, 0.67), (0.2, -0.02, 0.55), (0.26, -0.05, 0.35), (0.28, -0.08, 0.15),
           (0.32, -0.12, 0.02), (0.45, -0.18, 0.012), (0.62, -0.2, 0.012), (0.8, -0.18, 0.012)]
    parts.append(sweep(pts, 0.0085, M('plastic_orange'), n=6))
    o = join(parts, 'lpg_cylinder')
    return finalize(o)


def lpg_stove():
    parts = []
    W, D, H = 0.70, 0.38, 0.095
    parts.append(box((W, D, H - 0.03), loc=(0, 0, 0.03 + (H - 0.03) / 2), m=M('steel'), bev=0.008, seg=2))
    parts.append(box((W - 0.03, D - 0.03, 0.004), loc=(0, 0, H + 0.001), m=M('plastic_black'), bev=0.002))  # toughened top
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(cyl(0.012, 0.03, loc=(sx * (W / 2 - 0.04), sy * (D / 2 - 0.04), 0.015), m=M('plastic_black'), n=8))
    for bx in (-0.17, 0.17):
        parts.append(cyl(0.05, 0.012, loc=(bx, 0.02, H + 0.008), m=M('brass'), n=16, bev=0.002))
        parts.append(cyl(0.033, 0.01, loc=(bx, 0.02, H + 0.019), m=M('plastic_black'), n=16))
        # pan support: 4 arms + ring
        parts.append(lathe([(0.085, H + 0.01), (0.092, H + 0.01), (0.092, H + 0.018), (0.085, H + 0.018)], M('plastic_black'), n=16, loc=(bx, 0.02, 0), closed=True))
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            p1 = Vector((bx + math.cos(a) * 0.055, 0.02 + math.sin(a) * 0.055, H + 0.02))
            p2 = Vector((bx + math.cos(a) * 0.09, 0.02 + math.sin(a) * 0.09, H + 0.03))
            parts.append(box((0.04, 0.008, 0.012), loc=(p1 + p2) / 2, rot=(0, 0, math.degrees(a)), m=M('plastic_black'), bev=0.002))
        parts.append(cyl(0.017, 0.022, loc=(bx, -D / 2 - 0.01, 0.06), rot=(90, 0, 0), m=M('plastic_black'), n=12, bev=0.003))
    parts.append(cyl(0.006, 0.04, loc=(W / 2 + 0.015, 0.1, 0.06), rot=(0, 90, 0), m=M('brass'), n=8))
    o = join(parts, 'lpg_stove')
    return finalize(o)


def stick(p1, p2, r, m=None, bend=0.02):
    p1, p2 = Vector(p1), Vector(p2)
    mid = (p1 + p2) / 2 + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.5, 1))) * bend
    pts = [p1, p1.lerp(mid, 0.5), mid, mid.lerp(p2, 0.5), p2]
    return sweep(pts, r, m or (M('bark') if rnd.random() < 0.4 else M('wood_raw')), n=6, rfun=lambda t: 1 - 0.25 * t)


def chulha():
    parts = []
    # U-shaped plan, opening toward -Y
    outer = []
    for i in range(13):
        a = math.pi + i * math.pi / 12  # back arc: from left (-x) round the back (+y) to right
        outer.append((0.24 * math.cos(a), 0.06 + 0.22 * -math.sin(a)))
    pts = [(-0.24, -0.22)] + outer[::-1][::-1] + [(0.24, -0.22), (0.12, -0.22)]
    inner = []
    for i in range(13):
        a = i * math.pi / 12
        inner.append((0.12 * math.cos(a), 0.06 + 0.11 * math.sin(a)))
    pts += inner + [(-0.12, -0.22)]
    # ensure order: left-front -> around back -> right-front -> inner right -> inner around -> inner left
    outer_pts = [(-0.24, -0.22)] + [(0.24 * math.cos(math.pi - i * math.pi / 12), 0.06 + 0.22 * math.sin(math.pi - i * math.pi / 12)) for i in range(13)] + [(0.24, -0.22)]
    inner_pts = [(0.12, -0.22)] + [(0.12 * math.cos(i * math.pi / 12), 0.06 + 0.11 * math.sin(i * math.pi / 12)) for i in range(13)] + [(-0.12, -0.22)]
    poly = outer_pts + inner_pts
    body = poly_extrude(poly, 0.2, m=M('mud'))
    subdiv_long(body, 0.05, 3)
    # round over the top and add irregularity
    for v in body.data.vertices:
        v.co += noise.noise_vector(v.co * 9) * 0.012
        if v.co.z > 0.15:
            v.co.z += noise.noise(v.co * 6) * 0.01
    # soot on inner faces / top
    body.data.materials.append(M('mud_soot'))
    for p in body.data.polygons:
        c = p.center
        rr = math.hypot(c.x, (c.y - 0.06))
        if (rr < 0.135 and c.z > 0.02) or (c.z > 0.17 and rr < 0.16) or (c.y < -0.18 and abs(c.x) < 0.17 and c.z > 0.15):
            p.material_index = 1
    parts.append(body)
    # three pot-rest lugs on top
    for a in (math.radians(160), math.radians(20), math.radians(270 + 0)):
        pass
    for (x, y) in ((-0.17, 0.0), (0.17, 0.0), (0.0, 0.22)):
        l = ico(0.05, loc=(x, y, 0.2), m=M('mud_soot'), sub=1, scl=(1, 1, 0.7), jit=0.15)
        parts.append(l)
    # ash bed inside and spilling at the mouth
    parts.append(ico(0.12, loc=(0, 0.02, 0.0), m=M('ash'), sub=2, scl=(1, 1.3, 0.25), jit=0.2))
    parts.append(ico(0.09, loc=(0.02, -0.25, 0.0), m=M('ash'), sub=1, scl=(1.4, 1, 0.18), jit=0.3))
    for i in range(6):
        parts.append(ico(0.018, loc=(rnd.uniform(-0.08, 0.08), rnd.uniform(-0.1, 0.1), 0.025), m=M('ember'), sub=0, jit=0.3))
    # firewood sticks fed in through the mouth
    for i, (x0, ang) in enumerate([(-0.05, -8), (0.03, 5), (0.08, 14), (-0.1, -16)]):
        p1 = Vector((x0, 0.05, 0.03 + 0.01 * i))
        p2 = Vector((x0 + math.sin(math.radians(ang)) * 0.6, -0.55, 0.02 + 0.03 * (i % 2)))
        parts.append(stick(p1, p2, 0.018 + 0.004 * (i % 2), bend=0.02))
        # charred tips
        parts.append(ico(0.022, loc=p1, m=M('soot'), sub=0, scl=(1, 1, 0.8)))
    o = join(parts, 'chulha')
    return finalize(o, angle=60)


def firewood_stack():
    parts = []
    L = 1.0
    rows = [(9, 0.0), (8, 0.075), (7, 0.15), (6, 0.22), (4, 0.29), (3, 0.36)]
    for n, z in rows:
        w = n * 0.075
        for i in range(n):
            x = -w / 2 + (i + 0.5) * 0.075 + rnd.uniform(-0.01, 0.01)
            r = rnd.uniform(0.028, 0.04)
            dy = rnd.uniform(-0.08, 0.08)
            p1 = (x, -L / 2 + dy, z + r)
            p2 = (x + rnd.uniform(-0.04, 0.04), L / 2 + dy + rnd.uniform(-0.1, 0.05), z + r + rnd.uniform(-0.01, 0.01))
            parts.append(stick(p1, p2, r, bend=0.03))
    # a few loose split sticks on top
    for i in range(3):
        parts.append(stick((rnd.uniform(-0.2, 0.2), -0.6, 0.43), (rnd.uniform(-0.2, 0.2), 0.55, 0.42), 0.022, bend=0.04))
    o = join(parts, 'firewood_stack')
    return finalize(o, angle=60)


def dung_disc(r, center, axis='-Y', m=None, segs=10, thick=0.03):
    """Flattened cake: dome on a flat back. axis -Y: back plane at the given y, cake bulges to -Y."""
    pr = [(0, thick), (r * 0.45, thick * 0.95), (r * 0.8, thick * 0.7), (r, 0.003)] if segs > 8 else [(0, thick), (r * 0.6, thick * 0.8), (r, 0.003)]
    o = lathe(pr, m or M('dung'), n=segs, jit=0.08, seam_off=rnd.random())
    jitter(o, 0.004, 25)
    # finger-swipe furrows: small radial displacement
    for v in o.data.vertices:
        a = math.atan2(v.co.y, v.co.x)
        v.co.z *= 1 + 0.18 * math.sin(a * 3 + v.co.length * 40)
    if axis == '-Y':
        o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))   # z -> -y
    o.data.transform(Matrix.Translation(Vector(center)))
    return o


def dung_cakes_wall():
    parts = []
    W, H = 2.0, 1.2
    rows = 5
    for j in range(rows):
        z = 0.14 + j * (H - 0.28) / (rows - 1)
        n = 9
        off = (j % 2) * 0.1
        for i in range(n):
            x = -W / 2 + 0.12 + off + i * (W - 0.34) / (n - 1)
            if rnd.random() < 0.06:
                continue
            r = rnd.uniform(0.085, 0.11)
            parts.append(dung_disc(r, (x + rnd.uniform(-0.02, 0.02), 0, z + rnd.uniform(-0.03, 0.03)),
                                   thick=rnd.uniform(0.025, 0.04)))
    # flat back plaster of dung smeared on the wall (very thin)
    back = quad(W + 0.05, H + 0.02, loc=(0, -0.002, H / 2), rot=(90, 0, 0), m=M('dung'), uv01=False, segs=(8, 5))
    jitter(back, 0.0, 1)
    bpy.data.objects.remove(back)
    o = join(parts, 'dung_cakes_wall')
    # keep back exactly at y = 0, origin bottom centre
    o.data.transform(Matrix.Translation((0, -max(v.co.y for v in o.data.vertices), 0)))
    shade(o, 60)
    zmin = min(v.co.z for v in o.data.vertices)
    o.data.transform(Matrix.Translation((0, 0, -zmin)))
    return o


def dung_cake_stack():
    parts = []
    Hh, R0 = 1.5, 0.72
    core = lathe([(0, 0), (R0 - 0.04, 0), (R0 * 0.9, 0.35), (R0 * 0.72, 0.75), (R0 * 0.45, 1.1), (0.18, 1.38), (0, Hh)],
                 M('dung'), n=16, jit=0.06)
    parts.append(core)
    z = 0.06
    ring = 0
    while z < Hh - 0.3:
        t = z / Hh
        rr = R0 * (1 - t) ** 0.85 + 0.02
        circ = 2 * math.pi * rr
        n = max(5, int(circ / 0.19))
        for i in range(n):
            a = 2 * math.pi * (i + 0.5 * (ring % 2)) / n + rnd.uniform(-0.05, 0.05)
            r = rnd.uniform(0.1, 0.12)
            d = dung_disc(r, (0, 0, 0), axis='Z', segs=6, thick=0.02)
            # orient outward and tilted like shingles following the cone slope
            slope = math.atan2(R0, Hh) + rnd.uniform(-0.1, 0.1)
            Mx = Matrix.Translation((math.cos(a) * rr, math.sin(a) * rr, z)) @ Matrix.Rotation(a, 4, 'Z') @ \
                Matrix.Rotation(math.pi / 2 - slope, 4, 'Y')
            d.data.transform(Mx)
            parts.append(d)
        z += 0.11
        ring += 1
    o = join(parts, 'dung_cake_stack')
    return finalize(o, angle=60)


def tulsi_bush(h=0.45, loc=(0, 0, 0)):
    parts = []
    base = Vector(loc)
    for k in range(11):
        a = k * 2.4 + rnd.uniform(-0.3, 0.3)
        lean = rnd.uniform(0.3, 0.75)
        top = base + Vector((math.cos(a) * lean * h * 0.6, math.sin(a) * lean * h * 0.6, h * rnd.uniform(0.7, 1.0)))
        mid = base.lerp(top, 0.5) + Vector((0, 0, 0.03))
        parts.append(sweep([base, mid, top], 0.006, M('stem'), n=4, rfun=lambda t: 1 - 0.6 * t))
        # leaf clusters along stem, and purple flower spikes at tips
        for s in (0.35, 0.55, 0.72, 0.88, 1.0):
            p = base.lerp(top, s)
            for q in range(2):
                parts.append(ico(0.05 * (1.2 - s * 0.45), loc=p + Vector((rnd.uniform(-0.035, 0.035), rnd.uniform(-0.035, 0.035), rnd.uniform(-0.01, 0.02))),
                                 m=M('leaf_tulsi') if rnd.random() < 0.7 else M('leaf'), sub=1, scl=(1, 1, 0.6), jit=0.5))
        parts.append(rod(top, top + Vector((0, 0, 0.07)), 0.006, M('leaf_dark'), n=4, r2=0.002))
    return parts


def tulsi_chaura():
    parts = []
    # stepped base, square shaft, flared top basin
    parts.append(box((0.62, 0.62, 0.12), loc=(0, 0, 0.06), m=M('limewash'), bev=0.015))
    parts.append(box((0.46, 0.46, 0.55), loc=(0, 0, 0.12 + 0.275), m=M('limewash'), bev=0.012))
    parts.append(box((0.56, 0.56, 0.12), loc=(0, 0, 0.73), m=M('limewash'), bev=0.015, taper=(1.05, 1.05)))
    # red-ochre painted bands and a niche (alcove) on the front for a diya
    parts.append(box((0.47, 0.47, 0.05), loc=(0, 0, 0.62), m=M('geru'), bev=0.008))
    parts.append(box((0.63, 0.63, 0.03), loc=(0, 0, 0.135), m=M('geru'), bev=0.006))
    parts.append(box((0.12, 0.03, 0.15), loc=(0, -0.222, 0.38), m=M('soot'), bev=0.004))
    parts.append(lathe([(0, 0.307), (0.025, 0.307), (0.03, 0.32), (0.02, 0.325), (0, 0.322)], M('clay'), n=10, loc=(0, -0.2, 0.0)))
    # soil inside the top
    parts.append(box((0.48, 0.48, 0.02), loc=(0, 0, 0.785), m=M('soil'), bev=0.0))
    for p in tulsi_bush(0.42, (0, 0, 0.79)):
        parts.append(p)
    o = join(parts, 'tulsi_chaura')
    jitter(o, 0.002, 8)
    return finalize(o, angle=40)


def matka(scale=1.0, loc=(0, 0, 0), wet=True):
    s = scale
    pr = [(0, 0.0), (0.05 * s, 0.002), (0.12 * s, 0.03 * s), (0.17 * s, 0.10 * s), (0.18 * s, 0.17 * s), (0.165 * s, 0.24 * s),
          (0.12 * s, 0.295 * s), (0.075 * s, 0.32 * s), (0.068 * s, 0.335 * s), (0.08 * s, 0.35 * s), (0.083 * s, 0.358 * s),
          (0.07 * s, 0.36 * s), (0.062 * s, 0.34 * s), (0.05 * s, 0.30 * s)]
    o = lathe(pr, M('clay'), n=20, loc=loc, jit=0.015)
    if wet:
        o.data.materials.append(M('clay_wet'))
        for p in o.data.polygons:
            if p.center.z - loc[2] < 0.10 * s + noise.noise(p.center * 20) * 0.03:
                p.material_index = 1
    return o


def matka_pair():
    parts = []
    # iron ring stand (tripod) with pot on it
    for k in range(3):
        a = k * 2 * math.pi / 3
        parts.append(rod((math.cos(a) * 0.19, math.sin(a) * 0.19, 0), (math.cos(a) * 0.13, math.sin(a) * 0.13, 0.3), 0.008, M('iron'), n=5))
    parts.append(lathe([(0.13, 0.29), (0.14, 0.29), (0.14, 0.305), (0.13, 0.305)], M('iron'), n=16, closed=True))
    parts.append(lathe([(0.17, 0.08), (0.178, 0.08), (0.178, 0.09), (0.17, 0.09)], M('iron'), n=16, closed=True))
    parts.append(matka(1.0, (0, 0, 0.26)))
    # steel plate as a lid + steel glass on top
    parts.append(lathe([(0, 0.62), (0.09, 0.622), (0.1, 0.632), (0.095, 0.634), (0, 0.625)], M('steel'), n=16))
    parts.append(lathe([(0, 0.632), (0.03, 0.632), (0.035, 0.72), (0.032, 0.72), (0.027, 0.636), (0, 0.636)], M('steel'), n=12, loc=(0.03, 0.01, 0)))
    # second pot on the ground, slightly smaller, on a ring of straw (indhi)
    parts.append(lathe([(0.07, 0.0), (0.11, 0.0), (0.11, 0.03), (0.07, 0.03)], M('twine'), n=14, closed=True, loc=(0.42, 0.05, 0)))
    p2 = matka(0.85, (0.42, 0.05, 0.015))
    p2.data.transform(Matrix.Translation((-0.42, -0.05, 0)) )
    p2.data.transform(Matrix.Rotation(0.06, 4, 'X'))
    p2.data.transform(Matrix.Translation((0.42, 0.05, 0)))
    parts.append(p2)
    # water stain on ground under the stand
    o = join(parts, 'matka_pair')
    return finalize(o)


def steel_bucket():
    parts = []
    pr = [(0, 0.01), (0.115, 0.01), (0.122, 0.0), (0.125, 0.012), (0.15, 0.27), (0.158, 0.275), (0.16, 0.285),
          (0.152, 0.287), (0.147, 0.28), (0.122, 0.025), (0, 0.025)]
    b = lathe(pr, M('steel_dull'), n=24)
    jitter(b, 0.004, 5)
    parts.append(b)
    # water inside
    parts.append(cyl(0.142, 0.002, loc=(0, 0, 0.22), m=M('water'), n=20))
    for sx in (-1, 1):
        parts.append(box((0.012, 0.025, 0.035), loc=(sx * 0.153, 0, 0.25), m=M('steel_dull'), bev=0.003))
    pts = [(-0.158, 0, 0.255)]
    for i in range(1, 12):
        a = math.pi * i / 12
        pts.append((-0.158 * math.cos(a), 0.06 * math.sin(a), 0.255 + 0.11 * math.sin(a)))
    pts.append((0.158, 0, 0.255))
    parts.append(sweep(pts, 0.0035, M('steel_dull'), n=5))
    o = join(parts, 'steel_bucket')
    return finalize(o)


def plastic_drum_blue():
    o = ph_model('Barrel_02')[0]
    _ph_recolor(o, 'drum_blue', None)
    decimate(o, 1800)
    o.name = 'plastic_drum_blue'
    return finalize(o, 50)


def clay_planter():
    o = ph_model('planter_pot_clay')[0]
    _ph_recolor(o, 'planter_clay', None)
    decimate(o, 1400)
    parts = [o]
    # soil + small marigold-ish plant
    parts.append(cyl(0.115, 0.01, loc=(0, 0, 0.2), m=M('soil'), n=14))
    for k in range(5):
        a = k * 1.3
        p1 = Vector((0, 0, 0.2)); p2 = Vector((math.cos(a) * 0.07, math.sin(a) * 0.07, 0.38 + 0.04 * (k % 2)))
        parts.append(sweep([p1, p1.lerp(p2, 0.5) + Vector((0, 0, 0.02)), p2], 0.004, M('stem'), n=4))
        for s in (0.5, 0.8):
            parts.append(ico(0.04, loc=p1.lerp(p2, s), m=M('leaf'), sub=1, scl=(1, 1, 0.5), jit=0.4))
        parts.append(ico(0.025, loc=p2, m=M('orange_paint'), sub=1, scl=(1, 1, 0.7), jit=0.3))
    o = join(parts, 'clay_planter')
    return finalize(o, 50)


BUILDERS = {
    'monobloc_chair_white': lambda: monobloc('white'),
    'monobloc_chair_red': lambda: monobloc('red'),
    'charpai': charpai,
    'lpg_cylinder': lpg_cylinder,
    'lpg_stove': lpg_stove,
    'chulha': chulha,
    'firewood_stack': firewood_stack,
    'dung_cakes_wall': dung_cakes_wall,
    'dung_cake_stack': dung_cake_stack,
    'tulsi_chaura': tulsi_chaura,
    'matka_pair': matka_pair,
    'steel_bucket': steel_bucket,
    'plastic_drum_blue': plastic_drum_blue,
    'clay_planter': clay_planter,
}

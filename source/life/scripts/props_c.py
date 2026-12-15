# Stalls & shops: handcart, chai stall (+kettle, kulhads), kirana dressing, puncture shop, open-air barber
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from lib import *
from kmats import M
from props_a import stick, _ph_recolor, matka
from props_b import spoked_wheel, tyre

rnd = random.Random(31)


# ---------------------------------------------------------------- vegetables

def potato(p, s=1.0):
    return sphere(0.035 * s, loc=p, m=M('potato'), seg=6, rings=4, scl=(1.25, 0.95, 0.8),
                  rot=(rnd.uniform(0, 40), 0, rnd.uniform(0, 180)), jit=0.18)


def onion(p, s=1.0):
    r = 0.032 * s
    return lathe([(0, 0), (r * 0.6, r * 0.15), (r, r * 0.8), (r * 0.7, r * 1.5), (r * 0.15, r * 1.9), (0, r * 2.1)], M('onion'), n=7,
                 loc=p, rot=(rnd.uniform(-60, 60), rnd.uniform(-60, 60), 0))


def tomato(p, s=1.0):
    return sphere(0.03 * s, loc=p, m=M('tomato'), seg=7, rings=4, scl=(1, 1, 0.82), jit=0.05)


def brinjal(p, s=1.0):
    return sphere(0.035 * s, loc=p, m=M('brinjal'), seg=6, rings=4, scl=(1, 1, 2.2), rot=(rnd.uniform(60, 110), 0, rnd.uniform(0, 180)))


def greens_bunch(p, s=1.0):
    parts = []
    for k in range(5):
        a = k * 1.25
        parts.append(ico(0.07 * s, loc=Vector(p) + Vector((math.cos(a) * 0.03, math.sin(a) * 0.03, 0.02)), m=M('greens'), sub=1,
                         scl=(1.4, 0.7, 0.35), rot=(0, rnd.uniform(-20, 20), math.degrees(a)), jit=0.4))
    return parts


def heap(base_z, r, h, item, m, n_items, center=(0, 0, 0), s=1.0):
    """Dome of produce: a coloured base dome + a layer of individual items on its surface."""
    c = Vector(center)
    parts = [lathe([(0, base_z + h), (r * 0.5, base_z + h * 0.85), (r * 0.85, base_z + h * 0.45), (r, base_z)], m, n=10,
                   loc=c, jit=0.08)]
    for i in range(n_items):
        a = rnd.uniform(0, 2 * math.pi); t = math.sqrt(rnd.uniform(0.0, 1.0)) * 0.95
        z = base_z + h * (1 - t * t) * 0.92
        pos = c + Vector((math.cos(a) * r * t, math.sin(a) * r * t, z))
        it = item(pos, s * rnd.uniform(0.85, 1.15))
        if isinstance(it, list):
            parts += it
        else:
            parts.append(it)
    return parts


def basket(r=0.22, h=0.12, loc=(0, 0, 0), m=None):
    return lathe([(0, 0.0), (r * 0.62, 0.0), (r * 0.9, h * 0.6), (r, h), (r * 1.04, h + 0.012), (r * 0.97, h + 0.015),
                  (r * 0.93, h * 0.95), (r * 0.6, 0.012), (0, 0.012)], m or M('basket'), n=16, loc=loc, jit=0.02)


def crate(size=(0.5, 0.32, 0.25), loc=(0, 0, 0)):
    sx, sy, sz = size
    x0, y0, z0 = loc
    P = []
    for k in range(3):
        z = z0 + 0.04 + k * (sz - 0.06) / 2
        for sgn in (-1, 1):
            P.append(box((sx, 0.012, 0.055), loc=(x0, y0 + sgn * sy / 2, z), m=M('wood_raw'), bev=0.003))
            P.append(box((0.012, sy, 0.055), loc=(x0 + sgn * sx / 2, y0, z), m=M('wood_raw'), bev=0.003))
    for sgx in (-1, 1):
        for sgy in (-1, 1):
            P.append(box((0.03, 0.03, sz), loc=(x0 + sgx * (sx / 2 - 0.015), y0 + sgy * (sy / 2 - 0.015), z0 + sz / 2), m=M('wood_raw'), bev=0.003))
    P.append(box((sx, sy, 0.01), loc=(x0, y0, z0 + 0.01), m=M('wood_raw'), bev=0.0))
    return P


def beam_scale(loc, pan_r=0.09, beam=0.36, hang=0.28, with_stand=False):
    """Hanging beam balance (taraju): beam + two pans on cords."""
    c = Vector(loc)
    P = [box((beam, 0.012, 0.012), loc=c, m=M('iron'), bev=0.003)]
    P.append(rod(c, c + Vector((0, 0, 0.12)), 0.003, M('twine'), n=4))
    for sx in (-1, 1):
        e = c + Vector((sx * beam / 2, 0, 0))
        pc = e + Vector((0, 0, -hang))
        for k in range(3):
            a = k * 2 * math.pi / 3
            P.append(rod(e, pc + Vector((math.cos(a) * pan_r * 0.9, math.sin(a) * pan_r * 0.9, 0.02)), 0.0015, M('twine'), n=3, caps=False))
        P.append(lathe([(0, 0), (pan_r * 0.7, 0.004), (pan_r, 0.025), (pan_r * 0.97, 0.027), (pan_r * 0.68, 0.007), (0, 0.004)],
                       M('brass'), n=14, loc=pc))
    return P


def handcart_veg():
    P = []
    L, W, H = 1.9, 0.95, 0.82
    # bed: planks with side rails
    for i in range(7):
        x = -W / 2 + (i + 0.5) * W / 7
        p = box((W / 7 - 0.008, L, 0.03), loc=(x, 0, H), m=M('wood'), bev=0.004)
        jitter(p, 0.003, 3); P.append(p)
    for sx in (-1, 1):
        P.append(box((0.05, L + 0.5, 0.06), loc=(sx * (W / 2 - 0.02), 0.2, H - 0.04), m=M('wood_dark'), bev=0.008))   # long beams become handles
        P.append(box((0.025, L, 0.08), loc=(sx * (W / 2 + 0.005), 0, H + 0.05), m=M('wood_dark'), bev=0.006))
    for sy in (-1, 1):
        P.append(box((W, 0.025, 0.08), loc=(0, sy * L / 2, H + 0.05), m=M('wood_dark'), bev=0.006))
    # axle + two big spoked wheels in the middle, two legs at the front
    for sx in (-1, 1):
        P.append(spoked_wheel((sx * (W / 2 + 0.06), 0.15, 0.36), Ro=0.36, tw=0.045, rim_r=0.32, nsp=20))
        P.append(box((0.04, 0.05, 0.42), loc=(sx * (W / 2 - 0.03), 0.15, H - 0.24), m=M('iron'), bev=0.006))
        P.append(rod((sx * (W / 2 - 0.05), -L / 2 + 0.08, H - 0.05), (sx * (W / 2 - 0.06), -L / 2 + 0.1, 0.0), 0.022, M('wood_dark'), n=6))
    P.append(rod((-(W / 2 + 0.1), 0.15, 0.36), ((W / 2 + 0.1), 0.15, 0.36), 0.015, M('iron'), n=8))
    # produce in baskets / crate
    P += [basket(0.25, 0.1, (-0.22, -0.5, H + 0.015)), basket(0.25, 0.1, (0.22, -0.5, H + 0.015)),
          basket(0.25, 0.1, (-0.22, 0.05, H + 0.015)), basket(0.24, 0.1, (0.22, 0.05, H + 0.015))]
    P += heap(H + 0.03, 0.23, 0.13, potato, M('potato'), 9, center=(-0.22, -0.5, 0))
    P += heap(H + 0.03, 0.23, 0.12, onion, M('onion'), 9, center=(0.22, -0.5, 0))
    P += heap(H + 0.03, 0.22, 0.11, tomato, M('tomato'), 10, center=(-0.22, 0.05, 0))
    P += heap(H + 0.03, 0.21, 0.1, brinjal, M('brinjal'), 6, center=(0.22, 0.05, 0))
    P += crate((0.6, 0.36, 0.2), (0.0, 0.62, H + 0.015))
    for i in range(4):
        P += greens_bunch((rnd.uniform(-0.22, 0.22), 0.62 + rnd.uniform(-0.1, 0.1), H + 0.2), 1.0)
    # hanging scale on a pole at the back corner
    pole_b = Vector((W / 2 - 0.04, 0.85, H + 0.05)); pole_t = pole_b + Vector((0, 0, 0.9))
    P.append(rod(pole_b, pole_t, 0.015, M('bamboo'), n=6))
    P.append(rod(pole_t, pole_t + Vector((-0.4, 0, 0.02)), 0.012, M('bamboo'), n=6))
    P += beam_scale(pole_t + Vector((-0.32, 0, -0.14)), pan_r=0.08, beam=0.3, hang=0.22)
    o = join(P, 'handcart_veg')
    return finalize(o, 45)

# ---------------------------------------------------------------- chai


def kettle_mesh(loc=(0, 0, 0), s=1.0):
    P = []
    body = lathe([(0, 0.0), (0.075, 0.0), (0.09, 0.012), (0.098, 0.05), (0.095, 0.10), (0.08, 0.14), (0.06, 0.165),
                  (0.058, 0.172), (0, 0.172)], M('alu'), n=20)
    jitter(body, 0.005, 9)
    for v in body.data.vertices:
        d = (v.co - Vector((0.06, -0.07, 0.08))).length
        if d < 0.05: v.co *= 1 - 0.06 * (1 - d / 0.05)
    body.data.materials.append(M('alu_sooty'))
    for p in body.data.polygons:
        if p.center.z < 0.014 + noise.noise(p.center * 30) * 0.006:
            p.material_index = 1
    P.append(body)
    P.append(lathe([(0, 0.17), (0.058, 0.17), (0.06, 0.178), (0.045, 0.19), (0.012, 0.195), (0.012, 0.21), (0.02, 0.215), (0, 0.22)],
                   M('alu'), n=16))
    sp = [Vector((0.07, 0, 0.05)), Vector((0.11, 0, 0.09)), Vector((0.14, 0, 0.14)), Vector((0.165, 0, 0.175))]
    P.append(sweep(sp, 0.016, M('alu'), n=8, rfun=lambda t: 1 - 0.6 * t, caps=False))
    hp = []
    for k in range(9):
        a = math.pi * k / 8
        hp.append(Vector((-0.065 * math.cos(a), 0, 0.19 + 0.09 * math.sin(a))))
    P.append(sweep(hp, 0.007, M('alu'), n=6))
    P.append(sweep([hp[0] + Vector((0, 0, 0.0)), Vector((-0.07, 0, 0.16))], 0.006, M('alu'), n=5))
    P.append(sweep([hp[-1], Vector((0.06, 0, 0.16))], 0.006, M('alu'), n=5))
    o = join(P, 'kettle_tmp')
    o.data.transform(Matrix.Translation(Vector(loc)) @ Matrix.Scale(s, 4))
    return o


def kettle():
    o = kettle_mesh()
    o.name = 'kettle'
    return finalize(o, 50)


def kulhad(loc, rot=(0, 0, 0)):
    return lathe([(0, 0.0), (0.023, 0.0), (0.033, 0.072), (0.031, 0.074), (0.021, 0.006), (0, 0.006)], M('clay'), n=10, loc=loc, rot=rot, jit=0.03)


def kulhad_stack_parts(loc=(0, 0, 0), n=8):
    c = Vector(loc)
    return [kulhad(c + Vector((rnd.uniform(-0.002, 0.002), rnd.uniform(-0.002, 0.002), k * 0.014)), (rnd.uniform(-2, 2), rnd.uniform(-2, 2), 0)) for k in range(n)]


def kulhad_stack():
    P = kulhad_stack_parts((0, 0, 0), 8) + kulhad_stack_parts((0.075, 0.01, 0), 6) + kulhad_stack_parts((0.035, 0.065, 0), 4)
    P.append(kulhad((-0.07, -0.04, 0.0)))
    P.append(kulhad((-0.04, -0.09, 0.033), rot=(90, 0, 30)))
    o = join(P, 'kulhad_stack')
    return finalize(o, 50)


def jar(loc, h=0.24, r=0.085, fill=None, lid='plastic_red'):
    c = Vector(loc)
    P = [lathe([(0, 0.0), (r, 0.0), (r, h * 0.85), (r * 0.8, h * 0.92), (r * 0.62, h), (0, h)], M('glass'), n=12, loc=c)]
    P.append(cyl(r * 0.66, 0.03, loc=c + Vector((0, 0, h + 0.012)), m=M(lid), n=12, bev=0.004))
    if fill:
        P.append(cyl(r * 0.93, h * 0.6, loc=c + Vector((0, 0, h * 0.31)), m=M(fill), n=10))
    return P


def chai_stall():
    P = []
    # counter
    CW, CD, CH = 1.6, 0.6, 0.88
    P.append(box((CW + 0.06, CD + 0.06, 0.04), loc=(0, 0, CH - 0.02), m=M('wood_dark'), bev=0.01))
    for i in range(9):
        x = -CW / 2 + (i + 0.5) * CW / 9
        pl = box((CW / 9 - 0.006, 0.022, CH - 0.06), loc=(x, -CD / 2, (CH - 0.06) / 2 + 0.02), m=M('wood'), bev=0.004)
        jitter(pl, 0.003, 4); P.append(pl)
    for sx in (-1, 1):
        P.append(box((0.022, CD, CH - 0.06), loc=(sx * CW / 2, 0, (CH - 0.06) / 2 + 0.02), m=M('wood'), bev=0.004))
    P.append(box((CW, CD - 0.05, 0.025), loc=(0, 0.02, 0.32), m=M('wood'), bev=0.004))
    # under-counter: small cylinder + crate
    P.append(lathe([(0, 0.04), (0.12, 0.045), (0.125, 0.08), (0.125, 0.30), (0.1, 0.34), (0.03, 0.36), (0, 0.36)], M('red_paint'), n=16,
                   loc=(0.5, 0.05, 0.0)))
    P.append(lathe([(0.11, 0.0), (0.115, 0.0), (0.115, 0.05), (0.11, 0.05)], M('rust'), n=14, closed=True, loc=(0.5, 0.05, 0)))
    P.append(sweep([(0.52, 0.05, 0.38), (0.6, 0.1, 0.55), (0.62, 0.15, 0.85), (0.55, 0.15, 0.9)], 0.007, M('plastic_orange'), n=5))
    P += crate((0.45, 0.3, 0.22), (-0.45, 0.08, 0.34))
    # on the counter: stove + kettle, milk pan on a second burner, jars, kulhads, tray of glasses
    st = Vector((0.45, 0.08, CH))
    P.append(cyl(0.12, 0.07, loc=st + Vector((0, 0, 0.035)), m=M('iron'), n=14, bev=0.01))
    P.append(cyl(0.05, 0.015, loc=st + Vector((0, 0, 0.078)), m=M('brass'), n=12))
    for k in range(3):
        a = k * 2 * math.pi / 3
        P.append(box((0.03, 0.12, 0.03), loc=st + Vector((math.cos(a) * 0.08, math.sin(a) * 0.08, 0.085)), rot=(0, 0, math.degrees(a) + 90), m=M('iron'), bev=0.004))
    P.append(kettle_mesh(st + Vector((0, 0, 0.1)), 1.0))
    mp = Vector((0.1, 0.12, CH))
    P.append(cyl(0.1, 0.06, loc=mp + Vector((0, 0, 0.03)), m=M('iron'), n=12, bev=0.01))
    P.append(lathe([(0, 0.06), (0.12, 0.06), (0.13, 0.08), (0.13, 0.17), (0.138, 0.175), (0.136, 0.18), (0.124, 0.17), (0.124, 0.075), (0, 0.072)],
                   M('steel'), n=20, loc=mp))
    P.append(cyl(0.122, 0.002, loc=mp + Vector((0, 0, 0.15)), m=M('milk'), n=16))
    for i, (fill, lid) in enumerate((('biscuit', 'plastic_red'), ('rusk', 'plastic_blue'), ('biscuit', 'plastic_orange'))):
        P += jar((-0.65 + i * 0.19, -0.18, CH), fill=fill, lid=lid)
    P += kulhad_stack_parts((-0.15, -0.2, CH), 9) + kulhad_stack_parts((-0.07, -0.18, CH), 7) + kulhad_stack_parts((-0.11, -0.11, CH), 8)
    P.append(lathe([(0, 0), (0.15, 0.002), (0.16, 0.015), (0.155, 0.016), (0, 0.004)], M('steel'), n=16, loc=(-0.4, 0.12, CH)))
    for k in range(5):
        a = k * 1.25
        P.append(lathe([(0, 0), (0.025, 0), (0.03, 0.08), (0.028, 0.08), (0.023, 0.004), (0, 0.004)], M('glass'), n=8,
                       loc=(-0.4 + math.cos(a) * 0.08, 0.12 + math.sin(a) * 0.08, CH + 0.016)))
    # side bench (in front, left)
    bx, by = -1.25, -0.9
    P.append(box((1.4, 0.32, 0.05), loc=(bx, by, 0.44), rot=(0, 0, 90), m=M('wood'), bev=0.008))
    for sy in (-1, 1):
        for sx in (-1, 1):
            P.append(box((0.05, 0.05, 0.42), loc=(bx + sx * 0.12, by + sy * 0.6, 0.21), m=M('wood_dark'), bev=0.006))
    P.append(box((0.04, 1.2, 0.05), loc=(bx, by, 0.12), m=M('wood_dark'), bev=0.006))
    # canopy: 4 bamboo poles + sagging blue tarp + signboard
    poles = [(-1.25, -0.75, 2.35), (1.25, -0.75, 2.35), (-1.25, 0.95, 2.1), (1.25, 0.95, 2.1)]
    for x, y, h in poles:
        P.append(rod((x + rnd.uniform(-0.02, 0.02), y, 0), (x, y, h + 0.08), 0.03, M('bamboo'), n=7))
    P.append(rod((-1.35, -0.75, 2.3), (1.35, -0.75, 2.3), 0.025, M('bamboo'), n=6))
    P.append(rod((-1.35, 0.95, 2.05), (1.35, 0.95, 2.05), 0.025, M('bamboo'), n=6))
    tarp = quad(2.9, 2.0, loc=(0, 0.1, 2.25), rot=(0, 0, 0), m=M('tarp_blue'), uv01=False, segs=(14, 10))
    for v in tarp.data.vertices:
        tx = v.co.x / 1.45; ty = (v.co.y - 0.1) / 1.0
        v.co.z = 2.33 - 0.25 * ((v.co.y + 0.75) / 1.7) - 0.07 * (1 - tx * tx) * (1 - ty * ty) + noise.noise(v.co * 3) * 0.015
        if abs(ty) > 0.95:
            v.co.z -= 0.08 * (abs(ty) - 0.95) * 20 * 0.25
    P.append(tarp)
    # front valance of tarp hanging down
    val = quad(2.9, 0.22, loc=(0, -0.77, 2.2), rot=(90, 0, 0), m=M('tarp_blue'), uv01=False, segs=(10, 2))
    jitter(val, 0.01, 4)
    P.append(val)
    P.append(box((1.02, 0.025, 0.36), loc=(0, -0.8, 1.98), m=M('wood_dark'), bev=0.006))
    P.append(quad(0.96, 0.32, loc=(0, -0.814, 1.98), rot=(90, 0, 0), m=decal('chai_board', (0.9, 0.85, 0.2)), uv01=True))
    for sx in (-1, 1):
        P.append(rod((sx * 0.45, -0.8, 2.16), (sx * 0.4, -0.76, 2.3), 0.003, M('twine'), n=3))
    o = join(P, 'chai_stall')
    return finalize(o, 45)

# ---------------------------------------------------------------- kirana


def sack(loc, r=0.2, h=0.5, fill='rice', items=None):
    c = Vector(loc)
    P = [lathe([(0, 0), (r * 0.9, 0.0), (r, 0.05), (r * 1.05, h * 0.5), (r * 1.0, h * 0.85), (r * 1.08, h * 0.9), (r * 1.12, h),
                (r * 1.0, h + 0.03), (r * 0.98, h * 0.9)], M('jute'), n=14, loc=c, jit=0.06)]
    if items:
        P += heap(h * 0.88, r * 0.98, 0.07, items, M(fill), 10, center=(c.x, c.y, c.z))
    else:
        P.append(lathe([(0, h * 0.9 + 0.06), (r * 0.6, h * 0.9 + 0.045), (r * 0.98, h * 0.88)], M(fill), n=12, loc=c, jit=0.05))
    return P


def kirana_dressing():
    P = []
    # back shelves (inside the shop, y > 0)
    SW, SD, SH = 2.8, 0.38, 2.1
    ys = 1.5
    for sx in (-1, 1):
        P.append(box((0.04, SD, SH), loc=(sx * SW / 2, ys, SH / 2), m=M('wood_dark'), bev=0.006))
    for k in range(5):
        z = 0.15 + k * 0.45
        P.append(box((SW, SD, 0.025), loc=(0, ys, z), m=M('wood_dark'), bev=0.005))
        if k < 4:
            P.append(quad(SW - 0.1, 0.34, loc=(0, ys - SD / 2 + 0.08, z + 0.19), rot=(90, 0, 0), m=decal('packets', (0.8, 0.5, 0.2)), uv01=True))
            # some 3D tins / jars / boxes in front of the packet rows for depth
            for j in range(6):
                x = -SW / 2 + 0.25 + j * 0.46 + rnd.uniform(-0.05, 0.05)
                kind = rnd.random()
                if kind < 0.4:
                    P.append(cyl(0.05, 0.16, loc=(x, ys - 0.12, z + 0.09), m=M(rnd.choice(['plastic_red', 'plastic_blue', 'steel', 'yellow_paint'])), n=10))
                elif kind < 0.7:
                    P += jar((x, ys - 0.12, z + 0.0125), h=0.2, r=0.06, fill=rnd.choice(['dal', 'rice', 'biscuit', 'chilli']), lid='plastic_red')
                else:
                    P.append(box((0.18, 0.12, 0.22), loc=(x, ys - 0.1, z + 0.12), m=M(rnd.choice(['cloth_white', 'plastic_cream', 'jute'])), bev=0.01))
    P.append(box((SW, 0.02, SH), loc=(0, ys + SD / 2, SH / 2), m=M('ply'), bev=0.0))
    # steel counter just inside the opening
    CW, CD, CH = 2.1, 0.55, 0.9
    P.append(box((CW, CD, CH), loc=(-0.25, 0.35, CH / 2), m=M('steel_dull'), bev=0.012, seg=2))
    P.append(box((CW + 0.04, CD + 0.04, 0.02), loc=(-0.25, 0.35, CH + 0.01), m=M('steel'), bev=0.005))
    P.append(box((CW - 0.1, 0.01, 0.4), loc=(-0.25, 0.35 - CD / 2 - 0.004, 0.55), m=M('steel'), bev=0.003))
    # beam balance on a stand on the counter
    sb = Vector((0.45, 0.3, CH + 0.02))
    P.append(box((0.2, 0.12, 0.03), loc=sb + Vector((0, 0, 0.015)), m=M('iron'), bev=0.006))
    P.append(rod(sb, sb + Vector((0, 0, 0.45)), 0.01, M('iron'), n=6))
    P += beam_scale(sb + Vector((0, 0, 0.42)), pan_r=0.09, beam=0.38, hang=0.36)
    for k in range(4):
        P.append(cyl(0.02 + k * 0.006, 0.02 + k * 0.006, loc=(0.75 + k * 0.06, 0.25, CH + 0.03 + k * 0.003), m=M('iron'), n=8))
    P += jar((-0.9, 0.3, CH + 0.02), h=0.22, r=0.07, fill='tomato', lid='plastic_blue')
    P += jar((-0.72, 0.3, CH + 0.02), h=0.22, r=0.07, fill='biscuit', lid='plastic_red')
    P += jar((-0.54, 0.3, CH + 0.02), h=0.22, r=0.07, fill='chilli', lid='plastic_orange')
    # open sacks outside on a plank
    P.append(box((2.4, 0.5, 0.05), loc=(0, -0.45, 0.025), m=M('wood'), bev=0.006))
    P += sack((-0.9, -0.45, 0.05), 0.2, 0.45, 'rice')
    P += sack((-0.35, -0.45, 0.05), 0.19, 0.42, 'dal')
    P += sack((0.2, -0.45, 0.05), 0.2, 0.4, 'onion', onion)
    P += sack((0.75, -0.45, 0.05), 0.2, 0.44, 'potato', potato)
    # sachet strips hanging from a rod across the top of the opening
    P.append(rod((-1.5, -0.08, 2.3), (1.5, -0.08, 2.3), 0.008, M('steel_dull'), n=6))
    for i in range(14):
        x = -1.38 + i * 0.212
        ln = rnd.uniform(0.8, 1.1)
        s = quad(0.1, ln, loc=(x, -0.085 - 0.002 * (i % 2), 2.3 - ln / 2 - 0.01), rot=(90 + rnd.uniform(-3, 3), 0, rnd.uniform(-4, 4)),
                 m=decal('sachets', (0.9, 0.3, 0.3), alpha=True), uv01=True, segs=(1, 4))
        bend_sag(s, 2, 0.0)
        P.append(s)
    # tarp awning sloping out over the front, on two bamboo props
    aw = quad(3.3, 1.5, loc=(0, -0.75, 2.45), rot=(0, 0, 0), m=M('tarp_blue'), uv01=False, segs=(12, 6))
    for v in aw.data.vertices:
        t = (v.co.y - (-0.0)) / -1.5
        v.co.z = 2.55 - 0.35 * t - 0.06 * math.sin(math.pi * t) * (1 - (v.co.x / 1.65) ** 2) + noise.noise(v.co * 2) * 0.015
    P.append(aw)
    for sx in (-1, 1):
        P.append(rod((sx * 1.55, -1.45, 0), (sx * 1.6, -1.5, 2.22), 0.025, M('bamboo'), n=6))
    P.append(rod((-1.7, -1.5, 2.2), (1.7, -1.5, 2.2), 0.022, M('bamboo'), n=6))
    o = join(P, 'kirana_dressing')
    shade(o, 45)
    return o   # origin kept at the opening's floor centre on the front wall plane (y = 0)

# ---------------------------------------------------------------- puncture shop


def old_tyre_obj(target=420):
    o = ph_model('old_tyre')[0]
    if 'old_tyre_m' not in bpy.data.materials:
        _ph_recolor(o, 'old_tyre_m', None)
    else:
        o.data.materials[0] = bpy.data.materials['old_tyre_m']
    decimate(o, target)
    return o


def puncture_shop():
    P = []
    # post with board, nail with an inner tube hanging
    pb = Vector((0.55, 0.25, 0))
    post = rod(pb, pb + Vector((0.02, 0, 2.2)), 0.05, M('bark'), n=8)
    jitter(post, 0.006, 3); P.append(post)
    P.append(box((0.62, 0.025, 0.42), loc=pb + Vector((0, -0.07, 1.55)), m=M('wood'), bev=0.006))
    P.append(quad(0.58, 0.38, loc=pb + Vector((0, -0.084, 1.55)), rot=(90, 0, 0), m=decal('puncture_board', (0.95, 0.9, 0.85)), uv01=True))
    tube = lathe([(0.25, -0.012), (0.262, 0.0), (0.25, 0.012), (0.238, 0.0)], M('rubber'), n=20, closed=True)
    tube.data.transform(Matrix.Translation(pb + Vector((0.0, -0.08, 0.98))) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Scale(1.0, 4))
    for v in tube.data.vertices:
        v.co.z -= max(0, (pb.z + 0.98 + 0.0) - v.co.z) * 0.6
    P.append(tube)
    # stacked old tyres + one leaning on the post
    for k in range(5):
        t = old_tyre_obj()
        t.data.transform(Matrix.Translation((-0.55 + rnd.uniform(-0.03, 0.03), 0.2 + rnd.uniform(-0.03, 0.03), 0.083 + k * 0.162)) @
                         Matrix.Rotation(math.pi / 2 + rnd.uniform(-0.05, 0.05), 4, 'X') @ Matrix.Rotation(rnd.uniform(0, 6), 4, 'Y'))
        P.append(t)
    t = old_tyre_obj()
    t.data.transform(Matrix.Translation(pb + Vector((0.0, -0.18, 0.29))) @ Matrix.Rotation(math.radians(-12), 4, 'X'))
    P.append(t)
    # foot pump
    pm = ph_model('tire_pump')[0]
    _ph_recolor(pm, 'tire_pump', None)
    decimate(pm, 900)
    pm.data.transform(Matrix.Translation((0.05, -0.3, 0)) @ Matrix.Rotation(0.4, 4, 'Z'))
    P.append(pm)
    # water basin to find punctures
    bc = Vector((-0.1, -0.45, 0))
    P.append(lathe([(0, 0.0), (0.2, 0.0), (0.26, 0.13), (0.27, 0.135), (0.265, 0.14), (0.25, 0.13), (0.19, 0.012), (0, 0.012)], M('steel_dull'), n=18, loc=bc))
    P.append(cyl(0.245, 0.002, loc=bc + Vector((0, 0, 0.11)), m=M('water'), n=16))
    # low stool + small tin of patches + spanner
    P.append(box((0.32, 0.22, 0.03), loc=(-0.55, -0.45, 0.24), m=M('wood'), bev=0.006))
    for sx in (-1, 1):
        P.append(box((0.03, 0.2, 0.23), loc=(-0.55 + sx * 0.13, -0.45, 0.115), m=M('wood_dark'), bev=0.004))
    P.append(cyl(0.05, 0.04, loc=(-0.5, -0.42, 0.275), m=M('rust'), n=10, bev=0.004))
    P.append(box((0.18, 0.02, 0.008), loc=(-0.62, -0.47, 0.259), rot=(0, 0, 20), m=M('steel_dull'), bev=0.002))
    o = join(P, 'puncture_shop')
    return finalize(o, 45)

# ---------------------------------------------------------------- barber


def barber_chair_open():
    P = []
    ch = ph_model('painted_wooden_chair_01')[0]
    _ph_recolor(ch, 'barber_chair_wood', (0.42, 0.30, 0.2))
    ch.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))   # customer faces the mirror (+Y)
    P.append(ch)
    # towel over the chair back
    tw = quad(0.38, 0.3, loc=(0, 0.25, 0.8), rot=(75, 0, 0), m=M('cloth_white'), uv01=False, segs=(4, 3))
    jitter(tw, 0.01, 6); P.append(tw)
    # post with mirror and shelf
    pb = Vector((0.05, 0.75, 0))
    post = rod(pb, pb + Vector((0, 0.01, 2.2)), 0.055, M('bark'), n=8)
    jitter(post, 0.006, 3); P.append(post)
    mc = pb + Vector((0, -0.07, 1.45))
    P.append(box((0.34, 0.02, 0.44), loc=mc, m=M('wood_dark'), bev=0.006))
    P.append(quad(0.3, 0.4, loc=mc + Vector((0, -0.011, 0)), rot=(90, 0, 0), m=M('mirror'), uv01=True))
    P.append(cyl(0.006, 0.01, loc=mc + Vector((0, -0.015, 0.2)), rot=(90, 0, 0), m=M('iron'), n=6))
    P.append(box((0.4, 0.14, 0.022), loc=pb + Vector((0, -0.12, 1.15)), m=M('wood'), bev=0.004))
    P.append(box((0.03, 0.1, 0.08), loc=pb + Vector((0.12, -0.1, 1.1)), m=M('wood_dark'), bev=0.003))
    P.append(box((0.03, 0.1, 0.08), loc=pb + Vector((-0.12, -0.1, 1.1)), m=M('wood_dark'), bev=0.003))
    sh = pb + Vector((0, -0.12, 1.161))
    P.append(lathe([(0, 0), (0.035, 0), (0.038, 0.09), (0.035, 0.09), (0.032, 0.004), (0, 0.004)], M('steel'), n=12, loc=sh + Vector((-0.1, 0, 0))))
    P.append(sweep([sh + Vector((-0.063, 0, 0.07)), sh + Vector((-0.045, 0, 0.065)), sh + Vector((-0.045, 0, 0.025)), sh + Vector((-0.063, 0, 0.02))], 0.004, M('steel'), n=4))
    P.append(cyl(0.022, 0.12, loc=sh + Vector((0.05, 0.0, 0.06)), m=M('plastic_blue'), n=8))
    P.append(box((0.12, 0.02, 0.004), loc=sh + Vector((0.12, -0.02, 0.004)), m=M('plastic_black'), bev=0.001))
    # small brush/scissor tin
    P.append(cyl(0.03, 0.07, loc=sh + Vector((-0.17, 0.02, 0.035)), m=M('steel_dull'), n=8))
    o = join(P, 'barber_chair_open')
    return finalize(o, 45)


BUILDERS = {
    'handcart_veg': handcart_veg,
    'chai_stall': chai_stall,
    'kettle': kettle,
    'kulhad_stack': kulhad_stack,
    'kirana_dressing': kirana_dressing,
    'puncture_shop': puncture_shop,
    'barber_chair_open': barber_chair_open,
}

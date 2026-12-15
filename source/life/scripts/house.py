# Ravi's house, modelled in place (world metres, Z up). Stages: house_shared, stage_0, stage_1, stage_3, stage_5.
import bpy, bmesh, math, random, os, sys
from mathutils import Vector, Matrix
from lib import *
import lib
from kmats import M
import props_a, props_b, props_c, props_d

rnd = random.Random(55)
G = 3.64                 # ground
PL = G + 0.45            # plinth / floor top
X0, X1 = -36.0, -31.2    # main block (outer faces)
Y0, Y1 = -24.0, -20.3    # back (south) and front (north) wall outer faces
T = 0.23                 # 9" brick wall
YV = -18.5               # verandah edge
KX1 = -29.0              # kitchen lean-to east edge
DOOR = (-33.9, -32.9)
WIN = (-35.3, -34.4)
WZ = (PL + 0.85, PL + 2.0)
DZ = PL + 2.05


def HM(key):
    """House-only materials (1k wall textures)."""
    d = {
        'h_brick': dict(col=(1, 1, 1), rough=0.9, tex='brick_1k.jpg', nor='brick_n_512.jpg', tile=1.1),
        'h_brick_new': dict(col=(1.0, 0.86, 0.8), rough=0.9, tex='brick_1k.jpg', nor='brick_n_512.jpg', tile=1.1),
        'h_plaster_green': dict(col=(0.70, 0.82, 0.62), rough=0.92, tex='plaster_1k.jpg', nor='plaster_n_512.jpg', tile=2.4),
        'h_plaster_band': dict(col=(0.32, 0.48, 0.30), rough=0.9, tex='plaster_1k.jpg', tile=2.4),
        'h_plaster_grey': dict(col=(0.6, 0.58, 0.54), rough=0.92, tex='plaster_1k.jpg', tile=2.4),
        'h_plinth': dict(col=(0.74, 0.70, 0.64), rough=0.95, tex='plaster_512.jpg', tile=1.6),
        'h_mudfloor': dict(col=(0.85, 0.78, 0.68), rough=0.95, tex='clay_plaster_diff_512.jpg', tile=1.5),
        'h_concrete': dict(col=(0.95, 0.94, 0.92), rough=0.9, tex='concrete_512.jpg', nor='concrete_n_512.jpg', tile=2.5),
        'h_tin': dict(col=(1, 1, 1), rough=0.55, metal=0.5, tex='tin_512.jpg', nor='tin_n_512.jpg', tile=1.4),
        'h_thatch': dict(col=(0.85, 0.78, 0.65), rough=0.95, tex='hay_512.jpg', tile=0.9),
        'h_tiles': dict(col=(1, 1, 1), rough=0.35, tex='floor_tiles.png', nor='floor_tiles_n.png', tile=1.2),
        'h_dark': dict(col=(0.02, 0.018, 0.016), rough=1.0),
        'h_tank': dict(col=(0.035, 0.035, 0.035), rough=0.55, tex='grime.png', tile=0.8),
        'h_door': dict(col=(0.42, 0.26, 0.15), rough=0.7, tex='wood_512.jpg', tile=0.8),
        'h_trunk': dict(col=(0.20, 0.32, 0.45), rough=0.4, metal=0.6, tex='grime.png', tile=0.5),
        'h_soot_wall': dict(col=(0.06, 0.055, 0.05), rough=1.0, tex='grime.png', tile=0.6),
        'creeper_leaf': dict(col=(1, 1, 1), rough=0.6, tex='creeper_leaf.png', tile=1.0, alpha_img='self'),
        'h_ground': dict(col=(0.45, 0.38, 0.30), rough=1.0, tex='ground_mud_512.jpg', tile=3.0),
    }[key]
    return mat(key, **d)


def wall_x(x0, x1, y, z0, z1, t, m, openings=(), name='wall'):
    """Wall along X between x0..x1, outer face at y (thickness toward -y if t>0). openings: [(xa, xb, za, zb)]."""
    P = []
    yc = y - t / 2
    xs = sorted(set([x0, x1] + [o[0] for o in openings] + [o[1] for o in openings]))
    for a, b in zip(xs[:-1], xs[1:]):
        hole = [o for o in openings if o[0] <= a + 1e-6 and o[1] >= b - 1e-6]
        if not hole:
            P.append(box((b - a, abs(t), z1 - z0), loc=((a + b) / 2, yc, (z0 + z1) / 2), m=m, bev=0.0))
        else:
            o = hole[0]
            if o[2] > z0 + 0.03:     # a sliver under a door would sit flush with the floor top and z-fight
                P.append(box((b - a, abs(t), o[2] - z0), loc=((a + b) / 2, yc, (z0 + o[2]) / 2), m=m, bev=0.0))
            if o[3] < z1 - 0.01:
                P.append(box((b - a, abs(t), z1 - o[3]), loc=((a + b) / 2, yc, (o[3] + z1) / 2), m=m, bev=0.0))
    return P


def wall_y(y0, y1, x, z0, z1, t, m, top_fn=None):
    """Wall along Y at outer face x (thickness toward +x if t>0). top_fn(y)->z for sloped tops."""
    xc = x + t / 2
    if top_fn is None:
        return [box((abs(t), y1 - y0, z1 - z0), loc=(xc, (y0 + y1) / 2, (z0 + z1) / 2), m=m, bev=0.0)]
    prof = [(y0, z0), (y1, z0), (y1, top_fn(y1)), (y0, top_fn(y0))]
    o = poly_extrude(prof, abs(t), m=m)
    o.data.transform(Matrix.Translation((x, 0, 0)) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); bm_uv_box(bm, _t(m)); bm.to_mesh(me); bm.free()
    return [o]


def _t(m):
    try:
        return float(m['tile'])
    except Exception:
        return 1.0


def place(o, loc, rz=0.0, s=1.0):
    o.data.transform(Matrix.Translation(Vector(loc)) @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Scale(s, 4))
    return o


def kit(builder, loc, rz=0.0, target=None, s=1.0):
    o = builder()
    for c in list(o.children):
        bpy.data.objects.remove(c)
    if target:
        decimate(o, target)
    return place(o, loc, rz, s)

# ------------------------------------------------------------------ pieces


def door_leaves(open_a=(30, 0)):
    P = [box((1.12, 0.08, 0.08), loc=(sum(DOOR) / 2, Y1 - T / 2, DZ + 0.04), m=HM('h_door'), bev=0.01)]
    for sx, a in ((-1, open_a[0]), (1, open_a[1])):
        w = 0.5
        hinge = Vector((DOOR[0] if sx < 0 else DOOR[1], Y1 - 0.05, PL))
        lf = box((w, 0.04, 2.02), loc=(0, 0, 0), m=HM('h_door'), bev=0.006)
        for k in range(3):
            pass
        lf.data.transform(Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(sx * a), 4, 'Z') @
                          Matrix.Translation((-sx * w / 2, -0.02, 1.01)))
        P.append(lf)
        for z in (0.5, 1.5):
            pn = box((w - 0.12, 0.012, 0.6), m=HM('h_door'), bev=0.004)
            pn.data.transform(Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(sx * a), 4, 'Z') @
                              Matrix.Translation((-sx * w / 2, 0.006, z)))
            P.append(pn)
    # dark interior backing seen through the door / window
    return P


def window_grille(shutter=35):
    P = []
    xa, xb = WIN; za, zb = WZ
    yf = Y1 - 0.03
    P.append(box((xb - xa + 0.1, 0.1, 0.06), loc=((xa + xb) / 2, Y1 - 0.06, zb + 0.027), m=HM('h_door'), bev=0.008))   # 1 cm behind the wall face, 3 mm under the head: no shared faces
    P.append(box((xb - xa + 0.1, 0.12, 0.05), loc=((xa + xb) / 2, Y1 - 0.04, za - 0.02), m=HM('h_concrete'), bev=0.008))
    for k in range(7):
        x = xa + 0.06 + k * (xb - xa - 0.12) / 6
        P.append(rod((x, yf, za), (x, yf, zb), 0.007, M('black_paint'), n=4))
    for z in (za + 0.35, zb - 0.35):
        P.append(box((xb - xa, 0.012, 0.03), loc=((xa + xb) / 2, yf, z), m=M('black_paint'), bev=0.002))
    for sx in (-1, 1):
        hinge = Vector((xa if sx < 0 else xb, Y1 - T + 0.02, za))
        sh = box((0.44, 0.03, zb - za - 0.02), m=HM('h_door'), bev=0.005)
        sh.data.transform(Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(sx * shutter), 4, 'Z') @
                          Matrix.Translation((-sx * 0.22, 0.015, (zb - za) / 2)))
        P.append(sh)
    return P


def interior_floor():
    return [box((X1 - X0 - 2 * T, Y1 - Y0 - 2 * T, 0.02), loc=((X0 + X1) / 2, (Y0 + Y1) / 2, PL + 0.01), m=HM('h_mudfloor'), bev=0)]


def interior(trunk=False):
    P = []
    if trunk:
        P.append(box((0.9, 0.5, 0.45), loc=(-33.4, Y0 + T + 0.35, PL + 0.255), m=HM('h_trunk'), bev=0.02, seg=2))
        P.append(box((0.92, 0.52, 0.04), loc=(-33.4, Y0 + T + 0.35, PL + 0.49), m=HM('h_trunk'), bev=0.01))
        for sx in (-1, 1):
            P.append(box((0.04, 0.53, 0.47), loc=(-33.4 + sx * 0.3, Y0 + T + 0.35, PL + 0.26), m=M('steel'), bev=0.005))
        # steel almirah beside it
        P.append(box((0.9, 0.5, 1.8), loc=(-34.8, Y0 + T + 0.3, PL + 0.9), m=M('grey_paint'), bev=0.015, seg=2))
        P.append(box((0.006, 0.01, 1.7), loc=(-34.8, Y0 + T + 0.05 - 0.002, PL + 0.92), m=M('black_paint'), bev=0))
    return P


def walls_old():
    """Exposed brick walls with sloped side tops (tin-roof stages)."""
    P = []
    roof = lambda y: 7.25 - 0.95 * ((y - (-24.1)) / ((YV + 0.05) - (-24.1))) - 0.05
    zf = roof(Y1) - 0.02
    m = HM('h_brick')
    P += wall_x(X0, X1, Y1, PL - 0.02, zf, T, m, openings=[(DOOR[0], DOOR[1], PL, DZ), (WIN[0], WIN[1], WZ[0], WZ[1])])
    P += wall_x(X0, X1, Y0 + T, PL - 0.02, roof(Y0) - 0.02, T, m, openings=[(-34.0, -33.4, PL + 1.9, PL + 2.25)])
    # side walls butt between the front and back walls: boxes that overlap at a corner share face planes there and z-fight
    P += wall_y(Y0 + T, Y1 - T, X0, PL - 0.02, 0, T, m, top_fn=lambda y: roof(y) - 0.02)
    P += wall_y(Y0 + T, Y1 - T, X1 - T, PL - 0.02, 0, T, m, top_fn=lambda y: roof(y) - 0.02)
    # concrete lintels over openings
    P.append(box((DOOR[1] - DOOR[0] + 0.4, T + 0.01, 0.12), loc=(sum(DOOR) / 2, Y1 - T / 2, DZ + 0.06 + 0.04), m=HM('h_concrete'), bev=0.008))
    P.append(box((WIN[1] - WIN[0] + 0.4, T + 0.01, 0.12), loc=(sum(WIN) / 2, Y1 - T / 2, WZ[1] + 0.055), m=HM('h_concrete'), bev=0.008))   # 5 mm below the opening head so its underside wins
    # dark void behind openings so the interior reads as unlit depth
    return P, roof


def tin_roof(roof):
    P = []
    y0, y1 = -24.15, YV + 0.05
    L = math.hypot(y1 - y0, roof(y0) - roof(y1))
    ang = math.degrees(math.atan2(roof(y0) - roof(y1), y1 - y0))
    nx = 7
    W = (X1 + 0.35) - (X0 - 0.35)
    for i in range(nx):
        x = X0 - 0.35 + (i + 0.5) * W / nx
        sh = box((W / nx + 0.08, L, 0.012), loc=(x, (y0 + y1) / 2, (roof(y0) + roof(y1)) / 2 + 0.03 + 0.004 * (i % 2)),
                 rot=(-ang + rnd.uniform(-0.6, 0.6), rnd.uniform(-0.5, 0.5), rnd.uniform(-0.4, 0.4)), m=HM('h_tin'), bev=0.0)
        subdiv_long(sh, 0.8, 3)
        jitter(sh, 0.012, 1.2)
        P.append(sh)
    # timber beam + purlins under the sheets, verandah posts
    for yy in (-23.2, -21.6, -20.2, -19.2):
        P.append(box((W, 0.08, 0.1), loc=(X0 + W / 2 - 0.35, yy, roof(yy) - 0.04), m=M('wood_dark'), bev=0.01))
    P.append(box((W - 0.4, 0.12, 0.12), loc=(X0 + W / 2 - 0.35, YV + 0.25, roof(YV + 0.25) - 0.1), m=M('wood_dark'), bev=0.01))
    for x in (X0 + 0.15, -33.6, X1 - 0.15):
        p = rod((x, YV + 0.25, PL), (x + rnd.uniform(-0.02, 0.02), YV + 0.25, roof(YV + 0.25) - 0.15), 0.055, M('wood_dark'), n=8)
        jitter(p, 0.006, 3); P.append(p)
        P.append(box((0.22, 0.22, 0.06), loc=(x, YV + 0.25, PL + 0.03), m=HM('h_concrete'), bev=0.01))
    # bricks and old tyres weighing the sheets down
    def on_roof(x, y, h):
        return (x, y, roof(y) + 0.03 + h)
    for (x, y) in ((-35.5, -23.0), (-34.2, -22.4), (-33.0, -23.4), (-32.0, -22.0), (-35.0, -21.0), (-31.8, -20.6), (-33.6, -19.4), (-35.6, -19.2)):
        b = box((0.23, 0.11, 0.075), loc=on_roof(x, y, 0.04), rot=(-6, 0, rnd.uniform(0, 180)), m=HM('h_brick'), bev=0.0)
        P.append(b)
    for (x, y) in ((-34.6, -21.8), (-32.4, -23.0)):
        t = props_c.old_tyre_obj(300)
        t.data.transform(Matrix.Translation(on_roof(x, y, 0.07)) @ Matrix.Rotation(math.radians(-6), 4, 'X') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        P.append(t)
    return P


def kitchen_struct():
    P = []
    kz = G + 0.15
    # low mud walls on the south and east, mud floor
    P.append(box((KX1 - X1, Y1 - (-23.8) + 0.0, 0.17), loc=((X1 + KX1) / 2, (-23.8 + Y1) / 2 - 0.15, G + 0.065), m=HM('h_mudfloor'), bev=0.03))
    w1 = box((KX1 - X1, 0.25, 1.2), loc=((X1 + KX1) / 2, -23.7, kz + 0.6), m=M('mud'), bev=0.04)
    w2 = box((0.25, 2.6, 1.0), loc=(KX1 - 0.13, -22.5, kz + 0.5), m=M('mud'), bev=0.04)
    for w in (w1, w2):
        subdiv_long(w, 0.4, 3); jitter(w, 0.015, 2); P.append(w)
    # bamboo frame + thatch lean-to (slopes down to the east)
    zt = lambda x: 6.25 - 0.8 * (x - X1) / (KX1 - X1)
    for (x, y) in ((KX1 - 0.12, -23.6), (KX1 - 0.12, -20.75), (X1 + 1.0, -20.75)):
        P.append(rod((x, y, kz), (x, y, zt(x) - 0.08), 0.045, M('bamboo'), n=7))
    P.append(rod((X1, -20.75, zt(X1) - 0.12), (KX1 + 0.1, -20.75, zt(KX1 + 0.1) - 0.12), 0.04, M('bamboo'), n=6))
    P.append(rod((KX1 - 0.12, -23.9, zt(KX1 - 0.12) - 0.1), (KX1 - 0.12, -20.4, zt(KX1 - 0.12) - 0.1), 0.04, M('bamboo'), n=6))
    th = quad(KX1 - X1 + 0.4, 3.9, loc=((X1 + KX1) / 2 + 0.2, -22.2, 0), rot=(0, 0, 0), m=HM('h_thatch'), uv01=False, segs=(5, 8))
    for v in th.data.vertices:
        v.co.z = zt(v.co.x) + 0.02 + noise.noise(v.co * 2.2) * 0.05
    th2 = dup(th)
    for v in th2.data.vertices:
        v.co.z += 0.12
    th.data.flip_normals()
    P += [th, th2]
    # thatch edge thickness band (eave)
    P.append(box((0.18, 3.9, 0.14), loc=(KX1 + 0.18, -22.2, zt(KX1 + 0.2) + 0.06), rot=(0, 20, 0), m=HM('h_thatch'), bev=0.03))
    # soot on the house wall above the chulha
    sw = quad(1.3, 1.6, loc=(X1 + 0.005, -22.6, kz + 1.1), rot=(90, 0, 90), m=HM('h_soot_wall'), uv01=False)
    P.append(sw)
    # utensils: steel plates on the low wall, a pot
    P.append(lathe([(0, 0), (0.13, 0.002), (0.14, 0.02), (0.135, 0.022), (0, 0.005)], M('steel'), n=12, loc=(X1 + 1.2, -23.55, kz + 1.2)))
    P.append(lathe([(0, 0), (0.1, 0.0), (0.13, 0.08), (0.12, 0.15), (0.1, 0.16), (0, 0.16)], M('alu_sooty'), n=12, loc=(X1 + 1.0, -22.9, kz)))
    return P


def kitchen_contents(stage):
    P = []
    kz = G + 0.15
    if stage in (0, 1):
        P.append(kit(props_a.chulha, (X1 + 0.5, -22.6, kz), rz=90, target=1500 if stage else 1900))
    if stage != 0:
        # mud/brick counter with the 2-burner stove, cylinder below
        P.append(box((0.8, 1.4, 0.62), loc=(KX1 - 0.6, -22.2, kz + 0.31), m=M('mud'), bev=0.03))
        P.append(box((0.84, 1.44, 0.04), loc=(KX1 - 0.6, -22.2, kz + 0.64), m=HM('h_concrete'), bev=0.01))
        P.append(kit(props_a.lpg_stove, (KX1 - 0.62, -22.2, kz + 0.66), rz=90, target=500))
        P.append(kit(props_a.lpg_cylinder, (KX1 - 0.4, -21.15, kz), rz=200, target=700))
    return P


def verandah_floor(tiled):
    if tiled:
        P = [quad(X1 - X0, Y1 - YV, loc=((X0 + X1) / 2, (Y1 + YV) / 2, PL + 0.008), rot=(0, 0, 0), m=HM('h_tiles'), uv01=False, segs=(6, 2))]
        P.append(box((X1 - X0, 0.03, 0.12), loc=((X0 + X1) / 2, YV + 0.015, PL - 0.05), m=HM('h_tiles'), bev=0.005))
        return P
    return []


def walls_new(stage):
    """Stage 3+: straight walls to slab level; front wall plastered & painted with a darker dado band."""
    P = []
    zt = 7.0
    m = HM('h_brick')
    P += wall_x(X0, X1, Y1, PL - 0.02, zt, T - 0.02, m, openings=[(DOOR[0], DOOR[1], PL, DZ), (WIN[0], WIN[1], WZ[0], WZ[1])])
    P += wall_x(X0, X1, Y0 + T, PL - 0.02, zt, T, m, openings=[(-34.0, -33.4, PL + 1.9, PL + 2.25)])
    P += wall_y(Y0 + T, Y1 - (T - 0.02), X0, PL - 0.02, zt, T, m)        # butt joints, as in walls_old
    P += wall_y(Y0 + T, Y1 - (T - 0.02), X1 - T, PL - 0.02, zt, T, m)
    # plaster skin on the front face (20 mm), painted lime-green; dark band (dado) up to 0.9 m
    gp, band = HM('h_plaster_green'), HM('h_plaster_band')
    P += wall_x(X0 - 0.02, X1 + 0.02, Y1 + 0.02, PL + 0.9, zt, 0.025, gp, openings=[(DOOR[0], DOOR[1], PL, DZ), (WIN[0], WIN[1], WZ[0], WZ[1])])
    P += wall_x(X0 - 0.02, X1 + 0.02, Y1 + 0.02, PL - 0.02, PL + 0.9, 0.025, band, openings=[(DOOR[0], DOOR[1], PL, DZ)])
    # window/door surrounds painted the band colour
    P.append(box((WIN[1] - WIN[0] + 0.16, 0.05, 0.08), loc=(sum(WIN) / 2, Y1 + 0.02, WZ[1] + 0.04), m=band, bev=0.01))
    P.append(box((WIN[1] - WIN[0] + 0.16, 0.08, 0.06), loc=(sum(WIN) / 2, Y1 + 0.03, WZ[0] - 0.03), m=band, bev=0.01))
    # RCC roof slab (overhangs the verandah) + chajja edge, columns at the verandah front
    sl = box((X1 - X0 + 0.3, Y1 - Y0 + 0.15 + (YV - Y1), 0.13), loc=((X0 + X1) / 2, (Y0 + YV) / 2 - 0.0, zt + 0.065), m=HM('h_concrete'), bev=0.01)
    P.append(sl)
    for x in (X0 + 0.12, -33.6, X1 - 0.12):
        P.append(box((0.23, 0.23, zt - PL), loc=(x, YV + 0.2, (PL + zt) / 2), m=HM('h_plaster_grey'), bev=0.01))
    P.append(box((X1 - X0, 0.21, 0.3), loc=((X0 + X1) / 2, YV + 0.2, zt - 0.15), m=HM('h_plaster_grey'), bev=0.01))   # inside the columns' faces
    # parapet (brick, plastered grey on the front) with stained top
    zp = zt + 0.13
    P += wall_x(X0 - 0.15, X1 + 0.15, YV - 0.05, zp, zp + 0.6, 0.12, HM('h_plaster_grey'))
    P += wall_x(X0 - 0.15, X1 + 0.15, Y0 - 0.15 + 0.12, zp, zp + 0.6, 0.12, m)
    P += wall_y(Y0 - 0.03, YV - 0.17, X0 - 0.15, zp, zp + 0.6, 0.12, m)      # butt joints between the front and back runs
    P += wall_y(Y0 - 0.03, YV - 0.17, X1 + 0.15 - 0.12, zp, zp + 0.6, 0.12, m)
    # water stains below the slab edge (dark streaks)
    for x in (-35.4, -33.0, -31.8):
        P.append(quad(0.25, 0.5, loc=(x, YV - 0.11, zp + 0.1), rot=(90, 0, 0), m=HM('h_soot_wall'), uv01=False))
    # black water tank on a brick stand + dish + solar
    tc = Vector((-31.9, -23.2, zp))
    P.append(box((1.2, 1.2, 0.35), loc=tc + Vector((0, 0, 0.175)), m=HM('h_brick'), bev=0.01))
    tk = lathe([(0, 0.35), (0.52, 0.35), (0.55, 0.42)] + [(0.55 + (0.012 if k % 2 else 0), 0.42 + k * 0.08) for k in range(1, 11)] +
               [(0.52, 1.35), (0.3, 1.45), (0.15, 1.47), (0.15, 1.53), (0, 1.53)], HM('h_tank'), n=20, loc=tc)
    P.append(tk)
    P.append(sweep([tc + Vector((0.4, 0.3, 0.5)), tc + Vector((0.7, 0.6, 0.3)), tc + Vector((0.7, 0.8, -0.2)), tc + Vector((0.7, 0.8, -3.0))], 0.02, M('plastic_white'), n=6))
    dc = Vector((-35.4, -23.4, zp))
    P.append(rod(dc, dc + Vector((0, 0, 0.9)), 0.02, M('galv'), n=6))
    dish = lathe([(0, 0), (0.15, 0.01), (0.28, 0.05), (0.3, 0.06), (0.29, 0.065), (0, 0.012)], M('white_paint'), n=16)
    dish.data.transform(Matrix.Translation(dc + Vector((0, 0.05, 1.0))) @ Matrix.Rotation(math.radians(-60), 4, 'X'))
    P.append(dish)
    P.append(rod(dc + Vector((0, 0.05, 1.0)), dc + Vector((0, -0.25, 1.15)), 0.008, M('galv'), n=4))
    P.append(kit(props_d.solar_panel_small, (-33.2, -22.6, zp), rz=0))
    return P, zp


def first_floor(zp0):
    """Stage 5: room under construction on the west part of the roof."""
    P = []
    zs = 7.13
    rx0, rx1, ry0, ry1 = X0, -33.2, Y0, Y1
    colm = HM('h_concrete')
    cols = [(rx0 + 0.12, ry0 + 0.12), (rx1 - 0.12, ry0 + 0.12), (rx0 + 0.12, ry1 - 0.12), (rx1 - 0.12, ry1 - 0.12)]
    for (x, y) in cols:
        h = 2.9 if y < -22 else 2.2
        P.append(box((0.23, 0.23, h), loc=(x, y, zs + h / 2), m=colm, bev=0.006))
        for sx in (-1, 1):
            for sy in (-1, 1):
                b0 = Vector((x + sx * 0.07, y + sy * 0.07, zs + h - 0.05))
                tip = b0 + Vector((rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06), rnd.uniform(0.65, 0.95)))
                P.append(sweep([b0, b0.lerp(tip, 0.6) + Vector((rnd.uniform(-0.02, 0.02), 0, 0)), tip], 0.007, M('rebar'), n=4))
    # starter columns (stubs) for the future east room
    for (x, y) in ((-31.32, -23.88), (-31.32, -20.42)):
        P.append(box((0.23, 0.23, 0.45), loc=(x, y, zs + 0.225), m=colm, bev=0.006))
        for sx in (-1, 1):
            for sy in (-1, 1):
                b0 = Vector((x + sx * 0.07, y + sy * 0.07, zs + 0.4))
                P.append(sweep([b0, b0 + Vector((0, 0, 0.7)), b0 + Vector((rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1), 1.05))], 0.007, M('rebar'), n=4))
    nb = HM('h_brick_new')
    # fresh brick walls: west & south full height, north half-built with a window gap, east not started
    P += wall_y(ry0 + 0.23, ry1 - 0.23, rx0, zs, zs + 2.7, T, nb)
    P += wall_x(rx0 + 0.23, rx1 - 0.23, ry0 + T, zs, zs + 2.7, T, nb)
    nw = wall_x(rx0 + 0.23, rx1 - 0.23, ry1, zs, zs + 1.35, T, nb, openings=[(-34.9, -34.2, zs + 0.8, zs + 1.4)])
    P += nw
    # loose bricks, mortar pan and a few bricks on the slab
    for i in range(12):
        P.append(box((0.23, 0.11, 0.075), loc=(rx1 + 0.3 + (i % 4) * 0.24, -22.0 + (i // 4) * 0.12, zs + 0.04 + 0.0), rot=(0, 0, rnd.uniform(-3, 3)), m=HM('h_brick'), bev=0.0))
    P.append(lathe([(0, 0), (0.2, 0.0), (0.27, 0.1), (0.26, 0.105), (0.19, 0.01), (0, 0.01)], M('iron'), n=14, loc=(-32.4, -21.4, zs)))
    P.append(cyl(0.22, 0.03, loc=(-32.4, -21.4, zs + 0.06), m=HM('h_concrete'), n=12))
    # external stair along the west side, up to the roof
    steps = 20
    rise = (zs - G) / steps
    for k in range(steps - 1):     # the top step lies inside the landing slab: skip it (flush tops z-fight)
        y = -18.95 - k * 0.235
        z = G + rise * (k + 1)
        P.append(box((0.9, 0.26, rise + 0.02 if k == 0 else 0.15), loc=(X0 - 0.47, y, z - (rise / 2 + 0.01 if k == 0 else 0.075)), m=HM('h_concrete'), bev=0.008))
    # stair stringer (sloped slab under the steps)
    y_a, y_b = -18.95, -18.95 - (steps - 1) * 0.235
    st = poly_extrude([(y_a + 0.12, G), (y_b - 0.12, zs - 0.15), (y_b - 0.12, zs - 0.0), (y_a + 0.12, G + rise)], 0.88, m=HM('h_concrete'))
    st.data.transform(Matrix.Translation((X0 - 0.91, 0, 0)) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))   # 1 cm inside the steps' sides
    st.data.transform(Matrix.Translation((0, 0, -0.18)))
    P.append(st)
    P.append(box((0.9, 0.9, 0.15), loc=(X0 - 0.47, Y0 + 0.5, zs - 0.078), m=HM('h_concrete'), bev=0.008))   # 3 mm under the roof slab top
    # bamboo ladder leaning on the front
    lb, lt = Vector((-31.6, YV - 1.1, G)), Vector((-31.6, YV - 0.12, zs + 0.7))
    for sx in (-0.22, 0.22):
        P.append(rod(lb + Vector((sx, 0, 0)), lt + Vector((sx * 0.9, 0, 0)), 0.035, M('bamboo'), n=6))
    for k in range(1, 12):
        p = lb.lerp(lt, k / 12.5)
        P.append(rod(p + Vector((-0.21, 0, 0)), p + Vector((0.21, 0, 0)), 0.02, M('bamboo'), n=5))
    return P

# ------------------------------------------------------------------ shared (every stage)


def boundary_wall():
    P = []
    h = G + 1.05
    m = HM('h_brick')
    segs = [((-38.0, -14.0), (-33.15, -14.0)), ((-31.85, -14.0), (-27.0, -14.0)),
            ((-38.0, -18.5), (-38.0, -14.0)), ((-27.0, -18.5), (-27.0, -14.0))]
    for (a, b) in segs:
        if a[1] == b[1]:
            P.append(box((b[0] - a[0], T, 1.15), loc=((a[0] + b[0]) / 2, a[1] - T / 2 * (1 if a[1] > -16 else -1), G - 0.1 + 0.575), m=m, bev=0.006))
        else:
            b1 = b[1] - T   # butt into the street run (it fills y -14.23..-14): overlapping corner faces z-fight
            P.append(box((T, b1 - a[1], 1.15), loc=(a[0] + (T / 2 if a[0] < -30 else -T / 2), (a[1] + b1) / 2, G - 0.1 + 0.575), m=m, bev=0.006))
    # gate pillars
    for x in (-33.15 - 0.17, -31.85 + 0.17):
        P.append(box((0.36, 0.36, 1.45), loc=(x, -14.0 - 0.15, G - 0.1 + 0.725), m=m, bev=0.012))
        P.append(box((0.42, 0.42, 0.06), loc=(x, -14.0 - 0.15, G + 1.38), m=HM('h_concrete'), bev=0.01))
    # old plaster patches clinging to the street face
    return P, segs


def chipped_coping(segs):
    """Brick-on-edge coping; some blocks chipped with Cell Fracture (pieces removed)."""
    import addon_utils
    addon_utils.enable('bl_ext.blender_org.cell_fracture', default_set=False)
    m = HM('h_brick')
    variants = []
    for vi in range(3):
        src = box((0.9, 0.27, 0.09), loc=(0, 0, 0), m=m, bev=0.004)
        src.name = '_cop_src%d' % vi
        before = set(bpy.data.objects)
        for o in bpy.context.scene.objects:
            o.select_set(False)
        src.select_set(True)
        bpy.context.view_layer.objects.active = src
        rs = random.Random(vi)
        # seed points: a cluster at one corner so a chunk breaks off
        try:
            with bpy.context.temp_override(active_object=src, object=src, selected_objects=[src], selected_editable_objects=[src]):
                bpy.ops.object.add_fracture_cell_objects(source={'VERT_OWN'}, source_limit=7, source_noise=0.6, margin=0.0005,
                                                         use_remove_original=True, use_recenter=False, collection_name='')
        except Exception as e:
            print('cell fracture failed', e)
        pieces = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
        if not pieces:
            variants.append(src)
            continue
        # drop the two pieces nearest one top corner -> chips
        corner = Vector((rs.choice((-0.45, 0.45)), rs.choice((-0.13, 0.13)), 0.045))
        pieces.sort(key=lambda p: (p.matrix_world @ (sum((v.co for v in p.data.vertices), Vector()) / len(p.data.vertices)) - corner).length)
        for p in pieces[:1 + vi % 2]:
            bpy.data.objects.remove(p)
        keep = pieces[1 + vi % 2:]
        for p in keep:
            apply_xf(p)
        v = join(keep, '_cop_var%d' % vi)
        variants.append(v)
    P = []
    for (a, b) in segs:
        a, b = Vector((*a, 0)), Vector((*b, 0))
        L = (b - a).length
        n = max(1, round(L / 0.9))
        d = (b - a).normalized()
        ang = math.atan2(d.y, d.x)
        off = Vector((-d.y, d.x, 0)) * (T / 2) * (-1 if (a.y > -16 and abs(d.y) < 0.5) else 1)
        if abs(d.x) < 0.5:
            off = Vector((T / 2 if a.x < -30 else -T / 2, 0, 0))
        else:
            off = Vector((0, -T / 2, 0))
        for i in range(n):
            c = a + d * (L * (i + 0.5) / n) + off + Vector((0, 0, G + 1.05 + 0.045))
            if rnd.random() < 0.35 and variants:
                o = dup(rnd.choice(variants))
            else:
                o = box((0.9, 0.27, 0.09), m=m, bev=0.004)
            sx = (L / n) / 0.9
            o.data.transform(Matrix.Translation(c) @ Matrix.Rotation(ang, 4, 'Z') @ Matrix.Diagonal((sx, 1, 1, 1)))
            P.append(o)
    for v in variants:
        bpy.data.objects.remove(v)
    return P


def creeper(target_wall, seed, length=1.6, rseed=3):
    import addon_utils
    addon_utils.enable('bl_ext.blender_org.ivygen', default_set=False)
    wm = bpy.context.window_manager
    p = wm.ivy_gen_props
    p.randomSeed = rseed; p.maxIvyLength = length; p.ivySize = 0.025; p.maxFloatLength = 0.3; p.maxAdhesionDistance = 0.6
    p.primaryWeight = 0.6; p.randomWeight = 0.35; p.gravityWeight = 0.4; p.adhesionWeight = 0.3; p.branchingProbability = 0.1
    p.leafProbability = 0.45; p.ivyBranchSize = 0.0025; p.ivyLeafSize = 0.04; p.growLeaves = True; p.maxTime = 8.0
    bpy.context.scene.cursor.location = seed
    before = set(bpy.data.objects)
    for o in bpy.context.scene.objects:
        o.select_set(False)
    target_wall.select_set(True)
    bpy.context.view_layer.objects.active = target_wall
    with bpy.context.temp_override(active_object=target_wall, object=target_wall, selected_objects=[target_wall]):
        bpy.ops.curve.ivy_gen(updateIvy=True, defaultIvy=False)
    new = [o for o in bpy.data.objects if o not in before]
    out = []
    for o in new:
        if o.type == 'CURVE':
            # rebuild the stems as light 3-sided tubes (main runs only)
            mw = o.matrix_world
            stems = []
            runs = []
            for sp in o.data.splines:
                pts = [mw @ Vector(p.co[:3]) for p in (sp.points if len(sp.points) else sp.bezier_points)]
                if len(pts) < 3:
                    continue
                L = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))
                runs.append((L, pts))
            runs.sort(key=lambda r: -r[0])
            for L, pts in runs[:16]:
                if L < 0.15:
                    continue
                step = max(1, len(pts) // 7)
                pp = pts[::step]
                if pp[-1] != pts[-1]:
                    pp.append(pts[-1])
                stems.append(sweep(pp, 0.0045 if L > 0.6 else 0.003, M('stem'), n=3, caps=False))
            bpy.data.objects.remove(o)
            if stems:
                out.append(join(stems, 'ivy_stems'))
        elif o.type == 'MESH':
            apply_xf(o)
            # thin the leaves to a web budget (keep ~700 leaves), slightly enlarge the survivors
            bm = bmesh.new(); bm.from_mesh(o.data)
            keep = min(1.0, 380.0 / max(1, len(bm.faces)))
            rr = random.Random(rseed)
            dead = [f for f in bm.faces if rr.random() > keep]
            bmesh.ops.delete(bm, geom=dead, context='FACES')
            for f in bm.faces:
                c = f.calc_center_median()
                for v in f.verts:
                    v.co = c + (v.co - c) * 1.6
            bm.to_mesh(o.data); bm.free()
            o.data.materials.clear(); o.data.materials.append(HM('creeper_leaf'))
            if not o.data.uv_layers:
                o.data.uv_layers.new()
            out.append(o)
    for o in out:
        if o.users_collection and lib.COLL not in o.users_collection:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            lib.COLL.objects.link(o)
    return out


def hand_pump(base=Vector((-36.9, -16.3, G))):
    """India Mark II style hand pump on a concrete apron with drain."""
    P = []
    b = Vector(base)
    green = M('green_paint')
    P.append(cyl(0.75, 0.12, loc=b + Vector((0, 0, 0.04)), m=HM('h_concrete'), n=20, bev=0.02))
    P.append(lathe([(0.66, 0.1), (0.75, 0.1), (0.75, 0.2), (0.68, 0.2)], HM('h_concrete'), n=20, loc=b, closed=True))
    P.append(box((0.22, 0.9, 0.1), loc=b + Vector((0, 0.95, 0.04)), m=HM('h_concrete'), bev=0.02))   # drain channel
    P.append(cyl(0.6, 0.004, loc=b + Vector((0, 0, 0.102)), m=M('water'), n=16))                       # wet apron sheen
    P.append(box((0.3, 0.3, 0.06), loc=b + Vector((0, -0.15, 0.13)), m=green, bev=0.01))
    P.append(cyl(0.085, 0.7, loc=b + Vector((0, -0.15, 0.5)), m=green, n=14, bev=0.01))                # pedestal
    P.append(cyl(0.13, 0.03, loc=b + Vector((0, -0.15, 0.86)), m=green, n=16, bev=0.008))             # flange
    hd = b + Vector((0, -0.15, 0.87))
    P.append(box((0.24, 0.24, 0.42), loc=hd + Vector((0, 0, 0.21)), m=green, bev=0.03, seg=2))         # water tank head
    P.append(cyl(0.14, 0.06, loc=hd + Vector((0, 0, 0.45)), m=green, n=16, bev=0.012))
    P.append(box((0.2, 0.26, 0.16), loc=hd + Vector((0, -0.02, 0.56)), m=green, bev=0.03, seg=2))      # handle housing
    sp = [hd + Vector((0, 0.1, 0.12)), hd + Vector((0, 0.25, 0.1)), hd + Vector((0, 0.36, 0.04)), hd + Vector((0, 0.4, -0.04))]
    P.append(sweep(sp, 0.032, green, n=10))                                                              # spout (+Y)
    hdl = [hd + Vector((0, -0.08, 0.6)), hd + Vector((0, -0.5, 0.75)), hd + Vector((0, -0.95, 0.8)), hd + Vector((0, -1.05, 0.79))]
    P.append(sweep(hdl, 0.022, green, n=8))
    P.append(rod(hd + Vector((0, -0.85, 0.79)), hd + Vector((0, -1.06, 0.79)), 0.028, M('rust'), n=8))
    # rust/water staining on the lower pedestal, a steel bucket under the spout
    P.append(cyl(0.088, 0.12, loc=b + Vector((0, -0.15, 0.22)), m=M('rust'), n=14))
    bk = props_a.steel_bucket(); decimate(bk, 420)
    bk.data.transform(Matrix.Translation(b + Vector((0.02, 0.25, 0.1))))
    P.append(bk)
    return P


def clothesline():
    P = []
    a, b = Vector((-37.55, -18.1, G)), Vector((-37.55, -14.55, G))
    for p in (a, b):
        P.append(rod(p, p + Vector((0, 0, 1.95)), 0.035, M('bamboo'), n=6))
    pts = [a.lerp(b, t) + Vector((0, 0, 1.88 - 0.12 * 4 * t * (1 - t))) for t in [i / 10 for i in range(11)]]
    P.append(sweep(pts, 0.004, M('twine'), n=3))
    clothes = [(0.2, 1.1, 0.9, 'cloth_check'), (0.47, 0.5, 0.5, 'cloth_white'), (0.7, 0.8, 0.7, 'cloth_bag')]
    for t, w, h, mk in clothes:
        top = a.lerp(b, t) + Vector((0, 0, 1.88 - 0.12 * 4 * t * (1 - t)))
        c = quad(h, w, loc=(0, 0, 0), rot=(0, 0, 0), m=M(mk), uv01=False, segs=(4, 5))
        # hang from the line: plane in YZ, folded over the line
        for v in c.data.vertices:
            zz = -abs(v.co.x) - 0.005
            v.co = Vector((0.012 * (1 if v.co.x > 0 else -1) + noise.noise(v.co * 6) * 0.015, v.co.y, zz))
        c.data.transform(Matrix.Translation(top))
        P.append(c)
    return P


def plinth_steps():
    P = []
    pm = HM('h_plinth')
    P.append(box((X1 - X0 + 0.1, YV - Y0 + 0.05, PL - (G - 0.2)), loc=((X0 + X1) / 2, (Y0 + YV) / 2 - 0.025, ((G - 0.2) + PL) / 2), m=pm, bev=0.02))
    P.append(box((X1 - X0, YV - Y1, 0.02), loc=((X0 + X1) / 2, (Y1 + YV) / 2, PL + 0.002), m=HM('h_mudfloor'), bev=0))
    for k, (dy, h) in enumerate(((0.35, 0.3), (0.65, 0.15))):
        P.append(box((1.3, 0.3 + 0.0, h + 0.2), loc=(sum(DOOR) / 2, YV - dy + 0.15, G - 0.2 + (h + 0.2) / 2), m=pm, bev=0.015))
    # dusty skirt: darker band at the base of the plinth
    return P

# ------------------------------------------------------------------ build


def build():
    reset()
    props_b.LOD = 1
    root = bpy.context.scene.collection
    stages = {}
    # ---------- shared
    set_coll('house_shared')
    S = plinth_steps()
    bw, segs = boundary_wall()
    S += bw
    S += chipped_coping(segs)
    west_inner = join([dup(bw[2])], '_ivy_target')
    ivy = creeper(west_inner, Vector((-37.77, -16.9, G + 0.02)), 1.6, 3)
    ivy += creeper(west_inner, Vector((-37.77, -15.2, G + 0.02)), 1.1, 9)
    bpy.data.objects.remove(west_inner)
    S += ivy
    S += hand_pump()
    S += clothesline()
    S += kitchen_struct() + interior_floor() + window_grille(40)
    S.append(kit(props_a.matka_pair, (-35.55, -19.0, PL), rz=15, target=600))
    S.append(kit(props_a.charpai, (-35.4, -16.4, G), rz=78, target=900))
    stages['house_shared'] = S

    # ---------- stage 0
    set_coll('stage_0')
    w, roof = walls_old()
    P = w + door_leaves((28, 0)) + tin_roof(roof) + kitchen_contents(0)
    dw = props_a.dung_cakes_wall(); decimate(dw, 1100)
    dw.data.transform(Matrix.Translation((-27.0 - T, -16.3, G + 0.02)) @ Matrix.Rotation(math.radians(-90), 4, 'Z') @ Matrix.Diagonal((1.0, 1.0, 0.88, 1)))
    P.append(dw)
    P.append(kit(props_b.bicycle_roadster, (-31.2, -17.4, G), rz=-80))
    P.append(kit(lambda: props_a.monobloc('red'), (-34.9, -19.4, PL), rz=160, target=650))
    for i in range(4):
        P.append(props_a.stick((-30.0 + i * 0.05, -20.3, G + 0.17 + 0.02 * i), (-30.1 + i * 0.07, -21.4, G + 0.17), 0.025, bend=0.03))
    stages['stage_0'] = P

    # ---------- stage 1
    set_coll('stage_1')
    w, roof = walls_old()
    P = w + door_leaves((70, 65)) + interior(True) + tin_roof(roof) + kitchen_contents(1)
    dw = props_a.dung_cakes_wall(); decimate(dw, 1100)
    dw.data.transform(Matrix.Translation((-27.0 - T, -16.3, G + 0.02)) @ Matrix.Rotation(math.radians(-90), 4, 'Z') @ Matrix.Diagonal((1.0, 1.0, 0.88, 1)))
    P.append(dw)
    P.append(kit(props_b.bicycle_roadster, (-31.2, -17.4, G), rz=-80))
    P.append(kit(lambda: props_a.monobloc('red'), (-34.9, -19.4, PL), rz=160, target=650))
    P.append(kit(lambda: props_a.monobloc('white'), (-34.2, -19.2, PL), rz=200, target=650))
    P.append(kit(props_d.school_bag, (-35.3, -16.6, G + 0.43), rz=70))
    # LED batten on the front wall above the door, with its wire
    lz = DZ + 0.35
    P.append(box((0.08, 0.06, 0.05), loc=(sum(DOOR) / 2, Y1 + 0.03, lz), m=M('plastic_white'), bev=0.01))
    P.append(lathe([(0, 0), (0.025, 0.0), (0.03, -0.03), (0.026, -0.06), (0.012, -0.075), (0, -0.077)], M('porcelain'), n=10,
                   loc=(sum(DOOR) / 2, Y1 + 0.045, lz - 0.02)))
    P.append(sweep([(sum(DOOR) / 2 + 0.04, Y1 + 0.01, lz), (-32.0, Y1 + 0.01, lz + 0.05), (-31.4, Y1 + 0.01, lz + 0.3)], 0.004, M('plastic_white'), n=3))
    stages['stage_1'] = P

    # ---------- stage 3 / 5
    def stage3(extra):
        P = []
        w, zp = walls_new(3)
        P += w + door_leaves((60, 10)) + interior(True) + verandah_floor(True) + kitchen_contents(3)
        P.append(kit(props_b.motorbike_commuter, (-30.6, -16.2, G), rz=-100, target=1700))
        P.append(kit(lambda: props_a.monobloc('red'), (-35.0, -19.3, PL), rz=160, target=650))
        P.append(kit(lambda: props_a.monobloc('white'), (-34.3, -19.1, PL), rz=200, target=650))
        P.append(kit(props_a.tulsi_chaura, (-33.9, -16.0, G), rz=0, target=900))
        mb = props_d.electric_meter_box()
        mb.data.transform(Matrix.Translation((-32.45, Y1 + 0.025, PL + 1.45)) @ Matrix.Rotation(math.pi, 4, 'Z'))
        # meter faces +Y (out of the front wall): rotated 180 so its front (-Y) points north
        P.append(mb)
        if extra:
            P += first_floor(zp)
            cl = props_d.air_cooler(); decimate(cl, 800)
            cl.data.transform(Matrix.Translation((sum(WIN) / 2, Y1 + 0.36, WZ[0] - 0.05)) @ Matrix.Rotation(math.pi, 4, 'Z'))
            P.append(cl)
            # sand heap and brick stack in the yard
            sh = lathe([(0, 0.75), (0.5, 0.6), (1.0, 0.3), (1.35, 0.03), (1.42, 0.0)], M('sand'), n=18, loc=(-29.2, -15.3, G - 0.02), jit=0.1)
            jitter(sh, 0.04, 1.5); P.append(sh)
            stack = box((1.2, 0.72, 0.6), loc=(-30.0, -18.0, G + 0.3), m=HM('h_brick'), bev=0.01)
            P.append(stack)
            for i in range(10):
                P.append(box((0.23, 0.11, 0.075), loc=(-30.5 + (i % 5) * 0.24, -18.2 + (i // 5) * 0.3, G + 0.64), rot=(0, 0, rnd.uniform(-8, 8)), m=HM('h_brick'), bev=0.0))
        return P
    set_coll('stage_3')
    stages['stage_3'] = stage3(False)
    set_coll('stage_5')
    stages['stage_5'] = stage3(True)
    return stages

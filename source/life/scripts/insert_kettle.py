# blender -b --factory-startup -P insert_kettle.py -- [test F [scale]] | [final] | [save]
import sys, os, math, time, json
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix, noise
import lib
from lib import *
from kmats import M
import insert_common as ic
from insert_common import NB

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
reset()
import random as rnd
rnd.seed(7)
FR = 108
CZ = 0.90                                  # counter top height
VIEW_AZ = 88.0                             # camera looks roughly east, sun 32 deg to the right
DIRV = Vector((math.sin(math.radians(VIEW_AZ)), math.cos(math.radians(VIEW_AZ)), 0))
LEFT = Vector((-DIRV.y, DIRV.x, 0))        # frame-left in world


# ------------------------------------------------------------------ hero materials
def alu_hero():
    m = bpy.data.materials.new('alu_hero')
    nt = m.node_tree; b = NB(nt)
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tc = b.n('ShaderNodeTexCoord')
    P = tc.outputs['Object']
    z = b.sep(P)[2]
    n1 = b.noise(P, 22, 6, 0.6)                    # mottling
    n2 = b.noise(b.comb(b.sep(P)[0], b.sep(P)[1], b.math('MULTIPLY', z, 0.15)), 140, 2, 0.5)  # horizontal wipe streaks
    grime = b.math('MULTIPLY', b.sstep(0.52, 0.72, n1.outputs['Fac']), 0.7)
    base = b.mix(grime, (0.80, 0.79, 0.76, 1), (0.52, 0.50, 0.46, 1))
    # heat tint just above the soot line, soot at the bottom with a ragged edge
    edge = b.math('ADD', z, b.math('MULTIPLY', b.math('SUBTRACT', b.noise(P, 18, 4, 0.6).outputs['Fac'], 0.5), 0.03))
    soot = b.sstep(0.045, 0.02, edge)
    tint = b.math('MULTIPLY', b.sstep(0.02, 0.05, edge), b.sstep(0.10, 0.05, edge))
    base = b.mix(b.math('MULTIPLY', tint, 0.6), base, (0.55, 0.42, 0.26, 1), 'MULTIPLY')
    base = b.mix(soot, base, (0.018, 0.016, 0.015, 1))
    rough = b.maprange(n2.outputs['Fac'], 0.3, 0.7, 0.22, 0.42)
    rough = b.math('ADD', rough, b.math('MULTIPLY', grime, 0.25))
    rough = b.mix(soot, rough, (0.85, 0.85, 0.85, 1))
    metal = b.math('SUBTRACT', 1.0, soot)
    bump = b.n('ShaderNodeBump', Strength=0.08, Distance=0.002, Height=b.noise(P, 90, 3, 0.5).outputs['Fac'])
    b.set(bsdf.inputs['Base Color'], base)
    b.set(bsdf.inputs['Roughness'], rough)
    b.set(bsdf.inputs['Metallic'], metal)
    b.set(bsdf.inputs['Normal'], bump.outputs['Normal'])
    return m


def clay_hero():
    m = bpy.data.materials.new('clay_hero')
    nt = m.node_tree; b = NB(nt)
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    n1 = b.noise(P, 60, 8, 0.65)
    n2 = b.noise(P, 7, 3, 0.5)
    base = b.mix(n1.outputs['Fac'], (0.36, 0.15, 0.08, 1), (0.52, 0.25, 0.13, 1))
    base = b.mix(b.sstep(0.55, 0.7, n2.outputs['Fac']), base, (0.30, 0.17, 0.11, 1))
    b.set(bsdf.inputs['Base Color'], base)
    bsdf.inputs['Roughness'].default_value = 0.9
    bump = b.n('ShaderNodeBump', Strength=0.25, Distance=0.001, Height=n1.outputs['Fac'])
    b.set(bsdf.inputs['Normal'], bump.outputs['Normal'])
    return m


def metal_sheet(name, col=(0.6, 0.6, 0.58), r0=0.3, r1=0.6, grime_col=(0.2, 0.18, 0.15), scale=6):
    m = bpy.data.materials.new(name)
    nt = m.node_tree; b = NB(nt)
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    n1 = b.noise(P, scale, 6, 0.62)
    g = b.sstep(0.45, 0.7, n1.outputs['Fac'])
    b.set(bsdf.inputs['Base Color'], b.mix(g, (*col, 1), (*grime_col, 1)))
    b.set(bsdf.inputs['Roughness'], b.maprange(g, 0, 1, r0, r1))
    bsdf.inputs['Metallic'].default_value = 0.9
    b.set(bsdf.inputs['Normal'], b.n('ShaderNodeBump', Strength=0.05, Distance=0.002, Height=b.noise(P, 120, 2, 0.5).outputs['Fac']).outputs['Normal'])
    return m


def enamel_black():
    m = bpy.data.materials.new('enamel_black')
    nt = m.node_tree; b = NB(nt)
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    d = b.sstep(0.5, 0.75, b.noise(P, 14, 5, 0.6).outputs['Fac'])
    b.set(bsdf.inputs['Base Color'], b.mix(d, (0.03, 0.03, 0.03, 1), (0.16, 0.13, 0.10, 1)))
    b.set(bsdf.inputs['Roughness'], b.maprange(d, 0, 1, 0.35, 0.8))
    return m


def flame_mat():
    m = bpy.data.materials.new('flame')
    nt = m.node_tree; b = NB(nt)
    for nd in list(nt.nodes):
        if nd.type == 'BSDF_PRINCIPLED':
            nt.nodes.remove(nd)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (0.12, 0.35, 1.0, 1); em.inputs['Strength'].default_value = 6
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.4
    mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lw.outputs['Facing'], mx.inputs[0])
    nt.links.new(em.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs['Surface'])
    return m


# ------------------------------------------------------------------ hero geometry
def subsurf(o, lv=2):
    md = o.modifiers.new('ss', 'SUBSURF'); md.levels = lv; md.render_levels = lv
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth()
    return o


def hero_kettle(m):
    S = 1.35
    body = lathe([(0, 0.0), (0.072, 0.0), (0.086, 0.004), (0.093, 0.014), (0.098, 0.05), (0.095, 0.10), (0.08, 0.14), (0.062, 0.163),
                  (0.06, 0.168), (0.057, 0.171), (0.053, 0.171), (0.052, 0.167)], m, n=72)
    # dents: a few soft pushes into the body, one big knock on the front shoulder
    dents = [(Vector((0.05, -0.075, 0.085)), 0.045, 0.006), (Vector((-0.085, 0.03, 0.06)), 0.03, 0.004),
             (Vector((0.02, 0.09, 0.115)), 0.025, 0.003), (Vector((-0.04, -0.07, 0.13)), 0.02, 0.0025)]
    for v in body.data.vertices:
        co = v.co.copy()
        r = Vector((co.x, co.y, 0))
        if r.length < 1e-5:
            continue
        push = 0.0
        for c, rad, dep in dents:
            d = (co - c).length
            if d < rad:
                push += dep * (0.5 + 0.5 * math.cos(math.pi * d / rad))
        push += noise.noise(co * 25) * 0.0012
        v.co = co - r.normalized() * push
    lid = lathe([(0.0005, 0.172), (0.052, 0.172), (0.055, 0.176), (0.044, 0.188), (0.014, 0.194), (0.012, 0.198), (0.013, 0.206),
                 (0.022, 0.21), (0.024, 0.216), (0.016, 0.222), (0.0005, 0.223)], m, n=48)
    sp = [Vector((0.075, 0, 0.045)), Vector((0.11, 0, 0.085)), Vector((0.138, 0, 0.135)), Vector((0.158, 0, 0.172)), Vector((0.168, 0, 0.18))]
    spout = sweep(sp, 0.017, m, n=20, rfun=lambda t: 1 - 0.55 * t, caps=False)
    hp = [Vector((-0.07 * math.cos(math.pi * k / 12), 0.004 * math.sin(math.pi * k / 6), 0.19 + 0.085 * math.sin(math.pi * k / 12))) for k in range(13)]
    handle = sweep(hp, 0.0065, m, n=12)
    lugs = [sweep([Vector((-0.07, 0, 0.19)), Vector((-0.068, 0, 0.165))], 0.006, m, n=10),
            sweep([Vector((0.07, 0, 0.19)), Vector((0.062, 0, 0.162))], 0.006, m, n=10)]
    out = []
    for o in [body, lid, spout, handle] + lugs:
        o.data.transform(Matrix.Scale(S, 4))
        out.append(o)
    k = join(out, 'kettle_hero')
    subsurf(k, 1)
    tip = Vector((0.168, 0, 0.18)) * S
    sdir = (Vector((0.168, 0, 0.18)) - Vector((0.158, 0, 0.172))).normalized()
    return k, tip, sdir


def hero_kulhad(loc, m, rot=(0, 0, 0), s=1.0):
    pr = [(0, 0.0), (0.024, 0.0), (0.026, 0.004), (0.034, 0.07), (0.0345, 0.074), (0.032, 0.075), (0.0305, 0.072), (0.022, 0.007), (0, 0.007)]
    o = lathe([(r * s, z * s) for r, z in pr], m, n=40, loc=loc, rot=rot, jit=0.025)
    return o


def stove():
    P = []
    blk = enamel_black()
    iron = metal_sheet('cast_iron', (0.05, 0.045, 0.04), 0.55, 0.85, (0.18, 0.12, 0.08), 9)
    brass = mat('brass_hero', (0.55, 0.38, 0.16), rough=0.45, metal=1.0)
    P.append(box((0.30, 0.30, 0.065), loc=(0, 0, 0.0325 + 0.012), m=blk, bev=0.01, seg=3))
    for sx in (-1, 1):
        for sy in (-1, 1):
            P.append(cyl(0.012, 0.014, loc=(sx * 0.12, sy * 0.12, 0.007), m=M('rubber'), n=12))
    P.append(cyl(0.05, 0.016, loc=(0, 0, 0.085), m=brass, n=36, bev=0.003))
    P.append(cyl(0.032, 0.008, loc=(0, 0, 0.097), m=iron, n=28))
    P.append(lathe([(0.088, 0.08), (0.1, 0.08), (0.1, 0.092), (0.088, 0.092)], iron, n=40, closed=True))
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.4
        p1 = Vector((math.cos(a) * 0.058, math.sin(a) * 0.058, 0.104)); p2 = Vector((math.cos(a) * 0.098, math.sin(a) * 0.098, 0.096))
        P.append(box((0.046, 0.012, 0.016), loc=(p1 + p2) / 2, rot=(0, 0, math.degrees(a)), m=iron, bev=0.003))
    P.append(cyl(0.02, 0.025, loc=(0, -0.16, 0.04), rot=(90, 0, 0), m=M('plastic_black'), n=20, bev=0.004))
    o = join(P, 'stove_hero')
    # little blue flame cones around the burner
    F = []
    fm = flame_mat()
    for k in range(18):
        a = k * 2 * math.pi / 18
        base = Vector((math.cos(a) * 0.046, math.sin(a) * 0.046, 0.094))
        tipp = base + Vector((math.cos(a) * 0.012, math.sin(a) * 0.012, 0.016 + rnd.uniform(-0.003, 0.003)))
        F.append(rod(base, tipp, 0.004, fm, n=8, r2=0.0006))
    fl = join(F, 'flames')
    return o, fl, 0.104


def patila(loc, m):
    o = lathe([(0, 0.0), (0.11, 0.0), (0.122, 0.01), (0.125, 0.14), (0.13, 0.145), (0.127, 0.148), (0.119, 0.142), (0.116, 0.012), (0, 0.006)], m, n=56, loc=loc)
    return o


def steam_domain(tip, sdir, T_end):
    """Procedural rising steam: animated 4D noise inside a plume envelope bending up from the spout."""
    o = box((0.36, 0.36, 0.46), loc=(0, 0, 0.21), m=None, bev=0)
    o.data.transform(Matrix.Translation(Vector((0, 0, 0))))
    o.location = tip
    o.name = 'Steam'
    m = bpy.data.materials.new('steam_vol')
    nt = m.node_tree
    for nd in list(nt.nodes):
        if nd.type == 'BSDF_PRINCIPLED':
            nt.nodes.remove(nd)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    b = NB(nt)
    T = ic.time_value(nt, 24, 1, 1 + int(T_end * 24), 'T')
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    x, y, z = b.sep(P)
    h = b.math('MAXIMUM', z, 0.0)
    rise = 0.16
    Qz = b.math('SUBTRACT', z, b.math('MULTIPLY', T, rise))
    # meander of the plume centre, advected with the flow
    mn = b.noise(b.comb(0.0, 0.0, b.math('MULTIPLY', Qz, 5.0)), 1.0, 1.0, 0.5, w=b.math('MULTIPLY', T, 0.25))
    mc = b.sep(mn.outputs['Color'])
    amp = b.math('MULTIPLY', h, 0.8)
    jx, jy = sdir.x, sdir.y
    jet = b.math('MULTIPLY', b.math('SUBTRACT', 1.0, b.math('EXPONENT', b.math('MULTIPLY', h, -1 / 0.03))), 0.045)
    # slight drift toward frame-left/away from the sun as it rises (air movement)
    drift = b.math('MULTIPLY', h, 0.45)
    cx = b.math('ADD', b.math('ADD', b.math('MULTIPLY', jet, jx), b.math('MULTIPLY', b.math('SUBTRACT', mc[0], 0.5), amp)), b.math('MULTIPLY', drift, LEFT.x * 0.6 - DIRV.x * 0.3))
    cy = b.math('ADD', b.math('ADD', b.math('MULTIPLY', jet, jy), b.math('MULTIPLY', b.math('SUBTRACT', mc[1], 0.5), amp)), b.math('MULTIPLY', drift, LEFT.y * 0.6 - DIRV.y * 0.3))
    r = b.math('ADD', 0.006, b.math('MULTIPLY', h, 0.42))
    dx = b.math('SUBTRACT', x, cx); dy = b.math('SUBTRACT', y, cy)
    d2 = b.math('DIVIDE', b.math('ADD', b.math('MULTIPLY', dx, dx), b.math('MULTIPLY', dy, dy)), b.math('MULTIPLY', r, r))
    core = b.math('EXPONENT', b.math('MULTIPLY', d2, -1.6))
    # turbulence (advected upward); larger eddies higher up
    Q = b.comb(x, y, Qz)
    tn = b.noise(Q, 14.0, 4.0, 0.62, w=b.math('MULTIPLY', T, 0.7), distortion=0.9)
    wisp = b.sstep(0.42, 0.80, tn.outputs['Fac'])
    tn2 = b.noise(Q, 5.0, 2.0, 0.5, w=b.math('MULTIPLY', T, 0.35))
    puff = b.maprange(tn2.outputs['Fac'], 0.35, 0.65, 0.35, 1.0)
    wmix = b.sstep(0.0, 0.07, h)
    wisp = b.math('ADD', b.math('MULTIPLY', wisp, wmix), b.math('SUBTRACT', 1.0, wmix))
    fin = b.sstep(0.006, 0.03, h)                  # clear vapour gap right at the spout
    fout = b.math('SUBTRACT', 1.0, b.sstep(0.04, 0.30, h))
    dens = b.math('MULTIPLY', core, wisp)
    dens = b.math('MULTIPLY', dens, puff)
    dens = b.math('MULTIPLY', dens, fin)
    dens = b.math('MULTIPLY', dens, fout)
    dens = b.math('MULTIPLY', dens, 70.0)
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Color'].default_value = (0.93, 0.93, 0.94, 1)
    pv.inputs['Anisotropy'].default_value = 0.6
    b.set(pv.inputs['Density'], dens)
    nt.links.new(pv.outputs[0], out.inputs['Volume'])
    o.data.materials.clear(); o.data.materials.append(m)
    return o


# ------------------------------------------------------------------ scene
set_coll('Insert')
ic.world(strength=0.38)
ic.sun(strength=5.0)
ic.render_setup(samples=int(argv[2]) if len(argv) > 2 and argv[0] == 'test' else 128, f0=1, f1=FR, thresh=0.025)

# counter: old steel sheet on a wooden top, front edge toward the camera
steel = metal_sheet('counter_steel', (0.55, 0.55, 0.53), 0.28, 0.65, (0.16, 0.13, 0.1), 4)
cnt = box((1.6, 1.0, 0.04), loc=(0.15, 0.1, CZ - 0.02), m=steel, bev=0.004)
link_wood = box((1.62, 1.02, 0.03), loc=(0.15, 0.1, CZ - 0.055), m=M('wood_dark'), bev=0.004)
box((1.6, 0.03, 0.86), loc=(0.15, -0.42 + 0.1, 0.43), m=M('wood'), bev=0.004)

st, flames, sz = stove()
st.location = (0, 0, CZ); flames.location = (0, 0, CZ)
alu = alu_hero()
kt, tip, sdir = hero_kettle(alu)
KZ = CZ + sz
kt.location = (0, 0, KZ)
KROT = 105.0
kt.rotation_euler = (0, 0, math.radians(KROT))
R = Matrix.Rotation(math.radians(KROT), 3, 'Z')
tipw = Vector((0, 0, KZ)) + R @ tip
sdirw = R @ sdir
# warm glow of the flame on the sooty underside
pl = bpy.data.lights.new('flame_glow', 'POINT'); pl.energy = 0.25; pl.color = (0.3, 0.5, 1.0); pl.shadow_soft_size = 0.04
plo = bpy.data.objects.new('flame_glow', pl); bpy.context.scene.collection.objects.link(plo); plo.location = (0, 0, CZ + 0.098)

steam = steam_domain(tipw, sdirw, FR / 24 + 0.1)

# foreground kulhad stacks (soft), a used kulhad lying on its side
clay = clay_hero()
CAM_D = 1.3
cam_pos0 = Vector((0, 0, KZ + 0.10)) - DIRV * CAM_D + Vector((0, 0, 0.12))
for (fwd, lft, n) in ((0.55, 0.175, 13), (0.61, 0.235, 12), (0.66, 0.13, 9)):
    c = cam_pos0 + DIRV * fwd + LEFT * lft
    for k in range(n):
        hero_kulhad(Vector((c.x + rnd.uniform(-0.002, 0.002), c.y + rnd.uniform(-0.002, 0.002), CZ + k * 0.0145)), clay,
                    rot=(rnd.uniform(-1.5, 1.5), rnd.uniform(-1.5, 1.5), rnd.uniform(0, 360)))
hero_kulhad(cam_pos0 + DIRV * 0.62 + LEFT * 0.02 + Vector((0, 0, 0)) * 0 + Vector((0, 0, -cam_pos0.z + CZ + 0.034)), clay, rot=(90, 0, 40))

# milk pan behind-left, small steel tumblers right
ps = metal_sheet('pan_steel', (0.7, 0.7, 0.68), 0.18, 0.5, (0.3, 0.27, 0.22), 10)
patila(Vector((0.32, 0.30, CZ)), ps)
mk = cyl(0.118, 0.006, loc=(0.32, 0.30, CZ + 0.105), m=mat('milk_tea', (0.55, 0.36, 0.2), rough=0.25), n=48)
for k, (dx, dy) in enumerate(((0.12, -0.32), (0.18, -0.26), (0.08, -0.25))):
    lathe([(0, 0), (0.026, 0), (0.033, 0.1), (0.031, 0.1), (0.024, 0.004), (0, 0.004)], ps, n=36, loc=(dx, dy, CZ))

# ------------------------------------------------------------------ street beyond (soft, hazy)
gm = mat('street_ground', (0.85, 0.78, 0.68), rough=0.95, tex='ground_sand_512.jpg', tile=3.0)
box((120, 120, 0.1), loc=(30, 0, -0.05), m=gm, bev=0)
kit = ic.import_kit(['e_rickshaw', 'handcart_veg', 'bicycle_roadster', 'street_lamp_led', 'plastic_drum_blue', 'motorbike_commuter', 'chai_stall'])
P = {'e_rickshaw': ((7.5, 1.8, 0), 75), 'handcart_veg': ((10.5, -1.6, 0), 120), 'bicycle_roadster': ((5.2, -2.6, 0), 15),
     'street_lamp_led': ((13.0, 4.5, 0), 180), 'plastic_drum_blue': ((4.2, 2.8, 0), 0), 'motorbike_commuter': ((8.8, 4.0, 0), 160),
     'chai_stall': ((3.5, -7.5, 0), 90)}
for nme, (loc, rz) in P.items():
    if nme in kit:
        ic.place(kit[nme], loc, rz)
lw = mat('facade_plaster', (0.78, 0.72, 0.62), rough=0.9, tex='plaster_512.jpg', tile=4.0); br = M('brick'); gp = M('grey_paint'); bl = M('blue_paint')
box((2.0, 26, 6.5), loc=(17.5, 0, 3.25), m=lw, bev=0.02)
box((0.1, 3.0, 2.4), loc=(16.45, -2.0, 1.2), m=gp, bev=0.01)            # shop shutter
dark = mat('shop_dark', (0.025, 0.022, 0.02), rough=0.8)
bulb = mat('bulb', (1, 1, 1), rough=0.3, emit=(1.0, 0.72, 0.42), emit_str=40.0)
for (yc, w, bc) in ((1.0, 2.2, 'yellow_paint'), (5.8, 2.6, 'red_paint'), (-5.6, 2.4, 'blue_paint'), (9.5, 2.0, 'green_paint')):
    box((0.3, w, 2.3), loc=(16.38, yc, 1.15), m=dark, bev=0)
    box((0.06, w + 0.2, 0.55), loc=(16.35, yc, 2.75), m=M(bc), bev=0.01)   # plain painted board, no lettering
    for k in range(rnd.randint(1, 2)):
        sphere(0.035, loc=(16.3, yc + rnd.uniform(-w / 3, w / 3), 2.05 + rnd.uniform(-0.1, 0.1)), m=bulb, seg=12, rings=8)
    for k in range(6):                                                    # hanging steel utensils catch the light
        sphere(0.07, loc=(16.15, yc - w / 2 + 0.25 + k * (w - 0.5) / 5, 2.2 - (k % 2) * 0.2), m=M('steel'), seg=16, rings=10, scl=(1, 1, 0.6))
box((0.1, 2.4, 2.2), loc=(16.45, 3.5, 1.1), m=bl, bev=0.01)
box((0.4, 26, 0.18), loc=(16.5, 0, 3.0), m=M('concrete'), bev=0.01)      # chajja
box((2.5, 12, 9.0), loc=(24, -20, 4.5), m=br, bev=0.02)
box((2.5, 10, 7.5), loc=(20.5, 13, 3.75), m=M('geru'), bev=0.02)
# neem tree to the south-east (backlit leaves sparkle into bokeh)
for k in range(26):
    c = Vector((12.5, 8.0, 5.2)) + Vector((rnd.uniform(-2.5, 2.5), rnd.uniform(-2.5, 2.5), rnd.uniform(-1.3, 1.6)))
    ico(rnd.uniform(0.6, 1.2), loc=c, m=M('leaf_dark') if k % 3 else M('leaf'), sub=2, jit=0.25)
rod(Vector((12.5, 8.0, 0)), Vector((12.3, 7.8, 4.5)), 0.22, M('bark'), n=10, r2=0.15)
# electric poles and sagging wires across the street
poles = [Vector((6.0, 7.0, 0)), Vector((6.5, -9.0, 0)), Vector((15.5, 6.0, 0))]
for p in poles:
    rod(p, p + Vector((0, 0, 8.0)), 0.11, M('concrete'), n=8, r2=0.07)
for (a, bb) in ((0, 1), (0, 2)):
    for k in range(3):
        pa = poles[a] + Vector((0, 0, 7.6 - k * 0.35)); pb = poles[bb] + Vector((0, 0, 7.6 - k * 0.35))
        pts = [pa.lerp(pb, t) - Vector((0, 0, 1.2 * 4 * t * (1 - t))) for t in [i / 12 for i in range(13)]]
        sweep(pts, 0.008, M('rubber'), n=4)
HZ = ic.haze(center=(20, 0, 6), size=(60, 60, 16), density=0.016, aniso=0.65)

# ------------------------------------------------------------------ camera with slow push-in
focus = bpy.data.objects.new('focus', None); bpy.context.scene.collection.objects.link(focus)
focus.location = Vector((0, 0, KZ + 0.12)) - DIRV * 0.09
cam = ic.camera(lens=50, fstop=2.8, focus_obj=focus)
aim = Vector((0, 0, KZ + 0.2)) + LEFT * 0.06
for f, d in ((1, CAM_D), (FR, CAM_D * 0.97)):
    cam.location = aim + (cam_pos0 - aim).normalized() * (cam_pos0 - aim).length * d / CAM_D
    ic.look_at(cam, aim)
    cam.keyframe_insert('location', frame=f)
    cam.keyframe_insert('rotation_euler', frame=f)
for fc in ic._fcurves(cam.animation_data.action):
    for k in fc.keyframe_points:
        k.interpolation = 'SINE'; k.easing = 'EASE_IN_OUT'

if os.environ.get('NOHAZE'):
    bpy.data.objects.remove(HZ)
if os.environ.get('NOSTEAM'):
    bpy.data.objects.remove(steam)
if os.environ.get('NODOF'):
    cam.data.dof.use_dof = False
if os.environ.get('STEAMDBG'):
    sm = bpy.data.materials['steam_vol'].node_tree
    pv = next(n for n in sm.nodes if n.type == 'PRINCIPLED_VOLUME')
    for l in list(pv.inputs['Density'].links): sm.links.remove(l)
    pv.inputs['Density'].default_value = 3.0
if argv and argv[0] == 'save':
    bpy.ops.wm.save_as_mainfile(filepath='/private/tmp/claude-501/s/471600148310/scratchpad/kettle_scene.blend')
elif argv and argv[0] == 'test':
    fs = (argv[1] if len(argv) > 1 else '54').split('-')
    sc = bpy.context.scene
    sc.render.resolution_percentage = int(argv[3]) if len(argv) > 3 else 50
    t = ic.render_frames('/private/tmp/claude-501/s/471600148310/scratchpad/kt', int(fs[0]), int(fs[-1]))
    print('TEST TIME', t)
elif argv and argv[0] == 'final':
    f0 = int(argv[1]) if len(argv) > 1 else 1
    f1 = int(argv[2]) if len(argv) > 2 else FR
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.cycles.samples = 28
    t0 = time.time()
    times = ic.render_frames(os.path.join(ic.INS, 'kettle_frames'), f0, f1)
    json.dump({'frames': len(times), 'total_s': time.time() - t0, 'per_frame': times},
              open(os.path.join(ic.INS, 'kettle_frames', 'timing_%d_%d.json' % (f0, f1)), 'w'))

# blender -b --factory-startup -P insert_handpump.py -- [test F[-F2] samples pct] | [final f0 f1]
import sys, os, math, time, json
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
from mathutils import Vector, Matrix, Euler, noise
import lib
from lib import *
from kmats import M
import insert_common as ic
from insert_common import NB
import random as rnd

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
reset()
rnd.seed(11)
FR = 96
FPS = 24
G = 9.81
VIEW_AZ = 70.0                             # camera looks ENE: sun 42 deg to the right and behind the water
DIRV = Vector((math.sin(math.radians(VIEW_AZ)), math.cos(math.radians(VIEW_AZ)), 0))
LEFT = Vector((-DIRV.y, DIRV.x, 0))


# ------------------------------------------------------------------ materials
def water_mat():
    m = bpy.data.materials.new('water_hero')
    bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (0.9, 0.95, 0.93, 1)
    bs.inputs['Roughness'].default_value = 0.02
    bs.inputs['IOR'].default_value = 1.333
    bs.inputs['Transmission Weight'].default_value = 1.0
    return m


def stream_mat():
    """Falling jet: clear water with aerated white streaks that travel down the column."""
    m = bpy.data.materials.new('stream_water')
    nt = m.node_tree; b = NB(nt)
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (0.92, 0.95, 0.94, 1)
    bs.inputs['IOR'].default_value = 1.333
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    T = ic.time_value(nt, FPS, 1, FR + 1, 'T')
    x, y, z = b.sep(P)
    Q = b.comb(b.math('MULTIPLY', x, 1.0), b.math('MULTIPLY', y, 1.0), b.math('MULTIPLY', b.math('ADD', z, b.math('MULTIPLY', T, 1.8)), 0.35))
    n = b.noise(Q, 70, 5, 0.6, distortion=0.6)
    wh = b.sstep(0.50, 0.70, n.outputs['Fac'])
    b.set(bs.inputs['Transmission Weight'], b.maprange(wh, 0, 1, 1.0, 0.45))
    b.set(bs.inputs['Roughness'], b.maprange(wh, 0, 1, 0.02, 0.3))
    return m


def aerated_mat():
    """White-water where the jet plunges in: mostly scattering, a little refraction."""
    m = bpy.data.materials.new('aerated')
    nt = m.node_tree; b = NB(nt)
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (0.82, 0.85, 0.85, 1)
    bs.inputs['Roughness'].default_value = 0.3
    bs.inputs['IOR'].default_value = 1.333
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    T = ic.time_value(nt, FPS, 1, FR + 1, 'T')
    n = b.noise(b.comb(b.sep(P)[0], b.sep(P)[1], b.math('ADD', b.sep(P)[2], b.math('MULTIPLY', T, 0.3))), 90, 4, 0.6)
    b.set(bs.inputs['Transmission Weight'], b.maprange(n.outputs['Fac'], 0.42, 0.7, 0.92, 0.3))
    return m


def paint_green():
    m = bpy.data.materials.new('mk2_green')
    nt = m.node_tree; b = NB(nt)
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    x, y, z = b.sep(P)
    chip = b.sstep(0.62, 0.66, b.noise(P, 26, 8, 0.65).outputs['Fac'])
    mott = b.noise(P, 9, 4, 0.6).outputs['Fac']
    green = b.mix(mott, (0.025, 0.20, 0.07, 1), (0.05, 0.30, 0.10, 1))
    rust = b.mix(b.noise(P, 60, 3, 0.6).outputs['Fac'], (0.20, 0.08, 0.03, 1), (0.35, 0.16, 0.06, 1))
    # wet streaks running down from the spout / dust lower down
    wet = b.sstep(0.55, 0.75, b.noise(b.comb(b.math('MULTIPLY', x, 3.0), b.math('MULTIPLY', y, 3.0), b.math('MULTIPLY', z, 0.3)), 14, 3, 0.5).outputs['Fac'])
    col = b.mix(chip, green, rust)
    col = b.mix(b.math('MULTIPLY', wet, 0.4), col, (0.0, 0.0, 0.0, 1), 'MULTIPLY')
    b.set(bs.inputs['Base Color'], col)
    r = b.maprange(chip, 0, 1, 0.38, 0.8)
    b.set(bs.inputs['Roughness'], b.math('SUBTRACT', r, b.math('MULTIPLY', wet, 0.25)))
    b.set(bs.inputs['Normal'], b.n('ShaderNodeBump', Strength=0.25, Distance=0.002, Height=chip).outputs['Normal'])
    return m


def wet_concrete(name='wet_concrete', base=(0.42, 0.40, 0.37), scale=1.0):
    m = bpy.data.materials.new(name)
    nt = m.node_tree; b = NB(nt)
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    ti = b.n('ShaderNodeTexImage'); ti.image = img('concrete_512.jpg')
    mp = b.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.2 * scale, 2.2 * scale, 2.2 * scale)
    nt.links.new(P, mp.inputs['Vector']); nt.links.new(mp.outputs[0], ti.inputs['Vector'])
    puddle = b.sstep(0.47, 0.56, b.noise(P, 3.5 * scale, 5, 0.55).outputs['Fac'])
    damp = b.sstep(0.3, 0.6, b.noise(P, 1.5 * scale, 3, 0.5).outputs['Fac'])
    wetc = b.mix(1.0, ti.outputs['Color'], (*base, 1), 'MULTIPLY')
    darker = b.mix(b.math('MAXIMUM', puddle, b.math('MULTIPLY', damp, 0.7)), wetc, b.mix(1.0, wetc, (0.45, 0.45, 0.45, 1), 'MULTIPLY'))
    b.set(bs.inputs['Base Color'], darker)
    rough = b.maprange(b.math('MAXIMUM', puddle, b.math('MULTIPLY', damp, 0.6)), 0, 1, 0.75, 0.04)
    b.set(bs.inputs['Roughness'], rough)
    bump = b.n('ShaderNodeBump', Strength=0.3, Distance=0.003, Height=b.noise(P, 40 * scale, 6, 0.6).outputs['Fac'])
    # puddles are flat
    bs_n = b.n('ShaderNodeBump', Distance=0.003, Height=b.noise(P, 40 * scale, 6, 0.6).outputs['Fac'])
    b.set(bs_n.inputs['Strength'], b.maprange(puddle, 0, 1, 0.3, 0.0))
    b.set(bs.inputs['Normal'], bs_n.outputs['Normal'])
    return m


def bucket_steel():
    m = bpy.data.materials.new('bucket_steel')
    nt = m.node_tree; b = NB(nt)
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    P = b.n('ShaderNodeTexCoord').outputs['Object']
    x, y, z = b.sep(P)
    brush = b.noise(b.comb(b.math('MULTIPLY', x, 0.2), b.math('MULTIPLY', y, 0.2), b.math('MULTIPLY', z, 30.0)), 30, 2, 0.5).outputs['Fac']
    g = b.sstep(0.5, 0.72, b.noise(P, 12, 5, 0.6).outputs['Fac'])
    b.set(bs.inputs['Base Color'], b.mix(g, (0.75, 0.75, 0.73, 1), (0.42, 0.40, 0.37, 1)))
    b.set(bs.inputs['Roughness'], b.math('ADD', b.maprange(brush, 0.3, 0.7, 0.12, 0.28), b.math('MULTIPLY', g, 0.25)))
    bs.inputs['Metallic'].default_value = 1.0
    return m


# ------------------------------------------------------------------ geometry
def smooth(o, lv=1):
    if lv:
        md = o.modifiers.new('ss', 'SUBSURF'); md.levels = lv; md.render_levels = lv
    o.data.shade_smooth()
    return o


def tube(pts, r_out, r_in, m, n=28):
    """Hollow pipe along pts with an annular lip at the end."""
    a = sweep(pts, r_out, m, n=n, caps=False)
    bi = sweep(pts, r_in, m, n=n, caps=False)
    bm = bmesh.new(); bm.from_mesh(bi.data)
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(bi.data); bm.free()
    # lip ring at the mouth
    p1, p0 = pts[-1], pts[-2]
    d = (p1 - p0).normalized()
    q = d.to_track_quat('Z', 'Y')
    lip = lathe([(r_in, 0), (r_out, 0)], m, n=n)
    lip.data.transform(Matrix.Translation(p1) @ q.to_matrix().to_4x4())
    back = lathe([(0.0005, 0), (r_in, 0)], M('plastic_black'), n=n)   # dark interior plug a little inside
    back.data.transform(Matrix.Translation(p1 - d * 0.06) @ q.to_matrix().to_4x4() @ Matrix.Rotation(math.pi, 4, 'X'))
    return [a, bi, lip, back]


def pump(green):
    P = []
    P.append(smooth(cyl(0.085, 0.72, loc=(0, 0, 0.12 + 0.36), m=green, n=32, bev=0.004), 0))
    P.append(smooth(cyl(0.135, 0.03, loc=(0, 0, 0.85), m=green, n=40, bev=0.006), 0))
    for k in range(6):                                              # flange bolts
        a = k * math.pi / 3
        P.append(smooth(cyl(0.012, 0.022, loc=(math.cos(a) * 0.112, math.sin(a) * 0.112, 0.875), m=green, n=8, bev=0.003), 0))
    head = box((0.24, 0.24, 0.42), loc=(0, 0, 0.87 + 0.21), m=green, bev=0.02, seg=3)
    P.append(smooth(head, 0))
    P.append(smooth(cyl(0.145, 0.05, loc=(0, 0, 1.31), m=green, n=40, bev=0.01), 0))
    P.append(smooth(box((0.2, 0.28, 0.17), loc=(0, -0.02, 1.42), m=green, bev=0.025, seg=3), 0))
    # spout: out of the head toward +Y, bending down
    sp = [Vector((0, 0.10, 1.00)), Vector((0, 0.20, 0.99)), Vector((0, 0.29, 0.965)), Vector((0, 0.345, 0.925)), Vector((0, 0.37, 0.88))]
    P += tube(sp, 0.032, 0.024, green)
    P.append(smooth(lathe([(0.032, 0), (0.045, 0.004), (0.045, 0.018), (0.032, 0.022)], green, n=28,
                          loc=sp[0] + Vector((0, 0.025, 0)), rot=(-90, 0, 0)), 0))
    mouth = sp[-1]
    d = (sp[-1] - sp[-2]).normalized()
    return join(P, 'pump'), mouth, d


def platform():
    wc = wet_concrete()
    P = []
    P.append(lathe([(0, 0.12), (0.62, 0.12), (0.66, 0.135), (0.74, 0.14), (0.78, 0.12), (0.8, 0.0), (0, 0)], wc, n=72))
    # broken-brick edging and a drain channel toward the camera-right
    br = M('brick')
    for k in range(34):
        a = k * 2 * math.pi / 34 + rnd.uniform(-0.02, 0.02)
        c = Vector((math.cos(a) * 0.86, math.sin(a) * 0.86, 0.035))
        P.append(box((0.22, 0.1, 0.07), loc=c, rot=(rnd.uniform(-3, 3), rnd.uniform(-3, 3), math.degrees(a) + 90 + rnd.uniform(-6, 6)), m=br, bev=0.012, seg=2))
    o = join(P, 'platform')
    o.data.shade_smooth()
    return o


def bucket(loc, m):
    pr = [(0, 0.0), (0.118, 0.0), (0.122, 0.006), (0.124, 0.02), (0.158, 0.29), (0.164, 0.296), (0.166, 0.302), (0.162, 0.306),
          (0.155, 0.298), (0.152, 0.29), (0.117, 0.024), (0.112, 0.012), (0, 0.012)]
    o = lathe(pr, m, n=72, loc=loc)
    for v in o.data.vertices:                                       # one old dent
        dv = v.co - (Vector(loc) + Vector((0.13, -0.08, 0.15)))
        if dv.length < 0.06:
            r = Vector((v.co.x - loc[0], v.co.y - loc[1], 0))
            v.co -= r.normalized() * 0.006 * (0.5 + 0.5 * math.cos(math.pi * dv.length / 0.06))
    o.data.shade_smooth()
    # bail handle lying down to one side
    hp = [Vector(loc) + Vector((0.162 * math.cos(a), 0.162 * math.sin(a), 0.27 - 0.02 * math.sin(a * 2))) for a in [math.pi * (0.0 + k / 16) for k in range(17)]]
    hd = sweep(hp, 0.0035, m, n=8)
    for p in (hp[0], hp[-1]):
        cyl(0.012, 0.016, loc=p, rot=(0, 90, 0), m=m, n=12)
    return o


# ------------------------------------------------------------------ animated water
class Water:
    """Jet from the spout into the bucket; vertex positions are rewritten each frame."""
    NR, NA = 90, 24

    def __init__(self, mouth, d, level_z, bucket_c, wm, am, sm):
        self.mouth, self.d, self.lz, self.bc = mouth, d, level_z, bucket_c
        self.v0 = 1.05
        self.r0 = 0.0215
        me = bpy.data.meshes.new('stream')
        bm = bmesh.new()
        rings = [[bm.verts.new((0, 0, 0)) for _ in range(self.NA)] for _ in range(self.NR)]
        for k in range(self.NR - 1):
            for i in range(self.NA):
                j = (i + 1) % self.NA
                bm.faces.new([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]])
        bm.to_mesh(me); bm.free()
        self.stream = bpy.data.objects.new('stream', me); lib.link(self.stream)
        me.materials.append(sm); me.shade_smooth()
        # water surface in the bucket (radial grid)
        me2 = bpy.data.meshes.new('surface')
        bm = bmesh.new()
        self.NRs, self.NAs = 40, 96
        self.rad = 0.149
        ctr = bm.verts.new((0, 0, 0))
        rr = [[bm.verts.new((0, 0, 0)) for _ in range(self.NAs)] for _ in range(self.NRs)]
        for i in range(self.NAs):
            bm.faces.new([ctr, rr[0][i], rr[0][(i + 1) % self.NAs]])
        for k in range(self.NRs - 1):
            for i in range(self.NAs):
                j = (i + 1) % self.NAs
                bm.faces.new([rr[k][i], rr[k + 1][i], rr[k + 1][j], rr[k][j]])
        bm.to_mesh(me2); bm.free()
        self.surf = bpy.data.objects.new('surface', me2); lib.link(self.surf)
        me2.materials.append(wm); me2.shade_smooth()
        # white water at the plunge point
        self.foam = ico(0.024, loc=(0, 0, 0), m=am, sub=3)
        self.foam.name = 'foam'
        self.foam.data.shade_smooth()
        self.foam_base = [v.co.copy() for v in self.foam.data.vertices]
        # floating bubbles drifting away from the plunge point
        bmat = bpy.data.materials.new('bubble')
        bb = next(n for n in bmat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bb.inputs['Base Color'].default_value = (0.9, 0.92, 0.92, 1); bb.inputs['Roughness'].default_value = 0.1
        bb.inputs['Transmission Weight'].default_value = 0.6; bb.inputs['IOR'].default_value = 1.1
        rs2 = rnd.Random(9)
        self.bub = []
        for k in range(36):
            o = sphere(1.0, loc=(0, 0, 0), m=bmat, seg=10, rings=6)
            o.data.shade_smooth()
            self.bub.append((o, rs2.uniform(0, 2 * math.pi), rs2.uniform(0, 1), rs2.uniform(0.0012, 0.003), rs2.uniform(0.25, 0.6)))
        # droplets: fixed pool of small spheres, positions per frame
        self.drops = []
        for k in range(100):
            o = ico(1.0, loc=(0, 0, 0), m=wm, sub=2)
            o.data.shade_smooth()
            o.name = 'drop_%02d' % k
            self.drops.append(o)
        rs = rnd.Random(5)
        self.dspec = []
        for k in range(len(self.drops)):
            t0 = rs.uniform(-0.6, 0.1)
            ang = rs.uniform(0, 2 * math.pi)
            sp = rs.uniform(0.4, 1.3)
            up = rs.uniform(0.8, 1.8)
            r = rs.uniform(0.002, 0.005)
            self.dspec.append((t0, ang, sp, up, r))

    def flow(self, t):
        """Gush strength: hand-pump strokes ~0.9 s apart, never fully stopping."""
        ph = (t * 1.1) % 1.0
        return 0.78 + 0.22 * math.sin(2 * math.pi * ph) + 0.05 * noise.noise(Vector((t * 3.0, 0.3, 0.7)))

    def path(self, s_t, t):
        q = self.flow(t - s_t)                          # water at this point left the spout s_t seconds ago
        v0 = self.d * (self.v0 * (0.85 + 0.25 * q))
        p = self.mouth + v0 * s_t + Vector((0, 0, -0.5 * G * s_t * s_t))
        v = v0 + Vector((0, 0, -G * s_t))
        return p, v, q

    def update(self, frame):
        t = (frame - 1) / FPS
        # time of flight to the water level
        vz0 = self.d.z * self.v0
        dz = self.mouth.z - self.lz
        tf = (vz0 + math.sqrt(vz0 * vz0 + 2 * G * dz)) / G + 0.012
        me = self.stream.data
        co = []
        hit = None
        for k in range(self.NR):
            u = k / (self.NR - 1)
            s_t = tf * (u ** 1.15)
            p, v, q = self.path(s_t, t)
            vn = v.normalized()
            side = vn.cross(Vector((0, 0, 1))).normalized() if abs(vn.z) < 0.999 else Vector((1, 0, 0))
            up = side.cross(vn).normalized()
            rr = self.r0 * math.sqrt(self.v0 / max(v.length, 0.3)) * (0.8 + 0.3 * q)
            # surface ripples that travel with the water (sampled in Lagrangian time s_t - t)
            for i in range(self.NA):
                a = 2 * math.pi * i / self.NA
                lag = (t - s_t)
                n1 = noise.noise(Vector((math.cos(a) * 0.8, math.sin(a) * 0.8, lag * 14.0)))
                n2 = noise.noise(Vector((math.cos(a) * 2.5 + 3, math.sin(a) * 2.5, lag * 23.0)))
                grow = 0.45 + 1.7 * u                    # surface gets rougher as it falls
                rad = rr * (1 + 0.22 * grow * n1 + 0.12 * grow * n2)
                if k == 0:
                    rad = self.r0 * 0.98
                wob = (side * noise.noise(Vector((lag * 5.0, 1.3, 0))) + up * noise.noise(Vector((lag * 5.0, 7.1, 0)))) * 0.007 * u
                co.append(p + wob + (side * math.cos(a) + up * math.sin(a)) * rad)
            hit = p
        me.vertices.foreach_set('co', [c for v in co for c in v])
        me.update()
        # bucket surface: rings spreading from the plunge point + slosh
        hp = Vector((hit.x, hit.y))
        c = Vector((self.bc.x, self.bc.y))
        sco = [self.bc.x, self.bc.y, self.lz + self.height(c, hp, t)]
        for k in range(self.NRs):
            rk = self.rad * ((k + 1) / self.NRs)
            for i in range(self.NAs):
                a = 2 * math.pi * i / self.NAs
                pt = c + Vector((math.cos(a), math.sin(a))) * rk
                sco += [pt.x, pt.y, self.lz + self.height(pt, hp, t) * (1 - (rk / self.rad) ** 8 * 0.6)]
        self.surf.data.vertices.foreach_set('co', sco)
        self.surf.data.update()
        # foam blob churning at the plunge point
        q = self.flow(t - tf)
        for v, b0 in zip(self.foam.data.vertices, self.foam_base):
            n = noise.noise(b0 * 3.0 + Vector((0, 0, t * 6.0)))
            v.co = Vector((b0.x * 1.4, b0.y * 1.4, b0.z * 0.4)) * (1 + 0.7 * n) * (0.8 + 0.35 * q)
        self.foam.data.update()
        self.foam.location = Vector((hit.x, hit.y, self.lz + 0.002))
        for o, a0, ph, r, spd in self.bub:
            u = (t * spd + ph) % 1.0
            a = a0 + 0.6 * math.sin(t * 0.7 + ph * 6)
            dd = 0.012 + 0.09 * u
            bp = Vector((hit.x, hit.y)) + Vector((math.cos(a), math.sin(a))) * dd
            if (bp - c).length > self.rad - 0.004:
                o.hide_render = True
                continue
            o.hide_render = False
            o.location = Vector((bp.x, bp.y, self.lz + self.height(bp, hp, t)))
            sc_ = r * min(1.0, (1 - u) * 4)
            o.scale = (sc_, sc_, sc_ * 0.6)
        # droplets: ballistic from the plunge point, hidden outside their flight
        for o, (t0, ang, sp, up, r) in zip(self.drops, self.dspec):
            tt = (t - t0) % 0.7 if t0 < t else -1
            if tt < 0:
                o.hide_render = True
                continue
            cyc = int((t - t0) // 0.7)
            ang = ang + cyc * 2.39996
            sp = sp * (0.7 + 0.6 * ((math.sin(cyc * 12.9898 + ang * 78.233) * 43758.5453) % 1.0))
            up = up * (0.75 + 0.5 * ((math.sin(cyc * 39.346 + sp * 11.135) * 24634.6345) % 1.0))
            v0 = Vector((math.cos(ang) * sp * 0.6, math.sin(ang) * sp * 0.6, up * 0.9))
            p = Vector((hit.x, hit.y, self.lz + 0.01)) + v0 * tt + Vector((0, 0, -0.5 * G * tt * tt))
            v = v0 + Vector((0, 0, -G * tt))
            inside = (Vector((p.x, p.y)) - c).length < self.rad
            if p.z < self.lz and inside:
                o.hide_render = True
                continue
            if p.z < 0.12:                                    # landed on the platform
                o.hide_render = True
                continue
            o.hide_render = False
            o.location = p
            stretch = 1 + min(v.length * 0.022 * FPS * 0.5, 3.0) * 0.25
            o.rotation_euler = v.normalized().to_track_quat('Z', 'Y').to_euler()
            o.scale = (r, r, r * stretch)

    def height(self, p, hp, t):
        d = (p - hp).length
        h = 0.0
        h += 0.006 * math.exp(-d / 0.08) * math.sin(d * 140 - t * 34)
        h += 0.004 * math.exp(-d / 0.15) * math.sin(d * 75 - t * 21 + 1.3)
        h += 0.0015 * math.sin(p.x * 30 + t * 4.0) * math.sin(p.y * 26 - t * 3.1)
        h -= 0.010 * math.exp(-(d / 0.02) ** 2)                # plunge crater
        h += 0.0025 * noise.noise(Vector((p.x * 40, p.y * 40, t * 2.5)))
        h += 0.0012 * noise.noise(Vector((p.x * 110, p.y * 110, t * 6.0)))
        return h


# ------------------------------------------------------------------ scene
set_coll('Insert')
ic.world(strength=0.6)
ic.sun(strength=4.2)
ic.render_setup(samples=96, f0=1, f1=FR, thresh=0.03)
gm = mat('yard_ground', (0.8, 0.72, 0.62), rough=0.95, tex='ground_mud_512.jpg', tile=1.6)
box((60, 60, 0.1), loc=(0, 0, -0.05), m=gm, bev=0)
# damp dark patch around the platform
dm = wet_concrete('damp_mud', (0.30, 0.24, 0.18), 0.6)
cyl(1.6, 0.004, loc=(0.4, 0.5, 0.0), m=dm, n=48)
platform()
green = paint_green()
PUMP_ROT = math.degrees(math.atan2(-DIRV.x, DIRV.y)) + 180 - 62      # spout swung toward frame-left, three-quarter view
pu, mouth, sd = pump(green)
pu.rotation_euler = (0, 0, math.radians(PUMP_ROT))
R = Matrix.Rotation(math.radians(PUMP_ROT), 3, 'Z')
mouth = R @ mouth; sd = R @ sd
bst = bucket_steel()
v0 = sd * 1.05
vz0 = sd.z * 1.05
BZ0 = 0.12 + 0.15
LEVEL = BZ0 + 0.272
tf = (vz0 + math.sqrt(vz0 * vz0 + 2 * G * (mouth.z - LEVEL))) / G
hit = mouth + v0 * tf
bc = Vector((hit.x, hit.y, 0)) + (Vector((hit.x, hit.y, 0)) - Vector((0, 0, 0))).normalized() * 0.03
bucket((bc.x, bc.y, BZ0), bst)
for k in range(2):
    box((0.23, 0.11, 0.075), loc=(bc.x + (k - 0.5) * 0.05, bc.y + (k - 0.5) * 0.04, 0.12 + 0.0375 + k * 0.075), rot=(0, 0, rnd.uniform(0, 180)), m=M('brick'), bev=0.008, seg=2)
for k in range(2):
    box((0.23, 0.11, 0.075), loc=(bc.x - 0.04 + k * 0.08, bc.y + 0.06 - k * 0.1, 0.12 + 0.0375), rot=(0, 0, 90 + rnd.uniform(-10, 10)), m=M('brick'), bev=0.008, seg=2)
W = Water(mouth, sd, LEVEL, Vector((bc.x, bc.y, LEVEL)), water_mat(), aerated_mat(), stream_mat())

# yard beyond: boundary wall, charpai, clothes, matka, all soft in the bokeh
kit = ic.import_kit(['charpai', 'matka_pair', 'bicycle_roadster', 'tulsi_chaura'])
spots = {'charpai': (4.5, 1.6, 20), 'matka_pair': (2.4, -1.4, 200), 'plastic_drum_blue': (1.7, 1.2, 0),
         'bicycle_roadster': (3.6, -2.6, 70), 'tulsi_chaura': (6.0, -1.0, 0)}
for nme, (a, b2, rz) in spots.items():
    if nme in kit:
        ic.place(kit[nme], DIRV * a + LEFT * b2, rz)
wb = M('brick'); pl = M('limewash')
# one continuous limewashed boundary wall with a geru dado and a brick coping (alternating 2.6 m brick / limewash boxes
# blurred into flat red and white blocks that read as placeholders)
WROT = (0, 0, VIEW_AZ * -1 + 90)
box((0.24, 18.2, 1.55), loc=DIRV * 7.5 + Vector((0, 0, 0.775)), rot=WROT, m=pl, bev=0.02)
box((0.02, 18.2, 0.62), loc=DIRV * (7.5 - 0.13) + Vector((0, 0, 0.31)), rot=WROT, m=M('geru'), bev=0.004)
box((0.30, 18.3, 0.08), loc=DIRV * 7.5 + Vector((0, 0, 1.59)), rot=WROT, m=wb, bev=0.01)
box((7, 0.24, 3.0), loc=DIRV * 11 + LEFT * 4 + Vector((0, 0, 1.5)), rot=(0, 0, -VIEW_AZ), m=M('h_plaster_green') if 'h_plaster_green' in bpy.data.materials else pl, bev=0.02)
for k in range(18):
    c = DIRV * 12 + LEFT * -5 + Vector((rnd.uniform(-2, 2), rnd.uniform(-2, 2), 4.0 + rnd.uniform(-1, 1.5)))
    ico(rnd.uniform(0.7, 1.3), loc=c, m=M('leaf_dark') if k % 3 else M('leaf'), sub=2, jit=0.25)
rod(DIRV * 12 + LEFT * -5, DIRV * 12 + LEFT * -5 + Vector((0, 0, 3.5)), 0.2, M('bark'), n=10, r2=0.14)
pts = [DIRV * 3 + LEFT * (2.5 - 5 * t) + Vector((0, 0, 1.9 - 0.25 * 4 * t * (1 - t))) for t in [i / 10 for i in range(11)]]
sweep(pts, 0.004, M('twine'), n=3)
# washing on the line: draped, not flat (a hard-edged flat rectangle this close to the lens blurs into a solid block of colour)
for t, w, h, mk, ph in ((0.3, 0.8, 0.7, 'cloth_check', 0.0), (0.6, 0.6, 0.55, 'cloth_white', 1.7)):
    p = DIRV * 3 + LEFT * (2.5 - 5 * t) + Vector((0, 0, 1.9 - 0.25 * 4 * t * (1 - t) - h / 2))
    cl = quad(w, h, loc=(0, 0, 0), rot=(0, 0, 0), m=M(mk), uv01=False, segs=(14, 12))
    for vt in cl.data.vertices:
        x, y = vt.co.x / w, vt.co.y / h                  # -0.5..0.5; y = 0.5 is the line
        hang = 0.5 - y                                  # 0 at the line, 1 at the hem
        vt.co.z += (0.035 * math.sin(x * 17 + ph) + 0.015 * math.sin(x * 41 + ph * 2)) * (0.3 + hang)   # folds, deeper toward the hem
        vt.co.y += 0.05 * (2 * abs(x)) ** 2 * max(0.0, hang - 0.6) / 0.4 - 0.02 * (1 - (2 * x) ** 2) * (1 - hang)   # corners lift, top sags with the line
    cl.data.transform(Matrix.Translation(p) @ Euler([math.radians(a) for a in (90, 0, VIEW_AZ * -1 + 180)], 'XYZ').to_matrix().to_4x4())
    cl.data.update()
HZ = ic.haze(center=(0, 0, 5), size=(50, 50, 12), density=0.010, aniso=0.6)

# camera: low, three-quarter on the spout and bucket, handle above frame
focus = bpy.data.objects.new('focus', None); bpy.context.scene.collection.objects.link(focus)
mid = mouth.lerp(Vector((hit.x, hit.y, LEVEL)), 0.45)
focus.location = mid
cam = ic.camera(lens=40, fstop=2.4, focus_obj=focus)
CAM_D = 1.3
aim = mid + Vector((0, 0, -0.01))
cpos0 = aim - DIRV * CAM_D + Vector((0, 0, 0.26))
for f, s in ((1, 1.0), (FR, 0.985)):
    cam.location = aim + (cpos0 - aim) * s + LEFT * (0.012 * (f > 1))
    ic.look_at(cam, aim)
    cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f)
for fc in ic._fcurves(cam.animation_data.action):
    for k in fc.keyframe_points:
        k.interpolation = 'SINE'; k.easing = 'EASE_IN_OUT'


def pre(scene, *a):
    W.update(scene.frame_current)


bpy.app.handlers.frame_change_pre.append(pre)

if os.environ.get('NOHAZE'):
    bpy.data.objects.remove(HZ)
if argv and argv[0] == 'save':
    W.update(48)
    bpy.ops.wm.save_as_mainfile(filepath='/private/tmp/claude-501/s/471600148310/scratchpad/pump_scene.blend')
elif argv and argv[0] == 'test':
    fs = (argv[1] if len(argv) > 1 else '48').split('-')
    sc = bpy.context.scene
    sc.cycles.samples = int(argv[2]) if len(argv) > 2 else 64
    sc.render.resolution_percentage = int(argv[3]) if len(argv) > 3 else 50
    t = ic.render_frames('/private/tmp/claude-501/s/471600148310/scratchpad/hp', int(fs[0]), int(fs[-1]))
    print('TEST TIME', t)
elif argv and argv[0] == 'final':
    f0 = int(argv[1]) if len(argv) > 1 else 1
    f1 = int(argv[2]) if len(argv) > 2 else FR
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.cycles.samples = 28
    t0 = time.time()
    times = ic.render_frames(os.path.join(ic.INS, 'handpump_frames'), f0, f1)
    json.dump({'frames': len(times), 'total_s': time.time() - t0, 'per_frame': times},
              open(os.path.join(ic.INS, 'handpump_frames', 'timing_%d_%d.json' % (f0, f1)), 'w'))

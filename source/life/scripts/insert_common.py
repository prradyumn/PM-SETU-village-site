"""Shared helpers for the pre-rendered photographic inserts (kettle, handpump)."""
import os, math, time
import bpy
from mathutils import Vector
import lib
from lib import SUN_DIR, LIFE

SUN_COL = (1.0, 0.7, 0.46)
INS = os.path.join(LIFE, 'inserts')


# ------------------------------------------------------------------ node helpers
class NB:
    """Tiny node-graph builder for shader trees."""
    def __init__(self, nt):
        self.nt = nt
        self.x = -1600

    def n(self, typ, **inputs):
        nd = self.nt.nodes.new(typ)
        nd.location = (self.x, 0)
        self.x += 40
        for k, v in inputs.items():
            self.set(nd.inputs[k], v)
        return nd

    def set(self, sock, v):
        if hasattr(v, 'bl_idname') or isinstance(v, bpy.types.NodeSocket):
            self.nt.links.new(v, sock)
        elif isinstance(v, bpy.types.Node):
            self.nt.links.new(v.outputs[0], sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        nd = self.nt.nodes.new('ShaderNodeMath'); nd.operation = op; nd.use_clamp = clamp
        nd.location = (self.x, -300); self.x += 40
        self.set(nd.inputs[0], a); self.set(nd.inputs[1], b)
        return nd.outputs[0]

    def vmath(self, op, a, b=None, scale=None):
        nd = self.nt.nodes.new('ShaderNodeVectorMath'); nd.operation = op
        nd.location = (self.x, -600); self.x += 40
        self.set(nd.inputs[0], a)
        if b is not None:
            self.set(nd.inputs[1], b)
        if scale is not None:
            self.set(nd.inputs['Scale'], scale)
        return nd.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else nd.outputs['Vector']

    def sstep(self, e0, e1, x):
        nd = self.nt.nodes.new('ShaderNodeMapRange'); nd.interpolation_type = 'SMOOTHSTEP'
        nd.location = (self.x, -900); self.x += 40
        self.set(nd.inputs['Value'], x)
        nd.inputs['From Min'].default_value = e0; nd.inputs['From Max'].default_value = e1
        return nd.outputs['Result']

    def maprange(self, x, a0, a1, b0, b1, clamp=True):
        nd = self.nt.nodes.new('ShaderNodeMapRange'); nd.clamp = clamp
        self.set(nd.inputs['Value'], x)
        nd.inputs['From Min'].default_value = a0; nd.inputs['From Max'].default_value = a1
        nd.inputs['To Min'].default_value = b0; nd.inputs['To Max'].default_value = b1
        return nd.outputs['Result']

    def mix(self, fac, a, b, blend='MIX'):
        nd = self.nt.nodes.new('ShaderNodeMix'); nd.data_type = 'RGBA'; nd.blend_type = blend
        self.set(nd.inputs['Factor'], fac); self.set(nd.inputs[6], a); self.set(nd.inputs[7], b)
        return nd.outputs[2]

    def comb(self, x, y, z):
        nd = self.nt.nodes.new('ShaderNodeCombineXYZ')
        self.set(nd.inputs[0], x); self.set(nd.inputs[1], y); self.set(nd.inputs[2], z)
        return nd.outputs[0]

    def sep(self, v):
        nd = self.nt.nodes.new('ShaderNodeSeparateXYZ'); self.set(nd.inputs[0], v)
        return nd.outputs

    def noise(self, vec, scale=5.0, detail=2.0, rough=0.5, w=None, distortion=0.0):
        nd = self.nt.nodes.new('ShaderNodeTexNoise')
        nd.noise_dimensions = '4D' if w is not None else '3D'
        self.set(nd.inputs['Vector'], vec)
        nd.inputs['Scale'].default_value = scale
        nd.inputs['Detail'].default_value = detail
        nd.inputs['Roughness'].default_value = rough
        nd.inputs['Distortion'].default_value = distortion
        if w is not None:
            self.set(nd.inputs['W'], w)
        return nd


def time_value(nt, fps=24, f0=1, f1=200, name='T'):
    """Value node that equals seconds (linear keyframes)."""
    v = nt.nodes.new('ShaderNodeValue'); v.name = name; v.label = name
    v.outputs[0].default_value = 0.0
    v.outputs[0].keyframe_insert('default_value', frame=f0)
    v.outputs[0].default_value = (f1 - f0) / fps
    v.outputs[0].keyframe_insert('default_value', frame=f1)
    ad = nt.animation_data
    if ad and ad.action:
        set_linear(ad.action)
    return v.outputs[0]


def _fcurves(action):
    try:
        return list(action.fcurves)
    except AttributeError:   # layered actions (4.4+)
        out = []
        for layer in action.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    out += list(cb.fcurves)
        return out


def set_linear(action):
    for fc in _fcurves(action):
        for k in fc.keyframe_points:
            k.interpolation = 'LINEAR'
        fc.extrapolation = 'LINEAR'


# ------------------------------------------------------------------ world, sun, haze, render
def world(strength=0.55, zenith=(0.30, 0.45, 0.80), horizon=(0.80, 0.74, 0.66), glow=2.5):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('InsertWorld'); sc.world = w
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    b = NB(nt)
    tc = b.n('ShaderNodeTexCoord')
    d = b.vmath('NORMALIZE', tc.outputs['Generated'])
    z = b.sep(d)[2]
    t = b.math('POWER', b.math('MAXIMUM', z, 0.0), 0.45)
    col = b.mix(t, (*horizon, 1), (*zenith, 1))
    # warm hazy glow around the sun
    sd = b.math('MAXIMUM', b.vmath('DOT_PRODUCT', d, tuple(SUN_DIR)), 0.0)
    g = b.math('ADD', b.math('MULTIPLY', b.math('POWER', sd, 6.0), glow * 0.35), b.math('MULTIPLY', b.math('POWER', sd, 60.0), glow))
    col = b.mix(1.0, col, b.mix(1.0, (0, 0, 0, 1), (*SUN_COL, 1)), 'ADD') if False else col
    gc = b.mix(g, (0, 0, 0, 1), (*SUN_COL, 1))
    cs = b.mix(1.0, col, gc, 'ADD')
    # ground below horizon: dusty brown-grey
    below = b.sstep(-0.02, 0.0, z)
    cf = b.mix(below, (0.30, 0.26, 0.22, 1), cs)
    nt.links.new(cf, bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    return w


def sun(strength=4.5, angle=0.6):
    ld = bpy.data.lights.new('Sun', 'SUN')
    o = bpy.data.objects.new('Sun', ld)
    bpy.context.scene.collection.objects.link(o)
    ld.energy = strength; ld.color = SUN_COL; ld.angle = math.radians(angle)
    o.rotation_euler = SUN_DIR.to_track_quat('Z', 'Y').to_euler()
    return o


def haze(center, size, density=0.012, aniso=0.55, col=(0.95, 0.93, 0.9)):
    o = lib.box(size, loc=center, m=None, bev=0)
    o.name = 'Haze'
    m = bpy.data.materials.new('haze_vol')
    nt = m.node_tree
    for nd in list(nt.nodes):
        if nd.type == 'BSDF_PRINCIPLED':
            nt.nodes.remove(nd)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    pv.inputs['Density'].default_value = density
    pv.inputs['Anisotropy'].default_value = aniso
    pv.inputs['Color'].default_value = (*col, 1)
    nt.links.new(pv.outputs[0], out.inputs['Volume'])
    o.data.materials.clear(); o.data.materials.append(m)
    o.visible_shadow = False   # haze should not shadow the scene, only scatter
    return o


def render_setup(res=(1920, 1080), samples=96, f0=1, f1=108, thresh=0.03, exposure=0.0):
    sc = bpy.context.scene
    lib.setup_cycles(samples)
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for d in prefs.devices:
        d.use = (d.type == 'METAL') or os.environ.get('USECPU') == '1'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.fps = 24
    sc.frame_start, sc.frame_end = f0, f1
    cy = sc.cycles
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = thresh
    cy.use_denoising = True
    try:
        cy.denoiser = 'OPENIMAGEDENOISE'
        cy.denoising_use_gpu = True
    except Exception:
        pass
    cy.max_bounces = 8
    cy.diffuse_bounces = 3
    cy.glossy_bounces = 4
    cy.transmission_bounces = 8
    cy.volume_bounces = 1
    cy.transparent_max_bounces = 16
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.blur_glossy = 1.0
    try:
        cy.use_light_tree = True
    except Exception:
        pass
    sc.view_settings.view_transform = 'AgX'
    try:
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    sc.view_settings.exposure = exposure
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.image_settings.color_depth = '8'
    sc.render.film_transparent = False
    sc.render.use_persistent_data = True


def camera(name='Cam', lens=50, fstop=2.8, focus_obj=None):
    cd = bpy.data.cameras.new(name)
    o = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(o)
    cd.lens = lens; cd.sensor_width = 36; cd.sensor_fit = 'HORIZONTAL'
    cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop; cd.dof.aperture_blades = 7; cd.dof.aperture_rotation = 0.3
    if focus_obj:
        cd.dof.focus_object = focus_obj
    cd.clip_start = 0.02; cd.clip_end = 400
    bpy.context.scene.camera = o
    return o


def look_at(o, target):
    d = Vector(target) - o.location
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def import_kit(names, path=None):
    path = path or os.path.join(LIFE, 'life_kit.blend')
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n in names or any(n.startswith(x + '_') for x in names)]
    out = {}
    for o in dst.objects:
        if o is None:
            continue
        bpy.context.scene.collection.objects.link(o)
        out[o.name] = o
    return out


def place(o, loc, rz=0.0):
    o.location = Vector(loc); o.rotation_euler = (0, 0, math.radians(rz))


def render_frames(outdir, f0, f1, step=1):
    os.makedirs(outdir, exist_ok=True)
    sc = bpy.context.scene
    times = []
    for f in range(f0, f1 + 1, step):
        t0 = time.time()
        sc.frame_set(f)
        sc.render.filepath = os.path.join(outdir, '%04d.png' % f)
        bpy.ops.render.render(write_still=True)
        times.append(time.time() - t0)
        print('FRAME %d %.1fs' % (f, times[-1]), flush=True)
    return times

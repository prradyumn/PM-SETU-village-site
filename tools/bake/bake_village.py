# Re-bakes the village lightmaps (data/lm_built, lm_blocks, lm_terrain) in Cycles from the same source the page is built from.
#   blender -b --factory-startup -P bake_village.py -- --out DIR [--built 4096] [--blocks 2048] [--terrain 4096] [--samples 512] [--only built,blocks,terrain]
# What a lightmap holds (what the page expects): the sky's light plus ALL bounced light (the sky's and the sun's), but not the
# sun's direct light, which the page adds live with real-time shadows. So two bakes per map, summed:
#   A: sky only, direct light   B: sky + sun, indirect light only
# Bounce colour comes from each material's real albedo (tint x its texture's mean colour); the terrain's from the splat map.
# Output: <out>/lm_<group>.exr (linear, white-albedo irradiance) + stats.json comparing each new bake with the old map.
import bpy, json, sys, os, math, base64, gzip, time
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(k, d):
    return argv[argv.index('--' + k) + 1] if '--' + k in argv else d
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..')); SRC = os.path.join(ROOT, 'source')
OUT = arg('out', os.path.join(HERE, 'out')); os.makedirs(OUT, exist_ok=True)
RES = {'built': int(arg('built', 4096)), 'blocks': int(arg('blocks', 2048)), 'terrain': int(arg('terrain', 4096)), 'detail': int(arg('detail', 2048))}
SAMPLES = int(arg('samples', 512)); ONLY = arg('only', 'built,blocks,terrain,detail').split(',')
J = lambda n: json.load(open(os.path.join(SRC, 'data', n + '.json')))
meta, mats, ground, geo, lay = J('meta'), J('mats'), J('ground'), J('geo'), J('layout')
def gun(s, dt):
    return np.frombuffer(gzip.decompress(base64.b64decode(s)), dtype=dt)

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    sc.cycles.device = 'GPU'; print('devices:', [(d.name, d.type, d.use) for d in prefs.devices])
except Exception as e:
    print('GPU unavailable, using CPU:', e)
sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 4
sc.cycles.sample_clamp_indirect = 8.0
sc.render.bake.margin = 6; sc.render.bake.margin_type = 'EXTEND'

# mean colour of a texture (linear), for bounce light
_means = {}
def tex_mean(name):
    if name in _means: return _means[name]
    p = os.path.join(SRC, 'tex', name + '.jpg')
    if not os.path.exists(p): p = os.path.join(SRC, 'tex', name + '.webp')
    m = np.array([.6, .6, .6])
    if os.path.exists(p):
        im = bpy.data.images.load(p); im.scale(64, 64)
        px = np.array(im.pixels[:]).reshape(-1, 4)[:, :3]
        m = (px ** 2.2).mean(0) if im.colorspace_settings.name != 'Linear Rec.709' else px.mean(0)
        bpy.data.images.remove(im)
    _means[name] = m; return m

def make_mat(name, rgb):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*[float(min(.9, c)) for c in rgb], 1); b.inputs['Roughness'].default_value = .9
    return m

def albedo(mname):
    m = mats.get(mname)
    if not m: return np.array([.5, .5, .5])
    t = np.array(m.get('tint', [.7, .7, .7]))   # the page passes tints to Color.setRGB: linear already
    tx = m.get('fit') or m.get('tex')
    return t * (tex_mean(tx) if tx else 1)

objs = {'built': [], 'blocks': [], 'terrain': [], 'detail': []}
def add_mesh(name, P, I, U1, mat, group):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in P], [], [tuple(f) for f in I])
    uvl = me.uv_layers.new(name='lm')
    loops = np.zeros(len(me.loops), dtype=np.int32); me.loops.foreach_get('vertex_index', loops)
    uvl.data.foreach_set('uv', U1[loops].ravel())
    me.materials.append(mat); me.update()
    for p in me.polygons: p.use_smooth = False
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); objs[group].append(o); return o

t0 = time.time()
for grp in [g_ for g_ in ['built', 'blocks', 'detail'] if g_ in geo]:
    for mname, g in geo[grp].items():
        P = gun(g['pos'], np.float32).reshape(-1, 3); I = gun(g['idx'], np.uint32).reshape(-1, 3); U1 = gun(g['uv1'], np.float32).reshape(-1, 2)
        Pb = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)            # three (x, y up, z) -> Blender (x, y = -z, z up)
        add_mesh(f'{grp}_{mname}', Pb, I, U1, make_mat(f'{grp}_{mname}', albedo(mname)), grp)

# terrain: the page's grid, with its ghat cut, uv = grid index; albedo per vertex from the splat weights
T = geo['terrain']; nx, ny = T['nx'], T['ny']
GX = gun(T['GX'], np.float32); GY = gun(T['GY'], np.float32); Z = gun(T['Z'], np.float32).reshape(ny, nx).copy()
g = lay['ghat']; rise = (g['ztop'] + .9) / 16
for j in range(ny):
    for i in range(nx):
        x, y = GX[i], GY[j]
        if g['x0'] - 8.6 < x < g['x0'] and g['y0'] - 3.5 < y < g['y1'] + 3.5: Z[j, i] = min(Z[j, i], g['ztop'] - .3)
        elif g['x0'] <= x < g['x1'] + .8 and g['y0'] - 1.5 < y < g['y1'] + 1.5: Z[j, i] = min(Z[j, i], g['ztop'] - (math.floor((x - g['x0']) / 1.25) + 2) * rise - .12)
ii, jj = np.meshgrid(np.arange(nx), np.arange(ny))
P = np.stack([GX[ii], GY[jj], Z], -1).reshape(-1, 3)
U = np.stack([ii / (nx - 1), jj / (ny - 1)], -1).reshape(-1, 2).astype(np.float32)
a = (jj[:-1, :-1] * nx + ii[:-1, :-1]).ravel()
I = np.concatenate([np.stack([a, a + 1, a + nx + 1], 1), np.stack([a, a + nx + 1, a + nx], 1)])
tm = bpy.data.materials.new('terrain'); tm.use_nodes = True
tb = tm.node_tree.nodes['Principled BSDF']; tb.inputs['Roughness'].default_value = .95
ca = tm.node_tree.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'alb'; tm.node_tree.links.new(ca.outputs['Color'], tb.inputs['Base Color'])
to = add_mesh('terrain', P, I, U, tm, 'terrain')
sp = bpy.data.images.load(os.path.join(SRC, 'data', 'splat.png')); sw, sh_ = sp.size
spx = np.array(sp.pixels[:]).reshape(sh_, sw, 4)                  # Blender image rows start at the bottom (v = 0)
cols = {k: tex_mean(ground[k]['tex']) for k in ['mud', 'grass', 'sand', 'road', 'field']}
w = spx[np.clip((U[:, 1] * (sh_ - 1)).round().astype(int), 0, sh_ - 1), np.clip((U[:, 0] * (sw - 1)).round().astype(int), 0, sw - 1)]
c = cols['mud'][None] * np.ones((len(U), 3))
for k, ch in [('grass', 0), ('sand', 1), ('road', 2), ('field', 3)]: c = c + (cols[k][None] - c) * w[:, ch:ch + 1]
me = to.data; at = me.color_attributes.new('alb', 'FLOAT_COLOR', 'POINT')
at.data.foreach_set('color', np.concatenate([np.clip(c * 1.0, 0, .9), np.ones((len(c), 1))], 1).astype(np.float32).ravel())
print(f'scene built in {time.time() - t0:.1f}s:', {k: len(v) for k, v in objs.items()}, 'albedo means', {k: np.round(v, 3).tolist() for k, v in cols.items()})

# one object per group: Blender bakes each selected object in its own pass, so 62 objects cost 62 setups
for grp in [g_ for g_ in ['built', 'blocks', 'detail'] if objs[g_]]:
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs[grp]: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[grp][0]; bpy.ops.object.join(); objs[grp] = [bpy.context.view_layer.objects.active]
print('joined:', {k: [o.name for o in v] for k, v in objs.items()})

# ---------------------------------------------------------------- light: the same Nishita sky the page shows, the sun as a lamp
az, el = math.radians(meta['sun']['az']), math.radians(meta['sun']['el'])
sd = np.array([math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)])
wd = bpy.data.worlds.new('sky'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree
sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'NISHITA' if 'NISHITA' in [i.identifier for i in sky.bl_rna.properties['sky_type'].enum_items] else sky.sky_type
sky.sun_disc = False; sky.sun_elevation = el
sky.sun_rotation = float(arg('skyrot', str(math.atan2(sd[0], sd[1]))))   # overridable: checked against the glow direction in the test
bg = nt.nodes['Background']; bg.inputs['Strength'].default_value = meta['sky_strength']; nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
sun.data.energy = meta['sun']['E']; sun.data.color = meta['sun']['color']; sun.data.angle = math.radians(.6)
from mathutils import Vector
sun.rotation_euler = Vector((-sd[0], -sd[1], -sd[2])).to_track_quat('-Z', 'Y').to_euler()

# ---------------------------------------------------------------- bake
def old_lin(grp):
    im = bpy.data.images.load(os.path.join(SRC, 'data', f'lm_{grp}.jpg')); px = np.array(im.pixels[:]).reshape(im.size[1], im.size[0], 4)[..., :3]
    bpy.data.images.remove(im); return px ** 2.2 * meta['lightmaps'][grp]['scale']

stats = {}
for grp in [g for g in ['built', 'blocks', 'terrain', 'detail'] if g in ONLY and objs[g]]:
    r = RES[grp]; res = []
    for k, (sun_on, flt) in enumerate([(False, {'DIRECT'}), (True, {'INDIRECT'})]):
        img = bpy.data.images.new(f'{grp}_{k}', r, r, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
        for o in bpy.data.objects:
            if o.type != 'MESH': continue
            o.select_set(o in objs[grp])
            for mt in o.data.materials:
                nd = mt.node_tree.nodes
                n = nd.get('bake') or nd.new('ShaderNodeTexImage'); n.name = 'bake'; n.image = img; nd.active = n
        bpy.context.view_layer.objects.active = objs[grp][0]
        sun.hide_render = not sun_on
        t1 = time.time()
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=flt, use_clear=True, margin=6, target='IMAGE_TEXTURES')
        print(f'{grp} pass {k} {sorted(flt)} sun={sun_on}: {time.time() - t1:.0f}s', flush=True)
        res.append(np.array(img.pixels[:], dtype=np.float32).reshape(r, r, 4))
    sun.hide_render = False
    tot = res[0].copy(); tot[..., :3] += res[1][..., :3]; tot[..., 3] = np.maximum(res[0][..., 3], res[1][..., 3])
    out = bpy.data.images.new(f'lm_{grp}', r, r, alpha=True, float_buffer=True); out.colorspace_settings.name = 'Non-Color'
    out.pixels.foreach_set(tot.ravel()); out.filepath_raw = os.path.join(OUT, f'lm_{grp}.exr'); out.file_format = 'OPEN_EXR'; out.save()
    # compare with the old map (sampled at the new map's resolution): brightness ratio and how alike they are
    if not os.path.exists(os.path.join(SRC, 'data', f'lm_{grp}.jpg')): print(grp, 'baked (no earlier map to compare)'); continue
    old = old_lin(grp); oh = old.shape[0]
    idx = (np.arange(r) * oh // r)
    o2 = old[idx][:, idx]; nw = tot[..., :3]
    mask = (tot[..., 3] > .5) & (o2.mean(-1) > 1e-4) & (nw.mean(-1) > 1e-5)
    rat = (o2.mean(-1)[mask] / nw.mean(-1)[mask]); lo, ln = np.log(o2.mean(-1)[mask]), np.log(nw.mean(-1)[mask])
    stats[grp] = {'res': r, 'covered': float(mask.mean()), 'ratio_old_over_new_median': float(np.median(rat)), 'log_corr': float(np.corrcoef(lo, ln)[0, 1]),
                  'new_p999': float(np.percentile(nw.mean(-1)[mask], 99.9)), 'old_p999': float(np.percentile(o2.mean(-1)[mask], 99.9)),
                  'warmth_new': (nw[mask].mean(0) / nw[mask].mean()).round(3).tolist(), 'warmth_old': (o2[mask].mean(0) / o2[mask].mean()).round(3).tolist()}
    print(grp, stats[grp], flush=True)
json.dump(stats, open(os.path.join(OUT, 'stats.json'), 'w'), indent=1)
print('done in', round(time.time() - t0), 's')

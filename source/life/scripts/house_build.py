# blender -b -P house_build.py -- [preview] [bake]
import sys, os, math, json
sys.path.insert(0, os.path.dirname(__file__))
from lib import *
import lib, house, sheet
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
NAMES = ['house_shared', 'stage_0', 'stage_1', 'stage_3', 'stage_5']
stages = house.build()
G = house.G
CTR = Vector((-33.0, -20.0, G + 1.2))


def cam_ne(name='_camNE', dist=17.0, h=1.65, fov=50):
    cam = bpy.data.objects.get(name) or bpy.data.objects.new(name, bpy.data.cameras.new(name))
    if cam.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(cam)
    cam.location = Vector((-25.2, -11.6, G + h))
    tgt = CTR + Vector((0, 0, 1.5))
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens_unit = 'FOV'; cam.data.angle = math.radians(fov)
    bpy.context.scene.camera = cam
    return cam


def show_only(stage):
    for n in NAMES:
        c = bpy.data.collections[n]
        vis = (n == 'house_shared' or n == stage)
        c.hide_render = not vis
        c.hide_viewport = not vis


if 'preview' in argv:
    preview_env(sun_strength=3.0, sky=0.7)
    g = preview_ground(200, G - 0.003)
    cam_ne()
    for st in NAMES[1:]:
        show_only(st)
        render_to('/private/tmp/claude-501/s/471600148310/scratchpad/house_%s.png' % st, (960, 600), 32)
    sys.exit(0)

# ------------------------------------------------------------------ join, AO, lightmaps, export
# web budget: kit materials lose their normal maps inside the house file (house h_* materials keep theirs)
for m in bpy.data.materials:
    if m.name.startswith('h_') or not m.node_tree:
        continue
    nts = m.node_tree
    swap = {'bark': ('wood_512.jpg', (0.45, 0.38, 0.32, 1)), 'sand': ('clay_plaster_diff_512.jpg', (1.0, 0.92, 0.78, 1))}
    if m.name in swap:
        for nd in nts.nodes:
            if nd.type == 'TEX_IMAGE' and nd.image and nd.image.colorspace_settings.name != 'Non-Color':
                nd.image = img(swap[m.name][0])
            if nd.type == 'MIX':
                nd.inputs[7].default_value = swap[m.name][1]
    nms = [nd for nd in nts.nodes if nd.type == 'NORMAL_MAP']
    srcs = [l.from_node for nd in nms for l in nd.inputs['Color'].links]
    for nd in nms + srcs:
        nts.nodes.remove(nd)
bpy.context.scene.collection.objects.link if False else None
objs_by = {}
for n in NAMES:
    col = bpy.data.collections[n]
    obs = [o for o in col.all_objects if o.type == 'MESH']
    for o in obs:
        dims = o.dimensions
        if max(dims) > 2.5 and len(o.data.polygons) < 400:
            subdiv_long(o, 1.8, 3)
        if o.data.color_attributes:
            for a in list(o.data.color_attributes):
                o.data.color_attributes.remove(a)
        while len(o.data.uv_layers) > 1:
            o.data.uv_layers.remove(o.data.uv_layers[-1])
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers[0].name = 'UVMap'
    j = join(obs, n)
    shade_keep = True
    objs_by[n] = j
    print('JOINED', n, tris(j))

# ground plane for bounce/occlusion during bakes (not exported)
lib.COLL = bpy.context.scene.collection
gnd = quad(80, 80, loc=(-32.5, -19.0, G - 0.002), rot=(0, 0, 0), m=house.HM('h_ground'), uv01=False, name='_bake_ground')

# AO into vertex colours (stage meshes occluded by shared + ground; shared occluded by stage_0)
for n in NAMES:
    o = objs_by[n]
    for c in bpy.data.collections:
        c.hide_render = False
    occ = [gnd, objs_by['house_shared'] if n != 'house_shared' else objs_by['stage_0']]
    bake_ao([o], occluders=occ, samples=128, dist=1.0, domain='POINT')
    print('AO', n)

# lightmap UVs
for n in NAMES:
    o = objs_by[n]
    me = o.data
    uvl = me.uv_layers.new(name='UVLight')
    me.uv_layers.active = uvl
    for x in bpy.context.scene.objects:
        x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(active_object=o, object=o, selected_objects=[o], selected_editable_objects=[o]):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers.active = me.uv_layers['UVMap']
    me.uv_layers['UVMap'].active_render = True

LM = {}
if 'nobake' not in argv:
    sc = bpy.context.scene
    setup_cycles(96)
    sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('BakeSky'); sc.world = w
    bg = next(nn for nn in w.node_tree.nodes if nn.type == 'BACKGROUND')
    bg.inputs[0].default_value = (0.45, 0.62, 1.0, 1); bg.inputs[1].default_value = 0.0557
    sd = bpy.data.lights.new('BakeSun', 'SUN'); sd.energy = 1.0822; sd.color = (1.0, 0.7, 0.46); sd.angle = math.radians(0.6)
    sun = bpy.data.objects.new('BakeSun', sd); sc.collection.objects.link(sun)
    sun.rotation_euler = SUN_DIR.to_track_quat('Z', 'Y').to_euler()
    sc.render.bake.target = 'IMAGE_TEXTURES'
    sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False
    sc.render.bake.margin = 6
    import numpy as np
    for n in NAMES:
        o = objs_by[n]
        vis = {objs_by[k]: (k == n or k == 'house_shared' or (n == 'house_shared' and k == 'stage_0')) for k in NAMES}
        for ob, v in vis.items():
            ob.hide_render = not v
        gnd.hide_render = False
        img_name = 'lm_shared' if n == 'house_shared' else 'lm_' + n
        im = bpy.data.images.new(img_name, 1024, 1024, float_buffer=True, alpha=False)
        added = []
        for m in o.data.materials:
            nt = m.node_tree
            tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = im; tn.name = '_lm'
            uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = 'UVLight'; uvn.name = '_lmuv'
            nt.links.new(uvn.outputs[0], tn.inputs[0])
            for x in nt.nodes:
                x.select = False
            tn.select = True; nt.nodes.active = tn
            added.append((nt, tn, uvn))
        for x in sc.objects:
            x.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='DIFFUSE', target='IMAGE_TEXTURES', uv_layer='UVLight', margin=6)
        for nt, tn, uvn in added:
            nt.nodes.remove(tn); nt.nodes.remove(uvn)
        px = np.empty(1024 * 1024 * 4, dtype=np.float32); im.pixels.foreach_get(px)
        px = px.reshape(-1, 4)
        lum = px[:, :3].max(axis=1)
        scale = float(np.percentile(lum[lum > 1e-4], 99.7)) if (lum > 1e-4).any() else 1.0
        enc = np.clip(px[:, :3] / scale, 0, 1) ** (1 / 2.2)
        out = bpy.data.images.new(img_name + '_png', 1024, 1024, alpha=False)
        out.pixels.foreach_set(np.concatenate([enc, np.ones((enc.shape[0], 1), dtype=np.float32)], axis=1).ravel())
        out.filepath_raw = os.path.join(LIFE, img_name + '.png'); out.file_format = 'PNG'; out.save()
        LM[n] = dict(image=img_name + '.png', scale=round(scale, 5), gamma=2.2, uv='UVLight (TEXCOORD_1)')
        print('LM', n, scale)
    for ob in objs_by.values():
        ob.hide_render = False
    json.dump(dict(sun=dict(az=112.0, el=19.0, color=[1.0, 0.7, 0.46], E=1.0822), sky_strength=0.0557,
                   decode='linear_irradiance = scale * pow(png_rgb, gamma)', lightmaps=LM),
              open(os.path.join(LIFE, 'ravi_house_lightmaps.json'), 'w'), indent=1)

bpy.data.objects.remove(gnd)
for x in ('BakeSun',):
    if x in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[x])
rep = {n: tris(objs_by[n]) for n in NAMES}
rep['per_stage_total'] = {n: rep[n] + rep['house_shared'] for n in NAMES[1:]}
json.dump(rep, open(os.path.join(LIFE, 'scripts', 'house_report.json'), 'w'), indent=1)
print('REPORT', rep)

out = os.path.join(LIFE, 'ravi_house.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_apply=True,
                          export_vertex_color='NAME', export_vertex_color_name='AO', export_all_vertex_colors=False,
                          export_cameras=False, export_lights=False, export_yup=True, export_image_format='JPEG', export_image_quality=80)
print('EXPORTED', out, os.path.getsize(out))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(LIFE, 'ravi_house.blend'))

# previews: each stage from the north-east at eye height, sun as specified
preview_env(sun_strength=3.0, sky=0.7)
pg = preview_ground(200, G - 0.004)
cam_ne(dist=19.0, h=1.65, fov=62)
files = []
for st in NAMES[1:]:
    for k in NAMES:
        objs_by[k].hide_render = not (k == 'house_shared' or k == st)
    p = os.path.join(LIFE, 'previews', 'house_%s.png' % st)
    render_to(p, (1200, 760), 48)
    files.append(p)
import subprocess
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', files[0], '-i', files[1], '-i', files[2], '-i', files[3], '-filter_complex',
                '[0][1]hstack[a];[2][3]hstack[b];[a][b]vstack', os.path.join(LIFE, 'previews', 'ravi_house_stages.png')], check=True)
print('PREVIEWS done')

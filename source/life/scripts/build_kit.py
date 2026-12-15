# Builds source/life/life_kit.blend + life_kit.glb + contact sheet.   blender -b -P build_kit.py
import sys, os, math, json
sys.path.insert(0, os.path.dirname(__file__))
from lib import *
import sheet, props_a, props_b, props_c, props_d

ORDER = ['chai_stall', 'kettle', 'kulhad_stack', 'lpg_cylinder', 'lpg_stove', 'chulha', 'firewood_stack', 'dung_cakes_wall', 'dung_cake_stack',
         'charpai', 'monobloc_chair_white', 'monobloc_chair_red', 'bicycle_roadster', 'motorbike_commuter', 'kirana_dressing',
         'handcart_veg', 'puncture_shop', 'matka_pair', 'steel_bucket', 'plastic_drum_blue', 'clay_planter', 'e_rickshaw', 'tractor',
         'crawler_crane', 'form_traveller', 'scaffold_bay', 'rebar_bundle', 'shuttering_plywood_stack', 'tulsi_chaura', 'barber_chair_open',
         'flag_pennant', 'street_lamp_led', 'electric_meter_box', 'solar_panel_small', 'air_cooler', 'school_bag', 'transistor_radio']
B = {}
for m in (props_a, props_b, props_c, props_d):
    B.update(m.BUILDERS)

reset()
set_coll('life_kit')
tops = []
for n in ORDER:
    o = B[n]()
    assert o.name == n, (o.name, n)
    tops.append(o)
    print('BUILT', n, sheet.tris_of(o))

# ---- AO bake (each prop alone at the origin, with a ground plane; wall props also get a wall at y=0)
import lib
lib.COLL = bpy.context.scene.collection
gocc = ground_occluder(80, 0.0)
wall = quad(20, 10, loc=(0, 0.0005, 5), rot=(90, 0, 0), name='_wall_occ')
for o in tops:
    meshes = [o] + [c for c in o.children_recursive if c.type == 'MESH']
    occ = [gocc] + ([wall] if o.name in ('dung_cakes_wall', 'electric_meter_box') else [])
    # bake each mesh with its siblings visible
    for mo in meshes:
        bake_ao([mo], occluders=occ + meshes, samples=96, dist=0.5 if o.name not in ('crawler_crane', 'form_traveller') else 2.0)
    print('AO', o.name)
for x in (gocc, wall):
    bpy.data.objects.remove(x)

# ---- report
rep = {}
for o in tops:
    pts = []
    for mo in [o] + [c for c in o.children_recursive if c.type == 'MESH']:
        pts += [mo.matrix_world @ Vector(c) for c in mo.bound_box]
    dims = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    rep[o.name] = dict(tris=sheet.tris_of(o), dims=[round(d, 2) for d in dims],
                       mats=sorted(set(m.name for mo in [o] + list(o.children_recursive) if mo.type == 'MESH' for m in mo.data.materials)))
json.dump(rep, open(os.path.join(LIFE, 'scripts', 'kit_report.json'), 'w'), indent=1)

# ---- export GLB (all props at the world origin)
out = os.path.join(LIFE, 'life_kit.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_apply=True,
                          export_vertex_color='NAME', export_vertex_color_name='AO', export_all_vertex_colors=False,
                          export_cameras=False, export_lights=False, export_yup=True, export_image_format='JPEG', export_image_quality=72,
                          export_extras=False)
print('EXPORTED', out, os.path.getsize(out))

# ---- contact sheet
files = sheet.render_each(tops, os.path.join(LIFE, 'previews', 'kit_tiles'), res=400, azim=-35, elev=16, samples=32,
                          label_fn=lambda o: '%s  %d tris' % (o.name, sheet.tris_of(o)))
sheet.tile(files, os.path.join(LIFE, 'previews', 'life_kit_contact.png'), cols=7, res=400)

# ---- spread out for viewing in the .blend, save
cols = 7
for i, o in enumerate(tops):
    big = o.name in ('crawler_crane', 'form_traveller')
    o.location = ((i % cols) * 5.0, -(i // cols) * 5.0, 0) if not big else ((i % cols) * 5.0 + 40, -(i // cols) * 5.0, 0)
for n in ('_cam', '_sun', '_pground'):
    if n in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[n])
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(LIFE, 'life_kit.blend'))

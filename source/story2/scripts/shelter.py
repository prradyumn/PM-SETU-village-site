# PM-SETU V2 · the village bus shelter, built procedurally (Blender 5.2, headless):
#   blender -b --factory-startup -P source/story2/scripts/shelter.py -- [--preview] [--export]
# An ordinary rural roadside shelter of the kind a block office or an MLA fund puts up in Bihar: a raised plinth with a step,
# three brick walls in cement plaster, limewashed, with a geru (red-ochre) dado; two plastered RCC columns and a front beam;
# a lean-to roof of corrugated GI sheet on red-oxide steel channels and angle purlins, falling to the back, with a painted
# sheet fascia across the front (a blank panel where a scheme name would be painted); a concrete bench on brick supports and
# a blank timetable board on the back wall. Weathered: rain streaks from the gap under the roof, chips down to the brick,
# the greasy band where backs and heads rest, paan stains, dust and splash at the foot of every wall.
# Convention: metres, Z up; the OPEN FRONT faces -Y (+Z in three.js), the back wall is on +Y; origin at the centre of the
# plinth's bottom, plinth bottom at z = 0. One object/node, 'shelter'. No text, no logos, no numbers.
# Materials 'timetable_board' and 'fascia_panel' are plain paint on quads with UV 0..1 (upright), so the film can letter them.
# Textures: source/story2/tex/shelter_wall.jpg (scripts/maketex_works.cjs), source/life/tex/*_512 (Poly Haven CC0 and project).
import bpy, bmesh, math, os, sys
from mathutils import Vector, noise
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(SITE, 'source', 'life', 'scripts'))
import lib
from lib import box, quad, join, mat
lib.TEXD = os.path.join(SITE, 'source', 'story2', 'tex')
LT = lambda n: os.path.join(SITE, 'source', 'life', 'tex', n)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.join(SITE, 'source', 'story2', 'models'); os.makedirs(OUT, exist_ok=True)
PREV = os.path.join(SITE, 'source', 'story2', 'previews'); os.makedirs(PREV, exist_ok=True)

# ---------------------------------------------------------------- dimensions (m)
PX, PY0, PY1 = 2.2, -1.0, 1.0       # plinth: x +-2.2, y -1.0 .. 1.0 (4.4 x 2.0)
FL = 0.36                           # floor level (top of the plinth)
STEP_Y, STEP_Z = -0.82, 0.18        # the step in front: y -1.0 .. -0.82, top at 0.18
WX0, WX1 = 1.90, 2.14               # side walls (each side): |x| 1.90 .. 2.14 (240 mm with plaster)
BY0, BY1 = 0.71, 0.94               # back wall: y 0.71 .. 0.94
CY0, CY1 = -0.78, -0.52             # front columns (260 mm square): y range; x 1.885 .. 2.145
DADO = FL + 0.95                    # geru dado height
RY0, RY1, RZ0, RZ1 = -1.15, 1.08, 2.88, 2.58      # roof sheet: front edge (y, z) and back edge
SLOPE = (RZ0 - RZ1) / (RY1 - RY0)
TH = -math.degrees(math.atan(SLOPE))               # the roof's pitch as a rotation about X (falls toward +y)
RX = 2.36                                          # roof half length (overhang past the side walls)
def zr(y): return RZ0 - SLOPE * (y - RY0)          # the sheet's mid surface
AMP, PITCH = 0.0095, 0.0762                        # corrugation: 19 mm deep, 76.2 mm (3 in) pitch
UNDER = AMP + 0.05 + 0.10                          # sheet to the underside of the rafter channels
def ztop(y): return zr(y) - UNDER - 0.002          # walls and beam stop under the rafters
BEAM_Z0 = 2.35

lib.reset(); lib.set_coll('shelter')

# ---------------------------------------------------------------- materials
white = mat('plaster_white', (1.0, .965, .87), rough=.92, tex=LT('plaster_512.jpg'), nor=LT('plaster_n_512.jpg'), nor_str=.5, tile=2.0)
geru = mat('plaster_geru', (.282, .078, .053), rough=.85, tex=LT('plaster_512.jpg'), nor=LT('plaster_n_512.jpg'), nor_str=.5, tile=2.0)
atlas = mat('wall_atlas', (1, 1, 1), rough=.9, tex='shelter_wall.jpg', nor='shelter_wall_n.jpg', nor_str=.6, tile=1.0)       # back wall, inner face
outer = mat('wall_out', (1, 1, 1), rough=.9, tex='shelter_out.jpg', nor='shelter_out_n.jpg', nor_str=.6, tile=1.0)         # outer faces, side walls' inner faces
plinth = mat('plinth', (.34, .32, .30), rough=.95, tex=LT('plaster_peel_512.jpg'), nor=LT('plaster_n_512.jpg'), nor_str=.7, tile=1.6)
floor = mat('floor_concrete', (.70, .66, .60), rough=.9, tex=LT('concrete_512.jpg'), nor=LT('plaster_n_512.jpg'), nor_str=.4, tile=2.2)
bench = mat('bench_top', (.60, .61, .57), rough=.55, tex=LT('concrete_512.jpg'), tile=1.2)
tin = mat('tin_top', (1, 1, 1), rough=.55, metal=.35, tex=LT('tin_512.jpg'), tile=1.4478)
tin_u = mat('tin_under', (.62, .60, .56), rough=.75, metal=.2, tex=LT('tin_512.jpg'), tile=1.4478)
steel = mat('steel_redoxide', (.80, .74, .70), rough=.65, metal=.1, tex=LT('rusty_painted_metal_diff_512.jpg'), nor=LT('rusty_painted_metal_nor_512.jpg'), nor_str=.6, tile=1.0)
fascia = mat('fascia', (.36, .12, .08), rough=.55, metal=.1)   # a painted sheet, geru (plain paint; the baked AO and grime carry its wear)
panel = mat('fascia_panel', (1, 1, 1), rough=.7, tex='panel.jpg')       # blank painted panel (UV 0..1 upright), no lettering
board = mat('timetable_board', (1, 1, 1), rough=.65, tex='board.jpg')  # blank painted board (UV 0..1 upright), no lettering
for m in bpy.data.materials: m.use_backface_culling = True       # everything is closed, or a two-layer sheet

parts = []
def P(o): parts.append(o); return o

# ---------------------------------------------------------------- helpers
def wallbox(x0, x1, y0, y1, z0, z1, mats, top=None, cuts=(), matfn=None, bev=0.012, name='wall'):
    """A bevelled box; top(x, y) lifts/lowers its top, cuts are z planes (paint lines), matfn(centre, normal) -> mats index."""
    o = box((x1 - x0, y1 - y0, z1 - z0), loc=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m=mats[0], bev=bev, name=name)
    for m in mats[1:]: o.data.materials.append(m)
    bm = bmesh.new(); bm.from_mesh(o.data)
    if top:
        for v in bm.verts:
            if v.co.z > z1 - 0.05: v.co.z += top(v.co.x, v.co.y) - z1
    for zc in cuts:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, zc), plane_no=(0, 0, 1))
    bm.normal_update()
    if matfn:
        for f in bm.faces: f.material_index = matfn(f.calc_center_median(), f.normal)
    bm.to_mesh(o.data); bm.free()
    return P(o)

def dado_fn(atlas_face=None):
    def fn(c, n):
        if atlas_face and atlas_face(c, n): return 2
        if out_face(c, n): return 3
        return 1 if c.z < DADO else 0
    return fn

# ---------------------------------------------------------------- plinth and step
wallbox(-PX, PX, STEP_Y, PY1, 0, FL, [plinth, floor], matfn=lambda c, n: 1 if n.z > .7 else 0, bev=0.02, name='plinth')
wallbox(-2.0, 2.0, PY0, STEP_Y + 0.02, 0, STEP_Z, [plinth, floor], matfn=lambda c, n: 1 if n.z > .7 else 0, bev=0.02, name='step')

# ---------------------------------------------------------------- walls, columns, beam
wm = [white, geru, atlas, outer]
inner_back = lambda c, n: n.y < -.7 and abs(c.x) < WX0 + .01 and c.z > FL
def out_face(c, n):   # faces painted in shelter_out.jpg: the back wall's outer face, every face across x (sides, column sides, beam ends)
    return (n.y > .7 and c.y > BY1 - .01) or (abs(n.x) > .7 and c.z > FL - .02)
# the back and side walls as one U in plan (one plaster skin: no seam where they meet), tops following the roof
def u_walls():
    pts = [(-WX1, CY1 - .005), (-WX1, BY1), (WX1, BY1), (WX1, CY1 - .005), (WX0, CY1 - .005), (WX0, BY0), (-WX0, BY0), (-WX0, CY1 - .005)][::-1]
    o = lib.poly_extrude(pts, 3.0, loc=(0, 0, FL - .01), m=white, name='walls')
    for m in wm[1:]: o.data.materials.append(m)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for v in bm.verts:
        if v.co.z > FL + 1: v.co.z = ztop(v.co.y)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, DADO), plane_no=(0, 0, 1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.normal_update()
    fn = dado_fn(inner_back)
    for f in bm.faces: f.material_index = fn(f.calc_center_median(), f.normal)
    bm.to_mesh(o.data); bm.free()
    return P(o)
u_walls()
for s in (-1, 1):
    wallbox(min(s * 1.885, s * 2.145), max(s * 1.885, s * 2.145), CY0, CY1, FL - 0.01, BEAM_Z0 + 0.01, wm, cuts=(DADO,), matfn=dado_fn(), bev=0.015, name='column')
wallbox(-2.145, 2.145, CY0 + 0.015, CY1 - 0.015, BEAM_Z0, 2.8, wm, top=lambda x, y: ztop(y), matfn=lambda c, n: 3 if out_face(c, n) else 0, bev=0.015, name='beam')

# ---------------------------------------------------------------- bench: a cast slab on three plastered brick supports
for x in (-1.45, 0.0, 1.45):
    wallbox(x - 0.115, x + 0.115, 0.31, BY0 + 0.005, FL - 0.01, FL + 0.40, [geru], bev=0.01, name='bench_leg')
wallbox(-1.72, 1.72, 0.27, BY0 + 0.004, FL + 0.40, FL + 0.455, [bench], bev=0.012, name='bench_seat')

# ---------------------------------------------------------------- roof: corrugated GI, two skins (top / underside), on channels and angles
def sheet(z_off, flip, m, rows, name):
    bm = bmesh.new(); n = int(round(2 * RX / PITCH * 4)); xs = [-RX + 2 * RX * i / n for i in range(n + 1)]
    grid = [[bm.verts.new((x, y, zr(y) + AMP * math.cos(2 * math.pi * x / PITCH) + z_off)) for x in xs] for y in rows]
    uv = bm.loops.layers.uv.verify()
    for j in range(len(rows) - 1):
        for i in range(n):
            q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
            f = bm.faces.new(q[::-1] if flip else q)
            for l in f.loops: l[uv].uv = (l.vert.co.x / lib._tile(m), l.vert.co.y / lib._tile(m))
    bm.normal_update()
    return P(lib._obj_from_bm(bm, name, m))
sheet(0.0, False, tin, [RY0, RY1], 'roof_top')
sheet(-0.0025, True, tin_u, [RY0, -0.1, RY1], 'roof_under')
# purlins: 50 x 50 angles across the rafters, sheet resting on the horizontal leg
for y in (-1.06, -0.42, 0.22, 0.86):
    z = zr(y) - AMP
    P(box((2 * RX - 0.06, 0.05, 0.006), loc=(0, y, z - 0.003), rot=(TH, 0, 0), m=steel, bev=0.0015, name='purlin_h'))
    P(box((2 * RX - 0.06, 0.006, 0.05), loc=(0, y - 0.022, z - 0.025), rot=(TH, 0, 0), m=steel, bev=0.0015, name='purlin_v'))
# rafters: 100 x 50 channels from the back wall over the beam, cantilevered to the fascia
L = (RY1 - 0.03 - (RY0 + 0.03)) / math.cos(math.radians(TH)); yc = (RY0 + RY1) / 2
for x, side in ((-2.02, 1), (0.0, 1), (2.02, -1)):
    z = zr(yc) - AMP - 0.05
    P(box((0.006, L, 0.10), loc=(x, yc, z - 0.05), rot=(TH, 0, 0), m=steel, bev=0.0015, name='rafter_web'))
    for dz in (-0.0035, -0.0965):
        P(box((0.05, L, 0.007), loc=(x + side * 0.022, yc, z + dz), rot=(TH, 0, 0), m=steel, bev=0.0015, name='rafter_flange'))
# fascia across the front (a painted sheet on an angle), with a blank panel; side trims along the sheet edges
fz1 = zr(RY0) + AMP + 0.025; fz0 = fz1 - 0.30
P(box((2 * RX + 0.04, 0.02, fz1 - fz0), loc=(0, RY0 - 0.02, (fz0 + fz1) / 2), m=fascia, bev=0.004, name='fascia'))
P(box((2 * RX + 0.02, 0.05, 0.006), loc=(0, RY0 + 0.005, fz0 + 0.003), m=fascia, bev=0.002, name='fascia_lip'))
P(quad(3.3, 0.20, loc=(0, RY0 - 0.0315, (fz0 + fz1) / 2), rot=(90, 0, 0), m=panel, name='fascia_panel'))
P(box((3.34, 0.01, 0.24), loc=(0, RY0 - 0.026, (fz0 + fz1) / 2), m=fascia, bev=0.002, name='fascia_panel_back'))
for s in (-1, 1):
    P(box((0.02, L + 0.02, 0.09), loc=(s * (RX + 0.012), yc, zr(yc) + AMP - 0.03), rot=(TH, 0, 0), m=fascia, bev=0.003, name='barge'))

# ---------------------------------------------------------------- the timetable board: a sheet on spacers, an angle frame, blank paint
bx, bz, bw, bh = 0.95, FL + 1.62, 1.02, 0.70
yb = BY0 - 0.025
P(box((bw + 0.04, 0.012, bh + 0.04), loc=(bx, yb, bz), m=steel, bev=0.003, name='board_back'))
P(quad(bw - 0.02, bh - 0.02, loc=(bx, yb - 0.0065, bz), rot=(90, 0, 0), m=board, name='timetable_board'))
for dz in (-1, 1):
    P(box((bw + 0.05, 0.025, 0.022), loc=(bx, yb - 0.008, bz + dz * (bh / 2 + 0.006)), m=steel, bev=0.003, name='board_frame'))
for dx in (-1, 1):
    P(box((0.022, 0.025, bh + 0.034), loc=(bx + dx * (bw / 2 + 0.006), yb - 0.008, bz), m=steel, bev=0.003, name='board_frame'))

# ---------------------------------------------------------------- finish: UVs (world scale; the atlas face mapped 0..1), subdivide, join
def uv_world(o):
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); uv = bm.loops.layers.uv.verify(); bm.normal_update()
    mats = me.materials
    for f in bm.faces:
        m = mats[f.material_index] if len(mats) else None
        if m is None or m.name in ('tin_top', 'tin_under', 'fascia_panel', 'timetable_board'): continue
        n = f.normal; t = lib._tile(m)
        for l in f.loops:
            co = l.vert.co
            if m.name == 'wall_atlas':
                l[uv].uv = ((co.x + 1.9) / 3.8, (co.z - FL) / 2.1375); continue
            if m.name == 'wall_out':   # see maketex_works.cjs for the layout
                zz = max(0.002, co.z - FL)
                if n.y > .7: l[uv].uv = ((2.14 - co.x) / 4.28, .5 + .5 * min(zz / 2.14, .998))
                elif n.x < -.7 and co.x < -2.0: l[uv].uv = (.25 * (.94 - co.y) / 1.72, .5 * min(zz / 2.30, .996))
                elif n.x > .7 and co.x > 2.0: l[uv].uv = (.25 + .25 * (co.y + .78) / 1.72, .5 * min(zz / 2.30, .996))
                elif n.x > .7: l[uv].uv = (.5 + .25 * (co.y + .78) / 1.49, .5 * min(zz / 2.30, .996))
                else: l[uv].uv = (.75 + .25 * (.71 - co.y) / 1.49, .5 * min(zz / 2.30, .996))
                continue
            ax = max(range(3), key=lambda i: abs(n[i]))
            if ax == 0: u, v = co.y * (1 if n.x > 0 else -1), co.z
            elif ax == 1: u, v = co.x * (-1 if n.y > 0 else 1), co.z
            else: u, v = co.x, co.y
            l[uv].uv = (u / t, v / t)
    bm.to_mesh(me); bm.free()

for o in parts:
    nm = o.data.materials[0].name if o.data.materials else ''
    if nm in ('plaster_white', 'plinth', 'plaster_geru', 'bench_top') or o.name.startswith(('plinth', 'step', 'walls', 'column', 'beam')):
        lib.subdiv_long(o, maxlen=0.42 if not o.name.startswith(('plinth', 'step')) else 0.5, passes=4)
    uv_world(o)
    if o.name.startswith(('walls', 'column', 'beam', 'bench_leg')):
        lib.jitter(o, amt=0.0025, freq=4.0)       # hand-laid plaster is never quite flat
shelter = join(parts, 'shelter')
lib.shade(shelter, 40)
print('TRIS shelter', lib.tris(shelter))

# ---------------------------------------------------------------- AO, then weathering multiplied into it (dust at the feet, splash under the drip line)
def grime():
    me = shelter.data; ca = me.color_attributes['AO']; mats = [m.name for m in me.materials]
    nv, nl, npo = len(me.vertices), len(me.loops), len(me.polygons)
    co = [0.0] * (nv * 3); me.vertices.foreach_get('co', co)
    lv = [0] * nl; me.loops.foreach_get('vertex_index', lv)
    pn = [0.0] * (npo * 3); me.polygons.foreach_get('normal', pn)
    ps = [0] * npo; me.polygons.foreach_get('loop_start', ps)
    pt = [0] * npo; me.polygons.foreach_get('loop_total', pt)
    pm = [0] * npo; me.polygons.foreach_get('material_index', pm)
    col = [0.0] * (nl * 4); ca.data.foreach_get('color', col)
    for p in range(npo):
        mname = mats[pm[p]]; n = Vector(pn[p * 3:p * 3 + 3])
        for li in range(ps[p], ps[p] + pt[p]):
            v = lv[li]; x, y, z = co[v * 3:v * 3 + 3]; g = 1.0
            if abs(n.z) < .6:   # walls, columns, plinth faces
                if z < FL + .02 and mname in ('plinth', 'floor_concrete'): g *= .78 + .22 * min(1, max(0, z) / FL) ** .7
                if z >= FL - .02: g *= 1 - .28 * math.exp(-max(0, z - FL) / .10)
                if n.y > .6 and y > BY1 - .05: g *= 1 - .38 * math.exp(-max(0, z - FL) / .32)          # splash off the back drip line
                if n.y > .6 and y > PY1 - .03 and z < FL + .02: g *= .8
            elif n.z > .6 and abs(z - FL) < .03 and mname == 'floor_concrete':        # floor: dust swept into the corners and along the walls
                if y > CY0:
                    d = min(WX0 - abs(x), BY0 - y); g *= 1 - .30 * math.exp(-max(0, d) / .22)
                else: g *= .93 + .07 * noise.noise(Vector((x * 2, y * 2, 0)))
            elif n.z > .6 and z < STEP_Z + .03 and mname == 'floor_concrete':
                g *= .9
            for k in range(3): col[li * 4 + k] *= g
    ca.data.foreach_set('color', col)

if '--preview' in ARGS or '--export' in ARGS:
    occ = lib.ground_occluder(30, 0.0)
    lib.bake_ao([shelter], occluders=[occ, shelter], samples=96, dist=1.2, domain='CORNER')
    bpy.data.objects.remove(occ)
    grime()

if '--export' in ARGS:
    for o in bpy.context.scene.objects: o.select_set(o == shelter)
    out = os.path.join(OUT, 'shelter.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True,
                              export_vertex_color='NAME', export_vertex_color_name='AO', export_all_vertex_colors=False,
                              export_cameras=False, export_lights=False, export_yup=True, export_image_format='JPEG', export_image_quality=85, export_extras=False)
    print('EXPORTED', out, os.path.getsize(out))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'shelter.blend'))

# ---------------------------------------------------------------- previews (after the save: the preview-only AO multiply never reaches the files)
def preview_ao():
    for m in bpy.data.materials:
        nt = m.node_tree
        if not nt: continue
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is None: continue
        at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'AO'
        sq = nt.nodes.new('ShaderNodeMath'); sq.operation = 'SQRT'; nt.links.new(at.outputs['Color'], sq.inputs[0])
        ma = nt.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = .88; ma.inputs[2].default_value = .12
        nt.links.new(sq.outputs[0], ma.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
        inp = bsdf.inputs['Base Color']
        if inp.links: nt.links.new(inp.links[0].from_socket, mx.inputs[6])
        else: mx.inputs[6].default_value = inp.default_value
        nt.links.new(ma.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], inp)

if '--preview' in ARGS:
    preview_ao()
    lib.TEXD = os.path.join(SITE, 'source', 'life', 'tex')
    # the film turns the shelter to face east; the morning sun (ESE, 19 deg up) then comes from the front-left in these local axes
    lib.SUN_DIR = Vector((-0.362, -0.874, 0.326)).normalized()
    lib.preview_env(sun_strength=4.0, sky=0.9); lib.preview_ground(80, 0.0)
    sc = bpy.context.scene
    try: sc.eevee.use_raytracing = True
    except Exception: pass
    cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens_unit = 'FOV'; cam.data.clip_start = 0.05; cam.data.clip_end = 500
    def shoot(name, loc, tgt, fov, res=(1280, 720)):
        cam.location = loc; d = Vector(tgt) - Vector(loc); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov)
        lib.render_to(os.path.join(PREV, f'shelter_{name}.png'), res=res, samples=48)
    shots = {'eye34': ((-5.2, -6.4, 1.6), (0.1, 0.1, 1.45), 42), 'front': ((0.4, -7.5, 1.55), (0, 0, 1.4), 40),
             'rear34': ((5.5, 6.0, 2.2), (0, 0, 1.3), 42), 'inside': ((-0.9, -2.3, 1.55), (0.7, 0.75, 1.25), 62),
             'high': ((-7.5, -8.5, 6.5), (0, 0, 1.0), 38), 'backcorner': ((3.2, 3.6, 1.6), (1.6, 0.94, 1.3), 50), 'under': ((1.2, -1.9, 1.0), (-0.6, 0.4, 2.7), 70)}
    only = [a.split('=')[1] for a in ARGS if a.startswith('--shots=')]
    for k, v in shots.items():
        if only and k not in only[0].split(','): continue
        shoot(k, *v)

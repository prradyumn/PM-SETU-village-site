# PM-SETU V2 · the village bus, built procedurally (Blender 5.2, headless):
#   blender -b --factory-startup -P source/story2/scripts/bus.py -- [--preview] [--export]
# An ordinary Indian state-transport bus of the Tata LP 909 / Starbus class (front engine, 9.6 m x 2.3 m x 2.95 m,
# 5.0 m wheelbase, 210 mm ground clearance, dual rear wheels), unbranded: cream body, teal skirt, rust pinstripe.
# No text, no logos; the destination board is a decal (decal_dest) the film letters in code.
# Convention (as source/life): metres, front = -Y, up = +Z, origin on the road under the body's centre; after glTF export
# the front is +Z in three.js. Wheels are separate nodes named wheel_* with their origin on the axle, so they can spin.
# Lamp materials: lamp_head, lamp_tail, lamp_ind (emissive, exported at strength 0; the film raises them).
# Textures: source/story2/tex/*.jpg (generated for this project, see CREDITS.txt), tiled by box projection.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(SITE, 'source', 'life', 'scripts'))
import lib
from lib import box, cyl, rod, quad, sweep, lathe, join, mat, finalize
lib.TEXD = os.path.join(SITE, 'source', 'story2', 'tex')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.join(SITE, 'source', 'story2', 'models'); os.makedirs(OUT, exist_ok=True)
PREV = os.path.join(SITE, 'source', 'story2', 'previews'); os.makedirs(PREV, exist_ok=True)
T = lambda n: n if os.path.exists(os.path.join(lib.TEXD, n)) else None   # a texture if it has been made

# ---------------------------------------------------------------- dimensions (m)
L, W, H = 9.6, 2.30, 2.95          # overall
GC = 0.21                          # ground clearance (body floor skirt bottom)
SK = 0.48                          # skirt bottom above road
BELT, WTOP = 1.34, 2.36            # window band: sill and head
ROOF_R = 0.30                      # roof edge radius
YF, YR = -L / 2, L / 2             # front, rear faces
AX_F, AX_R = YF + 2.05, YF + 2.05 + 5.0   # axles (front overhang 2.05, wheelbase 5.0)
TR = 0.50                          # tyre radius (8.25R20 class)
TUMBLE = math.radians(2.5)         # sides lean in above the belt line
RAKE = math.radians(7)             # windscreen raked back

lib.reset(); lib.set_coll('bus')

# ---------------------------------------------------------------- materials
cream = mat('bus_cream', (1, 1, 1) if T('bus_cream.jpg') else (0.86, 0.82, 0.70), rough=0.45, tex=T('bus_cream.jpg'), nor=T('bus_cream_n.jpg'), nor_str=.3, tile=1.6)
teal = mat('bus_teal', (1, 1, 1) if T('bus_teal.jpg') else (0.36, 0.52, 0.5), rough=0.5, tex=T('bus_teal.jpg'), nor=T('bus_teal_n.jpg'), nor_str=.3, tile=1.6)
stripe = mat('bus_stripe', (0.55, 0.16, 0.10), rough=0.45)
black = mat('rubber_black', (0.025, 0.025, 0.025), rough=0.85)
chassis = mat('chassis', (0.06, 0.06, 0.055), rough=0.7, metal=0.3)
chrome = mat('chrome', (0.78, 0.79, 0.80), rough=0.22, metal=1.0)
alu = mat('alu_frame', (0.62, 0.64, 0.66), rough=0.35, metal=0.9)
glass = mat('glass', (0.10, 0.13, 0.14), rough=0.05, spec=0.6)
glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.42
try: glass.surface_render_method = 'BLENDED'
except Exception: pass
tyre = mat('tyre', (0.045, 0.045, 0.045), rough=0.9, nor=T('tyre_n.jpg'), nor_str=.6, tile=0.4)
rim = mat('wheel_disc', (0.55, 0.12, 0.08), rough=0.55, metal=0.4)       # painted steel disc wheel (red oxide)
seat = mat('seat', (1, 1, 1) if T('seat.jpg') else (0.12, 0.16, 0.3), rough=0.7, tex=T('seat.jpg'), tile=0.5)
floor = mat('floor', (0.18, 0.17, 0.16), rough=0.9)
interior = mat('interior', (0.70, 0.68, 0.62), rough=0.8)
grille = mat('grille', (0.05, 0.05, 0.05), rough=0.6, metal=0.4)
plate = mat('plate_yellow', (0.85, 0.66, 0.10), rough=0.5)                # a commercial plate, blank
lamp_h = mat('lamp_head', (0.9, 0.9, 0.85), rough=0.1, emit=(1.0, 0.92, 0.75), emit_str=0.0)
lamp_t = mat('lamp_tail', (0.45, 0.04, 0.03), rough=0.2, emit=(1.0, 0.1, 0.05), emit_str=0.0)
lamp_i = mat('lamp_ind', (0.85, 0.42, 0.05), rough=0.2, emit=(1.0, 0.55, 0.1), emit_str=0.0)
dest = lib.decal('dest', col=(0.04, 0.04, 0.04))                         # destination board, lettered in code

parts = []
def P(o): parts.append(o); return o

# ---------------------------------------------------------------- the body, panel by panel (no booleans)
# lower body (skirt to the window sill) and roof cap (window head to the crown) are cross-sections swept along the length,
# their ends pulled in a little so the vertical corners round off; between them the window band is pillars, glass and frames
TEAL_Z = 1.15                      # teal skirt up to here, just over the wheel arches (the rust pinstripe sits above)
hw = W / 2
def side_x(z): return hw - max(0.0, z - BELT) * math.tan(TUMBLE)
def prism(name, sec, y0, y1, round0=True, round1=True, rake0=None, n_mid=8, mats=None, matfn=None, bottom=None):
    """sec: closed polygon [(x, z)] (counter-clockwise seen from the front); swept from y0 to y1."""
    ends = [(0.0, .94), (0.035, .975), (0.1, .993), (0.22, 1.0)]
    st = []
    if round0: st += [(y0 + d, k, 0) for d, k in ends]
    else: st += [(y0, 1.0, 0)]
    a, b = (y0 + 0.22 if round0 else y0), (y1 - 0.22 if round1 else y1)
    st += [(a + (b - a) * i / n_mid, 1.0, 9) for i in range(1, n_mid)]
    if round1: st += [(y1 - d, k, 1) for d, k in reversed(ends)]
    else: st += [(y1, 1.0, 1)]
    bm = bmesh.new(); rings = []
    for y, k, end in st:
        ring = []
        for x, z in sec:
            yy = y + (rake0(z) if (rake0 and end == 0) else 0.0)
            zz = max(z, bottom(y)) if (bottom and z < TEAL_Z - 0.05) else z      # a wheel arch lifts the skirt
            ring.append(bm.verts.new((x * k, yy, zz)))
        rings.append(ring)
    n = len(sec)
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new([r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i]])
    bm.faces.new(rings[0]); bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update(); lib.bm_uv_box(bm, 1.6, off=(0, 0))
    o = lib._obj_from_bm(bm, name, mats[0])
    for m in mats[1:]: o.data.materials.append(m)
    if matfn:
        for f in o.data.polygons: f.material_index = matfn(f, o.data)
    return o
def zc(f, me): return sum(me.vertices[v].co.z for v in f.vertices) / len(f.vertices)
lower_sec = [(hw - 0.03, SK), (hw, SK + 0.04), (hw, TEAL_Z), (hw, BELT), (-hw, BELT), (-hw, TEAL_Z), (-hw, SK + 0.04), (-hw + 0.03, SK)]
livery = lambda f, me: 2 if f.normal.z < -0.7 else 1 if zc(f, me) < TEAL_Z - 0.01 and abs(f.normal.z) < 0.7 else 0
DOOR_Y0, DOOR_Y1 = AX_F + 0.66, AX_F + 1.42                      # the passenger door, just behind the front wheel (left side)
RA = TR + 0.1                                                     # wheel-arch radius
def arch(ax): return lambda y: TR + math.sqrt(max(0.0, RA * RA - (y - ax) ** 2)) if abs(y - ax) < RA else SK
def lowerp(name, y0, y1, r0, r1, n=3, b=None): return P(prism(name, lower_sec, y0, y1, round0=r0, round1=r1, mats=[cream, teal, chassis], matfn=livery, n_mid=n, bottom=b))
lowerp('lower_1', YF, AX_F - RA, True, False)
lowerp('arch_F', AX_F - RA, AX_F + RA, False, False, n=14, b=arch(AX_F))
lowerp('lower_2', AX_F + RA, DOOR_Y0, False, False, n=1)
lowerp('lower_3', DOOR_Y1, AX_R - RA - 0.12, False, False, n=5)
lowerp('arch_R', AX_R - RA - 0.12, AX_R + RA + 0.12, False, False, n=16, b=lambda y: arch(AX_R)(max(AX_R - RA + 0.001, min(AX_R + RA - 0.001, AX_R + (y - AX_R) * RA / (RA + 0.12)))))
lowerp('lower_4', AX_R + RA + 0.12, YR, False, True)
def liner(ax, r):   # a dark wheel-well liner: half a cylinder over the wheel, across the body (no light through the arch)
    bm = bmesh.new(); n = 14; rows = []
    for i in range(n + 1):
        a = math.pi * i / n; rows.append([bm.verts.new((x, ax + r * math.cos(a), TR + r * math.sin(a))) for x in (-hw + 0.03, hw - 0.03)])
    for r0, r1 in zip(rows, rows[1:]): bm.faces.new([r0[0], r0[1], r1[1], r1[0]])
    bm.normal_update(); return P(lib._obj_from_bm(bm, 'liner', chassis))
liner(AX_F, RA - 0.01); liner(AX_R, RA + 0.05)
for ax, r in ((AX_F, RA), (AX_R, RA + 0.06)):                     # black rubber arch trims
    for sgn in (1, -1):
        P(sweep([(sgn * (hw + 0.012), ax + r * math.cos(a), TR + r * math.sin(a)) for a in [math.pi * i / 16 for i in range(17)]], 0.025, m=black, n=6, name='arch_trim'))
for z0, z1, m in ((SK, TEAL_Z, teal), (TEAL_Z, BELT, cream)):    # the right side carries on past the doorway
    P(box((hw, DOOR_Y1 - DOOR_Y0, z1 - z0), loc=(-hw / 2, (DOOR_Y0 + DOOR_Y1) / 2, (z0 + z1) / 2), m=m, bev=0, name='lower_fill'))
# roof cap: the cant rail above the windows, the rounded roof edge, a gentle crown; peaked forward over the windscreen
def roof_sec(n=6):
    xs = side_x(WTOP); top = H - ROOF_R - 0.05; half = [(xs, WTOP), (xs - (top - WTOP) * math.tan(TUMBLE), top)]
    cx = half[-1][0] - ROOF_R
    for i in range(1, n + 1): a = i / n * math.pi / 2; half.append((cx + ROOF_R * math.cos(a), top + ROOF_R * math.sin(a)))
    half.append((0.0, H))
    return half + [(-x, z) for x, z in reversed(half[:-1])]
RAKE_TOP = (WTOP - BELT) * math.tan(RAKE)
P(prism('roof', roof_sec(), YF + RAKE_TOP - 0.06, YR, mats=[cream], rake0=lambda z: -min(0.08, (z - WTOP) * 0.12), n_mid=10))
# window band: pillars (cream), recessed glass, aluminium sliding frames, rubber seals
def band_pillar(x_sign, y, w=0.09, name='pillar', m=cream):
    zc_ = (BELT + WTOP) / 2; x = x_sign * (side_x(zc_) - 0.03)
    o = box((0.06, w, WTOP - BELT), loc=(x, y, zc_), rot=(0, -x_sign * math.degrees(TUMBLE), 0), m=m, bev=0.008, name=name); return P(o)
def window(x_sign, y0, y1, slider=True):
    zc_ = (BELT + WTOP) / 2; x = x_sign * (side_x(zc_) - 0.045); w = y1 - y0; h = WTOP - BELT
    g = quad(w, h - 0.02, loc=(x, (y0 + y1) / 2, zc_), rot=(90, -x_sign * math.degrees(TUMBLE), 90 * x_sign), m=glass, name='glass'); P(g)
    xo = x_sign * (side_x(zc_) - 0.03)
    for z in (BELT + 0.02, WTOP - 0.02): P(box((0.05, w, 0.045), loc=(xo, (y0 + y1) / 2, z), m=alu, bev=0.006, name='frame_h'))
    if slider:
        P(box((0.035, w, 0.03), loc=(xo, (y0 + y1) / 2, BELT + h * 0.46), m=alu, bev=0.005, name='rail'))
        P(box((0.035, 0.03, h * 0.46), loc=(xo, (y0 + y1) / 2, BELT + h * 0.23), m=alu, bev=0.005, name='sash'))
        P(box((0.03, 0.025, h * 0.5), loc=(xo, (y0 + y1) / 2 + w * 0.25, BELT + h * 0.72), m=alu, bev=0.005, name='sash'))
YB0, YB1 = YF + 0.18, YR - 0.62                                     # the band runs from behind the A-pillar to the rear pillar
for x_sign in (1, -1):
    y0 = DOOR_Y1 + 0.02 if x_sign == 1 else YB0 + 0.55
    edges = [y0 + (YB1 - y0) * i / 8 for i in range(9)]
    if x_sign == -1: edges = [YB0] + edges                          # the driver's window
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        band_pillar(x_sign, a); window(x_sign, a + 0.045, b - 0.045, slider=not (x_sign == -1 and i == 0))
    band_pillar(x_sign, YB1, w=0.12)
    P(box((0.06, YR - YB1 - 0.05, WTOP - BELT), loc=(x_sign * (side_x((BELT + WTOP) / 2) - 0.03), (YB1 + YR) / 2, (BELT + WTOP) / 2), rot=(0, -x_sign * math.degrees(TUMBLE), 0), m=cream, bev=0.01, name='rear_pillar'))
band_pillar(1, YB0 + 0.03, w=0.1); window(1, YB0 + 0.09, DOOR_Y0 - 0.04, slider=False); band_pillar(1, DOOR_Y0 - 0.01, w=0.06)   # left front quarter window
# front: raked two-piece windscreen, A-pillars, centre pillar, black gasket
def rk(z): return (z - BELT) * math.tan(RAKE)
zc_ = (BELT + WTOP) / 2
for s in (-1, 1):
    P(quad(hw - 0.15, WTOP - BELT - 0.04, loc=(s * (hw / 2 - 0.02), YF + 0.03 + rk(zc_), zc_), rot=(90 - math.degrees(RAKE), 0, 0), m=glass, name='windscreen'))
    P(box((0.12, 0.09, WTOP - BELT + 0.02), loc=(s * (hw - 0.07), YF + 0.06 + rk(zc_), zc_), rot=(-math.degrees(RAKE), 0, 0), m=cream, bev=0.02, name='a_pillar'))
P(box((0.06, 0.05, WTOP - BELT), loc=(0, YF + 0.03 + rk(zc_), zc_), rot=(-math.degrees(RAKE), 0, 0), m=black, bev=0.01, name='centre_pillar'))
for z in (BELT + 0.02, WTOP - 0.01): P(box((W - 0.22, 0.05, 0.04), loc=(0, YF + 0.04 + rk(z), z), m=black, bev=0.008, name='ws_seal'))
for s in (-1, 1):   # wipers, parked low
    P(rod((s * 0.5 - 0.38, YF + 0.02 + rk(BELT + 0.06), BELT + 0.06), (s * 0.5 + 0.22, YF + 0.02 + rk(BELT + 0.16), BELT + 0.16), 0.01, m=black, n=6, name='wiper'))
# rear: the rear window between broad pillars
P(quad(W - 0.9, WTOP - BELT - 0.2, loc=(0, YR - 0.02, zc_ + 0.05), rot=(90, 0, 180), m=glass, name='rear_glass'))
for s in (-1, 1): P(box((0.42, 0.06, WTOP - BELT), loc=(s * (hw - 0.24), YR - 0.03, zc_), m=cream, bev=0.02, name='rear_post'))
P(box((W - 0.5, 0.06, 0.12), loc=(0, YR - 0.03, BELT + 0.06), m=cream, bev=0.01, name='rear_sill'))
# the passenger door: two folding leaves, glass above, black edges, a grab rail and two steps up
for k in (0, 1):
    yc = DOOR_Y0 + (k + .5) * (DOOR_Y1 - DOOR_Y0) / 2; w = (DOOR_Y1 - DOOR_Y0) / 2 - 0.015
    P(box((0.04, w, TEAL_Z - SK - 0.02), loc=(hw - 0.06, yc, (SK + TEAL_Z) / 2 + 0.01), m=teal, bev=0.008, name='door_low'))
    P(box((0.04, w, BELT - TEAL_Z), loc=(hw - 0.06, yc, (TEAL_Z + BELT) / 2), m=cream, bev=0.008, name='door_mid'))
    P(quad(w - 0.06, WTOP - BELT - 0.06, loc=(hw - 0.06, yc, zc_), rot=(90, 0, 90), m=glass, name='door_glass'))
    for y in (yc - w / 2 + 0.02, yc + w / 2 - 0.02): P(box((0.05, 0.035, WTOP - SK), loc=(hw - 0.055, y, (SK + WTOP) / 2), m=black, bev=0.006, name='door_edge'))
P(box((0.05, DOOR_Y1 - DOOR_Y0, 0.04), loc=(hw - 0.055, (DOOR_Y0 + DOOR_Y1) / 2, WTOP), m=black, bev=0.006, name='door_head'))
for i, (z, d) in enumerate(((SK - 0.1, 0.3), (SK + 0.18, 0.22))):
    P(box((d, DOOR_Y1 - DOOR_Y0 - 0.04, 0.05), loc=(hw - d / 2 - 0.04 - 0.1 * (1 - i), (DOOR_Y0 + DOOR_Y1) / 2, z), m=chassis, bev=0.01, name='step'))
P(rod((hw - 0.14, DOOR_Y0 + 0.05, SK + 0.5), (hw - 0.14, DOOR_Y0 + 0.05, WTOP - 0.1), 0.016, m=chrome, n=8, name='grab'))

# ---------------------------------------------------------------- livery details: pinstripe, rub rails
for z in (TEAL_Z + 0.045, BELT - 0.03):
    for s in (1, -1):
        P(box((0.012, L - 0.6, 0.05 if z < BELT - .1 else 0.025), loc=(s * (W / 2 + 0.004), 0, z), m=stripe if z < BELT - .1 else chrome, bev=0.003, name='stripe'))
P(box((W - 0.2, 0.012, 0.05), loc=(0, YF - 0.004, TEAL_Z + 0.045), m=stripe, bev=0.003, name='stripe_f'))
P(box((W - 0.2, 0.012, 0.05), loc=(0, YR + 0.004, TEAL_Z + 0.045), m=stripe, bev=0.003, name='stripe_r'))
P(box((0.06, L - 0.3, 0.06), loc=(W / 2 + 0.01, 0, SK + 0.06), m=black, bev=0.01, name='rubrail'))
P(box((0.06, L - 0.3, 0.06), loc=(-W / 2 - 0.01, 0, SK + 0.06), m=black, bev=0.01, name='rubrail'))

# ---------------------------------------------------------------- front: destination board, grille, lamps, bumper, plate, mirrors
P(quad(W - 0.6, 0.26, loc=(0, YF + RAKE_TOP - 0.075, WTOP + 0.2), rot=(90, 0, 180), m=dest, name='dest_board'))   # destination board under the peak
P(box((W - 0.5, 0.03, 0.34), loc=(0, YF + RAKE_TOP - 0.06, WTOP + 0.2), m=black, bev=0.01, name='dest_frame'))
# the front panel: a big louvred grille in the middle, rectangular headlamps low at the corners, amber indicators above
P(box((1.15, 0.04, 0.5), loc=(0, YF - 0.012, 0.98), m=grille, bev=0.01, name='grille'))
for i in range(8): P(box((1.08, 0.035, 0.028), loc=(0, YF - 0.03, 0.78 + i * 0.058), rot=(-25, 0, 0), m=cream, bev=0.004, name='louvre'))
P(box((0.42, 0.03, 0.06), loc=(0, YF - 0.03, 1.27), m=black, bev=0.005, name='badge_blank'))
for s_ in (-1, 1):
    P(box((0.26, 0.05, 0.17), loc=(s_ * 0.86, YF - 0.012, 0.72), m=chrome, bev=0.015, name='lamp_bezel'))
    P(box((0.22, 0.05, 0.13), loc=(s_ * 0.86, YF - 0.03, 0.72), m=lamp_h, bev=0.02, name='headlamp'))
    P(box((0.14, 0.04, 0.06), loc=(s_ * 0.86, YF - 0.02, 1.18), m=lamp_i, bev=0.01, name='indicator'))
    P(box((0.07, 0.04, 0.05), loc=(s_ * (hw - 0.14), YF + RAKE_TOP - 0.02, H - 0.12), m=lamp_i, bev=0.01, name='marker'))
    # rear-view mirror on a bent stalk out ahead of the front corner (Indian buses carry big ones)
    P(sweep([(s_ * (hw - 0.05), YF + 0.15, WTOP - 0.05), (s_ * (hw + 0.16), YF - 0.08, WTOP - 0.02), (s_ * (hw + 0.2), YF - 0.22, WTOP - 0.2)], 0.014, m=black, n=6, name='mirror_arm'))
    P(box((0.05, 0.2, 0.36), loc=(s_ * (hw + 0.21), YF - 0.24, WTOP - 0.4), m=black, bev=0.02, name='mirror'))
P(box((W + 0.04, 0.16, 0.2), loc=(0, YF - 0.06, SK - 0.02), m=chrome, bev=0.02, name='bumper_f'))
P(box((0.52, 0.015, 0.12), loc=(0, YF - 0.145, SK - 0.02), m=plate, bev=0.004, name='plate_f'))
P(box((0.3, 0.12, 0.05), loc=(0, YF - 0.15, SK - 0.16), m=chassis, bev=0.01, name='tow'))

# ---------------------------------------------------------------- rear: lamps, bumper, ladder to the roof carrier
for s in (-1, 1):
    P(box((0.16, 0.04, 0.3), loc=(s * (W / 2 - 0.16), YR + 0.015, SK + 0.42), m=lamp_t, bev=0.01, name='taillamp'))
    P(box((0.16, 0.04, 0.08), loc=(s * (W / 2 - 0.16), YR + 0.015, SK + 0.22), m=lamp_i, bev=0.01, name='rear_ind'))
P(box((W, 0.14, 0.18), loc=(0, YR + 0.05, SK - 0.03), m=chassis, bev=0.02, name='bumper_r'))
P(box((0.52, 0.015, 0.12), loc=(0, YR + 0.125, SK + 0.12), m=plate, bev=0.004, name='plate_r'))
lx = -W / 2 + 0.35
for s in (-0.18, 0.18): P(rod((lx + s, YR + 0.07, SK + 0.3), (lx + s, YR + 0.07, H + 0.12), 0.016, m=chrome, n=8, name='ladder'))
for z in [SK + 0.4 + i * 0.3 for i in range(7)]: P(rod((lx - 0.18, YR + 0.07, z), (lx + 0.18, YR + 0.07, z), 0.012, m=chrome, n=6, name='rung'))

# ---------------------------------------------------------------- roof: luggage carrier
for s in (-1, 1):
    P(rod((s * (W / 2 - 0.2), YF + 1.2, H + 0.16), (s * (W / 2 - 0.2), YR - 0.4, H + 0.16), 0.02, m=chrome, n=8, name='carrier_rail'))
    for y in [YF + 1.2 + i * (L - 1.6) / 9 for i in range(10)]:
        P(rod((s * (W / 2 - 0.2), y, H - 0.02), (s * (W / 2 - 0.2), y, H + 0.16), 0.016, m=chrome, n=6, name='carrier_post'))
for y in [YF + 1.2 + i * (L - 1.6) / 6 for i in range(7)]: P(rod((-(W / 2 - 0.2), y, H + 0.1), (W / 2 - 0.2, y, H + 0.1), 0.014, m=chrome, n=6, name='carrier_bar'))
P(box((0.9, 0.6, 0.16), loc=(0, YF + 2.6, H + 0.04), m=interior, bev=0.03, name='roof_vent'))

# ---------------------------------------------------------------- underneath: chassis rails, axles, tank, exhaust, mud flaps
for s in (-0.42, 0.42): P(box((0.08, L - 1.2, 0.22), loc=(s, 0.2, SK - 0.05), m=chassis, bev=0.01, name='rail'))
P(box((0.5, 0.9, 0.42), loc=(-W / 2 + 0.38, AX_F + 2.4, SK - 0.05), m=chassis, bev=0.03, name='fuel_tank'))
P(rod((W / 2 - 0.4, AX_R + 1.9, SK - 0.12), (W / 2 - 0.4, YR + 0.12, SK - 0.12), 0.05, m=chassis, n=10, name='exhaust'))
for y in (AX_F, AX_R):
    P(rod((-W / 2 + 0.25, y, TR), (W / 2 - 0.25, y, TR), 0.06, m=chassis, n=10, name='axle'))
P(lib.sphere(0.2, loc=(0, AX_R, TR), m=chassis, seg=12, rings=8, name='diff'))
for s in (-1, 1):
    for y in (AX_F + TR + 0.2, AX_R + TR + 0.25):
        P(box((0.3, 0.02, 0.38), loc=(s * (W / 2 - 0.2), y, 0.33), m=black, bev=0.005, name='mudflap'))

# ---------------------------------------------------------------- inside, seen through the glass: floor, seats, rails, driver
P(box((W - 0.12, L - 0.3, 0.05), loc=(0, 0, SK + 0.42), m=floor, bev=0, name='floor'))
P(box((W - 0.1, L - 0.2, 0.02), loc=(0, 0, H - 0.08), m=interior, bev=0, name='ceiling'))
for side in (1, -1):
    P(box((0.03, L - 0.4, WTOP - SK - 0.5), loc=(side * (W / 2 - 0.08), 0, (SK + 0.45 + BELT) / 2), m=interior, bev=0, name='inner_wall'))
r0 = AX_F + 1.3; rows = int((YR - 0.55 - r0) / 0.74) + 1
for i in range(rows):
    y = r0 + i * 0.74
    for x in (-0.78, -0.33, 0.33, 0.78):
        if x > 0 and y < DOOR_Y1 + 0.1: continue
        P(box((0.42, 0.42, 0.08), loc=(x, y, SK + 0.86), m=seat, bev=0.02, name='seat'))
        P(box((0.42, 0.08, 0.62), loc=(x, y + 0.2, SK + 1.18), m=seat, bev=0.025, name='seatback'))
        P(rod((x - 0.19, y + 0.23, SK + 1.5), (x + 0.19, y + 0.23, SK + 1.5), 0.012, m=chrome, n=6, name='seat_rail'))
for s in (-0.55, 0.55): P(rod((s, YF + 1.0, H - 0.25), (s, YR - 0.5, H - 0.25), 0.015, m=chrome, n=6, name='hand_rail'))
P(box((0.45, 0.45, 0.1), loc=(-0.65, YF + 0.95, SK + 0.95), m=seat, bev=0.02, name='driver_seat'))
P(box((0.45, 0.08, 0.6), loc=(-0.65, YF + 1.18, SK + 1.25), m=seat, bev=0.02, name='driver_back'))
P(lathe([(0.0, 0), (0.24, 0), (0.25, 0.02), (0.21, 0.03)], m=black, n=24, loc=(-0.65, YF + 0.55, SK + 1.4), rot=(-55, 0, 0), name='steering'))
P(box((W - 0.3, 0.4, 0.35), loc=(0, YF + 0.35, SK + 0.95), m=grille, bev=0.03, name='dash'))
P(box((0.7, 0.9, 0.55), loc=(0.15, YF + 0.75, SK + 0.72), m=interior, bev=0.05, name='engine_hood'))   # the front-engine hump

# ---------------------------------------------------------------- wheels: single front, dual rear; each a node on its axle
wheels = []
def wheel(name, x, y, dual):
    objs = []
    offs = (0.0,) if not dual else (-0.14, 0.14)
    for o in offs:
        prof = [(0.0, -0.13), (0.29, -0.13), (0.30, -0.12), (TR - 0.04, -0.12), (TR, -0.09), (TR, 0.09), (TR - 0.04, 0.12), (0.30, 0.12), (0.29, 0.13), (0.0, 0.13)]
        t = lathe(prof, m=tyre, n=36, name='tyre'); t.rotation_euler = (0, math.radians(90), 0); t.location = (o, 0, 0); lib.apply_xf(t); objs.append(t)
        d = cyl(0.28, 0.2, loc=(o, 0, 0), rot=(0, 90, 0), m=rim, n=24, name='disc'); objs.append(d)
    side = 1 if x > 0 else -1
    objs.append(cyl(0.11, 0.06, loc=(side * (0.13 + (0.14 if dual else 0)), 0, 0), rot=(0, 90, 0), m=chassis, n=16, name='hub'))
    for k in range(8):   # wheel nuts
        a = k / 8 * math.tau
        objs.append(cyl(0.018, 0.04, loc=(side * (0.14 + (0.14 if dual else 0)), 0.16 * math.cos(a), 0.16 * math.sin(a)), rot=(0, 90, 0), m=chrome, n=6, name='nut'))
    w = join(objs, name); w.location = (x, y, TR); lib.shade(w, 40); wheels.append(w); return w
for s, sx in ((1, 'L'), (-1, 'R')):
    wheel('wheel_F' + sx, s * (W / 2 - 0.2), AX_F, False)
    wheel('wheel_R' + sx, s * (W / 2 - 0.32), AX_R, True)

# ---------------------------------------------------------------- finish: join by material group, smooth, AO, export
static = list(parts)
for o in static: lib.shade(o, 35)
gl = [o for o in static if o.data.materials and o.data.materials[0] == glass]
rest = [o for o in static if o not in gl]
bodyj = join(rest, 'bus_body')
glassj = join(gl, 'bus_glass')
print('tris body', lib.tris(bodyj), 'glass', lib.tris(glassj), 'wheels', sum(lib.tris(w) for w in wheels))

if '--preview' in ARGS or '--export' in ARGS:
    occ = lib.ground_occluder(40, 0.0)
    lib.bake_ao([bodyj] + wheels, occluders=[occ, bodyj] + wheels, samples=48, dist=0.8, domain='CORNER')
    bpy.data.objects.remove(occ)
if '--preview' in ARGS:
    lib.TEXD = os.path.join(SITE, 'source', 'life', 'tex'); lib.preview_env(sun_strength=4.0, sky=0.8); lib.preview_ground(60, 0.0)
    for name, az, el in (('front34', -38, 10), ('rear34', 145, 12), ('side', 90, 4), ('top', -30, 55)):
        lib.frame_cam([bodyj] + wheels, azim=az, elev=el, fov=28, pad=1.05)
        lib.render_to(os.path.join(PREV, f'bus_{name}.png'), res=(960, 600), samples=32)
if '--export' in ARGS:
    out = os.path.join(OUT, 'bus.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_apply=True,
                              export_vertex_color='NAME', export_vertex_color_name='AO', export_all_vertex_colors=False,
                              export_cameras=False, export_lights=False, export_yup=True, export_image_format='JPEG', export_image_quality=80, export_extras=False)
    print('EXPORTED', out, os.path.getsize(out))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'bus.blend'))

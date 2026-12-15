# PM-SETU life kit - shared Blender helpers (Blender 5.2, run via -b -P)
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, Euler, noise

LIFE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEXD = os.path.join(LIFE, 'tex')
PH = '/private/tmp/claude-501/s/471600148310/scratchpad/ph'
R = random.Random(7)
COLL = None


def reset():
    global COLL
    bpy.ops.wm.read_factory_settings(use_empty=True)
    COLL = bpy.context.scene.collection
    bpy.context.scene.unit_settings.system = 'METRIC'


def set_coll(name, parent=None):
    """Make/choose the collection new objects go into."""
    global COLL
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(c)
    COLL = c
    return c

# ------------------------------------------------------------------ images / materials

def img(fname, noncolor=False):
    p = fname if os.path.isabs(fname) else os.path.join(TEXD, fname)
    im = bpy.data.images.load(p, check_existing=True)
    if noncolor:
        im.colorspace_settings.name = 'Non-Color'
    return im


def mat(name, col=(0.8, 0.8, 0.8), rough=0.6, metal=0.0, tex=None, nor=None, nor_str=1.0,
        tile=1.0, alpha_img=None, emit=None, emit_str=1.0, spec=0.5):
    """Principled material.  tex: base colour image (multiplied by col).  tile: metres per texture repeat."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m['tile'] = tile
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    try:
        bsdf.inputs['Specular IOR Level'].default_value = spec
    except KeyError:
        pass
    c4 = (col[0], col[1], col[2], 1.0)
    bsdf.inputs['Base Color'].default_value = c4
    m.diffuse_color = c4
    if tex:
        ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img(tex); ti.location = (-700, 300)
        if tuple(col) != (1, 1, 1):
            mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
            mx.location = (-350, 300)
            mx.inputs['Factor'].default_value = 1.0
            nt.links.new(ti.outputs['Color'], mx.inputs[6])
            mx.inputs[7].default_value = c4
            nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])
        else:
            nt.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
        if alpha_img == 'self':
            rnd = nt.nodes.new('ShaderNodeMath'); rnd.operation = 'ROUND'; rnd.location = (-350, 0)
            nt.links.new(ti.outputs['Alpha'], rnd.inputs[0])
            nt.links.new(rnd.outputs[0], bsdf.inputs['Alpha'])
            try:
                m.surface_render_method = 'DITHERED'
            except Exception:
                pass
    if nor:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img(nor, True); tn.location = (-700, -200)
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.location = (-350, -200)
        nm.inputs['Strength'].default_value = nor_str
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if emit:
        bsdf.inputs['Emission Color'].default_value = (emit[0], emit[1], emit[2], 1)
        bsdf.inputs['Emission Strength'].default_value = emit_str
    return m


def decal(did, col=(0.85, 0.2, 0.6), alpha=False):
    """Placeholder decal material decal_<id>: plain colour (web swaps texture)."""
    name = 'decal_' + did
    m = bpy.data.materials.get(name)
    if m:
        return m
    if alpha:
        # tiny placeholder RGBA strip image so the exporter writes alphaMode MASK
        im = bpy.data.images.get('ph_' + did)
        if im is None:
            w, h = 64, 64
            im = bpy.data.images.new('ph_' + did, w, h, alpha=True)
            px = []
            for y in range(h):
                for x in range(w):
                    on = (x % 16) < 13 and (y % 32) > 2
                    px += [col[0], col[1], col[2], 1.0 if on else 0.0]
            im.pixels[:] = px
            im.filepath_raw = os.path.join(TEXD, 'ph_%s.png' % did)
            im.file_format = 'PNG'
            im.save()
        m = bpy.data.materials.new(name)
        nt = m.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = im; ti.interpolation = 'Closest'
        nt.links.new(ti.outputs['Color'], bsdf.inputs['Base Color'])
        rnd = nt.nodes.new('ShaderNodeMath'); rnd.operation = 'ROUND'
        nt.links.new(ti.outputs['Alpha'], rnd.inputs[0]); nt.links.new(rnd.outputs[0], bsdf.inputs['Alpha'])
        bsdf.inputs['Roughness'].default_value = 0.5
        m.diffuse_color = (col[0], col[1], col[2], 1)
        try:
            m.surface_render_method = 'DITHERED'
        except Exception:
            pass
        m['tile'] = 1.0
        return m
    m = mat(name, col, rough=0.75)
    return m

# ------------------------------------------------------------------ mesh building


def _obj_from_bm(bm, name, m):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    COLL.objects.link(ob)
    if m is not None:
        me.materials.append(m)
    return ob


def _xf(loc=(0, 0, 0), rot=(0, 0, 0), scl=None):
    M = Matrix.Translation(Vector(loc)) @ Euler([math.radians(a) for a in rot], 'XYZ').to_matrix().to_4x4()
    if scl:
        M = M @ Matrix.Diagonal((scl[0], scl[1], scl[2], 1))
    return M


def _tile(m):
    try:
        return float(m['tile']) if m else 1.0
    except Exception:
        return 1.0


def bm_uv_box(bm, tile, off=None):
    uv = bm.loops.layers.uv.verify()
    off = off or (R.random(), R.random())
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            co = l.vert.co
            if ax == 0:
                u, v = co.y * (1 if n.x > 0 else -1), co.z
            elif ax == 1:
                u, v = co.x * (-1 if n.y > 0 else 1), co.z
            else:
                u, v = co.x, co.y
            l[uv].uv = (u / tile + off[0], v / tile + off[1])


def box(size, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bev=0.006, seg=1, name='box', taper=None):
    """Box centred at loc. size=(x,y,z). taper=(sx,sy) scales the top face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper and v.co.z > 0:
            v.co.x *= taper[0]; v.co.y *= taper[1]
    if bev > 0:
        bev = min(bev, min(size) * 0.45)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
    bm.transform(_xf(loc, rot))
    bm.normal_update()
    bm_uv_box(bm, _tile(m))
    return _obj_from_bm(bm, name, m)


def cyl(r, h, loc=(0, 0, 0), rot=(0, 0, 0), m=None, n=16, r2=None, caps=True, bev=0.0, name='cyl'):
    """Cylinder/cone centred at loc, axis Z before rotation."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=n, radius1=r,
                          radius2=(r if r2 is None else r2), depth=h)
    if bev > 0 and caps:
        rim = [e for e in bm.edges if len(e.link_faces) == 2 and
               abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.3]
        bmesh.ops.bevel(bm, geom=rim, offset=min(bev, h * 0.4), segments=1, affect='EDGES', clamp_overlap=True)
    bm.transform(_xf(loc, rot))
    bm.normal_update()
    bm_uv_box(bm, _tile(m))
    return _obj_from_bm(bm, name, m)


def rod(p1, p2, r, m=None, n=8, caps=True, name='rod', r2=None):
    """Cylinder between two points."""
    p1, p2 = Vector(p1), Vector(p2)
    d = p2 - p1
    L = d.length
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=n, radius1=r, radius2=(r if r2 is None else r2), depth=L)
    M = Matrix.Translation((p1 + p2) / 2) @ q.to_matrix().to_4x4()
    bm.transform(M)
    bm.normal_update()
    # cylindrical-ish uv along length
    uv = bm.loops.layers.uv.verify()
    t = _tile(m)
    for f in bm.faces:
        for l in f.loops:
            lc = M.inverted() @ l.vert.co
            a = math.atan2(lc.y, lc.x)
            l[uv].uv = (a * r / t, lc.z / t)
    return _obj_from_bm(bm, name, m)


def lathe(profile, m=None, n=24, loc=(0, 0, 0), rot=(0, 0, 0), closed=False, name='lathe', jit=0.0, seam_off=0.0):
    """Revolve profile [(r,z),...] around Z. closed=True joins last->first (torus-like)."""
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        ring = []
        if r < 1e-6:
            ring = [bm.verts.new((0, 0, z))] * n
        else:
            for i in range(n):
                a = 2 * math.pi * i / n + seam_off
                rr = r * (1 + (noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, z * 3))) * jit if jit else 0))
                ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        rings.append(ring)
    uvd = []
    acc = 0.0
    for k, (r, z) in enumerate(profile):
        if k:
            pr, pz = profile[k - 1]
            acc += math.hypot(r - pr, z - pz)
        uvd.append(acc)
    rmax = max(p[0] for p in profile)
    t = _tile(m)
    nr = len(rings)
    rng = range(nr if closed else nr - 1)
    faces = []
    for k in rng:
        A, B = rings[k], rings[(k + 1) % nr]
        for i in range(n):
            j = (i + 1) % n
            vs = [A[i], A[j], B[j], B[i]]
            uniq = []
            for v in vs:
                if v not in uniq:
                    uniq.append(v)
            if len(uniq) < 3:
                continue
            try:
                f = bm.faces.new(uniq)
            except ValueError:
                continue
            faces.append((f, k, i))
    bm.normal_update()
    uv = bm.loops.layers.uv.verify()
    circ = 2 * math.pi * rmax
    for f, k, i in faces:
        for l in f.loops:
            v = l.vert
            kk = k if v in rings[k] else (k + 1) % nr
            ii = None
            ring = rings[kk]
            idx = [q for q in range(n) if ring[q] is v]
            ii = idx[0] if idx else 0
            if ii == 0 and (i == n - 1) and len(set(ring)) > 1:
                ii = n
            u = ii / n * circ / t
            vv = (uvd[kk] if kk < len(uvd) else uvd[-1] + 0.1) / t
            l[uv].uv = (u, vv)
    bm.transform(_xf(loc, rot))
    bm.normal_update()
    # ensure outward normals
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj_from_bm(bm, name, m)


def sweep(pts, r, m=None, n=8, closed=False, caps=True, name='sweep', rfun=None):
    """Tube along polyline pts with radius r (rfun(t)->scale optional)."""
    P = [Vector(p) for p in pts]
    N = len(P)
    T = []
    for i in range(N):
        if closed:
            d = P[(i + 1) % N] - P[i - 1]
        else:
            d = (P[min(i + 1, N - 1)] - P[max(i - 1, 0)])
        T.append(d.normalized())
    up = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    Nn = [T[0].cross(up).normalized()]
    for i in range(1, N):
        b = Nn[-1] - T[i] * Nn[-1].dot(T[i])
        if b.length < 1e-6:
            b = T[i].orthogonal()
        Nn.append(b.normalized())
    bm = bmesh.new()
    rings = []
    L = [0.0]
    for i in range(1, N):
        L.append(L[-1] + (P[i] - P[i - 1]).length)
    for i in range(N):
        B = T[i].cross(Nn[i])
        s = rfun(L[i] / max(L[-1], 1e-6)) if rfun else 1.0
        ring = [bm.verts.new(P[i] + (Nn[i] * math.cos(2 * math.pi * k / n) + B * math.sin(2 * math.pi * k / n)) * r * s) for k in range(n)]
        rings.append(ring)
    uv = bm.loops.layers.uv.verify()
    t = _tile(m)
    segs = range(N if closed else N - 1)
    for i in segs:
        A, Bq = rings[i], rings[(i + 1) % N]
        for k in range(n):
            kk = (k + 1) % n
            f = bm.faces.new([A[k], A[kk], Bq[kk], Bq[k]])
            l0 = L[i]; l1 = L[i + 1] if i + 1 < N else L[-1] + (P[0] - P[-1]).length
            cs = [(k, l0), (k + 1, l0), (k + 1, l1), (k, l1)]
            for lp, (a, b) in zip(f.loops, cs):
                lp[uv].uv = (a / n * 2 * math.pi * r / t, b / t)
    if caps and not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj_from_bm(bm, name, m)


def quad(w, h, loc=(0, 0, 0), rot=(90, 0, 0), m=None, name='quad', uv01=True, segs=(1, 1)):
    """Plane w x h in its local XY, rotated (default faces -Y when rot=(90,0,0)). UV fills 0..1 upright."""
    bm = bmesh.new()
    nx, ny = segs
    vs = [[bm.verts.new(((i / nx - 0.5) * w, (j / ny - 0.5) * h, 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    uv = bm.loops.layers.uv.verify()
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new([vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]])
            for l in f.loops:
                c = l.vert.co
                l[uv].uv = (c.x / w + 0.5, c.y / h + 0.5) if uv01 else (c.x / _tile(m), c.y / _tile(m))
    bm.transform(_xf(loc, rot))
    bm.normal_update()
    return _obj_from_bm(bm, name, m)


def sphere(r, loc=(0, 0, 0), m=None, seg=10, rings=6, scl=(1, 1, 1), rot=(0, 0, 0), name='sph', jit=0.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    if jit:
        o = Vector((R.random() * 10, R.random() * 10, R.random() * 10))
        for v in bm.verts:
            v.co *= 1 + jit * noise.noise(v.co * 3 / max(r, 0.01) + o)
    for v in bm.verts:
        v.co = Vector((v.co.x * scl[0], v.co.y * scl[1], v.co.z * scl[2]))
    bm.transform(_xf(loc, rot))
    bm.normal_update()
    bm_uv_box(bm, _tile(m))
    return _obj_from_bm(bm, name, m)


def ico(r, loc=(0, 0, 0), m=None, sub=1, scl=(1, 1, 1), rot=(0, 0, 0), name='ico', jit=0.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    if jit:
        o = Vector((R.random() * 10, R.random() * 10, R.random() * 10))
        for v in bm.verts:
            v.co *= 1 + jit * noise.noise(v.co * 2.5 / max(r, 0.01) + o)
    for v in bm.verts:
        v.co = Vector((v.co.x * scl[0], v.co.y * scl[1], v.co.z * scl[2]))
    bm.transform(_xf(loc, rot))
    bm.normal_update()
    bm_uv_box(bm, _tile(m))
    return _obj_from_bm(bm, name, m)


def poly_extrude(pts2d, h, loc=(0, 0, 0), rot=(0, 0, 0), m=None, name='pext', bev=0.0):
    """Extrude a 2D polygon (XY) by h along Z."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0)) for x, y in pts2d]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    for v in top:
        v.co.z += h
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.transform(_xf(loc, rot))
    bm.normal_update()
    bm_uv_box(bm, _tile(m))
    return _obj_from_bm(bm, name, m)

# ------------------------------------------------------------------ object utils


def join(objs, name):
    objs = [o for o in objs if o is not None]
    if len(objs) == 1:
        o = objs[0]
        o.name = name; o.data.name = name
        return o
    with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs,
                                   selected_editable_objects=objs):
        bpy.ops.object.join()
    o = objs[0]
    o.name = name; o.data.name = name
    return o


def apply_xf(o):
    o.data.transform(o.matrix_basis)
    o.matrix_basis = Matrix()


def jitter(o, amt=0.01, freq=3.0, seed=None):
    s = Vector((R.random() * 50, R.random() * 50, R.random() * 50)) if seed is None else Vector(seed)
    for v in o.data.vertices:
        v.co += noise.noise_vector(v.co * freq + s) * amt


def bend_sag(o, axis=0, amount=0.02):
    """Sag middle of an object downward along an axis (e.g. a rope or plank)."""
    xs = [v.co[axis] for v in o.data.vertices]
    a, b = min(xs), max(xs)
    for v in o.data.vertices:
        t = (v.co[axis] - a) / max(b - a, 1e-6)
        v.co.z -= amount * 4 * t * (1 - t)


def shade(o, angle=35):
    me = o.data
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(angle))


def finalize(o, angle=35, origin='bottom'):
    """Smooth-by-angle, origin bottom-centre at world origin."""
    shade(o, angle)
    if origin == 'bottom':
        vs = [v.co for v in o.data.vertices]
        mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
        mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
        c = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
        o.data.transform(Matrix.Translation(-c))
    o.location = (0, 0, 0)
    return o


def tris(o):
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg)
    me = e.to_mesh()
    t = sum(len(p.vertices) - 2 for p in me.polygons)
    e.to_mesh_clear()
    return t


def subdiv_long(o, maxlen=0.6, passes=3):
    """Split long edges so vertex AO / lighting has samples on big flat faces."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(passes):
        es = [e for e in bm.edges if e.calc_length() > maxlen]
        if not es:
            break
        bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(o.data); bm.free()


def import_gltf(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        COLL.objects.link(o)
    return new


def ph_model(aid):
    d = os.path.join(PH, aid)
    f = [x for x in os.listdir(d) if x.endswith('.gltf')][0]
    objs = import_gltf(os.path.join(d, f))
    meshes = [o for o in objs if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        apply_xf(o)
        while len(o.data.uv_layers) > 1:
            o.data.uv_layers.remove(o.data.uv_layers[-1])
    for o in objs:
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    # swap the 1k scan textures for 512 px JPEG copies in source/life/tex
    import subprocess
    for o in meshes:
        for m in o.data.materials:
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image and n.image.filepath and '_512' not in n.image.filepath:
                    src = bpy.path.abspath(n.image.filepath)
                    base = os.path.splitext(os.path.basename(src))[0].replace('_1k', '')
                    dst = os.path.join(TEXD, base + '_512.jpg')
                    if not os.path.exists(dst):
                        subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', '512', src, '--out', dst],
                                       check=True, capture_output=True)
                    cs = n.image.colorspace_settings.name
                    ni = bpy.data.images.load(dst, check_existing=True)
                    ni.colorspace_settings.name = cs
                    n.image = ni
    return meshes


def decimate(o, target_tris):
    t = tris(o)
    if t <= target_tris:
        return
    md = o.modifiers.new('dec', 'DECIMATE')
    md.ratio = target_tris / t
    with bpy.context.temp_override(object=o, active_object=o):
        bpy.ops.object.modifier_apply(modifier=md.name)


def shrink_images(maxpx=512):
    for im in bpy.data.images:
        if im.size[0] > maxpx and im.source == 'FILE':
            im.scale(maxpx, maxpx * im.size[1] // im.size[0])
            p = os.path.join(TEXD, bpy.path.clean_name(im.name.rsplit('.', 1)[0]) + '_%d.png' % maxpx)
            im.filepath_raw = p
            im.file_format = 'PNG'
            im.save()

# ------------------------------------------------------------------ AO bake


def setup_cycles(samples=64):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('GPU setup failed', e)


def bake_ao(objs, occluders=(), samples=64, dist=0.6, domain='CORNER'):
    """Bake AO into colour attribute 'AO' on each object (others hidden from render)."""
    setup_cycles(samples)
    sc = bpy.context.scene
    sc.world = sc.world or bpy.data.worlds.new('W')
    sc.render.bake.target = 'VERTEX_COLORS'
    sc.render.bake.use_selected_to_active = False
    if sc.world:
        sc.world.light_settings.distance = dist
    allobj = [o for o in sc.objects]
    state = {o: o.hide_render for o in allobj}
    for o in objs:
        if o.type != 'MESH':
            continue
        me = o.data
        for a in list(me.color_attributes):
            if a.name == 'AO':
                me.color_attributes.remove(a)
        ca = me.color_attributes.new('AO', 'BYTE_COLOR', domain)
        me.color_attributes.active_color = ca
        try:
            me.color_attributes.render_color_index = me.color_attributes.find('AO')
        except Exception:
            pass
        keep = set([o]) | set(occluders) | set(getattr(o, 'ao_extra', []))
        for x in allobj:
            x.hide_render = x not in keep
        for x in sc.objects:
            x.select_set(False)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        o.hide_set(False)
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o, h in state.items():
        o.hide_render = h


def ground_occluder(size=60, z=0.0, name='_ground_occ'):
    o = quad(size, size, loc=(0, 0, z), rot=(0, 0, 0), name=name)
    return o

# ------------------------------------------------------------------ preview rendering

SUN_DIR = Vector((0.877, -0.354, 0.326)).normalized()   # direction TO the sun (Blender)


def preview_env(sun_strength=3.0, sky=0.6, engine='BLENDER_EEVEE'):
    sc = bpy.context.scene
    w = bpy.data.worlds.get('PreviewWorld') or bpy.data.worlds.new('PreviewWorld')
    sc.world = w
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    sk = nt.nodes.get('Sky') or nt.nodes.new('ShaderNodeTexSky')
    sk.name = 'Sky'
    try:
        sk.sky_type = 'HOSEK_WILKIE'
    except Exception:
        pass
    # simple gradient instead of physical sky keeps it fast/robust
    nt.links.new(sk.outputs[0], bg.inputs[0]) if False else None
    bg.inputs[0].default_value = (0.55, 0.68, 0.9, 1)
    bg.inputs[1].default_value = sky
    sun = bpy.data.objects.get('_sun')
    if sun is None:
        ld = bpy.data.lights.new('_sun', 'SUN')
        sun = bpy.data.objects.new('_sun', ld)
        sc.collection.objects.link(sun)
    sun.data.energy = sun_strength
    sun.data.color = (1.0, 0.82, 0.66)
    sun.data.angle = math.radians(1.5)
    sun.rotation_euler = SUN_DIR.to_track_quat('Z', 'Y').to_euler()
    sc.render.engine = engine
    try:
        sc.eevee.use_shadows = True
    except Exception:
        pass
    try:
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    return sun


def frame_cam(objs, azim=-35, elev=18, fov=30, name='_cam', pad=1.12):
    """Perspective camera looking at the bbox of objs from azimuth (deg, 0 = from -Y, + toward +X)."""
    import itertools
    pts = []
    for o in objs:
        for c in o.bound_box:
            pts.append(o.matrix_world @ Vector(c))
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    ctr = (mn + mx) / 2
    rad = max((p - ctr).length for p in pts) * pad
    cam = bpy.data.objects.get(name)
    if cam is None:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        bpy.context.scene.collection.objects.link(cam)
    cam.data.lens_unit = 'FOV'
    cam.data.angle = math.radians(fov)
    dist = rad / math.sin(math.radians(fov) / 2)
    a, e = math.radians(azim), math.radians(elev)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    cam.location = ctr + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_start = dist * 0.01
    cam.data.clip_end = dist * 10
    bpy.context.scene.camera = cam
    return cam


def render_to(path, res=(480, 480), samples=32):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    try:
        sc.eevee.taa_render_samples = samples
    except Exception:
        pass
    if sc.render.engine == 'CYCLES':
        sc.cycles.samples = samples
    bpy.ops.render.render(write_still=True)


def preview_ground(size=200, z=0.0, col=(0.42, 0.36, 0.28)):
    g = bpy.data.objects.get('_pground')
    if g is None:
        m = mat('_pground_mat', col, 0.95, tex='ground_mud_512.jpg', tile=2.0)
        g = quad(size, size, loc=(0, 0, z), rot=(0, 0, 0), m=m, name='_pground', uv01=False)
        bpy.context.scene.collection.objects.link(g) if g.name not in bpy.context.scene.collection.objects else None
    return g


def link(o):
    COLL.objects.link(o)
    return o


def dup(o, name=None):
    c = o.copy(); c.data = o.data.copy()
    if name:
        c.name = name
    COLL.objects.link(c)
    return c

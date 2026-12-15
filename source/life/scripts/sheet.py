# Render each object alone, then tile into a labelled contact sheet (ffmpeg)
import bpy, os, subprocess, math
from lib import *

FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'
if not os.path.exists(FONT):
    FONT = '/System/Library/Fonts/Helvetica.ttc'


def tris_of(o):
    t = tris(o)
    for c in o.children_recursive:
        if c.type == 'MESH':
            t += tris(c)
    return t


def label_obj(text):
    cam = bpy.context.scene.camera
    cu = bpy.data.curves.new('_lab', 'FONT'); cu.body = text; cu.size = 0.045
    t = bpy.data.objects.new('_lab', cu); bpy.context.scene.collection.objects.link(t)
    m = bpy.data.materials.get('_labm')
    if m is None:
        m = bpy.data.materials.new('_labm')
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = 4.0
    cu.materials.append(m)
    t.parent = cam
    # camera fov 30deg: at distance 1 the half-height is tan(15deg)=0.268
    d = cam.data.clip_start * 1.5
    cu.size = 0.045 * d
    t.location = (-0.255 * d, -0.255 * d, -d)
    t.hide_render = False
    return t


def render_each(objs, outdir, res=400, azim=-35, elev=16, samples=24, label_fn=None, engine='BLENDER_EEVEE'):
    os.makedirs(outdir, exist_ok=True)
    preview_env(engine=engine)
    g = preview_ground()
    allm = [o for o in bpy.context.scene.objects if o.type in ('MESH', 'CURVE', 'EMPTY')]
    saved = {o: (o.hide_render, o.location.copy()) for o in allm}
    files = []
    for o in objs:
        fam = set([o] + list(o.children_recursive))
        for x in allm:
            x.hide_render = not (x in fam or x == g)
        loc0 = o.location.copy()
        o.location = (0, 0, 0)
        bpy.context.view_layer.update()
        g.location = (0, 0, min((o.matrix_world @ Vector(c)).z for c in o.bound_box) - 0.0005) if o.type == 'MESH' else (0, 0, 0)
        frame_cam([x for x in fam if x.type == 'MESH'], azim=azim, elev=elev)
        bpy.context.view_layer.update()
        lab = label_fn(o) if label_fn else o.name
        txt = label_obj(lab)
        p = os.path.join(outdir, o.name + '.png')
        render_to(p, (res, res), samples)
        o.location = loc0
        bpy.data.objects.remove(txt)
        files.append((p, lab))
    for o, (h, l) in saved.items():
        o.hide_render = h
    g.location = (0, 0, 0)
    return files


def tile(files, out, cols=6, res=400):
    """files: [(png, label)]"""
    ins = []
    filt = []
    for i, (p, lab) in enumerate(files):
        ins += ['-i', p]
        lab = lab.replace(':', '\\:').replace("'", '')
        filt.append(f"[{i}]scale={res}:{res}[v{i}]")
    n = len(files)
    rows = math.ceil(n / cols)
    # pad with blanks
    for k in range(n, rows * cols):
        ins += ['-f', 'lavfi', '-i', f'color=c=0x202020:s={res}x{res}:d=1']
        filt.append(f"[{k}]null[v{k}]")
    layout = '|'.join(f"{(k % cols) * res}_{(k // cols) * res}" for k in range(rows * cols))
    filt.append(''.join(f'[v{k}]' for k in range(rows * cols)) + f"xstack=inputs={rows * cols}:layout={layout}[out]")
    cmd = ['ffmpeg', '-y', '-loglevel', 'error'] + ins + ['-filter_complex', ';'.join(filt), '-map', '[out]', '-frames:v', '1', out]
    subprocess.run(cmd, check=True)
    print('sheet', out)

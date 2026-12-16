# Turns bake_village.py's linear EXRs into the page's lightmaps: source/data/lm_<group>.jpg + its scale in source/data/meta.json.
#   blender -b --factory-startup -P encode.py -- --in DIR [--only built,blocks,terrain] [--dry]
# Calibration: the grade and every material were tuned against the old bake, so each new map is matched to the old one's overall
# level and white balance (one gain per colour channel: the median ratio over texels both bakes reached). Everything inside the
# map - contact shadows, bounce, the warm/cool split - is the new bake's own.
# Encoding as the page reads it: texture (sRGB, so ~gamma 2.2) x scale = irradiance; scale = the 99.95th percentile, so the
# brightest texels sit just under white.
import bpy, sys, os, json
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(k, d): return argv[argv.index('--' + k) + 1] if '--' + k in argv else d
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.abspath(os.path.join(HERE, '..', '..', 'source'))
IN = arg('in', os.path.join(HERE, 'out')); ONLY = arg('only', 'built,blocks,terrain,detail').split(','); DRY = '--dry' in argv
mp = os.path.join(SRC, 'data', 'meta.json'); meta = json.load(open(mp))
ORIG = os.path.join(HERE, 'old')   # the first bake's maps, kept as the calibration reference (copied here on first run)
os.makedirs(ORIG, exist_ok=True)
ref = json.load(open(os.path.join(ORIG, 'meta.json'))) if os.path.exists(os.path.join(ORIG, 'meta.json')) else None
if ref is None:
    import shutil
    for g in ['built', 'blocks', 'terrain']: shutil.copy(os.path.join(SRC, 'data', f'lm_{g}.jpg'), os.path.join(ORIG, f'lm_{g}.jpg'))
    json.dump(meta, open(os.path.join(ORIG, 'meta.json'), 'w'), indent=1); ref = meta
def load(p):
    im = bpy.data.images.load(p); w, h = im.size; px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4); bpy.data.images.remove(im); return px
report = {}
def calib(g):   # the per-channel gain that matches a new bake to the reference map
    new = load(os.path.join(IN, f'lm_{g}.exr')); r = new.shape[0]
    old = load(os.path.join(ORIG, f'lm_{g}.jpg'))[..., :3] ** 2.2 * ref['lightmaps'][g]['scale']
    idx = np.arange(r) * old.shape[0] // r; o2 = old[idx][:, idx]
    rgb = new[..., :3]; m = (new[..., 3] > .5) & (o2.mean(-1) > 1e-4) & (rgb.mean(-1) > 1e-5)
    return new, np.array([np.median(o2[..., c][m] / np.maximum(rgb[..., c][m], 1e-6)) for c in range(3)])
for g in ONLY:
    if g == 'detail':   # new geometry (tools/bake/detail.py), no earlier map: it sits on the buildings, so it takes their gain
        new = load(os.path.join(IN, 'lm_detail.exr')); r = new.shape[0]; gain = calib('built')[1]
        rgb = new[..., :3]; m = (new[..., 3] > .5) & (rgb.mean(-1) > 1e-5)
        meta['lightmaps'].setdefault('detail', {'scale': 1.0, 'gamma': 2.2}); ref['lightmaps'].setdefault('detail', {'scale': None})
    else:
        new, gain = calib(g); r = new.shape[0]
        rgb = new[..., :3]; m = (new[..., 3] > .5) & (rgb.mean(-1) > 1e-5)
    L = rgb * gain
    sc = float(np.percentile(L[m].max(-1), 99.95))
    enc = np.clip(L / sc, 0, 1) ** (1 / 2.2)
    report[g] = {'res': r, 'gain_rgb': gain.round(3).tolist(), 'scale': sc, 'old_scale': ref['lightmaps'][g]['scale'],
                 'black_texels_in_islands': float(((rgb.mean(-1) < 1e-5) & (new[..., 3] > .5)).mean())}
    print(g, report[g], flush=True)
    if DRY: continue
    im = bpy.data.images.new(f'e_{g}', r, r, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([enc, np.ones((r, r, 1), np.float32)], 2).ravel())
    sc_ = bpy.context.scene; sc_.render.image_settings.file_format = 'JPEG'; sc_.render.image_settings.quality = 95
    sc_.view_settings.view_transform = 'Standard'; sc_.display_settings.display_device = 'sRGB'
    im.filepath_raw = os.path.join(SRC, 'data', f'lm_{g}.jpg'); im.file_format = 'JPEG'; im.save()
    meta['lightmaps'][g]['scale'] = sc
if not DRY: json.dump(meta, open(mp, 'w'), indent=1)
json.dump(report, open(os.path.join(IN, 'encode.json'), 'w'), indent=1)

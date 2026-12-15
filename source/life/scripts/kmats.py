# Shared material palette for the life kit and Ravi's house
from lib import mat, decal

_M = {}


def M(key):
    if key in _M and _M[key].name in __import__('bpy').data.materials:
        return _M[key]
    d = {
        # woods / natural
        'wood':        dict(col=(0.92, 0.82, 0.72), rough=0.82, tex='wood_512.jpg', tile=0.7),
        'wood_dark':   dict(col=(0.55, 0.45, 0.38), rough=0.8, tex='wood_512.jpg', tile=0.6),
        'wood_raw':    dict(col=(1.0, 0.86, 0.68), rough=0.85, tex='wood_512.jpg', tile=0.9),
        'bark':        dict(col=(0.85, 0.8, 0.75), rough=0.9, tex='bark_512.jpg', tile=0.5),
        'bamboo':      dict(col=(1, 1, 1), rough=0.6, tex='bamboo_pole.png', tile=1.0),
        'rope':        dict(col=(1, 1, 1), rough=0.95, tex='rope_weave.png', nor='rope_weave_n.png', tile=0.45),
        'jute':        dict(col=(1, 1, 1), rough=0.95, tex='jute.png', tile=0.35),
        'basket':      dict(col=(1.0, 0.92, 0.75), rough=0.9, tex='rope_weave.png', tile=0.25),
        'twine':       dict(col=(0.58, 0.47, 0.31), rough=0.95),
        'hay':         dict(col=(0.95, 0.9, 0.85), rough=0.95, tex='hay_512.jpg', tile=0.8),
        'dung':        dict(col=(1, 1, 1), rough=0.95, tex='dung.png', tile=0.3),
        'mud':         dict(col=(1.0, 0.92, 0.85), rough=0.95, tex='clay_plaster_diff_512.jpg', nor='clay_plaster_nor_512.jpg', tile=0.8),
        'mud_soot':    dict(col=(0.16, 0.14, 0.13), rough=0.95, tex='clay_plaster_diff_512.jpg', tile=0.6),
        'soot':        dict(col=(0.025, 0.022, 0.02), rough=0.98),
        'ash':         dict(col=(0.36, 0.34, 0.32), rough=1.0, tex='grime.png', tile=0.3),
        'ember':       dict(col=(0.05, 0.03, 0.02), rough=0.9),
        'clay':        dict(col=(0.86, 0.78, 0.72), rough=0.9, tex='terracotta.png', tile=0.45),
        'clay_wet':    dict(col=(0.6, 0.55, 0.52), rough=0.6, tex='terracotta.png', tile=0.45),
        'soil':        dict(col=(0.55, 0.45, 0.36), rough=1.0, tex='clay_plaster_diff_512.jpg', tile=0.4),
        'sand':        dict(col=(1.0, 0.95, 0.9), rough=1.0, tex='ground_sand_512.jpg', tile=1.2),
        'leaf':        dict(col=(0.10, 0.22, 0.06), rough=0.65),
        'leaf_tulsi':  dict(col=(0.11, 0.20, 0.07), rough=0.6),
        'leaf_dark':   dict(col=(0.13, 0.12, 0.08), rough=0.6),
        'stem':        dict(col=(0.22, 0.16, 0.10), rough=0.8),
        # metals
        'steel':       dict(col=(0.78, 0.78, 0.76), rough=0.32, metal=1.0, tex='grime.png', tile=0.4),
        'steel_dull':  dict(col=(0.6, 0.6, 0.58), rough=0.5, metal=1.0, tex='grime.png', tile=0.4),
        'alu':         dict(col=(0.72, 0.72, 0.7), rough=0.42, metal=1.0, tex='grime.png', tile=0.25),
        'alu_sooty':   dict(col=(0.12, 0.11, 0.1), rough=0.7, metal=0.4, tex='grime.png', tile=0.25),
        'chrome':      dict(col=(0.85, 0.85, 0.85), rough=0.16, metal=1.0, tex='grime.png', tile=0.3),
        'iron':        dict(col=(0.32, 0.30, 0.28), rough=0.6, metal=0.8, tex='rusty_metal_02_diff_512.jpg', tile=0.6),
        'rust':        dict(col=(0.85, 0.75, 0.7), rough=0.75, metal=0.3, tex='rusty_metal_02_diff_512.jpg', nor='rusty_metal_02_nor_512.jpg', tile=0.5),
        'rebar':       dict(col=(0.45, 0.32, 0.25), rough=0.8, metal=0.5, tex='rusty_metal_02_diff_512.jpg', tile=0.3),
        'galv':        dict(col=(0.62, 0.64, 0.64), rough=0.5, metal=0.9, tex='grime.png', tile=0.8),
        'black_paint': dict(col=(0.11, 0.105, 0.10), rough=0.45, metal=0.3, tex='rusty_metal_02_diff_512.jpg', tile=0.5),
        'brass':       dict(col=(0.75, 0.55, 0.25), rough=0.35, metal=1.0, tex='grime.png', tile=0.2),
        'red_paint':   dict(col=(0.62, 0.05, 0.04), rough=0.4, tex='grime.png', nor='rusty_painted_metal_nor_512.jpg', nor_str=0.3, tile=0.5),
        'red_tractor': dict(col=(0.70, 0.08, 0.05), rough=0.45, tex='grime.png', tile=0.8),
        'yellow_paint': dict(col=(0.85, 0.58, 0.05), rough=0.5, tex='grime.png', tile=1.0),
        'yellow_crane': dict(col=(0.88, 0.62, 0.06), rough=0.5, tex='grime.png', tile=2.0),
        'green_paint': dict(col=(0.10, 0.42, 0.18), rough=0.45, tex='grime.png', tile=0.8),
        'blue_paint':  dict(col=(0.10, 0.24, 0.50), rough=0.5, tex='grime.png', tile=0.6),
        'grey_paint':  dict(col=(0.35, 0.36, 0.36), rough=0.5, tex='grime.png', tile=0.6),
        'limewash':    dict(col=(0.93, 0.91, 0.86), rough=0.92, tex='plaster_peel_512.jpg', tile=0.8),
        'geru':        dict(col=(0.62, 0.22, 0.12), rough=0.9, tex='plaster_512.jpg', tile=0.8),
        'white_paint': dict(col=(0.85, 0.85, 0.82), rough=0.55, tex='grime.png', tile=0.6),
        'orange_paint': dict(col=(0.85, 0.30, 0.04), rough=0.5, tex='grime.png', tile=0.6),
        'saffron_cloth': dict(col=(0.95, 0.42, 0.04), rough=0.9, tex='grime.png', tile=0.3),
        # plastics / rubber / misc
        'rubber':      dict(col=(1, 1, 1), rough=0.88, tex='rubber.png', tile=0.4),
        'plastic_black': dict(col=(0.04, 0.04, 0.04), rough=0.5),
        'plastic_grey': dict(col=(0.42, 0.42, 0.40), rough=0.5, tex='grime.png', tile=0.3),
        'plastic_cream': dict(col=(0.78, 0.74, 0.62), rough=0.55, tex='grime.png', tile=0.4),
        'plastic_orange': dict(col=(0.95, 0.35, 0.05), rough=0.45),
        'plastic_red': dict(col=(0.70, 0.06, 0.05), rough=0.45),
        'plastic_blue': dict(col=(0.05, 0.20, 0.55), rough=0.45),
        'plastic_white': dict(col=(0.88, 0.88, 0.85), rough=0.5, tex='grime.png', tile=0.3),
        'porcelain':   dict(col=(0.9, 0.88, 0.84), rough=0.25),
        'rexine_black': dict(col=(0.035, 0.035, 0.038), rough=0.55, tex='grime.png', tile=0.6),
        'leather':     dict(col=(0.14, 0.08, 0.05), rough=0.5, tex='grime.png', tile=0.3),
        'tarp_blue':   dict(col=(1, 1, 1), rough=0.6, tex='tarp_blue.png', tile=2.2),
        'cloth_check': dict(col=(0.55, 0.15, 0.12), rough=0.95, tex='grime.png', tile=0.3),
        'cloth_white': dict(col=(0.80, 0.78, 0.72), rough=0.95, tex='grime.png', tile=0.3),
        'cloth_bag':   dict(col=(0.10, 0.20, 0.45), rough=0.8, tex='grime.png', tile=0.3),
        'glass':       dict(col=(0.75, 0.82, 0.8), rough=0.05, spec=0.9),
        'mirror':      dict(col=(0.9, 0.9, 0.9), rough=0.04, metal=1.0),
        'water':       dict(col=(0.10, 0.12, 0.10), rough=0.05, spec=0.8),
        'led_emit':    dict(col=(0.95, 0.95, 0.9), rough=0.3, emit=(1, 0.97, 0.9), emit_str=0.0),
        'solar':       dict(col=(1, 1, 1), rough=0.12, tex='solar_cells.png', tile=1.0, spec=0.8),
        'cooler_pad':  dict(col=(0.85, 0.75, 0.55), rough=1.0, tex='jute.png', tile=0.15),
        'ply':         dict(col=(0.62, 0.42, 0.28), rough=0.8, tex='wood_512.jpg', tile=1.2),
        'ply_film':    dict(col=(0.32, 0.22, 0.15), rough=0.6, tex='grime.png', tile=0.8),
        'concrete':    dict(col=(1, 1, 1), rough=0.9, tex='concrete_512.jpg', nor='concrete_n_512.jpg', tile=2.0),
        'brick':       dict(col=(1, 1, 1), rough=0.9, tex='brick_512.jpg', nor='brick_n_512.jpg', tile=1.1),
        # vegetables
        'potato':      dict(col=(0.62, 0.48, 0.32), rough=0.85, tex='grime.png', tile=0.1),
        'onion':       dict(col=(0.62, 0.25, 0.27), rough=0.45, tex='grime.png', tile=0.1),
        'tomato':      dict(col=(0.72, 0.07, 0.03), rough=0.3),
        'greens':      dict(col=(0.12, 0.30, 0.07), rough=0.6),
        'brinjal':     dict(col=(0.16, 0.04, 0.17), rough=0.25),
        'cauli':       dict(col=(0.88, 0.85, 0.72), rough=0.8),
        'chilli':      dict(col=(0.12, 0.38, 0.06), rough=0.4),
        'rice':        dict(col=(0.88, 0.85, 0.78), rough=0.9, tex='grime.png', tile=0.15),
        'dal':         dict(col=(0.85, 0.62, 0.18), rough=0.9, tex='grime.png', tile=0.15),
        'biscuit':     dict(col=(0.78, 0.55, 0.28), rough=0.8),
        'rusk':        dict(col=(0.70, 0.45, 0.20), rough=0.8),
        'milk':        dict(col=(0.92, 0.9, 0.84), rough=0.3),
    }[key]
    m = mat(key, **d)
    if key == 'glass':
        bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bs.inputs['Alpha'].default_value = 0.3
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    _M[key] = m
    return m

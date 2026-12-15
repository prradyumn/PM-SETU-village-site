# Generates small procedural textures for the life kit (numpy inside Blender)
import bpy, numpy as np, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from lib import TEXD

rng = np.random.default_rng(3)
S = 512


def fbm(size, octaves=5, base=4, seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((size, size))
    amp = 1.0
    for o in range(octaves):
        n = base * 2 ** o
        g = r.random((n + 1, n + 1))
        g[-1, :] = g[0, :]; g[:, -1] = g[:, 0]
        x = np.linspace(0, n, size, endpoint=False)
        xi = x.astype(int); xf = x - xi
        xf = xf * xf * (3 - 2 * xf)
        a = g[np.ix_(xi, xi)]; b = g[np.ix_(xi, xi + 1)]
        c = g[np.ix_(xi + 1, xi)]; d = g[np.ix_(xi + 1, xi + 1)]
        fx = xf[None, :]; fy = xf[:, None]
        v = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
        out += v * amp
        amp *= 0.5
    out -= out.min(); out /= out.max()
    return out


def save(name, rgb, alpha=None):
    h, w = rgb.shape[:2]
    a = np.ones((h, w)) if alpha is None else alpha
    px = np.dstack([rgb, a])[::-1].astype(np.float32)  # blender origin bottom-left
    im = bpy.data.images.new(name, w, h, alpha=alpha is not None)
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = os.path.join(TEXD, name + '.png')
    im.file_format = 'PNG'
    im.save()
    print('saved', name)


def normal_from_height(hm, strength=4.0):
    gy, gx = np.gradient(hm)
    nx = -gx * strength * hm.shape[0] / 64; ny = gy * strength * hm.shape[0] / 64
    nz = np.ones_like(hm)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.dstack([nx / l * 0.5 + 0.5, ny / l * 0.5 + 0.5, nz / l * 0.5 + 0.5])


def lin(c):
    return np.array(c)

y, x = np.mgrid[0:S, 0:S] / S
n1 = fbm(S, 6, 4, 1); n2 = fbm(S, 5, 16, 2); n3 = fbm(S, 4, 2, 9)

# ---- rope weave (charpai): diagonal over-under weave of jute ropes, 16 ropes per tile
k = 16
u = (x + y) * k; v = (x - y) * k
fu = u - np.floor(u); fv = v - np.floor(v)
ropeA = np.sin(fu * np.pi); ropeB = np.sin(fv * np.pi)
cellsum = (np.floor(u) + np.floor(v)) % 2
hA = ropeA * (0.6 + 0.4 * cellsum); hB = ropeB * (0.6 + 0.4 * (1 - cellsum))
h = np.maximum(hA, hB)
twist = 0.5 + 0.5 * np.sin((u * 6 + fv * 3) * np.pi)
twist2 = 0.5 + 0.5 * np.sin((v * 6 + fu * 3) * np.pi)
tw = np.where(hA > hB, twist, twist2)
h = h * (0.85 + 0.15 * tw)
gap = (h < 0.15)
base = lin((0.62, 0.50, 0.33))
col = base[None, None, :] * (0.55 + 0.45 * h[..., None]) * (0.8 + 0.4 * n2[..., None])
col = col * (0.85 + 0.25 * n3[..., None])
col[gap] *= 0.25
save('rope_weave', np.clip(col, 0, 1), alpha=None)
save('rope_weave_n', normal_from_height(h, 3.0))

# ---- jute sack weave (fine)
k = 48
wu = np.sin(x * k * 2 * np.pi); wv = np.sin(y * k * 2 * np.pi)
ch = ((np.floor(x * k * 2) + np.floor(y * k * 2)) % 2)
hj = np.where(ch > 0, np.abs(wu), np.abs(wv)) * 0.7 + 0.3 * n2
col = lin((0.55, 0.43, 0.28))[None, None, :] * (0.65 + 0.35 * hj[..., None]) * (0.75 + 0.5 * n1[..., None])
save('jute', np.clip(col, 0, 1))
save('jute_n', normal_from_height(hj, 1.5))

# ---- bamboo pole: v along pole (1 tile = 1 m), nodes at 0.0 and 0.5 (spacing ~0.5 m)
vv = y
nodes = np.exp(-((((vv * 2) % 1.0) - 0.5) / 0.012) ** 2)
streak = fbm(S, 4, 8, 5)
streak = np.repeat(streak[:1, :], S, axis=0) * 0.6 + fbm(S, 4, 4, 6) * 0.4
c1 = lin((0.70, 0.60, 0.36)); c2 = lin((0.52, 0.45, 0.26))
col = c1 * (1 - streak[..., None] * 0.5) + c2 * streak[..., None] * 0.5
col = col * (1 - 0.45 * nodes[..., None])
weath = n3[..., None]
col = col * (0.8 + 0.25 * weath) * lin((1.0, 0.97, 0.92))
save('bamboo_pole', np.clip(col, 0, 1))

# ---- dung cake: fibrous olive-brown with finger swirl marks, round cakes handled by geometry
fib = fbm(S, 6, 24, 11)
swirl = 0.5 + 0.5 * np.sin((np.hypot(x - 0.5, y - 0.5) * 40 + n1 * 6) )
hd = 0.6 * fib + 0.25 * swirl + 0.15 * n1
c1 = lin((0.33, 0.27, 0.18)); c2 = lin((0.20, 0.16, 0.10)); c3 = lin((0.45, 0.40, 0.30))
col = c1 * (1 - hd[..., None]) + c2 * hd[..., None]
dry = (n3 > 0.55)[..., None]
col = np.where(dry, col * 0.6 + c3 * 0.4, col)
straw = (fbm(S, 3, 64, 12) > 0.82)[..., None]
col = np.where(straw, lin((0.62, 0.52, 0.30)), col)
save('dung', np.clip(col, 0, 1))
save('dung_n', normal_from_height(hd, 2.5))

# ---- blue tarpaulin: weave + faded/dirty patches + crease lines
k = 90
weave = 0.5 + 0.25 * np.sin(x * k * 2 * np.pi) + 0.25 * np.sin(y * k * 2 * np.pi)
crease = np.zeros((S, S))
for i in range(5):
    a = rng.random() * np.pi; o = rng.random()
    d = np.abs((x * np.cos(a) + y * np.sin(a) + o) % 0.5 - 0.25)
    crease += np.exp(-(d / 0.004) ** 2) * 0.5
blue = lin((0.10, 0.32, 0.62)); faded = lin((0.42, 0.55, 0.66)); dirt = lin((0.35, 0.30, 0.22))
fade = np.clip((n1 - 0.4) * 2, 0, 1)[..., None]
col = blue * (1 - fade) + faded * fade
dd = np.clip((n2 * n3 - 0.25) * 3, 0, 1)[..., None]
col = col * (1 - dd * 0.6) + dirt * dd * 0.6
col = col * (0.92 + 0.08 * weave[..., None]) * (1 - 0.3 * np.clip(crease, 0, 1)[..., None])
save('tarp_blue', np.clip(col, 0, 1))

# ---- verandah floor tiles: 4x4 tiles of 300 mm per tile repeat (1.2 m), red-oxide/beige alternating + grime
k = 4
tu = (x * k) % 1; tv = (y * k) % 1
grout = (np.minimum(np.minimum(tu, 1 - tu), np.minimum(tv, 1 - tv)) < 0.012)
idx = (np.floor(x * k) + np.floor(y * k)) % 2
cA = lin((0.62, 0.30, 0.22)); cB = lin((0.80, 0.72, 0.60))
col = np.where(idx[..., None] > 0, cA, cB) * (0.85 + 0.2 * n2[..., None])
col = col * (1 - 0.35 * np.clip((n1 - 0.5) * 2, 0, 1)[..., None])
col[grout] = lin((0.25, 0.23, 0.2))
ht = 1 - grout.astype(float) * 0.8
save('floor_tiles', np.clip(col, 0, 1))
save('floor_tiles_n', normal_from_height(ht, 0.8))

# ---- terracotta (kulhad, matka): orange-red clay, slightly blotchy with soot/fire marks
col = lin((0.62, 0.33, 0.20)) * (0.8 + 0.3 * n2[..., None])
fire = np.clip((n1 - 0.6) * 3, 0, 1)[..., None]
col = col * (1 - fire * 0.55)
lines = 0.5 + 0.5 * np.sin(y * 260 + n3 * 3)
col = col * (0.93 + 0.07 * lines[..., None])
save('terracotta', np.clip(col, 0, 1))

# ---- tyre rubber: worn black with dust
col = lin((0.07, 0.07, 0.07)) * (0.8 + 0.4 * n2[..., None]) + lin((0.25, 0.22, 0.18)) * np.clip((n1 - 0.55) * 1.5, 0, 1)[..., None]
save('rubber', np.clip(col, 0, 1))

# ---- spokes/ dust generic grime (grey) for metal mult
col = np.repeat((0.75 + 0.25 * n2 * n1)[..., None], 3, axis=2)
save('grime', np.clip(col, 0, 1))

# ---- solar cells: 6 x 12 polycrystalline cells, busbars, slight dust (u across 0.67 m, v along 1.5 m)
cx, cy = 6, 12
fu = (x * cx) % 1; fv = (y * cy) % 1
gapc = (np.minimum(fu, 1 - fu) < 0.03) | (np.minimum(fv, 1 - fv) < 0.03)
crystal = fbm(S, 5, 32, 21)
col = np.array((0.06, 0.12, 0.30))[None, None, :] * (0.8 + 0.4 * crystal[..., None])
bus = (np.abs(((x * cx * 3) % 1) - 0.5) < 0.02) & ~gapc
col[bus] = (0.55, 0.56, 0.58)
col[gapc] = (0.75, 0.77, 0.80)
dust = np.clip((n1 - 0.45) * 1.5, 0, 1)[..., None] * (0.35 + 0.65 * (1 - y))[..., None]
col = col * (1 - dust * 0.5) + np.array((0.55, 0.50, 0.42)) * dust * 0.5
save('solar_cells', np.clip(col, 0, 1))

# ---- creeper leaf (RGBA): one ivy-like leaf per quad, stem at the bottom centre
L = 256
yy, xx = np.mgrid[0:L, 0:L] / L
cx, cy = xx - 0.5, yy - 0.12
r = np.hypot(cx, cy); th = np.arctan2(cx, cy)
shape = 0.75 * (1 - 0.35 * np.cos(3 * th)) * (0.65 + 0.35 * np.cos(th))
leafm = (r < shape * 0.92) & (yy > 0.08)
vein = (np.abs(cx) < 0.008) | (np.abs(np.abs(cx) - (cy - 0.1) * 0.8) < 0.006) & (cy > 0.1)
nl = fbm(L, 4, 4, 33)
col = np.dstack([0.10 + 0.08 * nl, 0.24 + 0.12 * nl, 0.06 + 0.04 * nl])
col[vein & leafm] *= 1.5
yel = (nl > 0.72)[..., None]
col = np.where(yel, col * 0.5 + np.array((0.35, 0.33, 0.12)) * 0.5, col)
save('creeper_leaf', np.clip(col, 0, 1), alpha=leafm.astype(float))

# Adds the small building hardware that makes the village's houses read as built, not modelled, as a new geometry group
# geo.json "detail" (its own lightmap, lm_detail, baked by bake_village.py with everything else):
#   coping  - a cement cap along every wall top that is open to the sky (parapets, boundary walls, roof edges), so walls no
#             longer end in a knife-sharp box edge
#   pipe    - a rainwater downpipe on a corner of each house of two floors or more, from the roof to the ground, with clamps,
#             an outlet through the parapet and a shoe at the foot; placed only where nothing (window, sunshade, sign,
#             balcony) is in its way
#   meter   - an electricity meter box beside about half of the doors, with its cable running up the wall
# Deterministic: the same geometry gives the same result. Re-run after any change to geo.json's built group, then re-bake.
#   blender -b --factory-startup -P detail.py
import json, gzip, base64, os, hashlib, collections
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.abspath(os.path.join(HERE, '..', '..', 'source'))
GP = os.path.join(SRC, 'data', 'geo.json'); geo = json.load(open(GP)); built = geo['built']
LM_RES = 2048
UP = np.array([0., 1., 0.])

def gun(s, dt): return np.frombuffer(gzip.decompress(base64.b64decode(s)), dtype=dt)
def enc(a): return base64.b64encode(gzip.compress(np.ascontiguousarray(a).tobytes(), 9)).decode()
def h01(*k): return int(hashlib.md5(repr(k).encode()).hexdigest()[:8], 16) / 0xffffffff

# ---------------------------------------------------------------- the existing geometry as flat parts (one per connected piece)
def parts(name, grp=built):
    g = grp[name]; P = gun(g['pos'], np.float32).reshape(-1, 3).astype(float); I = gun(g['idx'], np.uint32).reshape(-1, 3)
    N = gun(g['nrm'], np.int8).reshape(-1, 3).astype(float) / 127
    par = np.arange(len(P))
    def f(a):
        r = a
        while par[r] != r: r = par[r]
        while par[a] != r: par[a], a = r, par[a]
        return r
    for t in I:
        a = f(t[0]); par[f(t[1])] = a; par[f(t[2])] = a
    roots = np.array([f(i) for i in range(len(P))])
    out = []
    for r in np.unique(roots):
        vi = np.where(roots == r)[0]; n = N[vi].mean(0); l = np.linalg.norm(n)
        if l < .5: continue
        out.append((name, P[vi], n / l))
    return out

WALLS = [k for k in built if k.startswith('pl_') or k in ('brick', 'brick_old', 'mud_wall')]
OPEN = [k for k in built if k.startswith(('win_', 'door_', 'shutter_', 'shop_in'))]
walls, obst = [], []
for k in built:
    for nm, V, n in parts(k):
        rec = dict(m=nm, V=V, n=n, lo=V.min(0), hi=V.max(0))
        if k in WALLS and abs(n[1]) < .2: walls.append(rec)
        if k not in WALLS: obst.append(rec)   # anything that isn't wall: openings, slabs, sunshades, signs, props
for k in geo['blocks']:
    for nm, V, n in parts(k, geo['blocks']): obst.append(dict(m=nm, V=V, n=n, lo=V.min(0), hi=V.max(0)))
for w in walls:
    n = w['n'] = w['n'] - UP * w['n'][1]; n /= np.linalg.norm(n); w['n'] = n
    t = np.cross(UP, n); w['t'] = t; w['d'] = float(w['V'].mean(0) @ n)
    tt = w['V'] @ t; w['t0'], w['t1'] = float(tt.min()), float(tt.max()); w['y0'], w['y1'] = float(w['V'][:, 1].min()), float(w['V'][:, 1].max())
print('walls', len(walls), 'obstacles', len(obst))
OV = np.concatenate([o['V'] for o in obst]); OID = np.concatenate([np.full(len(o['V']), i) for i, o in enumerate(obst)])
OLO = np.array([o['lo'] for o in obst]); OHI = np.array([o['hi'] for o in obst])

# terrain height (three y) at three (x, z)
T = geo['terrain']; GX = gun(T['GX'], np.float32); GY = gun(T['GY'], np.float32); TZ = gun(T['Z'], np.float32).reshape(T['ny'], T['nx'])
def ground(x, z):
    y = -z; i = int(np.clip(np.searchsorted(GX, x) - 1, 0, len(GX) - 2)); j = int(np.clip(np.searchsorted(GY, y) - 1, 0, len(GY) - 2))
    fx = np.clip((x - GX[i]) / (GX[i + 1] - GX[i]), 0, 1); fy = np.clip((y - GY[j]) / (GY[j + 1] - GY[j]), 0, 1)
    return float((TZ[j, i] * (1 - fx) + TZ[j, i + 1] * fx) * (1 - fy) + (TZ[j + 1, i] * (1 - fx) + TZ[j + 1, i + 1] * fx) * fy)

# a box in a wall's frame (t along the wall, y up, s out of the wall) is clear of every obstacle part and every other wall
def clear(w, ta, tb, ya, yb, sa, sb):
    t, n = w['t'], w['n']
    c = (t * (ta + tb) / 2) + UP * ((ya + yb) / 2) + n * (w['d'] + (sa + sb) / 2)
    r = np.linalg.norm([tb - ta, yb - ya, sb - sa]) / 2 + .05
    near = np.where((OLO <= c + r).all(1) & (OHI >= c - r).all(1))[0]
    for i in near:
        V = obst[i]['V']; vt, vy, vs = V @ t, V[:, 1], V @ n - w['d']
        if not (vt.max() > ta and vt.min() < tb and vy.max() > ya and vy.min() < yb): continue
        # a window, door or shutter in this wall (they sit back in their reveals): the hole itself is in the way
        if obst[i]['m'] in OPEN and obst[i]['n'] @ n > .9 and -.6 < vs.max() < .05: return False
        # a floor slab's edge band (≤ 13 cm proud, < 40 cm tall): pipes and cables run across those
        if vs.max() <= .13 and vy.max() - vy.min() < .4: continue
        if vs.max() > sa and vs.min() < sb: return False
    for o in walls:
        if o is w or o['n'] @ n > .99 and abs(o['d'] - w['d']) < .03: continue    # the wall itself and its coplanar pieces
        V = o['V']; vt, vy, vs = V @ t, V[:, 1], V @ n - w['d']
        if vt.max() > ta + .005 and vt.min() < tb - .005 and vy.max() > ya + .005 and vy.min() < yb - .005 and vs.max() > sa + .005 and vs.min() < sb - .005: return False
    return True

# is a point of this wall's plane covered by one of its coplanar pieces (the wall really is there)
def coplanar(w): return [o for o in walls if o['n'] @ w['n'] > .999 and abs(o['d'] - w['d']) < .03]
def on_wall(cp, tv, yv): return any(o['t0'] - .01 <= tv <= o['t1'] + .01 and o['y0'] - .01 <= yv <= o['y1'] + .01 for o in cp)

# ---------------------------------------------------------------- output geometry: quads, each its own lightmap chart
OUT = {}
def quad(mat, a, b, c, d, na=None):    # corners in order; na: per-corner normals (for round pipes), else flat
    nf = np.cross(b - a, d - a); nf /= np.linalg.norm(nf)
    OUT.setdefault(mat, []).append((np.array([a, b, c, d]), np.array(na) if na is not None else np.tile(nf, (4, 1))))
def box(mat, o, X, Y, Z):              # origin corner o, edge vectors X, Y, Z (right-handed: faces point out)
    p = lambda i, j, k: o + X * i + Y * j + Z * k
    quad(mat, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)); quad(mat, p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0))
    quad(mat, p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1)); quad(mat, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0))
    quad(mat, p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)); quad(mat, p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1))
def wbox(mat, w, ta, tb, ya, yb, sa, sb):   # a box in a wall's frame
    t, n = w['t'], w['n']; o = t * ta + UP * ya + n * (w['d'] + sa)
    box(mat, o, t * (tb - ta), UP * (yb - ya), n * (sb - sa))
def prism(mat, c0, c1, r, k=8, caps=True):     # vertical k-sided prism from point c0 up to c1 (round: smooth normals)
    ang = np.arange(k) * 2 * np.pi / k; R = np.stack([np.cos(ang), np.zeros(k), np.sin(ang)], 1)
    for i in range(k):
        j = (i + 1) % k
        quad(mat, c0 + R[j] * r, c0 + R[i] * r, c1 + R[i] * r, c1 + R[j] * r, [R[j], R[i], R[i], R[j]])
    if caps:
        for i in range(0, k, 2):   # top cap as k/2 quads (fan of quads to the centre)
            quad(mat, c1, c1 + R[(i + 2) % k] * r, c1 + R[(i + 1) % k] * r, c1 + R[i] * r)

# ---------------------------------------------------------------- 1. coping along open wall tops
cop = 0
planes = {}
for w in walls:
    if w['y1'] - ground(*(w['V'].mean(0)[[0, 2]])) < .55: continue
    key = None
    for k2, lst in planes.items():
        o = lst[0]
        if o['n'] @ w['n'] > .999 and abs(o['d'] - w['d']) < .03: key = k2; break
    planes.setdefault(key if key is not None else len(planes), []).append(w)
for lst in planes.values():
    w0 = lst[0]
    # pieces whose top edge nothing continues above, grouped by that top height
    tops = {}
    for w in lst:
        if any(abs(o['y0'] - w['y1']) < .03 and min(o['t1'], w['t1']) - max(o['t0'], w['t0']) > .05 for o in lst if o is not w): continue
        mid = w['t'] * (w['t0'] + w['t1']) / 2 + UP * w['y1'] + w['n'] * w['d']
        # a slab or roof resting on it (a floor edge, not an open top): skip
        hit = np.where((OLO[:, 1] <= w['y1'] + .3) & (OHI[:, 1] >= w['y1'] - .02) & (OLO[:, [0, 2]] <= mid[[0, 2]] + .12).all(1) & (OHI[:, [0, 2]] >= mid[[0, 2]] - .12).all(1))[0]
        if any(obst[i]['m'] in ('concrete', 'roof_tile', 'tin', 'canopy', 'plinth') for i in hit): continue
        tops.setdefault(round(w['y1'] / .02), []).append((w['t0'], w['t1']))
    allruns = []
    for yk, iv in tops.items():
        y1 = max(w['y1'] for w in lst if round(w['y1'] / .02) == yk)
        iv.sort(); runs = [list(iv[0])]
        for a, b in iv[1:]:
            if a <= runs[-1][1] + .02: runs[-1][1] = max(runs[-1][1], b)
            else: runs.append([a, b])
        allruns += [(a, b, y1) for a, b in runs if b - a >= .25]
    # copings meeting at a corner: tops 6 mm apart, so their overlapping corner squares never fight in the depth buffer
    eps = .006 * int(abs(w0['n'][0]) > abs(w0['n'][2]))
    for a, b, y1 in allruns:
        # ends run 3.5 cm past the wall, except where another coping on this wall (another height) continues: there they
        # stop at the joint, so no two copings share a face
        ea = 0 if any(abs(a - b2) < .1 for a2, b2, y2 in allruns if y2 != y1) else .035
        eb = 0 if any(abs(b - a2) < .1 for a2, b2, y2 in allruns if y2 != y1) else .035
        wbox('coping', w0, a - ea, b + eb, y1 - .065, y1 + .025 + eps, -.02, .045); cop += 1
print('coping runs', cop)

# ---------------------------------------------------------------- 2. downpipes: one per house of two floors or more (two on wide ones)
pipes = 0
C = json.load(open(os.path.join(SRC, 'data', 'layout.json')))['colliders']
for ci, (x0, y0, x1, y1) in enumerate(C):
    cx, cz = (x0 + x1) / 2, -(y0 + y1) / 2
    mine = [w for w in walls if x0 - .3 < w['V'][:, 0].mean() < x1 + .3 and y0 - .3 < -w['V'][:, 2].mean() < y1 + .3]
    if not mine: continue
    top = max(w['y1'] for w in mine); gnd = ground(cx, cz)
    if top - gnd < 5.5: continue
    # outward-facing facades that reach the roof
    cands = []
    for w in mine:
        if w['y1'] < top - .05: continue
        if (w['V'].mean(0)[[0, 2]] - [cx, cz]) @ w['n'][[0, 2]] < 0: continue
        cp = coplanar(w); mid_ = {id(o) for o in mine}; t0 = min(o['t0'] for o in cp if id(o) in mid_); t1 = max(o['t1'] for o in cp if id(o) in mid_)
        for tv in (t0 + .2, t1 - .2):
            cands.append((h01(ci, round(tv, 2), round(w['d'], 2)), w, tv, cp))
    cands.sort(key=lambda c: c[0])
    want = 2 if max(x1 - x0, y1 - y0) > 9.5 else 1; used = []
    for _, w, tv, cp in cands:
        if len(used) >= want: break
        if any(np.linalg.norm(u - (w['t'] * tv + w['n'] * w['d']))[()] < 3 for u in used): continue
        base = w['t'] * tv + w['n'] * w['d']; gy = ground(base[0], base[2]) + .12
        yt = top - .02
        if np.mean([on_wall(cp, tv, yy) for yy in np.linspace(gy + .3, yt - .1, 24)]) < .7: continue
        if not clear(w, tv - .1, tv + .1, gy + .2, yt, .005, .2): continue
        cen = lambda y: w['t'] * tv + UP * y + w['n'] * (w['d'] + .075)
        prism('pipe', cen(gy + .16), cen(yt - .12), .052, caps=False)
        wbox('pipe', w, tv - .05, tv + .05, yt - .2, yt - .1, -.03, .13)                          # outlet through the parapet
        wbox('pipe', w, tv - .055, tv + .055, gy, gy + .16, .02, .24)                             # shoe: the foot turned out
        for yy in np.arange(gy + 1.2, yt - .5, 1.9): prism('pipe', cen(yy), cen(yy + .035), .064)  # clamps
        used.append(base); pipes += 1
print('downpipes', pipes)

# ---------------------------------------------------------------- 3. meter boxes beside doors
meters = 0; mst = collections.Counter()
for nm, V, n in [p for k in built if k.startswith('door_') for p in parts(k)]:
    n = n - UP * n[1]; n /= np.linalg.norm(n); t = np.cross(UP, n); c = V.mean(0)
    mst['door'] += 1
    if h01('meter', *np.round(c, 1)) > .55: continue
    mst['picked'] += 1
    # the wall in front of the door (doors sit in a reveal)
    ws = [w for w in walls if w['n'] @ n > .99 and -.06 <= w['d'] - c @ n < .45 and w['t0'] - .7 < c @ t < w['t1'] + .7 and w['y0'] - .1 < c[1] < w['y1'] + .1]
    if not ws: mst['nowall'] += 1; continue
    w = min(ws, key=lambda w: w['d'] - c @ n); cp = coplanar(w)
    dt0, dt1, dy0 = float((V @ t).min()), float((V @ t).max()), float(V[:, 1].min())
    side = [dt1 + .34, dt0 - .34] if h01('side', *np.round(c, 1)) < .5 else [dt0 - .34, dt1 + .34]
    for tv in side:
        ya, yb = dy0 + 1.72, dy0 + 2.08
        if not all(on_wall(cp, tv + a, b) for a in (-.16, .16) for b in (ya - .05, yb + .05)): continue
        if not clear(w, tv - .14, tv + .14, ya, yb, .005, .13): continue
        wbox('meter', w, tv - .13, tv + .13, ya, yb, -.01, .11)
        wbox('meter', w, tv - .135, tv + .135, yb - .005, yb + .025, -.01, .13)    # a little rain hood
        # its cable up the wall to the roof (or as far as the wall runs clear)
        ytop = max(o['y1'] for o in cp if o['t0'] <= tv <= o['t1']); yc = ytop - .15
        while yc > yb + .4 and not (clear(w, tv - .02, tv + .02, yb + .03, yc, .005, .05) and np.mean([on_wall(cp, tv, yy) for yy in np.linspace(yb + .1, yc, 12)]) >= .75): yc -= .5
        if yc > yb + .4: wbox('cable', w, tv - .009, tv + .009, yb + .025, yc, .006, .024)
        meters += 1; break
print('meter boxes', meters, dict(mst))

# ---------------------------------------------------------------- lightmap uvs: every quad its own chart, shelf-packed
allq = [(m, q, nn) for m, L in OUT.items() for q, nn in L]
dims = np.array([[np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0])] for _, q, _ in allq])
area = (dims[:, 0] * dims[:, 1]).sum(); PAD = 2
dens = min(48.0, np.sqrt(.55 * LM_RES ** 2 / area))
while True:
    px = np.maximum(2, np.ceil(dims * dens)).astype(int)
    order = np.argsort(-px[:, 1]); x = y = rowh = 0; pos = np.zeros((len(allq), 2), int); ok = True
    for i in order:
        w_, h_ = px[i] + 2 * PAD
        if x + w_ > LM_RES: x = 0; y += rowh; rowh = 0
        if y + h_ > LM_RES: ok = False; break
        pos[i] = (x + PAD, y + PAD); x += w_; rowh = max(rowh, h_)
    if ok: break
    dens *= .93
print(f'{len(allq)} quads, {area:.0f} m2, lightmap {dens:.1f} px/m at {LM_RES}')
det = {}
for mat in OUT:
    idxs = [i for i, (m, _, _) in enumerate(allq) if m == mat]
    P, N, U, I = [], [], [], []
    for k, i in enumerate(idxs):
        _, q, nn = allq[i]; (u0, v0), (pw, ph) = pos[i], px[i]
        P.append(q); N.append(nn)
        U.append(np.array([[u0, v0], [u0 + pw, v0], [u0 + pw, v0 + ph], [u0, v0 + ph]]) / LM_RES)
        b = k * 4; I.append([b, b + 1, b + 2, b, b + 2, b + 3])
    P = np.concatenate(P).astype(np.float32); N = np.concatenate(N); U = np.concatenate(U).astype(np.float32); I = np.array(I, np.uint32).ravel()
    N8 = np.clip(np.round(N / np.linalg.norm(N, axis=1, keepdims=True) * 127), -127, 127).astype(np.int8)
    det[mat] = {'pos': enc(P), 'nrm': enc(N8), 'uv1': enc(U), 'idx': enc(I), 'n': str(len(P))}
    print(mat, len(P) // 4, 'quads')
geo['detail'] = det
json.dump(geo, open(GP, 'w'), separators=(',', ':'))
print('wrote', GP)

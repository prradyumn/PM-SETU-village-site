// Flicker checks: finds z-fighting before it ships, and measures shimmer in a rendered shot.
// usage (from tools/):
//   node flicker-check.mjs glb <file.glb> [name-filter] [--alt regex]   coplanar overlapping triangles between different
//        meshes/materials. Top-level nodes matching --alt (default ^(stage|lod)_?\d, case-insensitive) are alternatives
//        shown one at a time (the house's stage_0..5), so they are not tested against each other.
//   node flicker-check.mjs live [--detail text]           the same over the live village scene (built groups + life props)
//   node flicker-check.mjs jitter [--at x,y,z --look x,y,z] [--still] [--tier N] [--query "&noao"] [--out dir]
//        renders 14 frames, camera stepping 1 cm per frame (or held still with --still), and writes a heat map of
//        per-pixel temporal jitter: red = pixels that change frame to frame although the shot barely moves.
//        Positions are Blender coordinates (x, y, height above ground). Default: Ravi's home lane.
//   node flicker-check.mjs clip <movie> [start] [frames]  the same heat map over a rendered movie (e.g. grade/log/*.mov)
// What counts: two triangles <= 3 mm apart (measured per point), normals within 2 degrees, facing the same way, and
// overlapping. 'jitter' prints the share of hot pixels; compare before/after a fix on the same pose, not across poses.
// Trees and foliage alpha always show some jitter: look for straight edges, strips and patches on walls.
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(HERE, '..');
const [cmd, ...rest] = process.argv.slice(2);
const arg = (k, d) => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : d; };
const flag = k => rest.includes('--' + k);

// ---------------------------------------------------------------- the coplanar test (shared by glb and live; also runs in the page)
function coplanar(tris) {
  const B = new Map(), q = t => [Math.round(t.N[0] * 30), Math.round(t.N[1] * 30), Math.round(t.N[2] * 30), Math.round(t.d / 0.01)].join(',');
  for (const t of tris) { const k = q(t); (B.get(k) || B.set(k, []).get(k)).push(t); }
  const inTri = (p, t, ax) => { const [i, j] = ax, [a, b, c] = t.v, s = (p1, p2, p3) => (p1[i] - p3[i]) * (p2[j] - p3[j]) - (p2[i] - p3[i]) * (p1[j] - p3[j]);
    const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a); return !((d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9) && (d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9)); };
  const pairs = new Map();
  for (const [, L] of B) {
    if (L.length < 2 || L.length > 4000) continue;
    for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
      const A = L[x], C = L[y]; if (A.key === C.key && A.id === C.id || A.alt && C.alt && A.alt !== C.alt) continue;
      if (A.N[0] * C.N[0] + A.N[1] * C.N[1] + A.N[2] * C.N[2] < 0.9994 || Math.abs(A.d - C.d) > 0.003) continue;
      const big = [0, 1, 2].reduce((m, k) => Math.abs(A.N[k]) > Math.abs(A.N[m]) ? k : m, 0), ax = [0, 1, 2].filter(k => k !== big);
      const S = A.area < C.area ? A : C, O = S === A ? C : A, cen = [0, 1, 2].map(j => (S.v[0][j] + S.v[1][j] + S.v[2][j]) / 3);
      const pts = [cen, ...S.v.map(p => p.map((x, j) => x * .7 + cen[j] * .3))];
      // the plane distance is checked at each point: comparing plane offsets at the origin flags far-apart, nearly parallel planes
      if (pts.filter(p => inTri(p, O, ax) && Math.abs(O.N[0] * p[0] + O.N[1] * p[1] + O.N[2] * p[2] - O.d) < 0.003).length < 2) continue;
      const k = [A.key, C.key].sort().join('  <->  '), e = pairs.get(k) || { area: 0, n: 0, at: cen.map(v => +v.toFixed(1)), pts: [] };
      e.area += S.area; e.n++; if (e.pts.length < 8 && S.area > 0.05) e.pts.push(cen.map(v => +v.toFixed(2)).join(',')); pairs.set(k, e);
    }
  }
  return [...pairs].sort((a, b) => b[1].area - a[1].area);
}
const report = (label, ntris, pairs, detail) => {
  console.log(label, ntris, 'triangles;', pairs.length, 'coplanar overlapping pairs');
  for (const [k, e] of pairs.slice(0, 60)) {
    console.log(e.area.toFixed(3).padStart(9), 'm²', String(e.n).padStart(5), 'tris  at', JSON.stringify(e.at), ' ', k);
    if (detail && k.includes(detail)) console.log('           samples', e.pts.join(' | '));
  }
};

// ---------------------------------------------------------------- a static server for the site and a browser on it
async function page(query, vp = { width: 1600, height: 900 }) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
  const server = http.createServer((q, s) => {
    const p = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!p.startsWith(SITE)) { s.writeHead(403).end(); return; }
    fs.readFile(p, (e, d) => { if (e) { s.writeHead(404).end(); return; } s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }).end(d); });
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: vp });
  await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
    s.textContent = 'body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}'; document.head.appendChild(s); }));
  await p.goto(`http://127.0.0.1:${server.address().port}/?noStory&tier=${arg('tier', '0')}&nograin${query}`);
  await p.waitForFunction(() => window.__ready && window.__v.village, null, { timeout: 180000 });
  await p.waitForFunction(() => window.__full, null, { timeout: 120000 }).catch(() => {});
  return { p, close: async () => { await b.close(); server.close(); } };
}

// ---------------------------------------------------------------- heat map of temporal jitter over grey frames
function heat(raw, W, H, out) {
  const F = raw.length / (W * H), fr = i => raw.subarray(i * W * H, (i + 1) * W * H), acc = new Float32Array(W * H);
  for (let t = 1; t < F - 1; t++) { const a = fr(t - 1), b = fr(t), c = fr(t + 1); for (let i = 0; i < W * H; i++) acc[i] += Math.abs(c[i] - 2 * b[i] + a[i]); }
  let sum = 0, hot = 0; for (let i = 0; i < W * H; i++) { acc[i] /= F - 2; sum += acc[i]; if (acc[i] > 6) hot++; }
  const mid = fr(F >> 1), rgb = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { const k = Math.min(1, Math.max(0, (acc[i] - 3) / 9)), g = mid[i] * .65;
    rgb[i * 3] = Math.min(255, g + k * 255); rgb[i * 3 + 1] = g * (1 - k); rgb[i * 3 + 2] = g * (1 - k); }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-i', '-', out], { input: rgb });
  console.log(path.basename(out).padEnd(28), 'frames', F, ' mean jitter', (sum / (W * H)).toFixed(2), ' hot px', (100 * hot / (W * H)).toFixed(2) + '%');
}
const grey = (input, W, H, extra = []) => execFileSync('ffmpeg', ['-loglevel', 'error', ...input, '-vf', `${extra.join(',')}${extra.length ? ',' : ''}scale=${W}:${H}:flags=area,format=gray`,
  '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });

// ---------------------------------------------------------------- commands
if (cmd === 'glb') {
  const { NodeIO } = await import('@gltf-transform/core'), { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
  const [file, filt = ''] = rest, doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file), tris = [];
  const mul = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
  let id = 0; const ALT = new RegExp(arg('alt', '^(stage|lod)_?\\d'), 'i');
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const names = []; for (let n = node; n; n = n.getParentNode?.()) names.unshift(n.getName()); const top = names.join('/');
    if (filt && !top.includes(filt)) continue;
    const M = node.getWorldMatrix(), alt = ALT.test(names[0]) ? names[0] : null; id++;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), idx = prim.getIndices(), mat = prim.getMaterial()?.getName() || '-';
      const n = idx ? idx.getCount() : pos.getCount(), gi = i => idx ? idx.getScalar(i) : i;
      for (let i = 0; i < n; i += 3) {
        const v = [0, 1, 2].map(k => mul(M, pos.getElement(gi(i + k), [0, 0, 0])));
        const e1 = v[1].map((x, j) => x - v[0][j]), e2 = v[2].map((x, j) => x - v[0][j]);
        let N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const a = Math.hypot(...N); if (a < 1e-6) continue;
        N = N.map(x => x / a); tris.push({ v, N, d: N[0] * v[0][0] + N[1] * v[0][1] + N[2] * v[0][2], area: a / 2, key: top + ' [' + mat + ']', id, alt });
      }
    }
  }
  report(path.basename(file), tris.length, coplanar(tris), arg('detail'));
} else if (cmd === 'live') {
  const { p, close } = await page('', { width: 800, height: 450 });
  const tris = await p.evaluate(() => {
    const { scene, THREE } = window.__v, out = [], va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes.position) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material]; if (mats.some(m => m.transparent && !m.depthWrite)) return;
      for (let q = o; q; q = q.parent) if (!q.visible) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count; if (n > 600000) return;
      const key = (mats[0].name || o.name || o.parent?.name || '?') + '@' + (o.parent?.name || '');
      for (let i = 0; i < n; i += 3) {
        va.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
        vb.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld);
        vc.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
        const N = vb.clone().sub(va).cross(vc.clone().sub(va)), a = N.length(); if (a < 1e-5) continue; N.divideScalar(a);
        out.push({ v: [va.toArray(), vb.toArray(), vc.toArray()], N: N.toArray(), d: N.dot(va), area: a / 2, key, id: o.id });
      }
    });
    return out;
  });
  await close();
  report('live village (three.js coordinates)', tris.length, coplanar(tris), arg('detail'));
} else if (cmd === 'jitter') {
  const num = s => s.split(',').map(Number), at = num(arg('at', '-25.4,-9.2,1.55')), look = num(arg('look', '-32.4,-20.4,2.1')), still = flag('still');
  const dir = path.resolve(arg('out', path.join(HERE, '..', 'grade', 'flicker'))), name = arg('name', `jitter_${at.join('_')}${still ? '_still' : ''}`);
  const fr = path.join(dir, name); fs.rmSync(fr, { recursive: true, force: true }); fs.mkdirSync(fr, { recursive: true });
  const { p, close } = await page(arg('query', ''));
  await p.evaluate(() => { const v = window.__v; v.goStop('street', true); v.orbit.enabled = false; });
  await p.waitForTimeout(3000);
  for (let k = 0; k < 14; k++) {
    await p.evaluate(([at, look, k, still]) => new Promise(r => { const v = window.__v, s = still ? 0 : k, g = v.groundAt(at[0], at[1]), h = v.groundAt(look[0], look[1]);
      const P = v.toThree(at[0] + s * 0.01, at[1] + s * 0.006, g + at[2]), T = v.toThree(look[0], look[1], h + look[2]);
      v.camera.position.copy(P); v.orbit.target.copy(T); v.camera.lookAt(T); v.camera.fov = 38; v.camera.updateProjectionMatrix();
      const u = v.composer.passes.at(-1).uniforms; if (u?.uGrain) u.uGrain.value = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))); }), [at, look, k, still]);
    await p.screenshot({ path: path.join(fr, `f${String(k).padStart(2, '0')}.png`) });
  }
  await close();
  heat(grey(['-pattern_type', 'glob', '-i', fr + '/f*.png'], 800, 450), 800, 450, fr + '.png');
  if (!flag('keep')) fs.rmSync(fr, { recursive: true, force: true });
} else if (cmd === 'clip') {
  const [clip, s0 = '24', n = '48'] = rest, out = path.join(path.dirname(path.resolve(clip)), path.basename(clip).replace(/\.\w+$/, '') + '_jitter.png');
  heat(grey(['-i', clip], 960, 402, [`select=between(n\\,${s0}\\,${+s0 + +n - 1})`]), 960, 402, out);   // half res keeps edge flicker, drops grain
} else {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).slice(0, 12).join('\n'));
}

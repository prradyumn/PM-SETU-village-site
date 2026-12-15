// Fit a 33^3 .cube LUT from (original, graded) frame pairs: global polynomial prior + regularized lattice residual.
// Premiere 2027 has no Lumetri "Export .cube", so the grade is measured instead: export the same frames graded.
// usage (from tools/): node fit-lut.mjs [out=../source/grade/display_grade_stills.cube]   reads ../grade/frames/<n>.png and ../grade/graded/<n>0.png
//        node fit-lut.mjs --log [out=../data/grade_log.cube]   the log footage: ../grade/log-fit/src/<n>.png and ../grade/log-fit/graded/<n>0.png
//        (log-in / display-out: index.html applies it in place of AgX once GRADE_LOG_LUT points at it)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import sharp from 'sharp';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOG = process.argv.includes('--log'), ARGS = process.argv.slice(2).filter(a => a !== '--log');
const ROOT = path.join(HERE, '..', 'grade', LOG ? 'log-fit' : ''), SRC = LOG ? 'src' : 'frames';
const N = 33;
async function rgb(p) { const { data, info } = await sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { d: data, w: info.width, h: info.height }; }
async function pairs(names) {
  const P = [];
  for (const n of names) {
    const a = await rgb(`${ROOT}/${SRC}/${n}.png`), b = await rgb(`${ROOT}/graded/${n}0.png`);
    if (a.w !== b.w || a.h !== b.h) throw new Error('size ' + n);
    P.push({ n, a: a.d, b: b.d });
  }
  return P;
}
const feat = (r, g, b) => [1, r, g, b, r*r, g*g, b*b, r*g, r*b, g*b, r*r*r, g*g*g, b*b*b];
function solve(A, y) { // gaussian elimination
  const n = y.length; const M = A.map((r, i) => [...r, y[i]]);
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
  return M.map((r, i) => r[n] / r[i]);
}
function fit(P, step = 2) {
  const F = 13, AtA = Array.from({ length: F }, () => new Float64Array(F)), Aty = [0, 1, 2].map(() => new Float64Array(F));
  const samples = [];
  for (const { a, b } of P) for (let i = 0; i < a.length; i += 3 * step) {
    const x = [a[i] / 255, a[i + 1] / 255, a[i + 2] / 255], y = [b[i] / 255, b[i + 1] / 255, b[i + 2] / 255]; samples.push(x, y);
    const f = feat(...x); for (let p = 0; p < F; p++) { for (let q = 0; q < F; q++) AtA[p][q] += f[p] * f[q]; for (let c = 0; c < 3; c++) Aty[c][p] += f[p] * y[c]; }
  }
  for (let p = 0; p < F; p++) AtA[p][p] += 1e-6;
  const W = [0, 1, 2].map(c => solve(AtA.map(r => [...r]), [...Aty[c]]));
  const prior = (r, g, b) => { const f = feat(r, g, b); return W.map(w => w.reduce((s, v, k) => s + v * f[k], 0)); };
  // splat residuals onto the lattice
  const V = N * N * N, num = new Float64Array(V * 3), den = new Float64Array(V);
  const id = (i, j, k) => (k * N + j) * N + i;
  for (let s = 0; s < samples.length; s += 2) {
    const [r, g, b] = samples[s], y = samples[s + 1], pr = prior(r, g, b), res = [y[0] - pr[0], y[1] - pr[1], y[2] - pr[2]];
    const fx = r * (N - 1), fy = g * (N - 1), fz = b * (N - 1), i0 = Math.min(N - 2, fx | 0), j0 = Math.min(N - 2, fy | 0), k0 = Math.min(N - 2, fz | 0);
    const u = fx - i0, v = fy - j0, w = fz - k0;
    for (let c = 0; c < 8; c++) { const di = c & 1, dj = (c >> 1) & 1, dk = (c >> 2) & 1;
      const wt = (di ? u : 1 - u) * (dj ? v : 1 - v) * (dk ? w : 1 - w); const n = id(i0 + di, j0 + dj, k0 + dk);
      den[n] += wt; num[n * 3] += wt * res[0]; num[n * 3 + 1] += wt * res[1]; num[n * 3 + 2] += wt * res[2]; }
  }
  // regularized fill: data term + smoothness + weak pull back to the prior
  const R = new Float64Array(V * 3), lam = 4, mu = 0.02;
  for (let it = 0; it < 400; it++) for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const n = id(i, j, k); let s0 = 0, s1 = 0, s2 = 0, deg = 0;
    for (const [a, b2, c] of [[i-1,j,k],[i+1,j,k],[i,j-1,k],[i,j+1,k],[i,j,k-1],[i,j,k+1]]) if (a >= 0 && a < N && b2 >= 0 && b2 < N && c >= 0 && c < N) { const m = id(a, b2, c) * 3; s0 += R[m]; s1 += R[m + 1]; s2 += R[m + 2]; deg++; }
    const D = den[n] + lam * deg + mu;
    R[n * 3] = (num[n * 3] + lam * s0) / D; R[n * 3 + 1] = (num[n * 3 + 1] + lam * s1) / D; R[n * 3 + 2] = (num[n * 3 + 2] + lam * s2) / D;
  }
  const L = new Float32Array(V * 3);
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const n = id(i, j, k), pr = prior(i / (N - 1), j / (N - 1), k / (N - 1));
    for (let c = 0; c < 3; c++) L[n * 3 + c] = Math.min(1, Math.max(0, pr[c] + R[n * 3 + c]));
  }
  return L;
}
function apply(L, r, g, b) {
  const fx = r * (N - 1), fy = g * (N - 1), fz = b * (N - 1), i0 = Math.min(N - 2, fx | 0), j0 = Math.min(N - 2, fy | 0), k0 = Math.min(N - 2, fz | 0);
  const u = fx - i0, v = fy - j0, w = fz - k0, o = [0, 0, 0];
  for (let c = 0; c < 8; c++) { const di = c & 1, dj = (c >> 1) & 1, dk = (c >> 2) & 1; const wt = (di ? u : 1 - u) * (dj ? v : 1 - v) * (dk ? w : 1 - w);
    const n = ((k0 + dk) * N + j0 + dj) * N + i0 + di; o[0] += wt * L[n * 3]; o[1] += wt * L[n * 3 + 1]; o[2] += wt * L[n * 3 + 2]; }
  return o;
}
function err(L, { a, b }) { let s = 0, mx = 0, n = 0, id = 0;
  for (let i = 0; i < a.length; i += 3 * 3) { const o = apply(L, a[i] / 255, a[i + 1] / 255, a[i + 2] / 255);
    for (let c = 0; c < 3; c++) { const e = Math.abs(o[c] * 255 - b[i + c]); s += e; mx = Math.max(mx, e); id += Math.abs(a[i + c] - b[i + c]); } n += 3; }
  return { mae: +(s / n).toFixed(2), max: +mx.toFixed(1), identityMae: +(id / n).toFixed(2) }; }
const names = fs.readdirSync(`${ROOT}/graded`).filter(f => /0\.png$/.test(f)).map(f => f.slice(0, -5)), all = await pairs(names);
if (all.length > 1) for (let h = 0; h < all.length; h++) { const L = fit(all.filter((_, i) => i !== h)); console.log('held out', names[h], err(L, all[h])); }
const L = fit(all); for (const p of all) console.log('fit all, on', p.n, err(L, p));
let out = `TITLE "PM-SETU Premiere grade (fitted from Lumetri ${LOG ? 'grade of the LogC3 footage, log in' : 'stills'})"\nLUT_3D_SIZE ${N}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n`;
for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = ((k * N + j) * N + i) * 3; out += `${L[n].toFixed(6)} ${L[n + 1].toFixed(6)} ${L[n + 2].toFixed(6)}\n`; }
const OUT = ARGS[0] || path.join(HERE, '..', LOG ? 'data/grade_log.cube' : 'source/grade/display_grade_stills.cube');
fs.writeFileSync(OUT, out); console.log('wrote', OUT, (out.length / 1024).toFixed(0) + ' KB');

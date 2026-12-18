// PM-SETU V2 · procedural textures for the bus shelter and the factory sheds (no image generators, no third-party images
// except the project's own CC0 plaster and brick scans, which the shelter wall atlas is painted over):
//   node source/story2/scripts/maketex_works.cjs
// writes into source/story2/tex:
//   clad.jpg / clad_n.jpg     colour-coated trapezoidal wall sheet, 1024 px = 4 m square tile (16 ribs at 250 mm), near-white so a
//                             material colour tints it; two girt lines of fasteners with rust streaks below some of them
//   roof.jpg                  galvalume roof sheet, 512 px = 4 m (same rib layout as clad_n, which it shares), dust in the rib roots
//   slat.jpg / slat_n.jpg     roller-shutter curtain, 512 px = 0.64 m (8 slats of 80 mm)
//   shelter_wall.jpg          the bus shelter's back wall, inner face, as one picture (1024 x 576 = 3.8 m x 2.1375 m): limewash over
//                             cement plaster, a geru (red-ochre) dado, rain streaks from the roof gap, chips down to the brick, the
//                             greasy band where backs and heads rest above the bench, two paan stains, ghosts of torn posters, dust
// Colours are composed in linear light (as the renderer multiplies them) and written as sRGB.
const sharp = require('/Users/pradyumnawasthi/Desktop/mission iti/PM-SETU village site/tools/node_modules/sharp');
const path = require('path');
const SITE = path.join(__dirname, '..', '..', '..'), OUT = path.join(__dirname, '..', 'tex');

// ---------------------------------------------------------------- noise (periodic value noise, so tiles wrap)
function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
function vnoise(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (a, p) => ((a % p) + p) % p;
  const a = hash(w(xi, px), w(yi, py), s), b = hash(w(xi + 1, px), w(yi, py), s), c = hash(w(xi, px), w(yi + 1, py), s), d = hash(w(xi + 1, px), w(yi + 1, py), s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
// u, v in tile units [0,1); fx, fy integer base frequencies (tileable)
function fbm(u, v, fx, fy, oct, s) { let t = 0, a = .5, n = 0; for (let o = 0; o < oct; o++) { const kx = fx << o, ky = fy << o; t += a * vnoise(u * kx, v * ky, kx, ky, s + o * 17); n += a; a *= .5; } return t / n; }
const lin = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
const srgb = c => { c = Math.max(0, Math.min(1, c)); return c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055; };
const L3 = a => a.map(lin);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function R(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

async function save(buf, w, h, name, q = 86) {   // buf: Float32Array linear rgb -> sRGB jpeg
  const o = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h * 3; i++) o[i] = Math.round(srgb(buf[i]) * 255);
  await sharp(o, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: q, mozjpeg: true }).toFile(path.join(OUT, name));
  console.log('made', name, w + 'x' + h);
}
async function saveN(nx, ny, w, h, name, scale = 1) {   // tangent-space normal (OpenGL: +y = image up); scale < 1 stores it smaller
  const o = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) { let x = nx[i], y = ny[i], z = 1; const l = Math.hypot(x, y, z); o[i * 3] = Math.round((x / l * .5 + .5) * 255); o[i * 3 + 1] = Math.round((y / l * .5 + .5) * 255); o[i * 3 + 2] = Math.round((z / l * .5 + .5) * 255); }
  await sharp(o, { raw: { width: w, height: h, channels: 3 } }).resize(Math.round(w * scale), Math.round(h * scale)).jpeg({ quality: 90 }).toFile(path.join(OUT, name));
  console.log('made', name);
}
async function loadLin(file, size) {               // an image resized to size x size, as linear floats
  const { data, info } = await sharp(file).resize(size, size).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const f = new Float32Array(info.width * info.height * 3); for (let i = 0; i < f.length; i++) f[i] = lin(data[i] / 255); return { f, w: info.width, h: info.height };
}

// ---------------------------------------------------------------- the trapezoidal profile (mm), period 250 mm
// rib: 80 mm at the base, 26 mm crest, 28 mm high, centred in the period; two 3 mm stiffening swages in the pan
function ribH(t) {   // t in [0,1) of one period
  const d = Math.abs(t - .5) * 250;
  let h = d < 13 ? 28 : d < 40 ? 28 * (40 - d) / 27 : 0;
  for (const c of [.17, .83]) { const e = Math.abs(t - c) * 250; if (e < 5) h += 2.2 * (1 - e / 5); }
  return h;
}

async function clad() {
  // 1024 px = 4 m square: 16 ribs at 250 mm (64 px each); two girt lines of fasteners (1.72 m and 3.72 m up)
  const N = 1024, RIBS = 16, MM = 4000 / N, buf = new Float32Array(N * N * 3), nx = new Float32Array(N * N), ny = new Float32Array(N * N);
  const fr = t8 => ((t8 % 1) + 1) % 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = 1 - y / N, t = fr(u * RIBS), i = y * N + x;
    // normal: supersampled derivative of the rib height along u
    let dh = 0;
    for (let k = 0; k < 4; k++) { const uu = u + (k - 1.5) / (4 * N); dh += (ribH(fr((uu + .25 / N) * RIBS)) - ribH(fr((uu - .25 / N) * RIBS))) / (.5 * MM); }
    dh /= 4;
    const bump = (fbm(u, v, 64, 64, 3, 5) - .5) * .06;           // a little oil-canning in the flat pans
    nx[i] = -dh + bump; ny[i] = (fbm(u, v, 32, 80, 2, 6) - .5) * .05;
    // colour (a near-white factor, tinted by the material): mottling, pale run-off streaks in the pans, dirt at the rib roots
    const pan = ribH(t) < .5 ? 1 : 0, root = Math.abs(Math.abs(t - .5) * 250 - 40);
    let g = .93 + (fbm(u, v, 5, 5, 5, 1) - .5) * .08 + (fbm(u, v, 256, 256, 1, 9) - .5) * .02;
    const st = fbm(u, v, 160, 3, 3, 2); g -= Math.max(0, st - .54) * .28 * (pan * .7 + .3);
    g -= Math.exp(-((root / 6) ** 2)) * .06;
    if (ribH(t) > 27) g += .015;                                   // crests catch a little more light and less dirt
    buf[i * 3] = lin(g); buf[i * 3 + 1] = lin(g * .995); buf[i * 3 + 2] = lin(g * .985);
  }
  // fasteners: a self-drilling screw with a washer in every pan on each girt line; rust streaks under some of them
  const rust = L3([.47, .25, .12]), rustD = L3([.30, .14, .07]);
  for (const [row, vrow] of [[0, .43], [1, .93]]) {
    const rowY = Math.round(N * (1 - vrow));
    for (let k = 0; k < RIBS; k++) {
      const cx = Math.round(k * N / RIBS), streak = hash(k, 3 + row * 11, 77) < .38;
      if (streak) {
        const len = 25 + Math.pow(hash(k, 4 + row * 11, 77), 1.5) * 200, w0 = 1.6 + hash(k, 5 + row * 11, 77) * 2.2, ph = hash(k, 6, 77) * 10;
        for (let dy = 0; dy < len; dy++) {
          const yy = rowY + 3 + dy, f = dy / len, a = Math.pow(1 - f, 1.4) * (.45 + .55 * vnoise(dy / 6, k, 999, 8, 31 + row)) * .9;
          const xc = cx + Math.sin(dy / 25 + ph) * 1.0, w = w0 * (1 + f * 1.8);
          for (let dx = -Math.ceil(w * 2.5); dx <= Math.ceil(w * 2.5); dx++) {
            const xx = ((Math.round(xc + dx) % N) + N) % N, yw = ((yy % N) + N) % N, i = (yw * N + xx) * 3, wt = a * Math.exp(-((dx / w) ** 2));
            const c = dy < 8 ? rustD : rust;
            for (let ch = 0; ch < 3; ch++) buf[i + ch] = buf[i + ch] * (1 - wt) + buf[i + ch] * c[ch] / .85 * wt * .9;
          }
        }
      }
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {   // the washer and screw head (16 mm)
        const r = Math.hypot(dx, dy); if (r > 2.6) continue;
        const xx = ((cx + dx) % N + N) % N, yy = rowY + dy, i = yy * N + xx;
        const c = r < 1.2 ? .18 : .45, m = r < 2.1 ? 1 : 1 - (r - 2.1) / .5;
        for (let ch = 0; ch < 3; ch++) buf[i * 3 + ch] = buf[i * 3 + ch] * (1 - m) + lin(c) * (streak ? [1.05, .9, .8][ch] : 1) * m;
        nx[i] += (r > .1 ? dx / r * .4 : 0); ny[i] += (r > .1 ? -dy / r * .4 : 0);
      }
    }
  }
  await save(buf, N, N, 'clad.jpg'); await saveN(nx, ny, N, N, 'clad_n.jpg');
}

async function roof() {
  // 512 px = 4 m, the same 16 ribs as clad_n (which the roof shares)
  const N = 512, buf = new Float32Array(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = 1 - y / N, t = ((u * 16) % 1 + 1) % 1, root = Math.abs(Math.abs(t - .5) * 250 - 40), i = (y * N + x) * 3;
    let g = .86 + (fbm(u, v, 6, 6, 5, 21) - .5) * .10 + (fbm(u, v, 128, 128, 2, 23) - .5) * .05;    // galvalume spangle and patina
    g -= Math.max(0, fbm(u, v, 96, 4, 3, 25) - .55) * .25;                                    // run-off lines down the pans
    g -= Math.exp(-((root / 8) ** 2)) * .10;                                                  // dust caught at the rib roots
    if (ribH(t) > 27) g += .03;
    const dust = sstep(.45, .8, fbm(u, v, 3, 10, 4, 27)) * .08;                             // a warm dust film
    buf[i] = lin(g - dust * .6); buf[i + 1] = lin(g - dust * .8); buf[i + 2] = lin(g - dust * 1.2);
  }
  await save(buf, N, N, 'roof.jpg', 84);
}

async function slat() {
  const N = 512, S = 64, buf = new Float32Array(N * N * 3), nx = new Float32Array(N * N), ny = new Float32Array(N * N);
  // one slat (80 mm, 64 px) seen from outside: a shallow convex curl, an interlock groove at the top, a flat lip below it
  const prof = s => { if (s < .07) return -2.5 + s / .07 * 1.0; if (s < .12) return -1.5 + (s - .07) / .05 * 1.5; return 2.6 * Math.sin(Math.PI * (s - .12) / .88); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = 1 - y / N, s = (v * N % S) / S, i = y * N + x;
    const e = .5 / S, dh = (prof((s + e) % 1) - prof((s - e + 1) % 1)) / (2 * e * 80);
    nx[i] = (fbm(u, v, 24, 8, 2, 41) - .5) * .05; ny[i] = -dh * 1.0 + (fbm(u, v, 8, 64, 2, 43) - .5) * .04;
    let g = .80 + (fbm(u, v, 3, 3, 4, 45) - .5) * .10 + (fbm(u, v, 96, 8, 2, 47) - .5) * .04;
    if (s < .1) g *= .55;                                                                     // the groove is in shadow and dirty
    g -= Math.max(0, .35 - s) * .12 * fbm(u, v, 12, 12, 2, 49);                               // grime gathers on top of each curl
    g -= Math.max(0, fbm(u, v, 40, 2, 3, 51) - .58) * .25;                                    // vertical rain streaks
    buf[i * 3] = lin(g); buf[i * 3 + 1] = lin(g * .995); buf[i * 3 + 2] = lin(g * .99);
  }
  await save(buf, N, N, 'slat.jpg', 84); await saveN(nx, ny, N, N, 'slat_n.jpg');
}

// ---------------------------------------------------------------- the shelter's walls, painted face by face
// Every big plaster face of the shelter gets its own picture (and a normal map: the plaster scan's relief, plus the step
// where paint and plaster have broken away), painted in metres: s runs left to right as the face is seen, z up from the floor.
// The same colour factors as the Blender materials plaster_white (LIME / .70) and plaster_geru (GERU / .55), linear, so the
// pictures meet the tiled faces (columns, beam, bevels) without a seam in tone.
const LIME = [.70, .6755, .609], GERU = [.155, .043, .029], LINE = [.06, .019, .013];
let PL, PLN, BR;
const samp = (T, x, y) => { const xx = ((Math.round(x) % T.w) + T.w) % T.w, yy = ((Math.round(y) % T.h) + T.h) % T.h, i = (yy * T.w + xx) * 3; return [T.f[i], T.f[i + 1], T.f[i + 2]]; };
async function loadTex() {
  if (PL) return;
  PL = await loadLin(path.join(SITE, 'source', 'tex', 'plaster.jpg'), 512);       // 512 px = 2 m of plaster
  BR = await loadLin(path.join(SITE, 'source', 'tex', 'brick.jpg'), 512);         // 512 px = 1.9 m of brick
  const { data, info } = await sharp(path.join(SITE, 'source', 'tex', 'plaster_n.jpg')).resize(512, 512).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  PLN = { f: Float32Array.from(data, v => v / 255 * 2 - 1), w: info.width, h: info.height };
}
// paint one face into (buf, nbuf) of an image W wide, in the pixel rectangle (rx, ry, rw, rh) covering w x h metres
function paintFace(img, rx, ry, rw, rh, w, h, F) {
  const { buf, nx, ny, W } = img, rnd = R(F.seed);
  const top = F.top || (() => h), sx0 = F.sx0 || 0;
  const streaks = []; for (let k = 0; k < (F.streaks || 0); k++) streaks.push([rnd() * w, .2 + rnd() * (F.streakLen || 1.3), .008 + rnd() * .03, .45 + rnd() * .55]);
  const algae = []; for (let k = 0; k < (F.algae || 0); k++) algae.push([rnd() * w, .3 + rnd() * .9, .03 + rnd() * .09, .5 + rnd() * .5]);
  for (let py = ry; py < ry + rh; py++) for (let px = rx; px < rx + rw; px++) {
    const s = (px - rx + .5) / rw * w, z = (ry + rh - py - .5) / rh * h, i = (py * W + px) * 3, pi = py * W + px;
    const X = (s + sx0) / 2 * 512, Y = -z / 2 * 512, p = samp(PL, X, Y), pn = samp(PLN, X, Y);
    const U = (s + sx0) / 4, V = z / 4;       // noise coordinates (4 m period)
    let nX = pn[0] * .8, nY = pn[1] * .8;
    const edge = .95 + (fbm(U, 0, 60, 1, 3, F.seed + 61) - .5) * .012;
    let c, f = [1, 1, 1];
    if (z < edge) { const fade = .8 + .4 * fbm(U, V, 8, 8, 4, F.seed + 87); c = GERU.map((g, k) => p[k] * g / .55 * fade * [1, 1.03, 1.06][k]); }
    else if (z < edge + .025) c = LINE.map((g, k) => p[k] * g / .55);
    else { c = LIME.map((g, k) => p[k] * g / .70); const thin = sstep(.55, .8, fbm(U, V, 10, 10, 4, F.seed + 63)); c = c.map((q, k) => q * (1 - thin * .12) + p[k] * .55 * thin * .12); }
    for (const sx of F.sitters || []) {     // backs and heads against the wall
      const b = Math.exp(-(((s - sx) / .22) ** 2) - ((z - .88) / .2) ** 2) * .38, hh = Math.exp(-(((s - sx - .02) / .1) ** 2) - ((z - 1.26) / .09) ** 2) * .42;
      const k = (b + hh) * (.7 + .3 * fbm(U, V, 48, 48, 2, F.seed + 65)); f = f.map((q, j) => q * (1 - k * [.85, .95, 1.05][j]));
    }
    for (const [sx, sz] of F.leaners || []) {   // shoulders of people standing against the wall
      const k = Math.exp(-(((s - sx) / .16) ** 2) - ((z - sz) / .22) ** 2) * .3 * (.7 + .3 * fbm(U, V, 48, 48, 2, F.seed + 66)); f = f.map((q, j) => q * (1 - k * [.85, .95, 1.05][j]));
    }
    const tz = top(s);
    for (const [sx, len, wd, st] of streaks) {   // rain streaks from the top
      const dz = tz - z; if (dz < 0 || dz > len) continue;
      const wig = Math.sin(dz * 9 + sx * 50) * .006, a = Math.exp(-(((s - sx - wig) / (wd * (1 + dz / len))) ** 2)) * Math.pow(1 - dz / len, .8) * st * (.5 + .5 * vnoise(dz * 18, sx * 7, 999, 99, F.seed + 67));
      f = f.map((q, j) => q * (1 - a * [.28, .32, .38][j]));
    }
    for (const [sx, len, wd, st] of algae) {     // black-green mould where the roof drips (the damp side)
      const dz = tz - z; if (dz < 0 || dz > len) continue;
      const a = Math.exp(-(((s - sx) / (wd * (1 + .6 * dz / len))) ** 2)) * Math.pow(1 - dz / len, 1.2) * st * sstep(.3, .7, fbm(U, V, 40, 40, 3, F.seed + 69));
      f = f.map((q, j) => q * (1 - a * [.62, .55, .58][j]));
    }
    { const k = sstep(.2, 0, tz - z) * (F.topDust || .22); f = f.map(q => q * (1 - k)); }
    for (const [cx, cz, pw, ph, rot] of F.posters || []) {
      const dx = s - cx, dz = z - cz, ca = Math.cos(rot * .1), sa = Math.sin(rot * .1), lx = dx * ca + dz * sa, lz = -dx * sa + dz * ca;
      const rag = (fbm(U, V, 96, 96, 3, F.seed + 69) - .5) * .09, inside = Math.abs(lx) < pw / 2 + rag && Math.abs(lz) < ph / 2 + rag;
      const torn = fbm(U, V, 32, 32, 3, F.seed + 71) + (lz / ph) * .55 < .58 && fbm(U, V, 120, 16, 2, F.seed + 79) > .3;
      if (inside && torn) { const paper = L3([.80, .77, .66]).map(q => q * (.8 + .2 * fbm(U, V, 128, 128, 2, F.seed + 73)) * (1 - .25 * sstep(0, -ph / 2, lz))); c = c.map((q, k) => q * .2 + paper[k] * .8); nX *= .3; nY *= .3; }
    }
    for (const [sx, sz] of F.paan || []) {
      const d = Math.hypot(s - sx, (z - sz) / 1.3), sp = fbm(U, V, 128, 128, 3, F.seed + 75);
      let a = sstep(.09, .02, d) * .75 + sstep(.16, .1, d) * Math.max(0, sp - .55) * 2.2;
      if (Math.abs(s - sx - .01) < .006 && z < sz && z > sz - .25) a = Math.max(a, .45 * (1 - (sz - z) / .25));
      a = Math.min(.85, a); const pc = L3([.33, .07, .05]); c = c.map((q, k) => q * (1 - a) + q * pc[k] * 2.2 * a);
    }
    for (const [cx, cz, r] of F.chips || []) {   // paint off to the grey cement plaster; at the heart, to the brick
      const wx = (fbm(U, V, 28, 28, 3, F.seed + 83) - .5) * r * 3.2, wz = (fbm(U, V, 28, 28, 3, F.seed + 85) - .5) * r * 3.2;
      const d = Math.hypot(s + wx - cx, (z + wz - cz) * 1.5) / r + (fbm(U, V, 160, 160, 2, F.seed + 77) - .5) * .5;
      if (d < .45) { const b = samp(BR, (s + sx0) / 1.9 * 512, -z / 1.9 * 512); c = b.map(q => q * .8); const bn = .5; nX = (samp(BR, (s + sx0) / 1.9 * 512 + 1, -z / 1.9 * 512)[1] - samp(BR, (s + sx0) / 1.9 * 512 - 1, -z / 1.9 * 512)[1]) * -6 * bn; nY = (samp(BR, (s + sx0) / 1.9 * 512, -z / 1.9 * 512 - 1)[1] - samp(BR, (s + sx0) / 1.9 * 512, -z / 1.9 * 512 + 1)[1]) * -6 * bn; }
      else if (d < .5) c = c.map((q, k) => p[k] * [.22, .2, .18][k]);
      else if (d < 1.1) c = c.map((q, k) => p[k] * [.36, .34, .31][k] * (.8 + .2 * fbm(U, V, 180, 180, 2, F.seed + 81)));
      // the broken edge is a small step: tilt the normal across the rims
      if (d > .4 && d < .55) { nX += (s + wx - cx) / (d * r + 1e-4) * .6; nY += (z + wz - cz) / (d * r + 1e-4) * .6; }
      if (d > 1.0 && d < 1.15) { nX += (s + wx - cx) / (d * r + 1e-4) * .35; nY += (z + wz - cz) / (d * r + 1e-4) * .35; }
    }
    for (const [cx, z0, z1] of F.cracks || []) {   // hairline settlement cracks
      if (z < z0 || z > z1) continue; const xc = cx + (fbm(0, z / 4, 1, 40, 4, F.seed + 91) - .5) * .25; const d = Math.abs(s - xc);
      if (d < .004) { f = f.map(q => q * .55); nX += (s - xc) / .004 * .4; }
    }
    if (F.splash) {   // mud splash under the drip line: a brown band with speckles
      const sp = sstep(F.splash, 0, z), spk = fbm(U, V, 200, 200, 2, F.seed + 93) > .62 - .25 * sp ? 1 : 0;
      const k = sp * .3 + spk * sstep(F.splash * 1.3, 0, z) * .35; f = f.map((q, j) => q * (1 - k * [.55, .7, .9][j]));
    }
    const foot = sstep(.16, 0, z) * .35 + (F.bench ? sstep(.05, 0, Math.abs(z - .45)) * .1 : 0);
    f = f.map((q, j) => q * (1 - foot * [.8, .9, 1.05][j]));
    for (let k = 0; k < 3; k++) buf[i + k] = c[k] * f[k];
    nx[pi] = nX; ny[pi] = nY;
  }
}
async function shelterWalls() {
  await loadTex();
  // 1. the back wall, inner face (behind the bench): 1024 x 576 = 3.8 m (x -1.9 .. 1.9) x 2.1375 m above the floor
  { const W = 1024, H = 576, img = { buf: new Float32Array(W * H * 3), nx: new Float32Array(W * H), ny: new Float32Array(W * H), W };
    const rnd = R(5);
    paintFace(img, 0, 0, W, H, 3.8, 2.1375, { seed: 5, top: () => 2.08, streaks: 22, bench: true,
      sitters: [.6, 1.35, 2.15, 2.95, 3.45].map(x => x + (rnd() - .5) * .2),
      chips: [[.18, .12, .16], [3.52, .98, .09], [1.55, .95, .06], [2.45, 1.98, .12], [.85, .04, .08], [3.7, .42, .07], [3.15, .06, .05]],
      posters: [[.95, 1.62, .42, .56, .2], [1.4, 1.48, .3, .4, -.1]], paan: [[.16, .28], [3.6, .2], [.35, .55]], cracks: [[2.7, 1.1, 1.9]] });
    await save(img.buf, W, H, 'shelter_wall.jpg', 85); await saveN(img.nx, img.ny, W, H, 'shelter_wall_n.jpg', .5); }
  // 2. the outer faces and the side walls' inner faces, 1024 x 1024:
  //    top half    back wall outer face, 4.28 m (seen from behind, left = +x) x 2.14 m
  //    bottom half four 256 px columns, each 2.30 m tall: left side outer (1.72 m, from the back corner to the column front),
  //                right side outer (1.72 m, from the column front to the back), left side inner (1.49 m, from the column to
  //                the back corner), right side inner (1.49 m, from the back corner to the column)
  { const W = 1024, H = 1024, img = { buf: new Float32Array(W * H * 3), nx: new Float32Array(W * H), ny: new Float32Array(W * H), W };
    const T = (z0, z1, w) => s => z0 + (z1 - z0) * s / w;          // wall tops follow the roof (falling to the back)
    paintFace(img, 0, 0, 1024, 512, 4.28, 2.14, { seed: 7, sx0: 5, top: () => 2.08, streaks: 14, algae: 16, splash: .42, topDust: .3,
      chips: [[.08, .25, .12], [4.2, .5, .1], [2.2, .02, .09], [1.1, 1.7, .07]], posters: [[3.1, 1.45, .5, .66, .15], [1.7, 1.35, .38, .5, -.2]], cracks: [[2.9, .2, 1.2], [.9, 1.0, 2.0]] });
    paintFace(img, 0, 512, 256, 512, 1.72, 2.30, { seed: 9, sx0: 11, top: T(2.08, 2.27, 1.72), streaks: 7, algae: 3, splash: .2,
      chips: [[1.68, .35, .09], [1.70, 1.25, .06], [.1, .1, .08]], posters: [[.75, 1.5, .4, .55, -.1]], cracks: [[.5, .1, .9]] });
    paintFace(img, 256, 512, 256, 512, 1.72, 2.30, { seed: 13, sx0: 17, top: T(2.27, 2.08, 1.72), streaks: 7, algae: 3, splash: .2,
      chips: [[.04, .6, .1], [.05, 1.55, .05], [1.6, .05, .1]], posters: [[1.05, 1.4, .36, .5, .2]], paan: [[.3, .22]] });
    paintFace(img, 512, 512, 256, 512, 1.49, 2.30, { seed: 19, sx0: 23, top: T(2.27, 2.11, 1.49), streaks: 9,
      leaners: [[.55, 1.3], [.95, 1.35]], chips: [[.03, .9, .06], [1.42, .1, .07]], paan: [[1.38, .3]] });
    paintFace(img, 768, 512, 256, 512, 1.49, 2.30, { seed: 29, sx0: 31, top: T(2.11, 2.27, 1.49), streaks: 9,
      leaners: [[.7, 1.32]], chips: [[1.46, 1.4, .07], [.08, .5, .08]], paan: [[.1, .25], [.22, .5]], cracks: [[.9, .4, 1.5]] });
    await save(img.buf, W, H, 'shelter_out.jpg', 82); await saveN(img.nx, img.ny, W, H, 'shelter_out_n.jpg', .5); }
}

// ---------------------------------------------------------------- painted sheet: the timetable board and the fascia panel (blank)
async function paintSheet(name, W, H, wm, hm, base, seed, rim = .05) {
  const buf = new Float32Array(W * H * 3), b = L3(base), rust = L3([.42, .2, .1]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = x / W * wm, z = (H - y) / H * hm, U = s / 4, V = z / 4, i = (y * W + x) * 3;
    let g = .92 + .08 * fbm(U, V, 24, 24, 4, seed) - Math.max(0, fbm(U, V, 40, 40, 2, seed + 2) - .6) * .15;   // brushed enamel, a little uneven
    const dist = Math.min(s, wm - s, z, hm - z), bloom = sstep(rim, 0, dist) * (.3 + .5 * fbm(U, V, 90, 90, 3, seed + 4)) + sstep(rim * 3, 0, z) * .25 * fbm(U, V, 60, 20, 3, seed + 6);
    const spk = fbm(U, V, 800, 800, 1, seed + 8) > .9 ? .12 : 0;
    for (let k = 0; k < 3; k++) buf[i + k] = (b[k] * g * (1 - spk)) * (1 - Math.min(.8, bloom)) + rust[k] * Math.min(.8, bloom);
  }
  await save(buf, W, H, name, 85);
}

(async () => {
  const which = process.argv[2];
  if (!which || which === 'clad') await clad();
  if (!which || which === 'roof') await roof();
  if (!which || which === 'slat') await slat();
  if (!which || which === 'wall') await shelterWalls();
  if (!which || which === 'sheet') { await paintSheet('board.jpg', 512, 352, 1.0, .68, [.86, .85, .78], 3, .025); await paintSheet('panel.jpg', 1024, 64, 3.3, .2, [.80, .72, .50], 4, .012); }
})();

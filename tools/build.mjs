// Builds the web assets the page loads (data/, tex/, lab/) from the originals in source/.
//   cd tools && npm install && npm run build            (all steps)
//   node build.mjs world sky tex lab splats campus player life   (some steps)
// Needs `basisu` (Basis Universal, `brew install basis_universal`) and `cwebp` on PATH.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import os from 'os';
import { execFile } from 'child_process'; import { promisify } from 'util';
import sharp from 'sharp'; import { MeshoptEncoder } from 'meshoptimizer';

const run = promisify(execFile);
const ROOT = path.resolve(import.meta.dirname, '..'), SRC = path.join(ROOT, 'source');
const out = (...p) => { const f = path.join(ROOT, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); return f; };
const steps = process.argv.slice(2).length ? process.argv.slice(2) : ['world', 'sky', 'tex', 'lab', 'splats', 'campus', 'player', 'labwalk'];
const kb = n => (n / 1024).toFixed(0) + ' KB';
const size = f => fs.statSync(f).size;

// a small pool so basisu / cwebp run in parallel
async function pool(jobs, n = Math.max(2, os.cpus().length - 2)) {
  const q = [...jobs]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); }));
}
const basisu = (args) => run('basisu', args, { maxBuffer: 64 << 20 });

// ---------------------------------------------------------------- world.bin: every village data file in one gzip'd binary
// layout: "PMW1" | u32 header length | header JSON (padded to 4) | binary chunks (each 4-aligned)
// Meshes are vertex-cache/fetch reordered and meshopt-encoded; plain float arrays are byte-shuffled so gzip finds the redundancy.
function shuffle(u8, stride = 4) {        // AoS bytes -> byte planes
  const n = u8.length / stride, o = new Uint8Array(u8.length);
  for (let i = 0; i < n; i++) for (let k = 0; k < stride; k++) o[k * n + i] = u8[i * stride + k];
  return o;
}
const bytes = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
const gunzip64 = s => { const b = zlib.gunzipSync(Buffer.from(s, 'base64')); return new Uint8Array(b).slice(); };

const POS_Q = 2048, H_Q = 2048, H_OFF = 4;   // must match the decoder in index.html
// heights -> uint16 (1/2048 m above -4 m), stored as differences along each row so gzip sees mostly tiny numbers
function heights(f32, nx) {
  const q = new Uint16Array(f32.length);
  for (let i = 0; i < f32.length; i++) { const v = Math.round((f32[i] + H_OFF) * H_Q); if (v < 0 || v > 65535) throw new Error('height out of range ' + f32[i]); q[i] = v; }
  const d = new Uint16Array(q.length);
  for (let i = 0; i < q.length; i++) d[i] = (i % nx === 0 ? q[i] : q[i] - q[i - 1]) & 0xffff;
  return shuffle(bytes(d), 2);
}
async function buildWorld() {
  await MeshoptEncoder.ready;
  const J = n => JSON.parse(fs.readFileSync(path.join(SRC, 'data', n + '.json'), 'utf8'));
  const [meta, mats, ground, geo, lay] = ['meta', 'mats', 'ground', 'geo', 'layout'].map(J);
  const chunks = []; let off = 0;
  const add = (u8) => { const o = off; chunks.push(u8); off += u8.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad; } return [o, u8.length]; };

  function mesh(g) {
    const P = new Float32Array(gunzip64(g.pos).buffer), N8 = new Int8Array(gunzip64(g.nrm).buffer), I = new Uint32Array(gunzip64(g.idx).buffer);
    const U1 = g.uv1 ? new Float32Array(gunzip64(g.uv1).buffer) : null, U0 = g.uv0 ? new Float32Array(gunzip64(g.uv0).buffer) : null;
    const n0 = P.length / 3;
    const [remap, n] = MeshoptEncoder.reorderMesh(I, true, true);       // reorders I in place
    const P2 = new Float32Array(n * 3), N2 = new Int8Array(n * 4), A1 = U1 && new Float32Array(n * 2), A0 = U0 && new Float32Array(n * 2);
    for (let i = 0; i < n0; i++) {
      const r = remap[i]; if (r === 0xffffffff) continue;
      P2.set(P.subarray(i * 3, i * 3 + 3), r * 3); N2.set(N8.subarray(i * 3, i * 3 + 3), r * 4);
      if (A1) A1.set(U1.subarray(i * 2, i * 2 + 2), r * 2); if (A0) A0.set(U0.subarray(i * 2, i * 2 + 2), r * 2);
    }
    // positions as int32 in 1/2048 m steps (max error 0.25 mm), lightmap uvs as uint16: integers delta-compress far better
    const PQ = new Int32Array(n * 3); for (let i = 0; i < n * 3; i++) PQ[i] = Math.round(P2[i] * POS_Q);
    let U1Q = null;
    if (A1) { U1Q = new Uint16Array(n * 2); for (let i = 0; i < n * 2; i++) { const v = A1[i]; if (v < -1e-6 || v > 1 + 1e-6) throw new Error('uv1 out of range'); U1Q[i] = Math.round(Math.min(1, Math.max(0, v)) * 65535); } }
    const e = {
      n, ni: I.length,
      pos: add(MeshoptEncoder.encodeVertexBuffer(bytes(PQ), n, 12)),
      nrm: add(MeshoptEncoder.encodeVertexBuffer(bytes(N2), n, 4)),
      idx: add(MeshoptEncoder.encodeIndexBuffer(bytes(I), I.length, 4)),
    };
    if (A1) e.uv1 = add(MeshoptEncoder.encodeVertexBuffer(bytes(U1Q), n, 4));
    if (A0) e.uv0 = add(MeshoptEncoder.encodeVertexBuffer(bytes(A0), n, 8));
    return e;
  }
  const H = { meta, mats, ground, geo: {}, lay: {} };
  for (const grp of ['built', 'blocks', 'wires', 'detail']) { if (!geo[grp]) continue; H.geo[grp] = {}; for (const [k, g] of Object.entries(geo[grp])) H.geo[grp][k] = mesh(g); }
  const T = geo.terrain;
  H.terrain = { nx: T.nx, ny: T.ny, GX: add(shuffle(gunzip64(T.GX))), GY: add(shuffle(gunzip64(T.GY))), Z: add(heights(new Float32Array(gunzip64(T.Z).buffer), T.nx)) };

  const { crops, tufts, hmap, ...rest } = lay;
  Object.assign(H.lay, rest);
  H.lay.hmap = { x0: hmap.x0, y0: hmap.y0, nx: hmap.nx, ny: hmap.ny, d: hmap.d, z: add(heights(new Float32Array(new Uint8Array(Buffer.from(hmap.z, 'base64')).slice().buffer), hmap.nx)) };
  // instances: float32 positions (exact), indirect light as 1/1000 steps (the source has 3 decimals)
  function inst(list, hasKind) {
    const n = list.length, xyz = new Int16Array(n * 3), k = new Uint8Array(n), ind = new Uint16Array(n * 3), b = hasKind ? 4 : 3;
    list.forEach((c, i) => {
      for (let j = 0; j < 3; j++) { const v = Math.round(c[j] * 100); if (Math.fround(v / 100) !== Math.fround(c[j]) || Math.abs(v) > 32767) throw new Error('instance position is not whole cm'); xyz[i * 3 + j] = v; }
      if (hasKind) k[i] = c[3];
      for (let j = 0; j < 3; j++) { const v = Math.round(c[b + j] * 1000); if (Math.abs(v / 1000 - c[b + j]) > 1e-6) throw new Error('indirect light needs more precision'); ind[i * 3 + j] = v; }
    });
    const e = { n, xyz: add(shuffle(bytes(xyz), 2)), ind: add(shuffle(bytes(ind), 2)) };
    if (hasKind) e.k = add(k);
    return e;
  }
  H.lay.crops = inst(crops, true); H.lay.tufts = inst(tufts, false);

  let hj = new TextEncoder().encode(JSON.stringify(H)); const hp = (4 - hj.length % 4) % 4;
  const head = new Uint8Array(8 + hj.length + hp); head.set([0x50, 0x4d, 0x57, 0x31]); new DataView(head.buffer).setUint32(4, hj.length + hp, true);
  head.fill(0x20, 8 + hj.length); head.set(hj, 8);
  const file = Buffer.concat([head, ...chunks]);
  const f = out('data', 'world.bin'); fs.writeFileSync(f, zlib.gzipSync(file, { level: 9 }));
  console.log('world.bin', kb(size(f)), '(raw', kb(file.length) + ')');
  await run('cwebp', ['-quiet', '-lossless', '-z', '9', path.join(SRC, 'data', 'crop.png'), '-o', out('data', 'crop.webp')]);
  // terrain blend weights: lossless WebP; -exact keeps the colour weights where the alpha (field) weight is zero
  await run('cwebp', ['-quiet', '-lossless', '-exact', '-z', '9', path.join(SRC, 'data', 'splat.png'), '-o', out('data', 'splat.webp')]);
  console.log('splat.webp', kb(size(out('data', 'splat.webp'))));
}

// ---------------------------------------------------------------- sky: 16-bit (hi+lo PNG) -> RGBE: an RGB mantissa image plus a grey exponent image, both opaque
// (opaque so the browser never premultiplies; the mantissa is dithered to hide 8-bit steps in the sunrise gradient)
const SKY_DITHER = false;
async function buildSky() {
  const rd = async f => (await sharp(path.join(SRC, 'data', f)).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
  const hi = await rd('sky_hi.png'), lo = await rd('sky_lo.png'), { width: w, height: h } = hi.info;
  const M = Buffer.alloc(w * h * 3), E = Buffer.alloc(w * h);
  let s = 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let maxErr = 0;
  for (let p = 0; p < w * h; p++) {
    const c = [0, 1, 2].map(k => { const v = (hi.data[p * 3 + k] * 256 + lo.data[p * 3 + k]) / 65535; return v * v * 16; });
    const mx = Math.max(...c); if (mx < 1e-7) continue;
    const e = Math.ceil(Math.log2(mx) + 1e-9), sc = 255 / Math.pow(2, e);
    E[p] = e + 128;
    const d = SKY_DITHER ? rnd() - 0.5 + rnd() - 0.5 : 0;   // the grade pass adds film grain on top, which hides 8-bit steps
    for (let k = 0; k < 3; k++) { const m = Math.max(0, Math.min(255, Math.round(c[k] * sc + d * 0.5))); M[p * 3 + k] = m; maxErr = Math.max(maxErr, Math.abs(m / sc - c[k]) / mx); }
  }
  await sharp(M, { raw: { width: w, height: h, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(out('data', 'sky_m.webp'));
  await sharp(E, { raw: { width: w, height: h, channels: 1 } }).webp({ lossless: true, effort: 6 }).toFile(out('data', 'sky_e.webp'));
  console.log('sky', kb(size(out('data', 'sky_m.webp')) + size(out('data', 'sky_e.webp'))), 'max rel. error', maxErr.toFixed(4));
}

// ---------------------------------------------------------------- textures
// colour + foliage -> KTX2 (ETC1S, mipmapped, flipped so they match the regular flipY=true images)
//                  + a tiny first-view copy in lo/ that the page shows until the KTX2 arrives
// normal maps      -> 512 px WebP (ETC1S breaks normals, UASTC is larger than the JPG; 512 is plenty at the tile sizes used)
// lightmaps        -> KTX2 at full size (ETC1S q255 measures 36 dB against the JPG source) + a small lo/ copy
const webpQ = (src, dst, q) => run('cwebp', ['-quiet', '-m', '6', '-q', String(q), '-sharp_yuv', '-metadata', 'none', src, '-o', dst]);   // lossy WebP, a third to two thirds smaller than the JPGs
const KEEP = ['clouds.jpg', 'waternormals.jpg'];
const UNUSED = ['bark', 'field', 'ghat_stone'];   // no material in the world data uses these (request trace, December 2026): not shipped
const HI_N = ['brick_n', 'plaster_n', 'plaster_peel_n', 'mud_plaster_n', 'wood_n', 'concrete_n', 'ground_mud_n'];
async function buildTex() {
  const jobs = [], srcT = path.join(SRC, 'tex');
  for (const f of fs.readdirSync(srcT)) {
    const src = path.join(srcT, f), name = f.replace(/\.(jpg|webp)$/, '');
    if (UNUSED.includes(name.replace(/_n$/, ''))) continue;
    if (KEEP.includes(f)) {   // single-tier: clouds as lossy WebP; the water normals without chroma subsampling (q84: 32.6 dB, under the ripples)
      jobs.push(() => f === 'clouds.jpg' ? webpQ(src, out('tex', 'clouds.webp'), 88) : sharp(src).webp({ quality: 84, smartSubsample: false }).toFile(out('tex', name + '.webp')));
      continue;
    }
    if (name.endsWith('_n') || name.endsWith('_arm')) {
      // the scanned wall/ground sets (Poly Haven) keep 1024 px normals: their mortar joints and cracks are what the camera sees up close
      const px = name.endsWith('_arm') ? 512 : HI_N.includes(name) ? 1024 : 512;
      jobs.push(() => sharp(src).resize(px, px, { kernel: 'lanczos3' }).webp({ quality: 92, smartSubsample: false }).toFile(out('tex', name + '.webp')));
      continue;
    }
    const alpha = f.endsWith('.webp');
    jobs.push(async () => {
      // basisu reads PNG/JPG only, and GPU block formats need sides that are multiples of 4 (door, shop… are fitted
      // to their UVs, so stretching them to the next power of two changes nothing on screen)
      let input = src; const md = await sharp(src).metadata();
      const p2 = v => Math.pow(2, Math.round(Math.log2(v)));
      if (alpha || md.width % 4 || md.height % 4) { input = path.join(os.tmpdir(), `tex_${name}.png`); await sharp(src).resize(p2(md.width), p2(md.height), { fit: 'fill', kernel: 'lanczos3' }).png().toFile(input); }
      await basisu(['-ktx2', '-etc1s', '-q', name.includes('_oct') ? '255' : alpha ? '210' : '190',   // tree impostor atlases: fine foliage, top quality
         '-mipmap', '-y_flip', '-srgb', ...(alpha ? [] : ['-no_alpha']), input, '-output_file', out('tex', name + '.ktx2')]);
      if (input !== src) fs.unlinkSync(input);
    });
    jobs.push(() => sharp(src).resize(128, 128, { fit: 'fill' }).webp({ quality: 72 }).toFile(out('tex', 'lo', name + '.webp')));
  }
  for (const [n, lo] of [['built', 1024], ['blocks', 256], ['terrain', 512], ['detail', 512]]) {
    if (!fs.existsSync(path.join(SRC, 'data', `lm_${n}.jpg`))) continue;
    const src = path.join(SRC, 'data', `lm_${n}.jpg`);
    jobs.push(() => basisu(['-ktx2', '-etc1s', '-q', '255', '-mipmap', '-y_flip', '-srgb', '-no_alpha', src, '-output_file', out('data', `lm_${n}.ktx2`)]));
    const tmp = path.join(os.tmpdir(), `lm_${n}_lo.png`);   // resized losslessly, then one lossy WebP encode
    jobs.push(() => sharp(src).resize(lo, lo, { kernel: 'lanczos3' }).png().toFile(tmp)
      .then(() => webpQ(tmp, out('data', 'lo', `lm_${n}.webp`), 82)).then(() => fs.unlinkSync(tmp)));
  }
  await pool(jobs);
  const sum = d => fs.readdirSync(path.join(ROOT, d)).filter(f => fs.statSync(path.join(ROOT, d, f)).isFile()).reduce((a, f) => a + size(path.join(ROOT, d, f)), 0);
  console.log('tex', kb(sum('tex')), 'tex/lo', kb(sum('tex/lo')), 'data/lo', kb(sum('data/lo')));
}

// ---------------------------------------------------------------- lab rooms: base64 glTF -> gzip'd GLB with meshopt geometry; big baked textures -> KTX2
async function buildLab() {
  const { NodeIO } = await import('@gltf-transform/core');
  const { EXTMeshoptCompression, KHRMeshQuantization } = await import('@gltf-transform/extensions');
  const { reorder, quantize } = await import('@gltf-transform/functions');
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const ktx = [];
  for (const room of ['before', 'after']) {
    const js = JSON.parse(fs.readFileSync(path.join(SRC, 'lab', 'mesh', room + '.json'), 'utf8'));
    // the lab loads its textures itself: keep material -> image uri, then drop images so the GLB is geometry only
    const uriOf = i => js.images[js.textures[i].source].uri, texOf = {};
    for (const m of js.materials || []) {
      const pb = m.pbrMetallicRoughness || {}, t = {};
      if (pb.baseColorTexture) t.map = uriOf(pb.baseColorTexture.index);
      if (m.emissiveTexture) t.emit = uriOf(m.emissiveTexture.index);
      delete pb.baseColorTexture; delete pb.metallicRoughnessTexture; delete m.emissiveTexture;
      delete m.normalTexture; delete m.occlusionTexture; delete m.extensions;
      texOf[m.name] = t;
    }
    delete js.images; delete js.textures; delete js.samplers; delete js.extensionsUsed; delete js.extensionsRequired;
    const uri = js.buffers[0].uri, bin = Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');
    js.buffers = [{ byteLength: bin.length }];
    const doc = await io.readJSON({ json: js, resources: { '@glb.bin': new Uint8Array(bin) } }).catch(async () => {
      js.buffers = [{ byteLength: bin.length, uri: 'buf.bin' }]; return io.readJSON({ json: js, resources: { 'buf.bin': new Uint8Array(bin) } });
    });
    await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    const used = [...new Set(Object.values(texOf).flatMap(t => [t.map, t.emit]).filter(Boolean))];
    const big = [];
    for (const u of used) {
      const src = path.join(SRC, 'lab', 'mesh', u), m = await sharp(src).metadata();
      // big textures, and small ones without any text on them (lab.js applies the same rule to choose what to request)
      const mats = Object.entries(texOf).filter(([, t]) => t.map === u || t.emit === u).map(([k]) => k);
      const plain = mats.length && mats.every(k => /^(BAKED_metal|BAKED_outside|BAKED_sign_floor_arrow)/.test(k));
      // the floor and walls are smooth baked light: 3072 holds it (the new lab ships 3072 too); 4096 there only costs download
      const cap = mats.some(k => /^BAKED_(floor|walls)$/.test(k)) && m.width > 3072 ? 3072 : 0;
      if ((Math.max(m.width, m.height) >= 1536 || plain) && m.width % 4 === 0 && m.height % 4 === 0) { big.push(u); ktx.push(async () => {
        let ksrc = src; if (cap) { ksrc = path.join(os.tmpdir(), `lab_${u.replace(/\.jpg$/, '')}_${cap}.png`); await sharp(src).resize(cap, cap, { kernel: 'lanczos3' }).png().toFile(ksrc); }
        return basisu(['-ktx2', '-etc1s', '-q', '230', '-mipmap', '-srgb', '-no_alpha', ksrc, '-output_file', out('lab', 'mesh', u.replace(/\.jpg$/, '.ktx2'))]); }); }
    }
    // every texture also ships as WebP: what lab.js loads when it isn't GPU-compressed, and the fallback when a KTX2 fails.
    // The window glow is the exception: WebP makes it bigger, so it ships as its JPG
    for (const u of used) {
      if (Object.entries(texOf).some(([k, t]) => /^window_plate/.test(k) && (t.map === u || t.emit === u))) fs.copyFileSync(path.join(SRC, 'lab', 'mesh', u), out('lab', 'mesh', u));
      else ktx.push(() => webpQ(path.join(SRC, 'lab', 'mesh', u), out('lab', 'mesh', u.replace(/\.jpg$/, '.webp')), 90));
    }
    doc.getRoot().setExtras({ texOf, ktx2: big });
    const glb = await io.writeBinary(doc);
    const f = out('lab', 'mesh', room + '.bin'); fs.writeFileSync(f, zlib.gzipSync(Buffer.from(glb), { level: 9 }));
    console.log('lab', room, 'geometry', kb(size(f)), 'ktx2:', big.join(' '));
  }
  await pool(ktx);
}

// ---------------------------------------------------------------- splats: keep the most visible ~40%
// They only ever show as the thin band of glowing particles at the build/sweep front (the room itself is the baked mesh),
// so the faint and tiny ones cost bytes and sort time for nothing. Pixel i of each SOG image is splat i, so a subset is a copy.
const KEEP_FRACTION = 0.4;
async function buildSplats() {
  for (const room of ['before', 'after']) {
    const dir = path.join(SRC, 'lab', room), meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    const rd = async f => { const r = await sharp(path.join(dir, f)).raw().toBuffer({ resolveWithObject: true }); return { d: r.data, c: r.info.channels, w: r.info.width }; };
    const files = [...meta.means.files, ...meta.scales.files, ...meta.quats.files, ...meta.sh0.files];
    const img = Object.fromEntries(await Promise.all(files.map(async f => [f, await rd(f)])));
    const N = meta.count, sc = img[meta.scales.files[0]], sh = img[meta.sh0.files[0]], cb = meta.scales.codebook;
    if (sh.c !== 4) throw new Error('sh0 should carry opacity in alpha');
    const imp = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = sh.d[i * 4 + 3] / 255, s = cb[sc.d[i * sc.c]] + cb[sc.d[i * sc.c + 1]] + cb[sc.d[i * sc.c + 2]];
      imp[i] = a * Math.exp(s * 2 / 3);
    }
    const K = Math.round(N * KEEP_FRACTION);
    const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => imp[b] - imp[a]).slice(0, K).sort((a, b) => a - b);
    const W = Math.ceil(Math.sqrt(K) / 4) * 4;
    const od = path.join(ROOT, 'lab', room); fs.mkdirSync(od, { recursive: true });
    for (const f of files) {
      const { d, c } = img[f], o = Buffer.alloc(W * W * c);
      for (let j = 0; j < K; j++) d.copy(o, j * c, order[j] * c, order[j] * c + c);
      const png = path.join(os.tmpdir(), `splat_${room}_${f}.png`);
      await sharp(o, { raw: { width: W, height: W, channels: c } }).png({ compressionLevel: 0 }).toFile(png);
      await run('cwebp', ['-quiet', '-lossless', '-exact', '-z', '9', png, '-o', path.join(od, f)]); fs.unlinkSync(png);
    }
    fs.writeFileSync(path.join(od, 'meta.json'), JSON.stringify({ ...meta, count: K }));
    console.log('splats', room, N, '->', K, kb(files.reduce((a, f) => a + size(path.join(od, f)), 0)));
  }
}

// ---------------------------------------------------------------- ITI campus + playable student: base64 JSON -> gzip'd meshopt GLB
async function gltfIO() {
  const { NodeIO } = await import('@gltf-transform/core');
  const { EXTMeshoptCompression, KHRONOS_EXTENSIONS } = await import('@gltf-transform/extensions');
  await MeshoptEncoder.ready;
  // every Khronos extension (unlit materials above all): an unregistered one is silently dropped on read
  return { io: new NodeIO().registerExtensions([EXTMeshoptCompression, ...KHRONOS_EXTENSIONS]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }), EXTMeshoptCompression };
}
async function compressDoc(doc, EXTMeshoptCompression, q) {
  const { reorder, quantize, resample, dedup, prune } = await import('@gltf-transform/functions');
  await doc.transform(dedup(), prune({ keepAttributes: true }), resample(),   // keep UVs: textures are bound at load time, not in the file
    reorder({ encoder: MeshoptEncoder }), quantize(q));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
}
async function buildCampus() {
  const { io, EXTMeshoptCompression } = await gltfIO();
  const js = JSON.parse(fs.readFileSync(path.join(SRC, 'campus', 'iti_campus.gltf.json'), 'utf8'));
  // the masonry atlas is loaded on its own (JPG): keep which materials use it, drop the image from the GLB
  const masonry = [];
  for (const m of js.materials || []) if (m.pbrMetallicRoughness?.baseColorTexture) { masonry.push(m.name); delete m.pbrMetallicRoughness.baseColorTexture; }
  delete js.images; delete js.textures; delete js.samplers;
  const uri = js.buffers[0].uri, bin = Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');
  js.buffers = [{ byteLength: bin.length, uri: 'buf.bin' }];
  const doc = await io.readJSON({ json: js, resources: { 'buf.bin': new Uint8Array(bin) } });
  await compressDoc(doc, EXTMeshoptCompression, { quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 14 });
  doc.getRoot().setExtras({ masonry });
  const f = out('campus', 'iti_campus.bin'); fs.writeFileSync(f, zlib.gzipSync(Buffer.from(await io.writeBinary(doc)), { level: 9 }));
  await webpQ(path.join(SRC, 'campus', 'iti_campus_masonry.jpg'), out('campus', 'iti_campus_masonry.webp'), 90);   // WebP keeps the plaster and lettering at a third of the JPG
  console.log('campus', kb(size(f)));   // the masonry atlas stays JPG: ETC1S blotches its plaster and lettering
}
async function buildPlayer() {
  const { io, EXTMeshoptCompression } = await gltfIO();
  const glb = Buffer.from(JSON.parse(fs.readFileSync(path.join(SRC, 'player', 'student.json'), 'utf8')).glb, 'base64');
  const doc = await io.readBinary(new Uint8Array(glb));
  await compressDoc(doc, EXTMeshoptCompression, { quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 });
  const f = out('player', 'student.bin'); fs.writeFileSync(f, zlib.gzipSync(Buffer.from(await io.writeBinary(doc)), { level: 9 }));
  fs.copyFileSync(path.join(SRC, 'player', 'walk.json'), out('player', 'walk.json'));   // plain JSON: hosts compress it on the way
  console.log('student', kb(glb.length), '->', kb(size(f)));
}

// ---------------------------------------------------------------- lab floor plans for the walking student: 10 cm cells, 1 = something
// between 0.15 m and 1.6 m stands there (benches, machines, walls). One bit per cell, base64, both rooms in lab/mesh/walk.json.
async function buildLabWalk() {
  const { io } = await gltfIO();
  const { MeshoptDecoder } = await import('meshoptimizer'); await MeshoptDecoder.ready;
  io.registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const G = { cell: 0.1, x0: -6.6, z0: -5.6, w: 132, h: 112 }, outJ = { ...G };
  for (const room of ['before', 'after']) {
    const doc = await io.readBinary(new Uint8Array(zlib.gunzipSync(fs.readFileSync(out('lab', 'mesh', room + '.bin')))));
    const occ = new Uint8Array(G.w * G.h), v = [0, 0, 0];
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix();
      for (const p of mesh.listPrimitives()) {
        const pos = p.getAttribute('POSITION'), idx = p.getIndices(), n = idx ? idx.getCount() : pos.getCount();
        const get = i => { pos.getElement(i, v); const [x, y, z] = v; return [M[0]*x+M[4]*y+M[8]*z+M[12], M[1]*x+M[5]*y+M[9]*z+M[13], M[2]*x+M[6]*y+M[10]*z+M[14]]; };
        for (let t = 0; t < n; t += 3) {
          const a = get(idx ? idx.getScalar(t) : t), b = get(idx ? idx.getScalar(t + 1) : t + 1), c = get(idx ? idx.getScalar(t + 2) : t + 2);
          if (Math.max(a[1], b[1], c[1]) < 0.15 || Math.min(a[1], b[1], c[1]) > 1.6) continue;
          const steps = Math.ceil(Math.max(Math.hypot(a[0]-b[0], a[2]-b[2]), Math.hypot(a[0]-c[0], a[2]-c[2]), Math.hypot(b[0]-c[0], b[2]-c[2]), Math.abs(a[1]-b[1]) + Math.abs(a[1]-c[1])) / 0.04) + 1;
          for (let u = 0; u <= steps; u++) for (let w = 0; w + u <= steps; w++) {
            const s = u / steps, r = w / steps, q = [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * s + (c[k] - a[k]) * r);
            if (q[1] < 0.15 || q[1] > 1.6) continue;
            const i = Math.floor((q[0] - G.x0) / G.cell), j = Math.floor((q[2] - G.z0) / G.cell);
            if (i >= 0 && j >= 0 && i < G.w && j < G.h) occ[j * G.w + i] = 1;
          }
        }
      }
    }
    const bits = new Uint8Array(Math.ceil(occ.length / 8)); occ.forEach((o, k) => { if (o) bits[k >> 3] |= 1 << (k & 7); });
    outJ[room] = Buffer.from(bits).toString('base64');
    console.log('lab walk', room, occ.reduce((a, b) => a + b, 0), 'blocked cells of', occ.length);
  }
  fs.writeFileSync(out('lab', 'mesh', 'walk.json'), JSON.stringify(outJ));
}

// ---------------------------------------------------------------- village life kit + Ravi's house (Blender, source/life) and the film's inserts
// GLB -> textures resized to 1024 and re-encoded as WebP, meshopt geometry, gzip'd as .bin (the host serves no .glb)
async function buildLife() {
  const { io, EXTMeshoptCompression } = await gltfIO();
  const { textureCompress } = await import('@gltf-transform/functions');
  for (const [src, dst] of [['life_kit.glb', 'kit.bin'], ['ravi_house.glb', 'ravi_house.bin']]) {
    const f0 = path.join(SRC, 'life', src); if (!fs.existsSync(f0)) { console.log('life: missing', src); continue; }
    const doc = await io.read(f0);
    // the house's Cycles lightmaps include the sun, which the village adds live: they're not used, so drop their UVs
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) if (p.getAttribute('TEXCOORD_1')) p.setAttribute('TEXCOORD_1', null);
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }));
    await compressDoc(doc, EXTMeshoptCompression, { quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8 });
    const f = out('life', dst); fs.writeFileSync(f, zlib.gzipSync(Buffer.from(await io.writeBinary(doc)), { level: 9 }));
    console.log('life', dst, kb(size(f0)), '->', kb(size(f)));
  }
  // (source/life/lm_*.png, the house's Cycles bakes, are not shipped: they include direct sun, which would light it twice)
  // pre-rendered inserts: copied as they are, with their durations in a manifest the story reads
  const ins = path.join(SRC, 'life', 'inserts'), man = {};
  if (fs.existsSync(ins)) for (const n of fs.readdirSync(ins).filter(n => n.endsWith('.mp4'))) {
    fs.copyFileSync(path.join(ins, n), out('assets', 'story', 'inserts', n));
    const { stdout } = await run('/opt/homebrew/bin/ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(ins, n)]).catch(() => ({ stdout: '4' }));
    man[n.replace('.mp4', '')] = { file: n, dur: +(+stdout).toFixed(2) };
  }
  if (Object.keys(man).length) { fs.writeFileSync(out('assets', 'story', 'inserts', 'inserts.json'), JSON.stringify(man, null, 1)); console.log('inserts', man); }
}

const S = { life: buildLife, world: buildWorld, sky: buildSky, tex: buildTex, lab: buildLab, splats: buildSplats, campus: buildCampus, player: buildPlayer, labwalk: buildLabWalk };
for (const s of steps) { const t = Date.now(); await S[s](); console.log(`-- ${s} done in ${((Date.now() - t) / 1000).toFixed(1)}s`); }

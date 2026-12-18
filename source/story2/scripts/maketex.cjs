// generated photo -> seamless tiling texture (+ normal map from its luminance):
//   node maketex.cjs <in.png> <out-name> [size=1024] [normalStrength=2] [crop=0.8]
// Crops the centre, then hides the tile seams: the image offset by half a tile is seamless at its borders, so it is used
// near the borders and the original in the middle, blended with a soft cross. The normal map is a Sobel of a high-passed
// luminance (large shading gradients removed first, so only surface relief remains).
const sharp = require('/Users/pradyumnawasthi/Desktop/mission iti/PM-SETU village site/tools/node_modules/sharp'); const path = require('path');
const [inp, name, sizeA, strA, cropA] = process.argv.slice(2), N = +(sizeA || 1024), STR = +(strA || 2), CROP = +(cropA || .8);
const OUT = path.join(__dirname, '..', 'tex');
(async () => {
  const meta = await sharp(inp).metadata(), s = Math.floor(Math.min(meta.width, meta.height) * CROP);
  const { data } = await sharp(inp).extract({ left: Math.floor((meta.width - s) / 2), top: Math.floor((meta.height - s) / 2), width: s, height: s }).resize(N, N).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // one axis at a time (blending both at once with one weight leaves a cross of seams along the centre lines): first with a
  // copy shifted half a tile in x, weighted by x only, so the copy's own seam (at x = N/2) gets no weight; then the same in y
  const h = N >> 1, ss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), w = i => ss(Math.min(i, N - 1 - i) / (N * .22));
  const A = Buffer.alloc(N * N * 3), o = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const m = w(x), a = (y * N + x) * 3, b = (y * N + (x + h) % N) * 3;
    for (let c = 0; c < 3; c++) A[a + c] = Math.round(data[a + c] * m + data[b + c] * (1 - m)); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const m = w(y), a = (y * N + x) * 3, b = (((y + h) % N) * N + x) * 3;
    for (let c = 0; c < 3; c++) o[a + c] = Math.round(A[a + c] * m + A[b + c] * (1 - m)); }
  // level the large-scale shading (a generated photo is rarely evenly lit): divide by a heavy blur, keep the mean
  const blur = await sharp(o, { raw: { width: N, height: N, channels: 3 } }).blur(N / 12).raw().toBuffer();
  const mean = [0, 0, 0]; for (let i = 0; i < o.length; i++) mean[i % 3] += o[i] / (N * N);
  for (let i = 0; i < o.length; i++) o[i] = Math.max(0, Math.min(255, Math.round(o[i] / Math.max(8, blur[i]) * mean[i % 3])));
  await sharp(o, { raw: { width: N, height: N, channels: 3 } }).jpeg({ quality: 86 }).toFile(path.join(OUT, name + '.jpg'));
  if (STR > 0) {   // normal map
    const L = new Float32Array(N * N); for (let i = 0; i < N * N; i++) L[i] = (o[i * 3] * .3 + o[i * 3 + 1] * .59 + o[i * 3 + 2] * .11) / 255;
    const n = Buffer.alloc(N * N * 3), at = (x, y) => L[((y + N) % N) * N + (x + N) % N];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let vx = -dx * STR, vy = dy * STR, vz = 1; const l = Math.hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l;
      const k = (y * N + x) * 3; n[k] = Math.round((vx * .5 + .5) * 255); n[k + 1] = Math.round((vy * .5 + .5) * 255); n[k + 2] = Math.round((vz * .5 + .5) * 255);
    }
    await sharp(n, { raw: { width: N, height: N, channels: 3 } }).jpeg({ quality: 88 }).toFile(path.join(OUT, name + '_n.jpg'));
  }
  console.log('made', name);
})();

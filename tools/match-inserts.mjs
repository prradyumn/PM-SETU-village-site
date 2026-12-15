// node match-inserts.mjs <insert> <graded.mov> [<graded.mov> ...]
// The Blender inserts (source/life/inserts/<insert>_frames) are display-referred, so the scene looks (LogC3-in LUTs) can't be
// applied to them. Instead this measures them and the colourist's graded shots they cut between in CIE Lab (mean and spread of
// lightness, mean and spread of chroma) and writes source/life/inserts/<insert>_match.cube: a gentle transfer that moves the
// insert most of the way to the graded look (a close-up's content differs, so not all the way). encode_inserts.sh applies it.
import sharp from 'sharp'; import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const [name, ...refs] = process.argv.slice(2);
if (!name || !refs.length) { console.error('usage: node match-inserts.mjs <insert> <graded.mov> [...]'); process.exit(1); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), INS = path.join(ROOT, 'source/life/inserts');
const STRENGTH = { L: .6, ab: .6, chroma: .5 };

const lin = c => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), enc = c => (c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055);
const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116), fi = t => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
const W = [.95047, 1, 1.08883];
function toLab(r, g, b) {
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (.4124 * R + .3576 * G + .1805 * B) / W[0], Y = .2126 * R + .7152 * G + .0722 * B, Z = (.0193 * R + .1192 * G + .9505 * B) / W[2];
  const fx = f(X), fy = f(Y), fz = f(Z); return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function fromLab(L, a, b) {
  const fy = (L + 16) / 116, X = fi(fy + a / 500) * W[0], Y = fi(fy), Z = fi(fy - b / 200) * W[2];
  const R = 3.2406 * X - 1.5372 * Y - .4986 * Z, G = -.9689 * X + 1.8758 * Y + .0415 * Z, B = .0557 * X - .204 * Y + 1.057 * Z;
  return [R, G, B].map(c => Math.min(1, Math.max(0, enc(Math.max(0, c)))));
}
async function stats(files) {
  let n = 0, sL = 0, sL2 = 0, sa = 0, sb = 0, sC = 0, sC2 = 0;
  for (const fl of files) {
    const { data, info } = await sharp(fl).resize(320).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += info.channels) {
      const [L, a, b] = toLab(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255), C = Math.hypot(a, b);
      n++; sL += L; sL2 += L * L; sa += a; sb += b; sC += C; sC2 += C * C;
    }
  }
  const mL = sL / n, mC = sC / n;
  return { mL, sdL: Math.sqrt(sL2 / n - mL * mL), ma: sa / n, mb: sb / n, mC, sdC: Math.sqrt(sC2 / n - mC * mC) };
}
// a few frames from each graded shot, and every 8th frame of the insert's sequence
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'match-'));
const refFrames = refs.flatMap((r, k) => { execFileSync('ffmpeg', ['-loglevel', 'error', '-i', r, '-vf', "select='not(mod(n\\,15))',scale=480:-1", '-fps_mode', 'vfr', '-frames:v', '8', path.join(tmp, `r${k}_%02d.png`)]);
  return fs.readdirSync(tmp).filter(x => x.startsWith(`r${k}_`)).map(x => path.join(tmp, x)); });
const seq = path.join(INS, `${name}_frames`), insFrames = fs.readdirSync(seq).filter(x => /^\d+\.png$/.test(x)).sort().filter((_, i) => i % 8 === 0).map(x => path.join(seq, x));
const S = await stats(insFrames), T = await stats(refFrames);
fs.rmSync(tmp, { recursive: true, force: true });
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const kL = clamp(lerp(1, T.sdL / S.sdL, STRENGTH.L), .75, 1.2), kC = clamp(lerp(1, T.mC / S.mC, STRENGTH.chroma), .7, 1.1);
const dL = (T.mL - S.mL) * STRENGTH.L, da = (T.ma - S.ma) * STRENGTH.ab, db = (T.mb - S.mb) * STRENGTH.ab;
const N = 33, out = [`TITLE "${name} -> graded match"`, `LUT_3D_SIZE ${N}`, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {   // red fastest (.cube order)
  const [L, a, bb] = toLab(r / (N - 1), g / (N - 1), b / (N - 1));
  const L2 = clamp(S.mL + dL + (L - S.mL) * kL, 0, 100);
  const a0 = a - S.ma, b0 = bb - S.mb;   // chroma about the insert's own cast, then the graded shots' cast
  out.push(fromLab(L2, S.ma + da + a0 * kC, S.mb + db + b0 * kC).map(x => x.toFixed(6)).join(' '));
}
const file = path.join(INS, `${name}_match.cube`); fs.writeFileSync(file, out.join('\n') + '\n');
const r = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(2)]));
console.log(name, '\n  insert', r(S), '\n  graded', r(T), '\n  ->', r({ kL, dL, da, db, kC }), '\n  wrote', path.relative(ROOT, file));

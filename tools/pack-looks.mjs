// Packs the colourist's per-scene log LUTs (source/grade/*.cube: ARRI LogC3 EI800 / AWG3 in, display sRGB out, 33³)
// into data/grade/<look>.lut16: raw little-endian uint16 RGB, red fastest, the .cube's own order. 213 KB each instead
// of ~1 MB of text. The engine (index.html, lab.js) expands them to float 3D textures.
//   node pack-looks.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOOKS = { dawn: 'PMSETU_Dawn', ghat: 'PMSETU_Ghat', day: 'PMSETU_Village_day', workshop: 'PMSETU_Old_workshop', lab: 'PMSETU_New_lab', bridge: 'PMSETU_Bridge' };
fs.mkdirSync(path.join(root, 'data/grade'), { recursive: true });
for (const [look, file] of Object.entries(LOOKS)) {
  const txt = fs.readFileSync(path.join(root, 'source/grade', file + '.cube'), 'utf8');
  const n = +(/LUT_3D_SIZE\s+(\d+)/.exec(txt) || [])[1];
  if (n !== 33) throw new Error(`${file}: LUT_3D_SIZE ${n}, expected 33`);
  if (/DOMAIN_MIN/.test(txt) && !/DOMAIN_MIN\s+0\s+0\s+0\b/.test(txt)) throw new Error(`${file}: domain must start at 0`);
  if (/DOMAIN_MAX/.test(txt) && !/DOMAIN_MAX\s+1\s+1\s+1\b/.test(txt)) throw new Error(`${file}: domain must end at 1`);
  const rows = txt.split('\n').map(l => l.trim().split(/\s+/)).filter(r => r.length === 3 && /^[-\d.]/.test(r[0])).map(r => r.map(Number));
  if (rows.length !== n ** 3) throw new Error(`${file}: ${rows.length} rows`);
  const out = new Uint16Array(n ** 3 * 3);
  rows.forEach((r, i) => r.forEach((x, c) => { out[i * 3 + c] = Math.round(Math.min(1, Math.max(0, x)) * 65535); }));
  fs.writeFileSync(path.join(root, 'data/grade', look + '.lut16'), Buffer.from(out.buffer));
  console.log(look.padEnd(9), '<-', file + '.cube', (out.byteLength / 1024).toFixed(0) + ' KB');
}

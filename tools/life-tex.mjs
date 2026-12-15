// Gemini-made texture originals (source/life/gemini/*.png) -> web textures (assets/life/tex/*.webp): crop to the useful
// part, resize, WebP. Run: node tools/life-tex.mjs   (needs the tools/ dependencies: sharp)
import sharp from 'sharp'; import fs from 'fs'; import path from 'path';
const ROOT = path.resolve(import.meta.dirname, '..'), SRC = path.join(ROOT, 'source/life/gemini'), OUT = path.join(ROOT, 'assets/life/tex');
// made but not used by the current kit (no matching decal_* material): kept out of the deployed assets
const SPARE = new Set(['tarp_blue', 'tin_sign_yellow', 'jute_sack', 'kulhad_clay', 'wall_whitewash']), OUT_SPARE = path.join(ROOT, 'source/life/tex_spare');
// crop: fractions [left, top, right, bottom] of the original; w: output width
const JOBS = {
  wallad_blue: { crop: [.06, .06, .94, .94], w: 1600 }, wallad_yellow: { crop: [.17, .09, .83, .82], w: 1600 }, wallad_white_red: { crop: [.08, .1, .92, .9], w: 1600 },
  title_wall: { crop: [.24, .215, .76, .79], w: 2048 }, tin_sign_yellow: { w: 1536 }, wood_board_green: { crop: [.02, .06, .98, .94], w: 1024 }, tin_board_white: { w: 1024 },
  sachet_strips: { w: 768 }, shop_shelf: { w: 1536 }, ledger_page: { crop: [.025, .02, .975, .9], w: 1600, q: 82 }, kulhad_clay: { crop: [0, 0, .88, .88], w: 1024 }, tarp_blue: { w: 1024 }, jute_sack: { w: 1024 }, wall_whitewash: { w: 1024 },
  icon_cement: { w: 640 }, icon_phone: { w: 640 }, icon_books: { w: 640 }, icon_seeds: { w: 640 }, icon_gear: { w: 640 },
};
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(OUT_SPARE, { recursive: true });
for (const [id, j] of Object.entries(JOBS)) {
  const f = path.join(SRC, id + '.png'); if (!fs.existsSync(f)) { console.log('missing', id); continue; }
  let im = sharp(f); const { width: W, height: H } = await im.metadata();
  if (j.crop) { const [l, t, r, b] = j.crop; im = im.extract({ left: Math.round(l * W), top: Math.round(t * H), width: Math.round((r - l) * W), height: Math.round((b - t) * H) }); }
  const out = path.join(SPARE.has(id) ? OUT_SPARE : OUT, id + '.webp'); await im.resize({ width: j.w }).webp({ quality: j.q || 80 }).toFile(out);
  const m = await sharp(out).metadata(); console.log(id, m.width + 'x' + m.height, (fs.statSync(out).size / 1024).toFixed(0) + ' KB', 'aspect', (m.width / m.height).toFixed(2));
}

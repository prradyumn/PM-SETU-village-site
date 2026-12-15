// Viewing LUTs for the log footage (tools/log-capture.mjs): ARRI LogC3 / AWG3 in, Rec.709 (sRGB display) out, 33³ .cube
// for Lumetri's Input LUT. "current" is the village's own base look, computed with the same maths as the grade pass in
// index.html (split-tone, olive greens, calm skies, AgX Punchy); "neutral" is plain AgX with no look.
// usage (from tools/): node make-view-luts.mjs [outdir=../grade/luts]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(HERE, process.argv[2] || '../grade/luts'), N = 33;
fs.mkdirSync(OUT, { recursive: true });
const col = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]);   // GLSL mat3 (column-major) × vec3
const row = (m, v) => [0, 1, 2].map(i => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
const lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const AWG_709 = [1.617523, -0.537287, -0.080237, -0.070573, 1.334613, -0.264040, -0.021102, -0.226954, 1.248056];   // rows
const unlog = v => v > 5.367655 * 0.010591 + 0.092809 ? (Math.pow(10, (v - 0.385537) / 0.247190) - 0.052272) / 5.555556 : (v - 0.092809) / 5.367655;
const toRec2020 = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956];
const fromRec2020 = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const inset = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const outset = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
const contrast = x => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; };
function agx(c, pow, lsat) {
  c = col(inset, col(toRec2020, c)).map(x => Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5))).map(contrast);
  c = c.map(x => Math.pow(Math.max(x, 0), pow)); const l = lum(c); c = c.map(x => l + lsat * (x - l));
  c = col(outset, c).map(x => Math.pow(Math.max(x, 0), 2.2));
  return col(fromRec2020, c).map(x => Math.min(1, Math.max(0, x)));
}
const srgb = x => x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = v => { const l = lum(v); return v.map(x => x / l); };
const LOOKS = {
  current: { sh: unit([0.96, 0.99, 1.06]), hi: unit([1.06, 1.0, 0.92]), olive: 0.16, calm: 1, pow: 1.16, lsat: 1.2 },   // GRADE0 in index.html
  neutral: { sh: [1, 1, 1], hi: [1, 1, 1], olive: 0, calm: 0, pow: 1, lsat: 1 },
};
for (const [name, g] of Object.entries(LOOKS)) {
  let out = `TITLE "PM-SETU LogC3 AWG3 to Rec709 (${name})"\nLUT_3D_SIZE ${N}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n`;
  for (let b = 0; b < N; b++) for (let gi = 0; gi < N; gi++) for (let r = 0; r < N; r++) {
    let c = row(AWG_709, [r, gi, b].map(v => unlog(v / (N - 1)))).map(x => Math.max(x, 0));
    const L = lum(c), ev = Math.log2(L / 0.18 + 1e-5);
    const ks = 1 - ss(-3.2, -0.4, ev), kh = ss(-0.2, 2.2, ev);
    c = c.map((x, i) => x * (1 + (g.sh[i] - 1) * ks) * (1 + (g.hi[i] - 1) * kh));
    const gEx = Math.max(c[1] - Math.max(c[0], c[2]), 0); c[1] -= gEx * g.olive; c[0] += gEx * g.olive * 0.35;
    const bEx = Math.max(c[2] - Math.max(c[0], c[1]), 0); c[2] -= bEx * 0.12 * g.calm; c[1] += bEx * 0.04 * g.calm;
    c = agx(c, g.pow, g.lsat).map(srgb);
    out += c.map(x => x.toFixed(6)).join(' ') + '\n';
  }
  const f = path.join(OUT, `PMSETU_LogC3-AWG_to_Rec709_${name}.cube`); fs.writeFileSync(f, out); console.log('wrote', f);
}

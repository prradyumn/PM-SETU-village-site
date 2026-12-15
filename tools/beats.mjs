// Finds the beat grid of the film's music, so cuts can land on the music (story.js reads assets/story/beats.json).
// Onset strength from spectral flux (a small FFT per 23 ms hop), tempo from its autocorrelation (70-160 BPM), then the
// phase that puts the most onset energy on the grid. A track without a steady pulse (the solo bansuri) is reported as such.
// usage (from tools/): node beats.mjs   → writes ../assets/story/beats.json
import { execFileSync } from 'child_process'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), AUD = path.join(HERE, '../assets/story/audio');
const SR = 22050, N = 1024, HOP = 512, out = {};

function fft(re, im) {   // in place, radix 2
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}

for (const name of ['music_hope', 'music_morning']) {
  const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', path.join(AUD, name + '.m4a'), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), frames = Math.floor((x.length - N) / HOP);
  const win = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
  let prev = new Float32Array(N / 2); const flux = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[f * HOP + i] * win[i];
    fft(re, im); const mag = new Float32Array(N / 2); let s = 0;
    for (let k = 1; k < N / 2; k++) { mag[k] = Math.log1p(100 * Math.hypot(re[k], im[k])); const d = mag[k] - prev[k]; if (d > 0) s += d; }
    flux[f] = s; prev = mag;
  }
  // remove the slow trend, keep the peaks
  const env = new Float32Array(frames), W = 16;
  for (let f = 0; f < frames; f++) { let m = 0, c = 0; for (let j = Math.max(0, f - W); j < Math.min(frames, f + W); j++) { m += flux[j]; c++; } env[f] = Math.max(0, flux[f] - m / c); }
  const fps = SR / HOP, lag = l => { let s = 0; for (let f = l; f < frames; f++) s += env[f] * env[f - l]; return s / (frames - l); };
  let best = 0, bestL = 0; const e0 = lag(0);
  for (let bpm = 70; bpm <= 160; bpm += .25) { const l = fps * 60 / bpm, s = lag(Math.round(l)) * .6 + lag(Math.round(l * 2)) * .4; if (s > best) { best = s; bestL = l; } }
  const bpm = 60 * fps / bestL, period = 60 / bpm, conf = best / e0;
  let bestPh = 0, bestS = -1;
  for (let ph = 0; ph < period; ph += .005) { let s = 0; for (let t = ph; t < frames / fps; t += period) s += env[Math.round(t * fps)] || 0; if (s > bestS) { bestS = s; bestPh = ph; } }
  const dur = x.length / SR, beats = []; for (let t = bestPh; t < dur; t += period) beats.push(+t.toFixed(3));
  out[name] = conf > .3 ? { bpm: +bpm.toFixed(2), offset: +bestPh.toFixed(3), confidence: +conf.toFixed(3), beats } : { bpm: null, confidence: +conf.toFixed(3), note: 'no steady pulse' };
  console.log(name, out[name].bpm ? `${out[name].bpm} BPM, first beat ${out[name].offset} s, confidence ${out[name].confidence}` : `no steady pulse (confidence ${conf.toFixed(3)})`);
}
fs.writeFileSync(path.join(HERE, '../assets/story/beats.json'), JSON.stringify(out));
console.log('wrote assets/story/beats.json');

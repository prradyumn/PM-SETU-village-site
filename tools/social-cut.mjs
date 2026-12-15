// Records the 60-second social cut of the story (story.js shortFilm: play({ cut: 'short' })) as a finished 9:16 video:
// 1080×1920, 30 fps, H.264 + AAC, graded, with the Hindi/English subtitles burned in (they are part of the page).
// Time is virtual, as in log-capture.mjs: the page's clock moves exactly one frame per frame recorded, however slowly the GPU
// renders. The sound can't be recorded live under a virtual clock, so audio.js schedules the whole mix on an
// OfflineAudioContext against that clock (window.__offlineAudio) and renders it at the end: picture and sound line up exactly.
// usage (from tools/): node social-cut.mjs [--out ../grade/social] [--fps 30] [--keep]
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(HERE, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(HERE, arg('out', '../grade/social')), FPS = +arg('fps', 30), KEEP = process.argv.includes('--keep'), MAX = 90;
const W = 1080, H = 1920, FR = path.join(OUT, 'frames');
fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });

// a static server for the site, plus one POST endpoint the page sends its rendered mix to
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.cube': 'text/plain', '.svg': 'image/svg+xml' };
let gotWav = null; const wavDone = new Promise(r => { gotWav = r; });
const server = http.createServer((q, s) => {
  if (q.method === 'POST' && q.url === '/__mix') { const parts = []; q.on('data', d => parts.push(d)); q.on('end', () => { fs.writeFileSync(path.join(OUT, 'mix.wav'), Buffer.concat(parts)); s.writeHead(200).end('ok'); gotWav(); }); return; }
  const p = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(SITE)) { s.writeHead(403).end(); return; }
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404).end(); return; } s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }).end(d); });
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const URL0 = `http://127.0.0.1:${server.address().port}/?tier=0`;

// virtual time (the same clock as log-capture.mjs)
const VT = () => {
  const R = { now: performance.now.bind(performance), dnow: Date.now, st: setTimeout.bind(window), ct: clearTimeout.bind(window),
    si: setInterval.bind(window), ci: clearInterval.bind(window), raf: requestAnimationFrame.bind(window), caf: cancelAnimationFrame.bind(window) };
  let on = false, vt = 0, d0 = 0, id = 1e7; const timers = new Map(), raf = new Map();
  performance.now = () => on ? vt : R.now();
  Date.now = () => on ? Math.round(d0 + vt) : R.dnow();
  const add = (fn, ms, a, rep) => { const i = ++id; timers.set(i, { t: vt + Math.max(0, +ms || 0), fn, a, rep }); return i; };
  window.setTimeout = (fn, ms, ...a) => on ? add(fn, ms, a, null) : R.st(fn, ms, ...a);
  window.setInterval = (fn, ms, ...a) => on ? add(fn, ms, a, Math.max(1, +ms || 0)) : R.si(fn, ms, ...a);
  window.clearTimeout = i => { if (!timers.delete(i)) R.ct(i); };
  window.clearInterval = i => { if (!timers.delete(i)) R.ci(i); };
  window.requestAnimationFrame = fn => { if (!on) return R.raf(fn); const i = ++id; raf.set(i, fn); return i; };
  window.cancelAnimationFrame = i => { if (!raf.delete(i)) R.caf(i); };
  const settle = () => new Promise(r => R.st(r, 0));
  window.__vt = {
    start() { vt = R.now(); d0 = R.dnow() - vt; on = true; },
    get t() { return vt; },
    async step(ms) {
      const end = vt + ms;
      for (let guard = 0; guard < 5000; guard++) {
        let k = null, best = null;
        for (const [i, t] of timers) if (t.t <= end && (!best || t.t < best.t)) { k = i; best = t; }
        if (!best) break;
        timers.delete(k); vt = Math.max(vt, best.t);
        if (best.rep != null) timers.set(k, { ...best, t: vt + best.rep });
        try { typeof best.fn === 'function' ? best.fn(...(best.a || [])) : (0, eval)(best.fn); } catch (e) { console.error('vt timer', e); }
        await settle();
      }
      vt = end;
      const q = [...raf]; raf.clear();
      for (const [, fn] of q) { try { fn(vt); } catch (e) { console.error('vt raf', e); } }
      await settle();
    },
  };
};

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || (m.type() === 'warning' && /Error|story/.test(t))) && !/404|Failed to load resource/.test(t)) problems.push(t.slice(0, 300)); });
page.on('pageerror', e => problems.push('pageerror: ' + e.message));
await page.addInitScript(VT);
await page.addInitScript(sec => { window.__offlineAudio = { seconds: sec }; }, MAX);
// only the film: the village's own buttons, panels and the Skip button are hidden
await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
  s.textContent = 'body > *:not(canvas):not(.st):not(.khata){visibility:hidden!important} .st-skip{display:none!important}'; document.head.appendChild(s); }));
console.log('loading', URL0);
await page.goto(URL0);
await page.waitForFunction(() => window.__ready && window.__story && window.__v?.play && window.__v?.econ, null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(4000);   // late textures, fonts and the painted walls
await page.evaluate(() => { window.__vt.start(); window.__story.play({ cut: 'short' }); });

const dt = 1000 / FPS; let f = 0; const t0 = Date.now();
for (; f < MAX * FPS; f++) {
  await page.evaluate(ms => window.__vt.step(ms), dt);
  const st = await page.evaluate(() => ({ done: !!window.__story.done, live: !!document.querySelector('.st.on') }));
  if (st.done) break;
  if (f > FPS * 2 && !st.live) { console.log('\nthe story stopped early (see page problems)'); break; }
  await page.screenshot({ path: path.join(FR, String(f).padStart(6, '0') + '.jpg'), type: 'jpeg', quality: 93 });
  if (f % FPS === 0) process.stdout.write(`\r${(f / FPS).toFixed(0)} s · ${((Date.now() - t0) / 1000 / Math.max(1, f) * FPS).toFixed(1)} s per film second   `);
}
const secs = f / FPS; console.log(`\nrecorded ${f} frames (${secs.toFixed(1)} s); rendering the mix`);
await page.evaluate(async () => { const wav = await window.__story.audio.render(); await fetch('/__mix', { method: 'POST', body: wav }); });
await wavDone; await b.close(); server.close();
if (problems.length) console.log('page problems:\n' + [...new Set(problems)].slice(0, 20).join('\n'));

const mp4 = path.join(OUT, 'PMSETU_social_9x16.mp4');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(FR, '%06d.jpg'), '-i', path.join(OUT, 'mix.wav'),
  '-t', secs.toFixed(3), '-af', `afade=t=out:st=${Math.max(0, secs - 1.2).toFixed(2)}:d=1.2,loudnorm=I=-14:TP=-1.5:LRA=11`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', mp4]);
if (!KEEP) fs.rmSync(FR, { recursive: true, force: true });
console.log('done:', mp4, (fs.statSync(mp4).size / 1048576).toFixed(1) + ' MB');

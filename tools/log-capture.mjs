// Records the story film as flat camera-log footage for grading in Premiere: ARRI LogC3 (EI 800), Alexa Wide Gamut 3,
// 1920×804 (the film's 2.39:1 frame), 24 fps, one ProRes 422 clip per camera set-up, no subtitles, letterbox, ledger,
// fades, vignette or grain. Time is virtual: the page's clock moves exactly 1/24 s per frame however slowly the GPU
// renders, so the clips play at the film's real pace.
// usage (from tools/): node log-capture.mjs [--out ../grade/log] [--fps 24] [--max 600] [--keep]
//   --max: seconds of film to record at most · --keep: keep the PNG frames (grade/log/frames) after encoding
import { chromium } from 'playwright-core';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(HERE, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(HERE, arg('out', '../grade/log')), FPS = +arg('fps', 24), MAX = +arg('max', 600), KEEP = process.argv.includes('--keep');
const W = 1920, H = 1080, SCOPE = Math.round(W / 2.39 / 2) * 2, TOP = (H - SCOPE) / 2;   // 1920×804, 138 px bars
const FR = path.join(OUT, 'frames');
fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });

// a static server for the site (the host's own types; .bin as octet-stream, as in production)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.cube': 'text/plain', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => {
  const p = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(SITE)) { s.writeHead(403).end(); return; }
  fs.readFile(p, (e, d) => { if (e) { s.writeHead(404).end(); return; } s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }).end(d); });
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const URL0 = `http://127.0.0.1:${server.address().port}/?log&tier=0`;

// virtual time: clocks, timers and animation frames run off a counter that only step() advances (until then: real time)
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

const b = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', m => { const t = m.text(); if ((m.type() === 'error' || (m.type() === 'warning' && /Error|story/.test(t))) && !/404|Failed to load resource/.test(t)) problems.push(t.slice(0, 300)); });
page.on('pageerror', e => problems.push('pageerror: ' + e.message));
await page.addInitScript(VT);
// clean plates: only the 3D (and the inserts, which are footage too) is recorded
await page.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
  s.textContent = 'body *:not(canvas):not(video){visibility:hidden!important} canvas,video.st-ins{visibility:visible!important} .st-fade{opacity:0!important}';
  document.head.appendChild(s); }));
console.log('loading', URL0);
await page.goto(URL0);
await page.waitForFunction(() => window.__ready && window.__story && window.__v?.play, null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(4000);   // late textures, fonts and the painted walls
await page.evaluate(() => { window.__vt.start(); window.__story.play(); });

const dt = 1000 / FPS, log = [];
let f = 0, t0 = Date.now();
for (; f < MAX * FPS; f++) {
  await page.evaluate(ms => window.__vt.step(ms), dt);
  const st = await page.evaluate(() => ({ live: !!document.querySelector('.st.on'), shot: window.__shotN || 0, lab: !!window.__labOpen, end: !!document.querySelector('.st-end.on'),
    ins: !!document.querySelector('.st-ins.on'), sub: document.querySelector('.st-sub .en')?.textContent || '' }));
  if (st.end) break;
  if (f > FPS * 2 && !st.live) { console.log('\nthe story stopped early (see page problems)'); break; }
  if (!st.shot) continue;   // the cold open is black with sound: nothing to grade
  await page.screenshot({ path: path.join(FR, String(f).padStart(6, '0') + '.png'), clip: { x: 0, y: TOP, width: W, height: SCOPE } });
  log.push({ f, ...st });
  if (f % FPS === 0) process.stdout.write(`\r${(f / FPS).toFixed(0)} s film · shot ${st.shot}${st.lab ? ' (lab)' : ''} · ${((Date.now() - t0) / 1000 / Math.max(1, f) * FPS).toFixed(1)} s per film second   `);
}
console.log(`\nrecorded ${f} frames (${(f / FPS).toFixed(1)} s)`);
await b.close(); server.close();
fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify(log));
if (problems.length) console.log('page problems:\n' + [...new Set(problems)].slice(0, 20).join('\n'));

// cut into clips at each new set-up (a shot() call, the lab opening or closing, an insert); a set-up under half a second
// joins the one before it
const key = r => `${r.shot}|${r.lab}|${r.ins}`, segs = [];
for (const r of log) { const s = segs[segs.length - 1]; if (s && s.key === key(r)) s.n++; else segs.push({ key: key(r), a: r.f, n: 1, lab: r.lab, ins: r.ins }); }
for (let i = segs.length - 1; i > 0; i--) if (segs[i].n < FPS / 2) { segs[i - 1].n += segs[i].n; segs.splice(i, 1); }
const tc = fr => { const s = Math.floor(fr / FPS); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}:${String(fr % FPS).padStart(2, '0')}`; };
const rows = [];
segs.forEach((s, i) => {
  const name = `PMSETU_LOG_${String(i + 1).padStart(2, '0')}${s.lab ? '_lab' : ''}.mov`;
  // ProRes 422 (10-bit 4:2:2). Tagged BT.709 so no app converts it on import: the log curve is applied by the
  // colourist's viewing LUT (grade/luts), as with any camera log footage
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-start_number', String(s.a), '-i', path.join(FR, '%06d.png'), '-frames:v', String(s.n),
    '-c:v', 'prores_ks', '-profile:v', '2', '-pix_fmt', 'yuv422p10le', '-vendor', 'apl0', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-timecode', tc(s.a), path.join(OUT, name)]);
  const sub = log.slice(s.a - log[0].f, s.a - log[0].f + s.n).map(r => r.sub).find(Boolean) || '';
  rows.push(`| ${name} | ${tc(s.a)} | ${(s.n / FPS).toFixed(1)} s | ${s.lab ? 'ITI lab' : s.ins ? 'insert' : 'village'} | ${sub.replace(/\|/g, '/')} |`);
  console.log('wrote', name, (s.n / FPS).toFixed(1) + ' s');
});
fs.writeFileSync(path.join(OUT, 'SHOTS.md'), `# PM-SETU log footage: shot list\n\nARRI LogC3 (EI 800) · Alexa Wide Gamut 3 · 1920×804 (2.39:1) · ${FPS} fps · ProRes 422\nRecorded ${new Date().toISOString().slice(0, 10)}, ${(f / FPS).toFixed(1)} s in all. Timecodes are the clip's place in the film.\n\n| Clip | Film TC | Length | Where | Line spoken over it |\n|---|---|---|---|---|\n${rows.join('\n')}\n`);
if (!KEEP) fs.rmSync(FR, { recursive: true, force: true });
console.log('done:', OUT);

// 2D plates for the film: photographic shots of Ravi and close-ups that a real-time model can't carry (his face in a
// mirror, a reflection in the river, a stamped admission photo, a spinning chuck), drawn on one canvas above the 3D view
// and below the letterbox. Only Ravi appears, and his face only inside something (a mirror, water, glass, a photo).
// Everything moves the way a camera on a slider would see it: a slow push or drift, never limbs. Lettering is drawn here,
// so no generated text appears. Images: assets/story/plates/*.webp (generated for this project, see CREDITS.txt).
import { createDepth } from './platedepth.js';
const DEV = "'Noto Sans Devanagari','Kohinoor Devanagari','Mukta',system-ui,sans-serif";
const ease = t => t * t * (3 - 2 * t), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;

export function createPlates(st, base) {
  const dir = base + 'plates/';
  const css = document.createElement('style');
  css.textContent = `
    .st-pl{position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none}
    .st-veil{position:absolute;inset:0;opacity:0;pointer-events:none;background:radial-gradient(ellipse at 50% 40%,#2a3a5c 0%,#0b1020 85%)}
    .st-page{position:absolute;inset:0;perspective:1800px;pointer-events:none;display:none}
    .st-page i{position:absolute;inset:0;transform-origin:0 50%;background:#efe3c4 center/cover no-repeat;box-shadow:0 0 60px rgba(0,0,0,.55);
      display:grid;place-content:center;text-align:center;color:#2a2116;font:600 clamp(34px,5vw,72px)/1.2 'Kalam',${DEV};backface-visibility:hidden}
    .st-page i small{display:block;margin-top:.3em;font:500 clamp(12px,1.2vw,15px)/1.4 Inter,system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase;opacity:.7}`;
  document.head.appendChild(css);
  const cv = document.createElement('canvas'); cv.className = 'st-pl';
  const veil = document.createElement('div'); veil.className = 'st-veil';
  const page = document.createElement('div'); page.className = 'st-page'; page.innerHTML = '<i></i>';
  const fadeEl = st.querySelector('.st-fade'); st.insertBefore(cv, fadeEl); st.insertBefore(veil, fadeEl); st.insertBefore(page, fadeEl);
  const g = cv.getContext('2d');
  const D = createDepth();   // 2.5D: a still with its depth map (<name>_depth.webp) slides like a camera on a slider
  const port = (W, H) => W < H;   // the 9:16 social cut

  // ---------------------------------------------------------------- images
  const cache = {};
  const load = n => cache[n] ||= new Promise(r => { const i = new Image(); i.decoding = 'async'; i.onload = () => i.decode().then(() => r(i), () => r(i)); i.onerror = () => r(null); i.src = dir + n + '.webp'; });
  // draw an image to cover the frame, scaled by s about its focus point (fx, fy in the image) plus a pan (ox, oy: fractions of the frame)
  function cover(img, W, H, o = {}) {
    const s = o.s || 1, k = Math.max(W / img.width, H / img.height) * s, w = img.width * k, h = img.height * k;
    const fx = o.fx ?? .5, fy = o.fy ?? .5, x = W / 2 - fx * w + (o.ox || 0) * W, y = H / 2 - fy * h + (o.oy || 0) * H;
    return { x: Math.min(0, Math.max(W - w, x)), y: Math.min(0, Math.max(H - h, y)), w, h, k };
  }
  const draw = (img, r) => g.drawImage(img, r.x, r.y, r.w, r.h);
  // a still drawn with its depth when there is one: cam = { x, y, focus } (see platedepth.js)
  const dd = (I, n, r, cam) => { const d = I[n + '_depth']; if (d && D.ok) D.draw(g, I[n], d, r, cam, cv.width, cv.height); else draw(I[n], r); };

  // grain and vignette, so the plates sit with the graded film around them
  const grain = document.createElement('canvas'); grain.width = grain.height = 256;
  { const c = grain.getContext('2d'), d = c.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() - .5) * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); }
  let vig = null;
  function finish(W, H, warm = 1) {
    if (!vig || vig.width !== W || vig.height !== H) {
      vig = document.createElement('canvas'); vig.width = W; vig.height = H; const c = vig.getContext('2d');
      const r = c.createRadialGradient(W / 2, H * .48, Math.min(W, H) * .35, W / 2, H / 2, Math.hypot(W, H) * .62);
      r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(10,6,2,.55)'); c.fillStyle = r; c.fillRect(0, 0, W, H);
    }
    g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = .18 * warm; g.fillStyle = '#ffb46a'; g.fillRect(0, 0, W, H);   // the dawn warmth of the graded film
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(vig, 0, 0);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = .07; const p = g.createPattern(grain, 'repeat'); g.translate(Math.random() * 256, Math.random() * 256); g.fillStyle = p; g.fillRect(-256, -256, W + 512, H + 512);
    g.restore();
  }

  // a soft puff for smoke and steam
  const puff = document.createElement('canvas'); puff.width = puff.height = 128;
  { const c = puff.getContext('2d'), r = c.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(225,220,212,.55)'); r.addColorStop(.5, 'rgba(210,204,196,.25)'); r.addColorStop(1, 'rgba(200,196,190,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }

  // ---------------------------------------------------------------- text helpers (Devanagari drawn in code)
  function text(s, x, y, px, col, o = {}) { g.save(); g.font = `${o.w || 600} ${px}px ${o.f || DEV}`; g.fillStyle = col; g.textAlign = o.a || 'left'; g.textBaseline = o.b || 'alphabetic'; if (o.rot) { g.translate(x, y); g.rotate(o.rot); x = y = 0; } g.globalAlpha = o.alpha ?? 1; g.fillText(s, x, y); g.restore(); }

  // ---------------------------------------------------------------- the plates
  // each: imgs (names in assets/story/plates), draw(t, W, H, I, S) with t in seconds since it was shown, I the images, S its state
  const PLATES = {
    // the hook: his face in the river by the unfinished pier (everyday clothes), a ripple passing through
    hook: { imgs: ['hook_reflection'], draw(t, W, H, I) { ripple(I.hook_reflection, t, W, H); } },
    // after the bridge line: the same river, in the ITI's blue now
    river: { imgs: ['river_reflection'], draw(t, W, H, I) { ripple(I.river_reflection, t, W, H); } },
  };
  function ripple(img, t, W, H) {
    {
      const r = cover(img, W, H, { s: 1.06 + t * .006, fy: .5 });
      const rows = Math.ceil(H / 3), ring = (t * .22) % 1.4;   // a ring that crosses the frame every ~6 s
      for (let i = 0; i < rows; i++) {
        const y = i * 3, v = y / H, d = Math.abs(v - ring), amp = (2.2 + 9 * Math.exp(-d * d * 60)) * (W / 1600);
        const dx = Math.sin(v * 48 + t * 2.1) * amp + Math.sin(v * 13 - t * 1.3) * amp * .6;
        const sy = (y - r.y) / r.k; g.drawImage(img, 0, sy, img.width, 3 / r.k, r.x + dx, y, r.w, 3);
      }
      g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = .08 + .05 * Math.sin(t * .9); g.fillStyle = '#9fc6d8'; g.fillRect(0, 0, W, H); g.restore();
    }
  }
  Object.assign(PLATES, {
    // "I'm Ravi": the chai stall's round shaving mirror on its post, his face in it; the stall's shelf melts into bokeh around it
    mirror: { imgs: ['mirror'], draw(t, W, H, I) {
      const img = I.mirror;
      g.save(); g.filter = 'blur(22px) brightness(.72) saturate(.9)'; draw(img, cover(img, W, H, { s: 2.3, fx: .14, fy: .45, ox: -t * .006 })); g.restore();
      const mh = Math.min(H * .74, W * .9 / .8), mw = mh * .8, cx = W * (.52 - t * .004), cy = H * .5 + Math.sin(t * .9) * H * .003, rot = Math.sin(t * .7) * .012;
      g.save(); g.translate(cx, cy); g.rotate(rot);
      g.strokeStyle = '#3b3f44'; g.lineWidth = H * .006; g.beginPath(); g.moveTo(0, -mh / 2); g.lineTo(0, -mh / 2 - H * .3); g.stroke();   // its wire up to the stall's beam
      g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = H * .04; g.shadowOffsetY = H * .012;
      g.fillStyle = '#8d9196'; g.beginPath(); g.ellipse(0, 0, mw / 2 + H * .018, mh / 2 + H * .018, 0, 0, Math.PI * 2); g.fill(); g.shadowColor = 'transparent';
      g.fillStyle = '#c9ccd0'; g.beginPath(); g.ellipse(0, 0, mw / 2 + H * .008, mh / 2 + H * .008, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(0, 0, mw / 2, mh / 2, 0, 0, Math.PI * 2); g.clip();
      g.scale(-1, 1);   // a mirror shows him the other way round
      const k = (mh * 1.75) / img.height * (1 + t * .01), w = img.width * k, h = img.height * k;
      g.drawImage(img, -(.475 * w), -(.33 * h), w, h);
      const gr = g.createLinearGradient(-mw / 2, -mh / 2, mw / 2, mh / 2); gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(.45, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.06)');
      g.fillStyle = gr; g.fillRect(-mw, -mh, mw * 2, mh * 2);
      g.restore();
    } },
    // after the factory line: his phone's screen, close: a job post; it times out and the dark glass shows his face
    phone: { imgs: ['phone_reflection'], depth: ['phone_reflection'], draw(t, W, H, I) {
      const on = 1 - ease(clamp((t - 3.0) / 1.0));
      if (on < 1) { g.save(); g.filter = `brightness(${lerp(.62, .5, clamp((t - 3) / 3))})`; dd(I, 'phone_reflection', cover(I.phone_reflection, W, H, { s: 1.05 + t * .008, fy: .42 }), { x: .005 * Math.sin(t * .7), y: 0, focus: .5 }); g.restore(); }
      if (on <= 0) return;
      g.save(); g.globalAlpha = on; g.translate(W / 2, H / 2); g.rotate(-.05); g.scale(1 + t * .015, 1 + t * .015);
      const X = Math.min(W * (port(W, H) ? 1.35 : 1), H * 1.78), Y = Math.min(H, X / 1.78) , sw = W * 1.15, sh = H * 1.25, u = Y / 40; g.fillStyle = '#f4f1ea'; g.fillRect(-sw / 2, -sh / 2, sw, sh);
      g.fillStyle = '#1f5a3a'; g.fillRect(-sw / 2, -sh / 2, sw, sh / 2 - Y * .265); text('रोज़गार सूचना', -X * .3, -Y * .32, u * 2.2, '#fff');
      text('आवेदन की आख़िरी तारीख़: 30 तारीख़', -X * .3, -Y * .2, u * 1.75, '#b3241b', { w: 600 });   // the clock he's up against
      text('भर्ती चालू', -X * .3, -Y * .1, u * 3.6, '#b4430f');
      text('सीएनसी ऑपरेटर  ·  रोबोट टेक्नीशियन', -X * .3, Y * .04, u * 2.3, '#222');
      text('आईटीआई प्रमाण पत्र ज़रूरी', -X * .3, Y * .15, u * 1.8, '#555', { w: 500 });
      g.fillStyle = '#ff7a1a'; g.fillRect(-X * .3, Y * .22, X * .3, Y * .1); text('आवेदन करें', -X * .15, Y * .29, u * 2, '#140c04', { a: 'center' });
      g.globalAlpha = on * .12; for (let x = -sw / 2; x < sw / 2; x += 3) { g.fillStyle = x % 9 < 3 ? '#f00' : x % 9 < 6 ? '#0f0' : '#00f'; g.fillRect(x, -sh / 2, 1, sh); }   // the screen's sub-pixels, this close
      g.restore();
    } },
    // the admission form: his passport photo lands in its box, then the stamp
    form: { imgs: ['desk', 'passport'], draw(t, W, H, I, S) {
      draw(I.desk, cover(I.desk, W, H, { s: 1.05 + t * .012 }));
      const fw = Math.min(W * (port(W, H) ? .86 : .42), H * .68 * .72), fh = fw / .72, fx = W / 2 - fw / 2 + W * .02, fy = H / 2 - fh * .5, u = fw / 100;   // sized to sit inside the letterbox
      g.save(); g.translate(W / 2, H / 2); g.rotate(-.035); g.translate(-W / 2, -H / 2);
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = u * 4; g.shadowOffsetY = u * 1.2; g.fillStyle = '#f3ecdc'; g.fillRect(fx, fy, fw, fh); g.shadowColor = 'transparent';
      text('औद्योगिक प्रशिक्षण संस्थान', fx + fw / 2, fy + u * 9, u * 5.4, '#24315e', { a: 'center' });
      text('प्रवेश पत्र · सत्र 2026–28', fx + fw / 2, fy + u * 15.5, u * 3.6, '#24315e', { a: 'center', w: 500 });
      g.strokeStyle = '#8a8f9e'; g.lineWidth = u * .25;
      const rows = [['नाम', 'रवि'], ['ट्रेड', 'सीएनसी मशीनिस्ट'], ['अवधि', 'दो वर्ष'], ['पता', 'गाँव, ज़िला']];
      rows.forEach(([k, val], i) => { const y = fy + u * (32 + i * 11); text(k, fx + u * 7, y, u * 3.4, '#444', { w: 500 }); g.beginPath(); g.moveTo(fx + u * 22, y + u); g.lineTo(fx + u * 64, y + u); g.stroke();
        text(val, fx + u * 24, y - u * .3, u * 4.2, '#1d2a6b', { f: "'Kalam'," + DEV, w: 400 }); });
      const pw = u * 24, ph = pw * 1.28, px = fx + fw - u * 7 - pw, py = fy + u * 24;
      g.setLineDash([u, u]); g.strokeRect(px, py, pw, ph); g.setLineDash([]);
      const k = ease(clamp((t - .5) / .55)), drop = 1 + (1 - k) * .22;   // the photo drops into its box
      if (t > .5) { g.save(); g.globalAlpha = k; g.translate(px + pw / 2, py + ph / 2 - (1 - k) * u * 6); g.scale(drop, drop); g.rotate((1 - k) * .06);
        g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = u * (1 + (1 - k) * 4); g.drawImage(I.passport, -pw / 2, -ph / 2, pw, ph); g.restore(); }
      if (t > 1.9) {   // the stamp, with a little ink spread on impact
        const s = ease(clamp((t - 1.9) / .12)), sc = lerp(1.5, 1, s); g.save(); g.translate(fx + fw * .36, fy + fh * .8); g.rotate(-.18); g.scale(sc, sc); g.globalAlpha = .82 * s;
        g.strokeStyle = '#b3241b'; g.lineWidth = u * .9; g.beginPath(); g.ellipse(0, 0, u * 21, u * 9, 0, 0, Math.PI * 2); g.stroke();
        g.lineWidth = u * .35; g.beginPath(); g.ellipse(0, 0, u * 18.5, u * 6.8, 0, 0, Math.PI * 2); g.stroke();
        text('प्रवेश स्वीकृत', 0, u * 2.3, u * 6.4, '#b3241b', { a: 'center' }); g.restore();
        if (!S.thud) { S.thud = true; S.onStamp?.(); }
      }
      g.restore();
    } },
    // into the photo: a framed photograph of the old workshop on the corridor wall; the camera pushes into it, then the lab
    archive: { imgs: ['archive'], depth: ['archive'], draw(t, W, H, I) {
      const A = PLATES.archive.photo, k = ease(clamp(t / 2.8));
      g.save(); g.filter = `sepia(${lerp(.15, .65, k)})`;
      dd(I, 'archive', cover(I.archive, W, H, { s: lerp(1.02, A.fill, k), fx: A.cx, fy: A.cy }), { x: lerp(.006, -.004, k), y: 0, focus: .6 }); g.restore();
    } },
    // the match cut: the old lathe's chuck turning, then the CNC's at the same size, place and speed
    chuck_old: { imgs: ['chuck_old'], draw(t, W, H, I, S) { chuck(I.chuck_old, PLATES.chuck_old.c, t, W, H, S, 5.2); } },
    chuck_cnc: { imgs: ['chuck_cnc'], draw(t, W, H, I, S) { chuck(I.chuck_cnc, PLATES.chuck_cnc.c, t, W, H, S, 5.2); } },
    // the new lab: his face on the CNC's glass door, the spindle running behind it, the light sliding across the glass
    cnc: { imgs: ['cnc_reflection'], draw(t, W, H, I) {
      draw(I.cnc_reflection, cover(I.cnc_reflection, W, H, { s: 1.04 + t * .01, fx: .45, ox: .01 - t * .004 }));
      const sx = ((t * .2) % 1.7 - .35) * W, gr = g.createLinearGradient(sx - W * .14, 0, sx + W * .14, H * .35);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(235,245,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.save(); g.globalCompositeOperation = 'screen'; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
    } },
    // smoke to flame: Ma's chulha smokes until the frame is grey, and it clears on the new gas stove
    hearth: { imgs: ['chulha', 'gas'], depth: ['chulha', 'gas'], draw(t, W, H, I, S) {
      const swap = S.swap ?? 2.6, k = ease(clamp((t - swap) / 1.2));
      if (k < 1) { g.save(); g.globalAlpha = 1; g.filter = `brightness(${1 + .06 * Math.sin(t * 9) + .04 * Math.sin(t * 23)})`; dd(I, 'chulha', cover(I.chulha, W, H, { s: 1.05 + t * .01 }), { x: .014 * Math.sin(t * .55), y: .003 * Math.sin(t * .4), focus: .45 }); g.restore(); }
      if (k > 0) { g.save(); g.globalAlpha = k; g.filter = `brightness(${1 + .03 * Math.sin(t * 17)})`; dd(I, 'gas', cover(I.gas, W, H, { s: 1.08 - (t - swap) * .006 }), { x: -.012 + .006 * (t - swap), y: 0, focus: .45 }); g.restore(); }
      // the smoke: out of the chulha's mouth and up round the pot, thickening towards the swap and thinning after it
      const dens = tt => tt < swap ? .3 + .7 * ease(clamp((tt - .6) / (swap - .6))) : Math.max(0, 1 - (tt - swap) / 1.6);
      const step = (tt, dt) => {
        S.acc = (S.acc || 0) + dens(tt) * 26 * dt;
        for (; S.acc >= 1; S.acc--) S.p.push({ x: W * (.45 + Math.random() * .12), y: H * (.74 + Math.random() * .06), r: H * (.035 + Math.random() * .03), vx: (Math.random() - .45) * W * .035, vy: -H * (.1 + Math.random() * .09), a: .9 + Math.random() * .1 });
        S.p = S.p.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx += W * .006 * dt; p.r += H * .11 * dt; p.a -= .3 * dt; return p.a > 0 && p.y + p.r > 0; });
      };
      if (!S.p) { S.p = []; for (let tt = Math.max(0, t - 3); tt < t; tt += 1 / 30) step(tt, 1 / 30); }   // shown part-way in: the smoke is already up
      const dt = Math.min(.05, t - (S.last ?? t)); S.last = t; step(t, dt);
      g.save(); for (const p of S.p) { g.globalAlpha = p.a * (.16 + .2 * dens(t)); g.drawImage(puff, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); } g.restore();
      if (t < swap + 1.2) { g.save(); g.globalAlpha = .75 * Math.exp(-Math.pow((t - swap) / .55, 2)); g.fillStyle = '#d9d4cc'; g.fillRect(0, 0, W, H); g.restore(); }
    } },
    // year 1: the apprenticeship card on its lanyard, hanging from a nail at home
    idcard: { imgs: ['idcard_wall', 'apprentice'], depth: ['idcard_wall'], draw(t, W, H, I) {
      const C = PLATES.idcard.card, r = cover(I.idcard_wall, W, H, { s: 1.04 + t * .01, fx: C.nx, fy: C.ny + .2 }), cx = .006 - t * .0025;
      dd(I, 'idcard_wall', r, { x: cx, y: 0, focus: .4 });
      const nx = r.x + C.nx * r.w + cx * W * (.9 - .4), ny = r.y + C.ny * r.h, ch = C.h * r.h, cw = ch * C.aspect, drop = C.drop * r.h, u = cw / 100;
      const sw = Math.sin(t * 1.3) * .012 * Math.exp(-t * .25) + .004;   // still settling from being hung up
      g.save(); g.translate(nx, ny); g.rotate(sw);
      g.shadowColor = 'rgba(40,25,10,.45)'; g.shadowBlur = u * 6; g.shadowOffsetX = u * 5; g.shadowOffsetY = u * 4;   // the window is to the left
      g.strokeStyle = '#2c4aa0'; g.lineWidth = u * 4.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-cw * .22, drop); g.lineTo(0, 0); g.lineTo(cw * .22, drop); g.stroke();
      g.fillStyle = '#fbfaf6'; g.fillRect(-cw / 2, drop, cw, ch); g.shadowColor = 'transparent';
      g.fillStyle = '#9aa3ad'; g.fillRect(-u * 7, drop - u * 2, u * 14, u * 6);   // the clip
      g.fillStyle = '#24315e'; g.fillRect(-cw / 2, drop, cw, ch * .19);
      text('अप्रेंटिस', 0, drop + ch * .13, u * 11, '#fff', { a: 'center' });
      const pw = cw * .5, ph = pw * 1.25, py = drop + ch * .25, im = I.apprentice, sh = im.width * 1.25;   // crop the portrait to the photo's shape
      g.drawImage(im, 0, (im.height - sh) * .2, im.width, sh, -pw / 2, py, pw, ph);
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = u * .6; g.strokeRect(-pw / 2, py, pw, ph);
      text('रवि', 0, py + ph + u * 15, u * 13, '#1b1b1b', { a: 'center' });
      text('सीएनसी मशीनिस्ट', 0, py + ph + u * 27, u * 8.5, '#444', { a: 'center', w: 500 });
      const gl = g.createLinearGradient(-cw / 2, drop, cw / 2, drop + ch); gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(.5, 'rgba(255,255,255,.18)'); gl.addColorStop(.62, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fillRect(-cw / 2, drop, cw, ch);   // the plastic sleeve
      g.restore();
    } },
    // year 3: the photo with the new motorbike, garlanded, framed on the wall; the light moves across its glass
    bikephoto: { imgs: ['photowall', 'ravi_bike'], draw(t, W, H, I) {
      g.save(); g.filter = 'blur(16px) brightness(.8)'; draw(I.photowall, cover(I.photowall, W, H, port(W, H) ? { s: 2.8, fx: .55, fy: .05 } : { s: 1.6, fy: .2 })); g.restore();   // the bare wall above the prints
      frame(I.ravi_bike, W / 2, H * .5, Math.min(W * (port(W, H) ? .86 : .4), H * .72 * 1.5), 1.5, t, .01, H);
    } },
    // the ending: his photos on the ledge at home, the camera tracking along them; morning light through the window bars
    photowall: { imgs: ['photowall'], depth: ['photowall'], draw(t, W, H, I, S) {
      const k = ease(clamp(t / 10)), r = S.r = cover(I.photowall, W, H, port(W, H) ? { s: lerp(1.3, 1.05, k), fx: lerp(.3, .75, k), fy: .55 } : { s: lerp(1.42, 1.12, k), fx: lerp(.32, .62, k), fy: .52 });
      dd(I, 'photowall', r, { x: lerp(.011, -.009, k) + .002 * Math.sin(t * .5), y: 0, focus: .3 });
      g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = .1 + .04 * Math.sin(t * .6); g.fillStyle = '#ffd9a0'; g.fillRect(0, 0, W, H); g.restore();
    } },
  });
  Object.assign(PLATES, {
    // then and now, side by side: the old workshop's print on the left, his face on the CNC's glass on the right; the line
    // between them sweeps in from the right and settles in the middle
    thennow: { imgs: ['archive', 'cnc_reflection'], draw(t, W, H, I) {
      const k = clamp(t / 1.1), e = 1 - Math.pow(1 - k, 3) * Math.cos(k * 4.2) , x = W * lerp(1, .5, e), A = PLATES.archive.photo, u = Math.min(W, H * 1.78) / 100;
      g.save(); g.beginPath(); g.rect(0, 0, x, H); g.clip(); g.filter = 'sepia(.7) brightness(.95)'; draw(I.archive, cover(I.archive, W, H, { s: A.fill * (1 + t * .01), fx: A.cx, fy: A.cy, ox: -.08 })); g.restore();
      g.save(); g.beginPath(); g.rect(x, 0, W - x, H); g.clip(); draw(I.cnc_reflection, cover(I.cnc_reflection, W, H, { s: 1.1 + t * .01, fx: .45, ox: .12 })); g.restore();
      g.save(); g.shadowColor = 'rgba(255,214,160,.9)'; g.shadowBlur = u * 2.4; g.fillStyle = '#ffe2b0'; g.fillRect(x - u * .18, 0, u * .36, H); g.restore();
      const a = clamp((t - .7) / .5);
      text('तब', x - u * 3, H * .78, u * 4.2, '#f5f0e6', { a: 'right', alpha: a }); text('THEN', x - u * 3, H * .78 + u * 3.2, u * 1.3, '#f5f0e6', { a: 'right', alpha: a * .8, f: 'Inter,system-ui,sans-serif' });
      text('अब', x + u * 3, H * .78, u * 4.2, '#f5f0e6', { alpha: a }); text('NOW', x + u * 3, H * .78 + u * 3.2, u * 1.3, '#f5f0e6', { alpha: a * .8, f: 'Inter,system-ui,sans-serif' });
    } },
    // "learn to run a robot": his eyes behind clear safety goggles, the robot arm working out of focus behind him
    goggles: { imgs: ['goggles'], depth: ['goggles'], draw(t, W, H, I) {
      const r = cover(I.goggles, W, H, { s: 1.07 + t * .012, fx: .6, fy: .42 }); dd(I, 'goggles', r, { x: .009 - t * .003, y: 0, focus: .8 });
      const L = PLATES.goggles.lens, lx = r.x + L.x0 * r.w, ly = r.y + L.y0 * r.h, lw = (L.x1 - L.x0) * r.w, lh = (L.y1 - L.y0) * r.h, sx = lx + ((t * .35) % 1.6 - .3) * lw;
      g.save(); g.beginPath(); g.ellipse(lx + lw / 2, ly + lh / 2, lw / 2, lh / 2, 0, 0, Math.PI * 2); g.clip();   // a glint crossing the lens
      const gr = g.createLinearGradient(sx - lw * .18, ly, sx + lw * .18, ly + lh); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(240,248,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalCompositeOperation = 'screen'; g.fillStyle = gr; g.fillRect(lx, ly, lw, lh); g.restore();
    } },
    // "electric vehicles, solar": his reflection in a solar panel's glass, the low sun sliding across the cells
    solar: { imgs: ['solar'], depth: ['solar'], draw(t, W, H, I) {
      const r = cover(I.solar, W, H, { s: 1.05 + t * .01, fx: .52, fy: .45 }); dd(I, 'solar', r, { x: -.008 + t * .003, y: 0, focus: .5 });
      const sx = ((t * .16) % 1.5 - .25) * W, gr = g.createLinearGradient(sx - W * .2, H * .45, sx + W * .2, H);
      gr.addColorStop(0, 'rgba(255,230,190,0)'); gr.addColorStop(.5, 'rgba(255,226,180,.16)'); gr.addColorStop(1, 'rgba(255,230,190,0)');
      g.save(); g.globalCompositeOperation = 'screen'; g.fillStyle = gr; g.fillRect(0, r.y + r.h * .42, W, H); g.restore();
    } },
  });
  // where things are in each image (fractions of the image), set after looking at the generated art
  PLATES.phone.screen = { cx: .5, cy: .5, w: .24, h: .5, rot: 0 };
  PLATES.archive.photo = { cx: .5, cy: .468, fill: 1.86 };          // the print inside the frame: 58% of the width
  PLATES.chuck_old.c = { cx: .5, cy: .456, r: .382, s: 1 };         // its face, rim to rim
  PLATES.chuck_cnc.c = { cx: .5, cy: .473, r: .356, s: .382 / .356 };   // scaled so it lands the same size as the old one
  PLATES.idcard.card = { nx: .5, ny: .216, drop: .1, h: .4, aspect: .63 };   // the nail, and the card below it
  PLATES.goggles.lens = { x0: .42, y0: .3, x1: .87, y1: .57 };       // the goggles' lens
  PLATES.photowall.photos = [[.197, .382, .397, .74], [.406, .382, .6, .74], [.612, .378, .884, .74]];   // the three prints on the ledge

  // a chuck turning about its own centre (the part of the image inside its rim), with a little rotary blur
  function chuck(img, c, t, W, H, S, rps) {
    const r = S.r = cover(img, W, H, { s: (c.s || 1) * (1.04 + t * .012), fx: c.cx, fy: c.cy }); draw(img, r);
    const cx = r.x + c.cx * r.w, cy = r.y + c.cy * r.h, rad = c.r * r.h, a = t * rps * Math.PI * 2 * .25;
    g.save(); g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    for (let i = 0; i < 4; i++) { g.save(); g.globalAlpha = i ? .3 : 1; g.translate(cx, cy); g.rotate(a - i * .045); g.translate(-cx, -cy); draw(img, r); g.restore(); }
    g.restore();
  }
  // a framed photo (or the ID card, or the certificate, drawn here) on the wall: wooden frame, mount, glass glare
  function frame(img, x, y, w, aspect, t, rot, H, kind) {
    const h = w / aspect, b = w * .055, m = w * .045;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = w * .05; g.shadowOffsetY = w * .02;
    g.fillStyle = kind === 'id' ? 'rgba(0,0,0,0)' : '#5a3a22'; if (kind !== 'id') g.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b); g.shadowColor = 'transparent';
    if (kind === 'id') {   // the ID card, pinned up on its lanyard
      g.strokeStyle = '#2c4aa0'; g.lineWidth = w * .05; g.beginPath(); g.moveTo(-w * .25, -h / 2); g.lineTo(0, -h / 2 - h * .45); g.lineTo(w * .25, -h / 2); g.stroke();
      g.fillStyle = '#fbfaf6'; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = '#24315e'; g.fillRect(-w / 2, -h / 2, w, h * .18);
      text('अप्रेंटिस', 0, -h / 2 + h * .12, w * .11, '#fff', { a: 'center' });
      if (img) g.drawImage(img, -w * .25, -h / 2 + h * .25, w * .5, w * .62);
      text('रवि', 0, h * .38, w * .13, '#1b1b1b', { a: 'center' });
    } else {
      g.fillStyle = '#efe8da'; g.fillRect(-w / 2, -h / 2, w, h);
      if (kind === 'cert') {
        g.strokeStyle = '#a07a2c'; g.lineWidth = w * .008; g.strokeRect(-w / 2 + m, -h / 2 + m, w - 2 * m, h - 2 * m);
        text('प्रशिक्षण प्रमाण पत्र', 0, -h * .2, w * .075, '#5a3a12', { a: 'center' });
        text('रवि', 0, h * .02, w * .085, '#1d2a6b', { a: 'center', f: "'Kalam'," + DEV, w: 400 });
        text('सीएनसी मशीनिस्ट · दो वर्षीय पाठ्यक्रम', 0, h * .15, w * .042, '#444', { a: 'center', w: 500 });
        g.fillStyle = '#b3241b'; g.beginPath(); g.arc(w * .3, h * .28, w * .05, 0, Math.PI * 2); g.fill();
      } else if (img) { const iw = w - 2 * m, ih = h - 2 * m, k = Math.max(iw / img.width, ih / img.height); g.save(); g.beginPath(); g.rect(-iw / 2, -ih / 2, iw, ih); g.clip(); g.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k); g.restore(); }
      const gx = ((t * .18) % 2 - .5) * w, gr = g.createLinearGradient(gx - w * .3, -h / 2, gx + w * .3, h / 2);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,250,240,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h);
    }
    g.restore();
  }

  // ---------------------------------------------------------------- show / hide
  let cur = null, raf = 0;
  function size() { const d = Math.min(1.5, devicePixelRatio || 1), W = Math.round(innerWidth * d), H = Math.round(innerHeight * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } return [W, H]; }
  function loop(now) {
    raf = 0; if (!cur) return;
    cur.t += Math.min(.05, Math.max(0, (now - cur.last) / 1000)); cur.last = now;   // a stalled frame holds the motion instead of jumping it
    const [W, H] = size(), t = cur.t;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    try { cur.P.draw(t, W, H, cur.I, cur.S); } catch (e) { console.warn('plate', e); }
    finish(W, H, cur.P.warm ?? 1);
    raf = requestAnimationFrame(loop);
  }
  // show a plate (resolves once its images are in; false when any is missing, so the caller keeps its live shot)
  async function show(name, o = {}) {
    const P = PLATES[name]; if (!P) return false;
    const [imgs, deps] = await Promise.all([Promise.all(P.imgs.map(load)), Promise.all((P.depth || []).map(n => load(n + '_depth')))]); if (imgs.some(i => !i)) return false;
    const I = {}; P.imgs.forEach((n, i) => { I[n] = imgs[i]; }); (P.depth || []).forEach((n, i) => { I[n + '_depth'] = deps[i]; });   // a missing depth map: drawn flat
    cur = { P, I, S: { ...(o.state || {}) }, t: o.at || 0, last: performance.now(), name };
    cv.style.transition = `opacity ${o.fade ?? 0}ms ease`; cv.style.opacity = 1;
    if (!raf) raf = requestAnimationFrame(loop);
    return true;
  }
  function hide(ms = 0) {
    const me = cur; cv.style.transition = `opacity ${ms}ms ease`; cv.style.opacity = 0;
    setTimeout(() => { if (cur === me) cur = null; }, ms + 50);
  }
  const preload = names => names.forEach(n => { (PLATES[n]?.imgs || []).forEach(load); (PLATES[n]?.depth || []).forEach(d => load(d + '_depth')); });
  // where a point of the current plate's image is on screen, in CSS px (the ending's clickable prints); null if not showing
  function chuckOnScreen(name) { const c = PLATES[name]?.c, p = c && onScreen(name, c.cx, c.cy); if (!p) return null; const r = cur.S.r; return [p[0], p[1], c.r * r.h * innerWidth / cv.width]; }
  function onScreen(name, fx, fy) { if (!cur || cur.name !== name || !cur.S.r) return null; const r = cur.S.r, k = innerWidth / cv.width; return [(r.x + fx * r.w) * k, (r.y + fy * r.h) * k]; }
  const has = async name => { const P = PLATES[name]; return !!P && (await Promise.all(P.imgs.map(load))).every(Boolean); };

  // a ledger page that falls onto the frame with the year written on it, and turns away to show the next year
  async function pageTurn(label, sub, onCovered, hold = 650) {
    const el = page.firstElementChild; el.style.backgroundImage = `url(${base}../life/tex/ledger_page.webp)`;
    el.innerHTML = `${label}<small>${sub}</small>`; page.style.display = 'block';
    const anim = (from, to, ms, easing) => el.animate([{ transform: `rotateY(${from}deg)` }, { transform: `rotateY(${to}deg)` }], { duration: ms, easing, fill: 'forwards' }).finished;
    await anim(-95, 0, 420, 'cubic-bezier(.2,.7,.3,1)');
    await onCovered?.(); await new Promise(r => setTimeout(r, hold));
    await anim(0, -178, 820, 'cubic-bezier(.55,0,.35,1)');
    page.style.display = 'none';
  }
  // the night that passes between days in the time-lapse (0 day, 1 deep dusk)
  const setVeil = k => { veil.style.opacity = k; };
  function clear() { cur = null; cv.style.transition = 'none'; cv.style.opacity = 0; page.style.display = 'none'; page.firstElementChild.getAnimations().forEach(a => a.cancel()); veil.style.opacity = 0; }
  return { show, hide, preload, has, pageTurn, setVeil, clear, onScreen, chuckOnScreen, get current() { return cur?.name || null; }, PLATES };
}

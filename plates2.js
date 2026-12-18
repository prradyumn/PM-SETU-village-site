// PM-SETU · V2 story plates: photographic stills over the 3D view, the same grammar as V1 (plates.js): people appear only
// here, their faces only inside something (a window's glass, a screen) or from behind; everything moves the way a camera on a
// slider would. Lettering is drawn in code. Images: assets/story2/plates/<name>.webp (+ <name>_depth.webp for the 2.5D
// move). Until an image exists its plate shows a labelled placeholder card describing the shot, so the cut can be timed
// and reviewed before any image is generated. The brief for each image is in assets/story2/PLATES.md.
import { createDepth } from './platedepth.js';
import { drawDashboard } from './dashboard.js';
const DEV = "'Noto Sans Devanagari','Kohinoor Devanagari','Mukta',system-ui,sans-serif", LAT = 'Inter,system-ui,sans-serif';
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function createPlates2(st, base, have = () => true) {   // have(name): is the image in assets/story2/story2.json (no requests for ones not made yet)
  const dir = base + 'plates/';
  const cv = document.createElement('canvas'); cv.className = 'st-pl st-pl2'; st.insertBefore(cv, st.querySelector('.st-fade'));
  const g = cv.getContext('2d'), D = createDepth();
  const cache = {};
  const load = n => cache[n] ||= !have(n) ? Promise.resolve(null) : new Promise(r => { const i = new Image(); i.decoding = 'async'; i.onload = () => i.decode().then(() => r(i), () => r(i)); i.onerror = () => r(null); i.src = dir + n + '.webp'; });
  function cover(img, W, H, o = {}) {
    const iw = img?.width || 1600, ih = img?.height || 900, s = o.s || 1, k = Math.max(W / iw, H / ih) * s, w = iw * k, h = ih * k;
    const fx = o.fx ?? .5, fy = o.fy ?? .5, x = W / 2 - fx * w + (o.ox || 0) * W, y = H / 2 - fy * h + (o.oy || 0) * H;
    return { x: Math.min(0, Math.max(W - w, x)), y: Math.min(0, Math.max(H - h, y)), w, h, k };
  }
  // an image with its depth when there is one, or the placeholder card for it
  function pic(I, n, W, H, o = {}, cam) {
    const img = I[n], r = cover(img, W, H, o);
    if (!img) { card(n, W, H, r); return r; }
    const d = I[n + '_depth']; if (d && D.ok && cam) D.draw(g, img, d, r, cam, cv.width, cv.height); else g.drawImage(img, r.x, r.y, r.w, r.h);
    return r;
  }
  function text(s, x, y, px, col, o = {}) { g.save(); g.font = `${o.w || 600} ${px}px ${o.f || DEV}`; g.fillStyle = col; g.textAlign = o.a || 'left'; g.textBaseline = o.b || 'alphabetic'; g.globalAlpha = o.alpha ?? 1; g.fillText(s, x, y); g.restore(); }
  function wrap(s, x, y, maxW, px, col, f = LAT) { g.save(); g.font = `500 ${px}px ${f}`; g.fillStyle = col; g.textAlign = 'center'; let line = '', yy = y;   // centred on x
    for (const w of s.split(' ')) { const tl = line ? line + ' ' + w : w; if (g.measureText(tl).width > maxW && line) { g.fillText(line, x, yy); line = w; yy += px * 1.35; } else line = tl; }
    if (line) g.fillText(line, x, yy); g.restore(); }
  // the placeholder: a dark card naming the shot and what the final photograph shows
  function card(n, W, H, r) {
    const P = PLATES[cur?.name] || {}, brief = P.brief?.[n] || P.brief?.[0] || '', u = Math.min(W, H) / 100;
    g.save(); g.beginPath(); g.rect(r ? Math.max(0, r.x) : 0, r ? Math.max(0, r.y) : 0, r ? Math.min(W, r.w) : W, r ? Math.min(H, r.h) : H); g.clip();
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#2b2a27'); gr.addColorStop(1, '#171614'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,190,120,.35)'; g.lineWidth = Math.max(1, u * .15); g.setLineDash([u * 1.2, u * .8]); g.strokeRect(u * 4, u * 4, W - u * 8, H - u * 8); g.setLineDash([]);
    text('V2 · PLACEHOLDER PLATE', u * 7, u * 10, u * 2, 'rgba(255,190,120,.85)', { f: LAT, w: 700 });
    text(P.title?.[0] || n, W / 2, H * .42, u * 5.2, '#f2eee6', { a: 'center' });
    text(P.title?.[1] || '', W / 2, H * .42 + u * 4.4, u * 2.2, 'rgba(242,238,230,.75)', { a: 'center', f: LAT, w: 500 });
    wrap(brief, W / 2, H * .58, Math.min(W * .72, u * 140), u * 1.9, 'rgba(242,238,230,.72)');
    text(`assets/story2/plates/${n}.webp`, W / 2, H - u * 8, u * 1.6, 'rgba(242,238,230,.45)', { a: 'center', f: 'ui-monospace,Menlo,monospace', w: 500 });
    g.restore();
  }
  // grain, vignette and the morning's warmth, as plates.js does, so the stills sit with the graded film around them
  const grain = document.createElement('canvas'); grain.width = grain.height = 256;
  { const c = grain.getContext('2d'), d = c.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() - .5) * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); }
  function finish(W, H, warm = 1) {
    g.save(); const r = g.createRadialGradient(W / 2, H * .48, Math.min(W, H) * .35, W / 2, H / 2, Math.hypot(W, H) * .62);
    r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(10,6,2,.55)');
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = .18 * warm; g.fillStyle = '#ffb46a'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = r; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = .07; g.fillStyle = g.createPattern(grain, 'repeat'); g.translate(Math.random() * 256, Math.random() * 256); g.fillRect(-256, -256, W + 512, H + 512);
    g.restore();
  }
  // a moving sheen across glass (a window, a screen)
  function sheen(x, y, w, h, t, speed = .14, a = .14) {
    const sx = x + ((t * speed) % 1.6 - .3) * w, gr = g.createLinearGradient(sx - w * .2, y, sx + w * .2, y + h);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(255,248,236,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.globalCompositeOperation = 'screen'; g.fillStyle = gr; g.fillRect(x, y, w, h); g.restore();
  }

  // ---------------------------------------------------------------- the plates
  // imgs: generated images it uses (missing ones draw as placeholder cards); title: [hi, en]; brief: what each image shows
  const PLATES = {
    // before: her face reflected in the window at home, looking out at the empty road and the far-off ITI in the haze
    window_before: { imgs: ['window_before'], depth: ['window_before'], title: ['घर की खिड़की', 'Home window, before'],
      brief: { window_before: 'Pre-dawn blue. A girl of about 17 (Ravi\'s sister) seen as a faint reflection in an old wooden-framed window pane at home; through the glass, the empty village road and fields in mist. Face only inside the glass.' },
      draw(t, W, H, I) { const r = pic(I, 'window_before', W, H, { s: 1.06 + t * .01, fx: .5, fy: .45 }, { x: .008 - t * .003, y: 0, focus: .7 }); if (I.window_before) sheen(0, 0, W, H, t, .08, .08); } },
    // the bus window: her reflection, the fields sliding past behind it
    bus_window: { imgs: ['bus_window'], depth: ['bus_window'], title: ['बस की खिड़की', 'Bus window'],
      brief: { bus_window: 'Morning, inside a village bus. Her face reflected in the side window, school-bag strap on her shoulder; mustard and wheat fields streak past outside, soft motion blur. Other girls blurred in the seats behind.' },
      draw(t, W, H, I) { const r = pic(I, 'bus_window', W, H, { s: 1.05 + t * .008, fx: .52, fy: .46 }, { x: -.01 + t * .004, y: 0, focus: .75 });
        if (I.bus_window) { sheen(0, 0, W, H, t, .5, .1); sheen(0, 0, W, H, t + 1.1, .42, .06); } } },
    // the hub: the instructor on the class camera's monitor, the live class going out
    hub_monitor: { imgs: ['hub_monitor'], depth: ['hub_monitor'], title: ['हब आईटीआई · कैमरे पर कक्षा', 'Hub ITI · the class on camera'],
      brief: { hub_monitor: 'A real ITI classroom-workshop. A field monitor on a tripod camera in the foreground (sharp) shows the instructor explaining a CNC part at a whiteboard; the instructor in the background, out of focus. Plain, practical kit: tripod, webcam-style PTZ camera, lapel mic. No holograms.' },
      draw(t, W, H, I) { pic(I, 'hub_monitor', W, H, { s: 1.04 + t * .012, fx: .45, fy: .5 }, { x: .006 - t * .003, y: 0, focus: .85 });
        const live = (Math.sin(t * 4) > -.2) ? 1 : .3; g.save(); g.globalAlpha = live; g.fillStyle = '#d23a2a'; const u = Math.min(W, H) / 100; g.beginPath(); g.arc(u * 8, u * 9, u * .9, 0, 7); g.fill(); g.restore();
        text('LIVE', Math.min(W, H) / 100 * 10, Math.min(W, H) / 100 * 9.7, Math.min(W, H) / 100 * 1.8, '#f2eee6', { f: LAT, w: 700 }); } },
    // the spoke: the same class on a TV far away; students seen from behind. The TV's screen shows the hub plate, live
    spoke_class: { imgs: ['spoke_class', 'hub_monitor'], depth: ['spoke_class'], title: ['स्पोक आईटीआई · वही कक्षा', 'Spoke ITI · the same class'],
      brief: { spoke_class: 'A smaller, older ITI classroom in another village. Eight to ten trainees seen from behind at their benches, facing a wall-mounted TV (screen area left plain and evenly lit: the live class is put into it in code). Ceiling fan, green chalkboard edge, windows with afternoon light.', hub_monitor: 'See the hub plate.' },
      draw(t, W, H, I, S) {
        const r = pic(I, 'spoke_class', W, H, { s: 1.03 + t * .01, fx: .5, fy: .42 }, { x: -.006 + t * .003, y: 0, focus: .3 });
        // the TV on the wall: the hub's picture in it (placeholder: a plain screen with the hub card)
        const tv = PLATES.spoke_class.tv, x = r.x + tv.x0 * r.w, y = r.y + tv.y0 * r.h, w = (tv.x1 - tv.x0) * r.w, h = (tv.y1 - tv.y0) * r.h;
        if (!I.spoke_class) { g.fillStyle = '#0d0d0d'; g.fillRect(x - w * .03, y - h * .05, w * 1.06, h * 1.1); }
        g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
        if (I.hub_monitor) {   // the hub monitor's own screen (the instructor at the whiteboard), cropped to the TV's shape
          const M = I.hub_monitor, sc = PLATES.hub_monitor.screen, ar = w / h; let sx = sc.x0 * M.width, sy = sc.y0 * M.height, sw = (sc.x1 - sc.x0) * M.width, sh = (sc.y1 - sc.y0) * M.height;
          if (sw / sh < ar) { const nh = sw / ar; sy += (sh - nh) / 2; sh = nh; } else { const nw = sh * ar; sx += (sw - nw) / 2; sw = nw; }
          g.filter = 'saturate(1.08) contrast(1.05)'; g.drawImage(M, sx, sy, sw, sh, x, y, w, h); g.filter = 'none'; }
        else { g.fillStyle = '#2f3a40'; g.fillRect(x, y, w, h); text('हब की कक्षा, लाइव', x + w / 2, y + h * .52, h * .12, '#e8e6e1', { a: 'center' }); }
        // a TV's own look: scanline faintness, a little bloom, the room's window in the glass
        g.globalAlpha = .06; for (let yy = y; yy < y + h; yy += 3) { g.fillStyle = '#000'; g.fillRect(x, yy, w, 1); } g.globalAlpha = 1;
        g.restore(); sheen(x, y, w, h, t, .06, .1);
        S.tv = [x, y, w, h];
      } },
    // a trainee at the spoke following along at a lathe, the TV on the wall behind out of focus
    spoke_lathe: { imgs: ['spoke_lathe'], depth: ['spoke_lathe'], title: ['स्पोक · साथ-साथ अभ्यास', 'Spoke · practising along'],
      brief: { spoke_lathe: 'A trainee (seen from behind and side, face turned away) at a lathe in the spoke ITI, safety glasses on, measuring a part with vernier calipers; the wall TV with the instructor softly out of focus behind.' },
      draw(t, W, H, I) { pic(I, 'spoke_lathe', W, H, { s: 1.05 + t * .01, fx: .5, fy: .45 }, { x: .008 - t * .003, y: 0, focus: .8 }); } },
    // the sensor: a small grey box tied on the CNC, its green LED blinking (a Blender insert will replace this)
    sensor: { imgs: ['sensor'], depth: ['sensor'], title: ['मशीन पर सेंसर', 'The sensor on the machine'],
      brief: { sensor: 'Macro close-up: a small grey clamp-on sensor box (current clamp + vibration puck) cable-tied to a CNC lathe\'s guard, one green status LED, a thin cable running off. Machine coolant sheen, shallow focus. To be rendered in Blender Cycles as an insert.' },
      draw(t, W, H, I) { const r = pic(I, 'sensor', W, H, { s: 1.08 + t * .012, fx: .5, fy: .5 }, { x: -.006 + t * .002, y: 0, focus: .9 });
        const L = PLATES.sensor.led, on = (t % 1.2) < .14; if (on) { const x = r.x + L.x * r.w, y = r.y + L.y * r.h, rad = Math.min(W, H) * .02;
          const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(170,255,170,.95)'); gr.addColorStop(.3, 'rgba(80,220,110,.5)'); gr.addColorStop(1, 'rgba(60,200,90,0)');
          g.save(); g.globalCompositeOperation = 'screen'; g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); g.restore(); } } },
    // the screen on the lab wall: drawn here in full (dashboard.js), framed as a TV on a wall, a slow push
    dashboard: { imgs: [], opt: ['lab_wall'], title: ['मशीन उपयोग का डैशबोर्ड', 'Machine-use dashboard'],
      brief: { lab_wall: 'Optional backdrop: the plastered lab wall around the TV, a cable trunking run, a fire-safety sign without text.' },
      draw(t, W, H, I, S) {
        const s = 1 + t * .012;
        if (I.lab_wall) { const r = cover(I.lab_wall, W, H, { s }); g.drawImage(I.lab_wall, r.x, r.y, r.w, r.h); }
        else { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#cfc8ba'); gr.addColorStop(1, '#b7af9f'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
        const tw = W * .78 * s, th = tw * 9 / 16, x = (W - tw) / 2 + W * .01 * Math.sin(t * .2), y = (H - th) / 2;
        g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = W * .02; g.shadowOffsetY = W * .006; g.fillStyle = '#0b0c0d'; g.fillRect(x - tw * .012, y - tw * .012, tw * 1.024, th + tw * .024); g.restore();
        S.off ||= Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 });
        drawDashboard(S.off.getContext('2d'), 1920, 1080, t); g.drawImage(S.off, x, y, tw, th);
        sheen(x, y, tw, th, t, .05, .07);
        // focus pull: the screen comes sharp over the first second (the sensor shot hands over in soft focus)
        const blur = (1 - ease(t / 1.1)) * W * .006; if (blur > .3) { g.save(); g.filter = `blur(${blur}px)`; g.drawImage(cv, 0, 0); g.restore(); }
      } },
    // the district map on the notice board: the hub and its spokes, pins and red thread pulled tight one by one
    map_board: { imgs: [], opt: ['cork'], title: ['हब और स्पोक', 'Hub and spokes'], brief: {},
      draw(t, W, H, I, S) { mapBoard(t, W, H, I); } },
    // shift change at the factory gate across the river: many workers, seen wide, from behind
    factory_gate: { imgs: ['factory_gate'], depth: ['factory_gate'], title: ['फ़ैक्टरी गेट · शिफ़्ट बदली', 'Factory gate · shift change'],
      brief: { factory_gate: 'Late afternoon at a plain factory gate (no brand, no readable signs): workers in blue and grey uniforms, men and women, walking in through the gate, seen from behind and side; bicycles, two-wheelers, a bus unloading. Dust and low sun.' },
      draw(t, W, H, I) { pic(I, 'factory_gate', W, H, { s: 1.04 + t * .01, fx: .5, fy: .5 }, { x: -.008 + t * .003, y: 0, focus: .4 }); } },
    // after school: kids at the school gate under a painted wall; the wall's line is lettered here
    school_gate: { imgs: ['school_gate'], depth: ['school_gate'], title: ['स्कूल की छुट्टी', 'After school'],
      brief: { school_gate: 'A government village school gate at 1:30 pm, children in uniform streaming out, seen from behind and the side (no faces to camera); a whitewashed boundary wall on the right with a large plain painted panel left blank for lettering (added in code).' },
      draw(t, W, H, I) { const r = pic(I, 'school_gate', W, H, { s: 1.04 + t * .01, fx: .45, fy: .5 }, { x: .007 - t * .003, y: 0, focus: .5 });
        const p = PLATES.school_gate.panel, x = r.x + p.x0 * r.w, y = r.y + p.y0 * r.h, w = (p.x1 - p.x0) * r.w, h = (p.y1 - p.y0) * r.h;
        g.save(); g.translate(x + w / 2, y + h / 2); g.transform(1, p.skew || 0, 0, 1, 0, 0);
        g.globalAlpha = .9; text('दसवीं के बाद', 0, -h * .08, h * .28, '#1d3f8a', { a: 'center', f: "'Yatra One'," + DEV });
        text('आईटीआई', 0, h * .3, h * .36, '#b3361b', { a: 'center', f: "'Yatra One'," + DEV }); g.restore(); } },
  };
  // where things sit in each image (fractions of the image), set after looking at the generated art
  PLATES.spoke_class.tv = { x0: .414, y0: .157, x1: .689, y1: .404 };
  PLATES.hub_monitor.screen = { x0: .143, y0: .222, x1: .408, y1: .485 };   // the field monitor's picture in hub_monitor
  PLATES.sensor.led = { x: .515, y: .404 };
  PLATES.school_gate.panel = { x0: .594, y0: .302, x1: .986, y1: .566, skew: .015 };

  // the notice-board map: a printed district map pinned to cork, the hub in red, four spokes in blue, thread pulled to each
  // (generic labels, not real place names: the map is illustrative)
  const SPOKES = [['हब आईटीआई', 'Hub ITI', .5, .52, 1], ['स्पोक आईटीआई 1', 'Spoke ITI 1', .2, .3], ['स्पोक आईटीआई 2', 'Spoke ITI 2', .74, .24], ['स्पोक आईटीआई 3', 'Spoke ITI 3', .22, .8], ['स्पोक आईटीआई 4', 'Spoke ITI 4', .76, .74]];
  function mapBoard(t, W, H, I) {
    const s = 1.04 + t * .012, u = Math.min(W, H) / 100;
    g.save(); g.translate(W / 2, H / 2); g.scale(s, s); g.rotate(-.012); g.translate(-W / 2, -H / 2);
    // cork
    if (I.cork) { const r = cover(I.cork, W, H); g.drawImage(I.cork, r.x, r.y, r.w, r.h); } else { g.fillStyle = '#a77d52'; g.fillRect(-W, -H, W * 3, H * 3); for (let i = 0; i < 900; i++) { const x = (i * 97.13) % W, y = (i * 57.71) % H; g.fillStyle = i % 3 ? 'rgba(90,60,30,.25)' : 'rgba(210,170,120,.25)'; g.fillRect(x, y, u * .35, u * .25); } }
    // the printed map sheet
    const mx = W * .14, my = H * .1, mw = W * .72, mh = H * .8;
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = u * 2; g.shadowOffsetY = u * .6; g.fillStyle = '#efe9d8'; g.fillRect(mx, my, mw, mh); g.restore();
    g.save(); g.beginPath(); g.rect(mx, my, mw, mh); g.clip();
    // fields tint, a river, roads (all printed flat, like a district map)
    g.fillStyle = 'rgba(160,190,120,.18)'; for (let i = 0; i < 14; i++) g.fillRect(mx + ((i * 211) % 97) / 97 * mw, my + ((i * 131) % 89) / 89 * mh, mw * .18, mh * .12);
    g.strokeStyle = '#8fb3c9'; g.lineWidth = u * 1.6; g.beginPath(); g.moveTo(mx + mw * .62, my); g.bezierCurveTo(mx + mw * .7, my + mh * .3, mx + mw * .5, my + mh * .6, mx + mw * .66, my + mh); g.stroke();
    g.strokeStyle = '#c9a77a'; g.lineWidth = u * .45; for (const [a, b, c, d] of [[.05, .55, .95, .45], [.3, 0, .25, 1], [.55, .05, .48, 1], [.0, .85, 1, .7]]) { g.beginPath(); g.moveTo(mx + a * mw, my + b * mh); g.lineTo(mx + c * mw, my + d * mh); g.stroke(); }
    text('ज़िला मानचित्र · आईटीआई', mx + mw * .03, my + mh * .07, u * 2.6, '#3b3227');
    g.restore();
    // pins and thread: each spoke gets its thread in turn
    const P = SPOKES.map(([hi, en, fx, fy, hub]) => [mx + fx * mw, my + fy * mh, hi, en, hub]), [hx, hy] = P[0];
    P.slice(1).forEach(([x, y], i) => { const k = ease((t - .6 - i * .55) / .6); if (k <= 0) return;
      g.save(); g.strokeStyle = '#b3241b'; g.lineWidth = u * .28; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = u * .4; g.shadowOffsetY = u * .3;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + (x - hx) * k, hy + (y - hy) * k); g.stroke(); g.restore(); });
    P.forEach(([x, y, hi, en, hub], i) => { const k = hub ? 1 : ease((t - .3 - (i - 1) * .55) / .3); if (k <= 0) return;
      g.save(); g.globalAlpha = k; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = u * .6; g.shadowOffsetX = u * .35; g.shadowOffsetY = u * .5;
      g.fillStyle = hub ? '#c62a1f' : '#2c5aa0'; g.beginPath(); g.arc(x, y, u * (hub ? 1.5 : 1.1), 0, 7); g.fill(); g.restore();
      g.save(); g.globalAlpha = k; g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x - u * .35, y - u * .35, u * .35, 0, 7); g.fill(); g.restore();
      text(hi, x + u * 2, y - u * .4, u * (hub ? 2.6 : 2.1), '#241d14', { alpha: k }); text(en, x + u * 2, y + u * 2.2, u * 1.4, '#4a3f30', { alpha: k * .9, f: LAT, w: 500 }); });
    g.restore();
  }

  // ---------------------------------------------------------------- show / hide (as plates.js)
  let cur = null, raf = 0;
  function size() { const d = Math.min(1.5, devicePixelRatio || 1), W = Math.round(innerWidth * d), H = Math.round(innerHeight * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } return [W, H]; }
  function loop(now) {
    raf = 0; if (!cur) return;
    cur.t += Math.min(.05, Math.max(0, (now - cur.last) / 1000)); cur.last = now;
    const [W, H] = size();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    try { cur.P.draw(cur.t, W, H, cur.I, cur.S); } catch (e) { console.warn('plate2', e); }
    finish(W, H, cur.P.warm ?? 1);
    raf = requestAnimationFrame(loop);
  }
  // always shows something: a missing image becomes its placeholder card (the film never skips a beat for a missing still)
  async function show(name, o = {}) {
    const P = PLATES[name]; if (!P) return false;
    const names = [...P.imgs, ...(P.opt || [])], deps = P.depth || [];
    const [imgs, dimgs] = await Promise.all([Promise.all(names.map(load)), Promise.all(deps.map(n => load(n + '_depth')))]);
    const I = {}; names.forEach((n, i) => { I[n] = imgs[i]; }); deps.forEach((n, i) => { I[n + '_depth'] = dimgs[i]; });
    cur = { P, I, S: { ...(o.state || {}) }, t: o.at || 0, last: performance.now(), name };
    cv.style.transition = `opacity ${o.fade ?? 0}ms ease`; cv.style.opacity = 1;
    if (!raf) raf = requestAnimationFrame(loop);
    return true;
  }
  function hide(ms = 0) { const me = cur; cv.style.transition = `opacity ${ms}ms ease`; cv.style.opacity = 0; setTimeout(() => { if (cur === me) cur = null; }, ms + 50); }
  const preload = names => names.forEach(n => { const P = PLATES[n]; if (!P) return; [...P.imgs, ...(P.opt || [])].forEach(load); (P.depth || []).forEach(d => load(d + '_depth')); });
  const missing = async () => { const out = []; for (const [n, P] of Object.entries(PLATES)) for (const i of P.imgs) if (!(await load(i))) out.push(i); return [...new Set(out)]; };
  function clear() { cur = null; cv.style.transition = 'none'; cv.style.opacity = 0; }
  return { show, hide, preload, clear, missing, get current() { return cur?.name || null; }, PLATES, el: cv };
}

// PM-SETU · story mode: one button plays a film of about four and a half minutes inside the live simulation.
// A village morning with nobody in it but Ravi; Ravi's home and the family's shop credit; the bridge that was never
// finished and a factory he can't work in; the new ITI, where his father's old workshop becomes a modern lab; the bridge
// is built; and five years on, the house grows the way village houses do.
// Film grammar: sound first and ahead of every picture cut (J-cuts), hard cuts rather than fades, an eye-level operator
// with a little handheld drift, long lenses down the street, focus pulls. Close-up inserts (the kettle, the hand pump)
// are pre-rendered in Blender Cycles and played as video (assets/story/inserts); everything else is the live world.
// Ravi's face appears only in 2D plates (plates.js): in a mirror, the river, a phone screen, machine glass, photographs.
// Sound: assets/story/audio (public domain / CC0, see sources.json). Missing recordings or inserts are simply skipped.
import { createAudio } from './audio.js';
import { createPlates } from './plates.js';
import { createMotion } from './motion.js';

const LINES = {
  hook:    { hi: 'यह पुल अभी अधूरा है। कभी-कभी लगता है, मैं भी।', en: "This bridge isn't finished yet. Some days, neither am I." },
  ravi:    { hi: 'मैं रवि हूँ। हाथ का काम अच्छा जानता हूँ। पर आजकल सिर्फ़ इतने से नौकरी नहीं मिलती।', en: "I'm Ravi. I'm good with my hands. But these days, that alone doesn't get you hired." },
  khata:   { hi: 'घर पिताजी की दिहाड़ी से चलता है। महीने के आख़िर में दुकान का उधार बाक़ी रह जाता है।', en: "Father's daily wages run the house. At the end of every month, there's still credit owing at the shop." },
  factory: { hi: 'नदी के उस पार फ़ैक्टरी में भर्ती चल रही है: सीएनसी ऑपरेटर, रोबोट टेक्नीशियन। पर मैंने ये मशीनें कभी चलाई ही नहीं।', en: "The factory across the river is hiring: CNC operators, robot technicians. But I've never worked those machines." },
  news:    { hi: 'फिर ख़बर आई: हमारा आईटीआई नया बन गया है।', en: 'Then the news came: our ITI had been rebuilt.' },
  went:    { hi: 'तो मैं देखने चला गया।', en: 'So I went to see.' },
  father:  { hi: 'यहीं मेरे पिताजी ने काम सीखा था। एक खराद, दो हाथ, एक बार में एक पुर्ज़ा।', en: 'This is where my father learned. One lathe, two hands, one part at a time.' },
  cnc:     { hi: 'अब पुर्ज़ा मशीन काटती है। प्रोग्राम मैं लिखता हूँ।', en: 'Now the machine cuts the part. I write the program.' },
  robot:   { hi: 'रोबोट चलाना सीखो, और उसके पास सुरक्षित काम करना भी।', en: 'Learn to run a robot, and to work safely beside it.' },
  ev:      { hi: 'बिजली की गाड़ियाँ, सोलर: ऐसे हुनर जिनकी आज उद्योग को ज़रूरत है।', en: 'Electric vehicles, solar: skills that industry is asking for today.' },
  setu:    { hi: 'पीएम-सेतु। हुनर और रोज़गार के बीच एक पुल।', en: 'PM-SETU. A bridge between skills and work.' },
  year1:   { hi: 'पहले साल अप्रेंटिसशिप का स्टाइपेंड मिला। माँ के धुएँ वाले चूल्हे की जगह गैस आ गई।', en: "In the first year, an apprenticeship stipend. Gas replaced Ma's smoky chulha." },
  year3:   { hi: 'तीसरे साल पक्की नौकरी। छत पक्की हुई, दरवाज़े पर मोटरसाइकिल आई।', en: 'By the third year, a steady job. A concrete roof, a motorbike at the door.' },
  year5:   { hi: 'और अब घर ऊपर बढ़ रहा है। एक मंज़िल, एक-एक महीना करके।', en: 'And now the house is growing upward. One floor, one month at a time.' },
};
export const STORY_LINES = LINES;    // tools read the script from here (voice-over generation, subtitles)

const CANCEL = Symbol('cancel');
const DEV = "'Noto Sans Devanagari','Kohinoor Devanagari','Mukta',system-ui,sans-serif";

export function installStory(v) {
  const { THREE, camera, orbit, toThree, scene } = v;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeIO = t => t * t * (3 - 2 * t);
  const base = new URL('./assets/story/', import.meta.url).href;
  const A = createAudio();

  // ---------------------------------------------------------------- overlay: letterbox, subtitles, title, inserts, skip, end card
  const font = document.createElement('link'); font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@500;600&family=Yatra+One&family=Kalam:wght@700&display=swap'; document.head.appendChild(font);
  const css = document.createElement('style');
  css.textContent = `
    .st{position:fixed;inset:0;z-index:60;pointer-events:none;font-family:Inter,system-ui,sans-serif;color:#f5f0e6}
    .st{--bar:clamp(5vh,calc((100vh - 100vw / 2.39) / 2),16vh)}
    .st-ins{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;background:#000}
    .st-ins.on{opacity:1}
    .st-bar{position:absolute;left:0;right:0;height:var(--bar);background:#000;transition:transform 1.2s cubic-bezier(.6,0,.2,1)}
    .st-bar.t{top:0;transform:translateY(-100%)} .st-bar.b{bottom:0;transform:translateY(100%)}
    .st.on .st-bar{transform:none}
    .st-fade{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .5s ease}
    .st-sub{position:absolute;left:50%;bottom:max(14px,calc(var(--bar) / 2 - 34px));transform:translateX(-50%);width:min(900px,88vw);text-align:center;opacity:0;transition:opacity .35s}
    .st-sub.on{opacity:1}
    .st-sub .hi{font:600 clamp(17px,2.1vw,25px)/1.45 ${DEV};text-shadow:0 1px 3px rgba(0,0,0,.85),0 0 18px rgba(0,0,0,.5)}
    .st-sub .en{margin-top:4px;font:500 clamp(13px,1.35vw,16px)/1.4 Inter,system-ui,sans-serif;opacity:.86;text-shadow:0 1px 3px rgba(0,0,0,.9)}
    .st-cap{position:absolute;left:max(28px,4vw);bottom:calc(var(--bar) + 22px);opacity:0;transition:opacity 1.4s;font:400 clamp(15px,1.6vw,21px)/1.3 'Yatra One',${DEV};letter-spacing:.02em;text-shadow:0 1px 3px rgba(0,0,0,.7)}
    .st-cap small{display:block;font:500 clamp(10px,.95vw,12px)/1.4 Inter,system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;opacity:.8}
    .st-cap.on{opacity:.95}
    .st-skip{position:absolute;right:18px;top:max(12px,calc(var(--bar) / 2 - 17px));pointer-events:auto;padding:8px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(10,12,11,.45);backdrop-filter:blur(8px);color:#f5f0e6;font:500 13px Inter,system-ui,sans-serif;cursor:pointer;opacity:0;transition:opacity .6s}
    .st.on .st-skip{opacity:.85}
    .st-end{position:absolute;inset:0;display:grid;place-content:center;gap:22px;text-align:center;background:radial-gradient(ellipse at center,rgba(0,0,0,.25),rgba(0,0,0,.7));opacity:0;transition:opacity 1.2s;pointer-events:none}
    .st-end.on{opacity:1;pointer-events:auto} .st.ended .st-skip{opacity:0;pointer-events:none}
    .st-end h2{margin:0;font:600 clamp(30px,4vw,54px)/1.2 ${DEV}}
    .st-end p{margin:0;font:500 clamp(13px,1.3vw,16px)/1.5 Inter,system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;opacity:.85}
    .st-end div{display:flex;gap:10px;justify-content:center}
    .st-end button{padding:12px 20px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.08);backdrop-filter:blur(10px);color:#f5f0e6;font:500 14px Inter,system-ui,sans-serif;cursor:pointer}
    .st-end button.p{background:#ff7a1a;border-color:#ff7a1a;color:#140c04}
    #ui button.story{background:rgba(255,122,26,.22);border-color:#ff9a3d}
    .st.vert{--bar:0px} .st.vert .st-sub{bottom:13vh;width:86vw} .st.vert .st-sub .hi{font-size:clamp(22px,5.4vw,40px)} .st.vert .st-sub .en{font-size:clamp(16px,3.6vw,26px)}
    .st.vert .st-end div,.st.vert .st-skip{display:none} .st.vert .st-end h2{font-size:clamp(34px,7vw,60px);padding:0 6vw}
    .st-end.wall{display:block;background:linear-gradient(rgba(0,0,0,.62),rgba(0,0,0,0) 30%,rgba(0,0,0,0) 72%,rgba(0,0,0,.6));pointer-events:none}
    .st-end.wall h2,.st-end.wall p{position:absolute;left:0;right:0;text-align:center}
    .st-end.wall h2{top:calc(var(--bar) + 2.4vh)} .st-end.wall p{top:calc(var(--bar) + 2.4vh + clamp(42px,5.4vw,72px))}
    .st-end.wall div{position:absolute;left:0;right:0;bottom:calc(var(--bar) + 2.2vh);pointer-events:auto}
    .st-end.wall small{position:absolute;left:0;right:0;bottom:calc(var(--bar) + 2.2vh + 58px);font:500 13px Inter,system-ui,sans-serif;letter-spacing:.06em;opacity:.8}
    .st-hots{position:absolute;inset:0;pointer-events:none;display:none} .st.ended .st-hots.on{display:block}
    .st-hot{position:absolute;pointer-events:auto;cursor:pointer;border:2px solid rgba(255,190,120,0);border-radius:3px;background:none;padding:0;transition:border-color .25s,box-shadow .25s,transform .25s}
    .st-hot:hover,.st-hot:focus-visible{border-color:#ffb46a;box-shadow:0 0 0 5px rgba(255,180,106,.22),0 18px 40px rgba(0,0,0,.45);transform:translateY(-3px);outline:none}
    .st-hot span{position:absolute;left:50%;top:calc(100% + 10px);transform:translateX(-50%);white-space:nowrap;padding:6px 12px;border-radius:999px;background:rgba(10,12,11,.7);backdrop-filter:blur(8px);color:#f5f0e6;font:500 13px Inter,${DEV};opacity:0;transition:opacity .25s}
    .st-hot:hover span,.st-hot:focus-visible span{opacity:1}`;
  document.head.appendChild(css);
  const st = document.createElement('div'); st.className = 'st';
  st.innerHTML = `<video class="st-ins" muted playsinline preload="auto"></video><div class="st-fade"></div><div class="st-bar t"></div><div class="st-bar b"></div>
    <div class="st-cap"></div>
    <div class="st-sub"><div class="hi"></div><div class="en"></div></div>
    <button class="st-skip" type="button">Skip story</button>
    <div class="st-end"><h2>हुनर और रोज़गार के बीच एक पुल</h2><p>PM-SETU · a bridge between skills and work</p>
      <small hidden>Tap a photo to watch that part again</small>
      <div><button class="p" data-a="explore" type="button">Explore yourself</button><button data-a="home" type="button">Ravi's home, year by year</button><button data-a="again" type="button">Watch again</button></div></div>
    <div class="st-hots"></div>`;
  document.body.appendChild(st);
  const PL = createPlates(st, base);
  const MO = createMotion(st);    // GSAP motion graphics over the film (motion.js); every call is a no-op without GSAP
  const $ = s => st.querySelector(s), fadeEl = $('.st-fade'), sub = $('.st-sub'), cap = $('.st-cap'), end = $('.st-end'), ins = $('.st-ins');

  // ---------------------------------------------------------------- voice-over (optional recordings) and inserts (optional video)
  const vo = {}; let haveVO = [], inserts = {};
  const manifest = Promise.all([
    fetch(base + 'audio.json').then(r => r.ok ? r.json() : null).then(j => { haveVO = j?.vo || []; }).catch(() => {}),
    fetch(base + 'inserts/inserts.json').then(r => r.ok ? r.json() : null).then(j => { inserts = j || {}; }).catch(() => {}),
  ]);
  // the score's beats (tools/beats.mjs): a cut asked for in about `sec` seconds moves onto the nearest beat within `slack`
  let BEATS = {}; fetch(base + 'beats.json').then(r => r.ok ? r.json() : {}).then(j => { BEATS = j || {}; }).catch(() => {});
  function onBeat(sec, slack = .3) {
    const m = A.musicPos(), b = m && BEATS[m.name]?.beats; if (!b?.length) return sec;
    const want = m.t + sec; let best = null; for (const t of b) if (Math.abs(t - want) <= slack && (best == null || Math.abs(t - want) < Math.abs(best - want))) best = t;
    return best == null ? sec : best - m.t;
  }
  const voClip = k => vo[k] ||= (() => { const a = new Audio(); a.preload = 'auto'; a.src = base + `vo/${k}.m4a`; a.onerror = () => { a.missing = true; }; return a; })();
  const meta = a => a.readyState >= 1 ? Promise.resolve() : new Promise(r => { a.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });

  // ---------------------------------------------------------------- state and cancellation (Skip, Explore, Watch again)
  let run = 0, cancelled = null, restoreExit = null, curLab = null, ambWasOn = null;
  const live = id => { if (id !== run) throw CANCEL; };
  const race = (id, p) => Promise.race([p, cancelled.promise]).then(r => { live(id); return r; });
  const wait = (id, ms) => race(id, new Promise(r => setTimeout(r, ms)));
  const until = (id, fn, ms = 60000) => race(id, new Promise((r, j) => { const t0 = performance.now(); const k = () => fn() ? r() : performance.now() - t0 > ms ? j(new Error('story: timed out')) : setTimeout(k, 100); k(); }));
  // A new camera's first frame can take a moment (shaders, textures, shadows for what it now sees). Covers - black, an
  // insert, a plate - only come off once a frame from the new camera has been drawn, so the old picture never flashes.
  let frameNo = 0, shotFrame = -9; (function count() { frameNo++; requestAnimationFrame(count); })();
  const fresh = () => new Promise(r => { const k = () => frameNo >= shotFrame + 2 && (!v.grassBusy?.() || frameNo > shotFrame + 20) ? r() : requestAnimationFrame(k); requestAnimationFrame(k); });   // looked at a frame later: a shot set right after the call counts
  let blackGen = 0;
  const fade = async (id, to, ms = 500) => { const g = ++blackGen; if (!to) await race(id, fresh()); if (g !== blackGen) return; fadeEl.style.transition = `opacity ${ms}ms ease`; fadeEl.style.opacity = to; return wait(id, ms); };
  const black = on => { const g = ++blackGen; const set = () => { if (g === blackGen) { fadeEl.style.transition = 'none'; fadeEl.style.opacity = on ? 1 : 0; } };    // a hard cut to / from black
    if (on) set(); else fresh().then(set); };
  const hidePlate = ms => { const cur = PL.current; return fresh().then(() => { if (PL.current === cur) PL.hide(ms); }); };
  function showSub(line) { if (!line) { sub.classList.remove('on'); return; } MO.unsub(); sub.querySelector('.hi').textContent = line.hi; sub.querySelector('.en').textContent = line.en; sub.classList.add('on'); }
  function caption(hi, en) { if (!hi) { cap.classList.remove('on'); return; } cap.innerHTML = `${hi}<small>${en}</small>`; cap.classList.add('on'); }
  // a line of voice-over with its subtitle: as long as the recording, or a reading-time estimate without one
  async function say(id, key) {
    const line = LINES[key], a = haveVO.includes(key) ? voClip(key) : null; showSub(line); A.duck(true);
    try {
      if (a && A.offline) { const vv = await race(id, A.playUrl(base + `vo/${key}.m4a`)); MO.sub(sub, vv ? vv.duration : 3); await wait(id, (vv ? vv.duration : 3) * 1000); }   // the social cut renders its mix offline
      else {
        if (a) await race(id, meta(a));
        if (a && !a.missing && a.readyState >= 1) { a.currentTime = 0; await a.play().catch(() => {}); MO.sub(sub, a.duration || 4); await race(id, new Promise(r => { a.onended = r; setTimeout(r, (a.duration || 12) * 1000 + 400); })); }
        else { const ms = Math.max(2600, line.en.split(/\s+/).length * 420 + 900); MO.sub(sub, ms / 1000); await wait(id, ms); }
      }
      await wait(id, 350);
    } finally { showSub(null); A.duck(false); }
  }
  // a pre-rendered insert: cut to it, hold for its length, cut away (false when it isn't there: the caller plays its live fallback)
  async function insert(id, name, hold) {
    const m = inserts[name]; if (!m) return false;
    ins.src = base + 'inserts/' + (m.file || name + '.mp4'); ins.currentTime = 0;
    try { await race(id, Promise.race([new Promise(r => ins.addEventListener('canplay', r, { once: true })), new Promise(r => setTimeout(r, 2500))])); } catch (e) { throw e; }
    if (ins.readyState < 2) return false;
    ins.play().catch(() => {}); ins.classList.add('on'); black(false);
    await wait(id, hold || (m.dur || ins.duration || 4) * 1000 - 120);
    return true;
  }
  const endInsert = () => { const src = ins.src; return fresh().then(() => { if (ins.src === src) { ins.classList.remove('on'); ins.pause(); } }); };

  // ---------------------------------------------------------------- the camera operator
  // positions as [x, y, height above the ground] in Blender metres; handheld drift scaled by `hand` (0 = locked off)
  const G = a => toThree(a[0], a[1], v.groundAt(a[0], a[1]) + a[2]);
  const tgt = new THREE.Vector3(), focusV = new THREE.Vector3();
  function shot(o) {
    window.__shotN = (window.__shotN || 0) + 1; shotFrame = frameNo;   // a new camera set-up: tools/log-capture.mjs cuts its clips here
    v.aaa?.atCut?.();   // a quality step the frame rate asked for waits for a cut (aaa.js)
    openGate();         // and so do the full-size textures still arriving
    if (o.stop) v.goStop(o.stop, true);
    if (o.look) v.gradeLook?.(o.look);   // the colourist's look for this scene group (grade/GRADING_BRIEF.md), cut with the picture
    const P0 = G(o.p), T0 = G(o.t), P1 = o.p2 ? G(o.p2) : P0.clone(), T1 = o.t2 ? G(o.t2) : T0.clone();
    const f0 = o.fov || 40; camera.fov = innerWidth < innerHeight ? 2 * Math.atan(Math.tan(f0 * Math.PI / 360) * 1.8) * 180 / Math.PI : f0; camera.updateProjectionMatrix();
    // a drone (o.drone): curved flight paths through o.pc / o.tc (quadratic Bézier control points for camera and target),
    // the cut lands already in flight and it eases out gently, a slow float on the wind instead of hands, a level gimbal
    const DR = !!o.drone, PC = o.pc ? G(o.pc) : null, TC = o.tc ? G(o.tc) : null;
    const dur = o.dur || 8, H = DR ? 0 : (o.hand ?? .6), seed = Math.random() * 100,
      // (o.land: a drone shot that is held to its end comes to rest there; the plain drone curve is still moving at 55% of
      // its average speed when it runs out, which is right for a shot cut away from in flight and a dead stop otherwise)
      curve = o.lin ? (x => x) : DR ? (o.land ? (x => 1 - (1 - x) * (1 - x)) : (x => .55 * x + .45 * (1 - (1 - x) * (1 - x)))) : easeIO;
    const bez = (a, c, b, k, out) => out.copy(a).multiplyScalar((1 - k) * (1 - k)).addScaledVector(c, 2 * k * (1 - k)).addScaledVector(b, k * k);
    const F0 = o.focus ? (o.focus.isObject3D || o.focus.isVector3 ? o.focus : G(o.focus)) : null, F1 = o.focus2 ? (o.focus2.isObject3D || o.focus2.isVector3 ? o.focus2 : G(o.focus2)) : null;
    if (F0) v.dof?.on(focusV, o.ap ?? .7); else v.dof?.off();
    let el = 0;
    const tick = dt => {
      el += dt; const k = curve(Math.min(1, el / dur));
      if (PC) bez(P0, PC, P1, k, camera.position); else camera.position.lerpVectors(P0, P1, k);
      if (TC) bez(T0, TC, T1, k, tgt); else tgt.lerpVectors(T0, T1, k);
      if (DR) {   // holding against the breeze: a few centimetres of slow float, the heading wandering a fraction of a degree
        const t = el + seed, d = camera.position.distanceTo(tgt);
        camera.position.x += .045 * Math.sin(t * .37) + .015 * Math.sin(t * 1.13 + .5);
        camera.position.y += .035 * Math.sin(t * .29 + 1.0) + .01 * Math.sin(t * .97);
        camera.position.z += .045 * Math.sin(t * .33 + 2.0) + .015 * Math.sin(t * 1.21 + 1.7);
        tgt.x += d * .0011 * Math.sin(t * .23 + .4); tgt.z += d * .0011 * Math.sin(t * .19 + 2.2);
      }
      if (H) {   // an operator's breathing: slow, layered, a few millimetres and a fraction of a degree
        const t = el + seed, d = camera.position.distanceTo(tgt);
        camera.position.x += H * .010 * (Math.sin(t * 1.13) + .6 * Math.sin(t * 2.71 + 1.3));
        camera.position.y += H * .008 * (Math.sin(t * .93 + 2.1) + .5 * Math.sin(t * 2.17));
        tgt.x += H * d * .0032 * (Math.sin(t * .71) + .5 * Math.sin(t * 1.93 + 2.0));
        tgt.y += H * d * .0024 * (Math.sin(t * .57 + 1.0) + .5 * Math.sin(t * 1.61 + .4));
        tgt.z += H * d * .0028 * (Math.sin(t * .66 + 3.0) + .4 * Math.sin(t * 2.3));
        // the hands' fine tremor: a few hundredths of a degree at 4-8 Hz, under the breathing
        tgt.x += H * d * .00045 * (Math.sin(t * 5.3 + .7) + .7 * Math.sin(t * 7.9 + 2.2));
        tgt.y += H * d * .00040 * (Math.sin(t * 4.7 + 1.9) + .6 * Math.sin(t * 8.3));
      }
      orbit.target.copy(tgt); camera.lookAt(tgt);
      // and the horizon never quite level: a slow roll of a quarter degree either way (a tripod has none of this)
      if (H) { const t = el + seed; camera.rotateZ(H * .0045 * (Math.sin(t * .47 + .8) + .5 * Math.sin(t * 1.37 + 2.6))); }
      else if (DR) camera.rotateZ(.0012 * Math.sin((el + seed) * .21));   // the gimbal's horizon is level to a tenth of a degree
      if (F0) {   // a focus pull between two subjects over o.pull = [start, end] seconds
        const a = F0.isObject3D ? F0.getWorldPosition(new THREE.Vector3()) : F0;
        if (F1) { const [s0, s1] = o.pull || [dur * .4, dur * .7], b = F1.isObject3D ? F1.getWorldPosition(new THREE.Vector3()) : F1; focusV.lerpVectors(a, b, easeIO(THREE.MathUtils.clamp((el - s0) / (s1 - s0), 0, 1))); }
        else focusV.copy(a);
      }
      o.onTick?.(k, el, dt);
    };
    v.storyCam = tick; tick(0);
  }
  const followStudent = () => { v.storyCam = null; v.dof?.off(); };     // the player's own follow camera

  // ---------------------------------------------------------------- the poster: generated art, words drawn here (sharp, editable)
  const texLoader = new THREE.TextureLoader();
  const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  let poster = null;
  async function makePoster() {
    if (poster) return poster;
    const [art] = await Promise.all([loadImg(base + 'poster_art.webp'), document.fonts.load(`600 80px ${DEV}`).catch(() => {})]);
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1536; const g = c.getContext('2d');
    g.fillStyle = '#efe4cc'; g.fillRect(0, 0, 1024, 1536);
    if (art) g.drawImage(art, 0, 0, 1024, 1536);
    else { g.fillStyle = '#1f6f6b'; g.fillRect(90, 520, 844, 640); g.fillStyle = '#ff8a2a'; g.fillRect(90, 1080, 844, 80); }
    g.textAlign = 'center'; g.fillStyle = '#7a2e0c'; g.font = `600 112px ${DEV}`; g.fillText('सरकारी आईटीआई', 512, 230);
    g.fillStyle = '#1f4f4c'; g.font = `600 76px ${DEV}`; g.fillText('नई लैब · नया हुनर', 512, 360);
    g.fillStyle = '#c2410c'; g.fillRect(0, 1290, 1024, 150); g.fillStyle = '#fff7ea'; g.font = `600 84px ${DEV}`; g.fillText('प्रवेश शुरू', 512, 1392);
    g.fillStyle = '#4a3a2a'; g.font = '600 34px Inter, system-ui, sans-serif'; g.fillText('GOVERNMENT ITI · NEW LABS · ADMISSIONS OPEN', 512, 1490);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; try { v.renderer?.initTexture(t); } catch (e) {}
    // the plain stretch of the house wall south of its door, east side of the main street: find the painted surface itself
    // (the collider box sits inside the facade) with a ray from mid-street, at eye height
    const at = { y: -26.6 }, g0 = v.groundAt(-10.5, at.y), ray = new THREE.Raycaster(toThree(-10.5, at.y, g0 + 2), new THREE.Vector3(1, 0, 0), 0, 8);
    ray.camera = camera; let hit = null;
    try { hit = ray.intersectObjects(scene.children, true).find(h => h.object.isMesh && h.object.visible && h.distance > 2 && h.distance < 6); } catch (e) {}
    const wx = hit ? hit.point.x - .025 : -6.4, gz = v.groundAt(wx - .6, at.y);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.65), new THREE.MeshBasicMaterial({ map: t, color: 0x80868d }));
    m.position.copy(toThree(wx, at.y, gz + 2.05)); m.rotation.y = -Math.PI / 2;   // unlit, tinted like the shaded wall: it faces away from the morning sun
    poster = { mesh: m, wx, y: at.y, gz }; return poster;
  }

  // ---------------------------------------------------------------- the bridge: built the way bridges are built
  // Deck segments are cast out from the village bank one after another, each growing from the end of the last; a form
  // traveller rides the leading edge, a crawler crane on the bank swings its hook, and dust lifts as each one lands.
  let bridge = null;
  const X0 = 27.4, X1 = 98.9, BY = 60, BZ = 9.15;
  function makeBridge() {
    if (bridge) return bridge;
    const N = 12, L = (X1 - X0) / N, grp = new THREE.Group(), spans = [];
    const tex = texLoader.load(base + 'deck_concrete.webp', t => { t.needsUpdate = true; }, undefined, () => {});
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(L / 4, 2); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const deckM = new THREE.MeshStandardMaterial({ color: 0xb4bcc4, map: tex, roughness: .9 }), railM = new THREE.MeshStandardMaterial({ color: 0xaab2ba, roughness: .8 });
    const fresh = new THREE.MeshStandardMaterial({ color: 0x8e959b, roughness: .95 });   // wet concrete, darker until it cures
    for (let i = 0; i < N; i++) {
      const s = new THREE.Group(), dg = new THREE.BoxGeometry(L - .04, .7, 7.2); dg.translate((L - .04) / 2, 0, 0);   // grows from its near end
      const deck = new THREE.Mesh(dg, deckM.clone()); deck.material.userData.fresh = fresh.color.clone(); s.add(deck); s.userData.deck = deck;
      for (const side of [-1, 1]) { const rg = new THREE.BoxGeometry(L - .04, .9, .18); rg.translate((L - .04) / 2, 0, 0); const r = new THREE.Mesh(rg, railM); r.position.set(0, .8, side * 3.45); r.userData.rail = true; s.add(r); }
      s.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      s.position.copy(toThree(X0 + L * i, BY, BZ)); s.visible = false; grp.add(s); spans.push(s);
    }
    const kit = v.village, crane = kit?.make('crawler_crane'), trav = kit?.make('form_traveller'), hook = kit?.make('crawler_crane_hook');
    if (crane) { crane.position.copy(toThree(21.5, 67.5, v.groundAt(21.5, 67.5))); crane.rotation.y = 70 * Math.PI / 180; grp.add(crane); }
    if (hook) { hook.position.copy(toThree(31, 64, BZ + 9)); grp.add(hook); }
    if (trav) { trav.rotation.y = 90 * Math.PI / 180; trav.visible = false; grp.add(trav); }
    const dust = []; for (let i = 0; i < N; i++) dust.push(null);
    bridge = { grp, spans, L, N, t: 0, on: false, crane, trav, hook, dust }; return bridge;
  }
  function buildBridge(dur) {
    const B = makeBridge(); scene.add(B.grp); B.on = true; B.t = 0; const per = dur / B.N;
    B.spans.forEach(s => { s.visible = false; s.scale.set(1, 1, 1); });
    B.tick = dt => {
      B.t += dt; let tip = X0;
      B.spans.forEach((s, i) => {
        const k = THREE.MathUtils.clamp((B.t - i * per) / (per * .95), 0, 1), e = easeIO(k);
        s.visible = k > 0; if (!s.visible) return;
        s.scale.x = Math.max(.002, e); tip = Math.max(tip, X0 + B.L * (i + e));
        s.children.forEach(c => { if (c.userData.rail) c.visible = k > .98; });
        const cure = THREE.MathUtils.clamp((B.t - i * per - per) / 3, 0, 1);   // concrete lightens as it cures
        s.userData.deck.material.color.copy(s.userData.deck.material.userData.fresh).lerp(new THREE.Color(0xb4bcc4), cure);
        if (k >= 1 && !s.userData.landed) { s.userData.landed = true; if (i % 2 === 0) A.sfx('sfx_construction', { gain: .32, pan: .2 }); }
      });
      if (B.trav) { B.trav.visible = B.t > 0 && B.t < dur + .5; B.trav.position.copy(toThree(Math.min(X1 - 2, tip), BY, BZ + .35)); }
      if (B.hook) { B.hook.position.y = BZ + 7 + Math.sin(B.t * .8) * 1.4; }
    };
  }
  const tickBridge = dt => { if (bridge && bridge.on && bridge.tick) bridge.tick(dt); };

  // ---------------------------------------------------------------- the house grows, night by night (the year-5 time-lapse)
  // the finished stage is cut off at a height (a clipping plane on its own copies of the materials), raised in steps while
  // the frame is dark, so the upper floor goes up course by course
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  function clipStage(n, y) {
    const o = v.econ?.stages?.[n]; if (!o) return;
    if (v.renderer) v.renderer.localClippingEnabled = true;
    o.traverse(m => { if (!m.isMesh) return;
      if (y == null) { if (m.userData.preClip) { m.material = m.userData.preClip; delete m.userData.preClip; } return; }
      if (!m.userData.preClip) { const one = x => { const c = x.clone(); c.onBeforeCompile = x.onBeforeCompile; c.customProgramCacheKey = x.customProgramCacheKey; c.clippingPlanes = [clipPlane]; c.clipShadows = true; return c; };
        m.userData.preClip = m.material; m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); } });
    clipPlane.constant = y ?? 1e4;
    if (v.renderer) v.renderer.shadowMap.needsUpdate = true; v.aaa?.invalidate?.();
  }
  const stageTop = n => { const o = v.econ?.stages?.[n]; return o ? new THREE.Box3().setFromObject(o).max.y : null; };
  // three days in four seconds from the roof, locked off: clouds race, the nights pass, the upper floor rises
  async function timeLapse(id, o = {}) {
    const E = v.econ, s = E.SHOTS, top3 = stageTop(3), top5 = stageTop(5), steps = top3 != null && top5 != null && top5 > top3 + .5 ? [top3 - .5, (top3 + top5) / 2 - .1, null] : null;
    const crickets = await A.sfx('amb_crickets', { bus: 'amb', loop: true, gain: 0 });
    for (const at of [.05, 1.35, 2.65]) A.sfx('sfx_trowel_hammer', { gain: .32, rate: 1.7, pan: .25, at });
    A.bed({ amb_birds: .35, amb_wind: .14 }, .3);
    let step = 0, birdsLow = false, over = false; const t0 = performance.now();   // on the clock, not frames: a slow GPU can't stretch it
    shot({ look: 'dawn', p: [s.roof.p[0] - .6, s.roof.p[1] - .7, 6.7], t: [s.roof.t[0], s.roof.t[1], 4.2], fov: 46, hand: 0, dur: 20, onTick: () => {
      if (over) return; const el = (performance.now() - t0) / 1000;
      const lapse = el < 3.9, night = lapse ? Math.pow(Math.max(0, Math.sin(Math.PI * el / 1.3)), 6) : 0;
      PL.setVeil(night * (el < 1.3 ? 1 : .85)); if (v.clouds) v.clouds.speed = lapse ? 90 : 1;   // the first night goes fully dark: the year-5 house swaps in under it
      if (crickets && A.ctx) crickets.g.gain.setTargetAtTime(night * .55, A.ctx.currentTime, .06);
      if (night > .5 !== birdsLow) { birdsLow = night > .5; A.bed({ amb_birds: birdsLow ? .05 : .35, amb_wind: .14 }, .25); }
      // each night's darkest moment (el = .65, 1.95, 3.25) builds the next step
      if (step < 3 && el > .65 + step * 1.3) {
        if (step === 0) E.jump(5, { side: true, ledger: o.ledger !== false, dipMs: 0 });
        if (steps) clipStage(5, steps[step]); step++;
      } } });
    await wait(id, 4300); over = true; if (!step) E.jump(5, { side: true, ledger: o.ledger !== false, dipMs: 0 }); PL.setVeil(0); if (v.clouds) v.clouds.speed = 1; clipStage(5, null); crickets?.stop(.6);
    if (birdsLow) A.bed({ amb_birds: .35, amb_wind: .14 }, .4);
  }

  // ---------------------------------------------------------------- the film
  // chapters, so the ending's photos can replay a part: 0 the whole film, 1 the ITI, 2 the bridge, 3 five years at home
  // the cut's pacing in one place (ms, except the bridge's build in seconds)
  const PACE = { black: 2400, droneIn: 3800, droneVillage: 5800, droneRoofs: 4200, kettle: 2600, street: 2800, pump: 2400, home: 3400, title: 3000, ghat: 3000, piers: 2400, phoneIn: 2600, fields: 2600,
    archiveMin: 3000, thennow: 2300, bridge: 8.5, river: 3600 };
  const saved = y => v.econ?.ledgerOf?.(y)?.saved;    // the illustrative ledger's monthly saving (economy.js)
  const PAYOFF = { hi: 'पुल पूरा हुआ। मैं भी।', en: 'The bridge is finished. So am I.' };   // on screen only: answers the hook
  const CHAPTER_MUSIC = { 2: ['music_hope', 40], 3: ['music_hope', 75] };
  const STREET = [{ xb: -10.6, yb: -47 }, [[-10.6, -38], [-10.6, -33.6]]];   // ends in front of the kirana shop
  // drone moves (shot({ drone: true })). DRONE.bridge comes down out of the river haze from 40 m and lands on the hook's
  // own framing (the reeds, the two piers), so the hook's plate fades in over a camera that has just settled
  const HOOK_SHOT = { look: 'day', stop: 'piers', p: [26.5, 33.5, 1.6], t: [70, 60, 3.2], fov: 34, hand: 0, dur: 8 };
  const DRONE = {
    bridge: { look: 'day', stop: 'piers', drone: true, land: true, p: [4, 14, 40], pc: [12, 18, 18], p2: [26.5, 33.5, 1.6], t: [70, 60, 3.2], fov: 40, dur: 5.2 },
    // low over the water at first light, the village lit from the front; climbing over the ghat to the peepal
    village: { look: 'dawn', stop: 'riverbank', drone: true, p: [80, -30, 3.5], pc: [62, -24, 6], p2: [50, -21, 24], t: [-8, -14, 7], t2: [-14, -24, 1], fov: 46, dur: 6.2 },
    // straight down over the roofs and the main street, the low sun laying every house's shadow across the lane
    roofs: { look: 'dawn', stop: 'street', drone: true, p: [-12, -42, 44], p2: [-11, -25, 44], t: [-14, -36, 0], tc: [-16, -27, 0], t2: [-10, -18, 0], fov: 50, dur: 4.8 },
  };
  async function walkTo(id, P, path, maxMs) { await race(id, Promise.race([P.walk(path), new Promise(r => setTimeout(r, maxMs))])); if (P.drive) { P.drive = null; } }
  // sound and pictures load a chapter ahead of where they're needed, not all at the start
  const PRELOAD = {
    0: { plates: ['hook', 'mirror', 'phone'], audio: ['amb_birds', 'amb_wind', 'amb_river', 'sfx_rooster', 'sfx_temple_bell', 'sfx_kettle', 'sfx_handpump', 'music_morning', 'sfx_shutter', 'sfx_bicycle_bell', 'sfx_radio', 'sfx_ripple', 'sfx_glass_clink', 'sfx_phone', 'sfx_phone_tap', 'sfx_whoosh', 'sfx_pen', 'sfx_train', 'sfx_motorbike', 'sfx_tractor'] },
    1: { plates: ['form', 'archive', 'chuck_old', 'chuck_cnc', 'cnc', 'goggles', 'solar', 'thennow'], audio: ['sfx_iti_bell', 'sfx_stamp', 'sfx_paper_slide', 'sfx_riser', 'sfx_whoosh', 'amb_workshop', 'sfx_impact', 'sfx_spindle', 'music_hope', 'sfx_servo', 'sfx_electric_hum'] },
    2: { plates: ['river'], audio: ['sfx_construction', 'sfx_riser', 'amb_river'] },
    3: { plates: ['hearth', 'idcard', 'bikephoto', 'photowall'], audio: ['sfx_page', 'sfx_coins', 'amb_fire', 'sfx_gas_ignite', 'amb_gas', 'sfx_motorbike', 'amb_crickets', 'sfx_trowel_hammer', 'sfx_shutter'] },
  };
  const ahead = ch => { const P = PRELOAD[ch]; if (P) { PL.preload(P.plates); A.preload(P.audio); } };
  async function film(id, from = 0) {
    const P = window.__v.play; if (!P) throw new Error('story: the student is not loaded');
    const E = v.econ, V = v.village;
    if (from <= 1) v.prefetchLab?.();    // the lab loads behind the village chapters, so the archive photograph is a fixed beat, not a wait
    await manifest; A.init(); await Promise.race([MO.ready, new Promise(r => setTimeout(r, 2500))]);
    ahead(from); ahead(from + 1);
    haveVO.forEach(k => voClip(k));
    // the village's own synthesised ambience steps aside for the film's recordings
    if (v.aaa) { ambWasOn = true; try { v.aaa.set('ambience', false); } catch (e) { ambWasOn = null; } }
    // the lab announces its exit through v.onLabExit (the player's own hook stays chained)
    let labOut = false; const exitHook = v.onLabExit; v.onLabExit = () => { labOut = true; exitHook?.(); }; restoreExit = () => { v.onLabExit = exitHook; };
    await fade(id, 1, 400);
    document.body.classList.add('story'); orbit.enabled = false; st.classList.add('on');
    // pressed play while the village's full-size textures were still arriving: let them land under the black (a few seconds
    // at most), not as stutter through the opening drone shot
    if (!window.__full) await until(id, () => window.__full, 5000).catch(e => { if (e === CANCEL) throw e; });
    E?.closeHome(); E?.setStage(0);
    if (CHAPTER_MUSIC[from]) A.music(CHAPTER_MUSIC[from][0], { gain: .7, fade: 2, offset: CHAPTER_MUSIC[from][1] });

    if (from === 0) {
    // ============ THE HOOK, before anything: his face in the river by the unfinished bridge, and the line; its word
    // अधूरा ("unfinished") is written on the water as he says it, and the film's last frame answers it
    // it opens in the air: the drone sinks out of the haze over the river onto the two piers standing in the water
    A.bed({ amb_river: .3, amb_wind: .22, amb_birds: .12 }, 1.6);
    shot(DRONE.bridge); await fade(id, 0, 1400); await wait(id, PACE.droneIn);
    A.bed({ amb_river: .42, amb_wind: .12 }, 1.2); A.sfx('sfx_ripple', { gain: .45, pan: -.15, at: .6 });
    shot(HOOK_SHOT);   // under the plate
    if (await PL.show('hook')) { await fade(id, 0, 1200); MO.word('अधूरा', { at: 1.1, hold: 2.2 }); await say(id, 'hook'); await wait(id, 300); black(true); hidePlate(0); A.bed({}, .7); await wait(id, 700); }
    // ============ COLD OPEN, as a montage: the village waking in seven quick cuts, sound ahead of every picture,
    // whip-pans where the camera would swing (a blur streak and a breath of air; the cut lands at its peak)
    const whip = (dir, cut) => { A.sfx('sfx_whoosh', { gain: .08, rate: 1.3, pan: dir * .3 }); return race(id, MO.whip(dir, cut)); };
    // the dawn arrives in the dark first: birdsong opening out wide, single birds calling close by, a far rooster, the temple bell
    A.bed({ amb_birds: .6, amb_wind: .14, amb_river: .1 }, 2.2); A.dawn(.5);
    A.sfx('sfx_rooster', { gain: .42, pan: -.45, at: .6 }); A.sfx('sfx_temple_bell', { gain: .24, pan: .55, at: 1.7 });
    await wait(id, PACE.black);
    // the light comes up on the village from the air: low over the river, climbing over the ghat; then straight down over
    // the roofs. The bansuri enters with the first picture, barely there; it opens up at the title
    A.music('music_morning', { gain: .4, fade: 3.5, loop: true });
    A.bed({ amb_river: .3, amb_birds: .5, amb_wind: .16 }, 1.2);
    shot(DRONE.village); black(false); await wait(id, PACE.droneVillage);
    A.bed({ amb_birds: .42, amb_wind: .24, amb_river: .06 }, .9);
    shot(DRONE.roofs); await wait(id, PACE.droneRoofs);
    // 1 · the kettle on the chai stall's stove (pre-rendered insert; the live stall if the video isn't there)
    A.sfx('sfx_kettle', { gain: .6, fadeIn: .3 });
    setTimeout(() => makePoster().catch(() => {}), 900);   // its big Hindi text takes a moment to draw: do it under the video, not when it's needed
    if (!await insert(id, 'kettle', PACE.kettle)) {
      const c = V?.prop('chai_stall')[0];
      if (c) { shot({ look: 'dawn', stop: 'street', p: [c.xb + 1.6, c.yb + .9, 1.25], t: [c.xb + .2, c.yb - .2, 1.05], fov: 30, hand: .35, dur: 4, focus: [c.xb + .3, c.yb - .2, 1.1], ap: 1.1 }); black(false); await wait(id, PACE.kettle); }
    }
    // 2 · whip to the main street at first light: long lens, shops shut, smoke lying flat over the roofs
    A.sfx('sfx_radio', { gain: .045, pan: -.5, at: .1 }); A.sfx('sfx_shutter', { gain: .2, pan: .35, at: 1.3 });
    await whip(1, () => { endInsert(); black(false);
      shot({ look: 'dawn', stop: 'street', p: [-10.5, -76, 1.5], t: [-10.6, -18, 4.2], p2: [-10.5, -75.6, 1.5], fov: 24, hand: .35, dur: 4.5 });
      caption('बिहार · सुबह 6:10', 'Bihar · 6:10 am'); });
    await wait(id, PACE.street); caption(null);
    // 3 · water from the hand pump (insert)
    A.sfx('sfx_handpump', { gain: .75 });
    if (await insert(id, 'handpump', PACE.pump)) endInsert();
    // 4 · Ravi's home, the first morning: Ma's chulha smoking in the lean-to, Ravi steps into the yard and out of the gate
    if (E?.available) {
      A.bed({ amb_birds: .5, amb_wind: .12 }, .4);
      P.start({ xb: E.door[0], yb: E.door[1] + .6 }, { story: true }); P.face(E.gate[0], E.gate[1]); P.holdCam = true;
      const s = E.SHOTS.lane; shot({ stop: 'street', look: 'dawn', p: [s.p[0], s.p[1], 1.55], t: [s.t[0], s.t[1], 1.6], p2: [s.p[0] + .2, s.p[1] + .25, 1.55], fov: 36, hand: .55, dur: 5, focus: P.focus, ap: .5 });
      A.sfx('sfx_bicycle_bell', { gain: .25, pan: -.2, at: 1.4 });
      walkTo(id, P, [[E.gate[0], E.gate[1]], [E.gate[0] + .2, -10.2]], 9000).catch(() => {});
      await wait(id, PACE.home); P.holdCam = false;
    }
    // 5 · the title painted on the lane wall; Ravi passes it; the score comes in
    A.musicLevel('music_morning', .7, 3) || A.music('music_morning', { gain: .7, fade: 2.2, loop: true });
    { const W = V?.wall('title');
      if (W) {
        const c = W.center, n = W.normal, xb = c.x, yb = -c.z, nx = n.x, ny = -n.z;
        if (P.active) { P.start({ xb: -24.0, yb: -9.9 }, { story: true }); P.holdCam = true; P.face(-14.5, -8.4); walkTo(id, P, [[-18.2, -10.0], [-15.0, -8.4]], 9000).catch(() => {}); }
        shot({ look: 'dawn', p: [xb + nx * 8.2 - 2.6, yb + ny * 8.2, 1.5], t: [xb, yb, W.h * .5 + .9], p2: [xb + nx * 8.1 - .6, yb + ny * 8.1, 1.5], fov: 40, hand: .45, dur: 4.5, focus: [xb, yb, 1.6], ap: .35 });
        await wait(id, PACE.title);
      } else await wait(id, 1200);
    }
    // 6 · whip to the ghat at sunrise: the sun, the flare, the factory's smoke, the river holding all of it
    A.bed({ amb_river: .5, amb_birds: .35, amb_wind: .12 }, .5);
    await whip(-1, () => (P.stop(), shot({ look: 'ghat', stop: 'ghat', p: [15.6, .4, 1.75], t: [120, -30, 16.4], p2: [16.0, .25, 1.75], fov: 50, hand: .2, dur: 5 })));   // Ravi leaves the picture on the cut, not at the start of the whip
    await wait(id, PACE.ghat);
    // 7 · the unfinished piers from the reeds (the hook's bridge, seen for real now): a hard cut into near-silence
    A.bed({ amb_river: .45, amb_wind: .2 }, .3); A.dawn(0);
    shot({ look: 'day', stop: 'piers', p: [26.5, 33.5, 1.6], t: [70, 60, 3.2], p2: [26.9, 33.9, 1.6], fov: 34, hand: .55, dur: 4.5 });
    A.sfx('sfx_ripple', { gain: .3, pan: .3, at: .7 });
    await wait(id, PACE.piers);

    // ============ ACT 1: who he is, what the month looks like, the factory he can't work in, the news
    // 8 · Ravi walks up the main street towards a long lens; the street is open for the day
    A.bed({ amb_birds: .36, amb_wind: .12 }, .5); A.dawn(.3); A.sfx('sfx_motorbike', { gain: .2, pan: .6, at: 2.2 }); await wait(id, 300);
    v.goStop('street', true); P.start(STREET[0], { story: true }); P.face(-10.6, -20); P.holdCam = true;
    // his face in the chai stall's mirror while he says who he is (the glasses clink on the counter); then from behind as he walks
    shot({ look: 'day', p: [-10.4, -52, 1.65], t: [-10.6, -30, 1.4], p2: [-10.45, -49.5, 1.65], fov: 30, hand: .5, dur: 16, focus: P.focus, ap: .45 });
    { const walking = walkTo(id, P, STREET[1], 15000), mirrored = await PL.show('mirror');
      if (mirrored) A.sfx('sfx_glass_clink', { gain: .45, pan: -.25, at: .35 });
      await say(id, 'ravi'); if (mirrored) hidePlate(0); await walking; }
    // 9 · at the kirana: the shop's credit book, and the month's balance counting down into the red
    { P.face(-14.2, -32.6); A.sfx('sfx_page', { gain: .5 });
      shot({ look: 'day', p: [-9.0, -29.6, 1.5], t: [-14.0, -32.8, 1.3], fov: 30, hand: .5, dur: 10, focus: [-14.0, -32.6, 1.3], ap: .55 });
      await wait(id, 400); E?.showLedger(0, { side: true }); A.sfx('sfx_pen', { gain: .4, at: .3 });
      MO.balance(saved(0) ?? -500, { from: 0, dur: 1.5 });
      await say(id, 'khata'); await wait(id, 600); E?.showLedger(null); MO.balanceOff(.4); }
    // 10 · on the ghat, looking across at the factory; as he names the jobs, the post is on his phone (a tap), then the screen
    // times out and the dark glass shows his face while he says he's never worked those machines; the world goes quiet
    A.bed({ amb_river: .5, amb_wind: .15 }, .5); A.sfx('sfx_train', { gain: .16, pan: .8, at: 2.4 }); await wait(id, 300);
    v.goStop('ghat', true); P.start({ xb: 18.3, yb: .6 }, { story: true }); P.face(120, -27); P.holdCam = true; P.backlit(true);
    shot({ look: 'ghat', p: [15.4, .9, 1.65], t: [120, -27, 14.4], p2: [15.8, .75, 1.6], fov: 46, hand: .3, dur: 14, focus: P.focus, ap: .5 });
    await wait(id, 600);
    { const line = say(id, 'factory'); line.catch(() => {});
      await wait(id, PACE.phoneIn);
      if (await PL.show('phone', { fade: 250 })) { const t0 = performance.now(); A.sfx('sfx_phone', { gain: .5, at: .25 }); A.sfx('sfx_phone_tap', { gain: .4, at: 1.1 });
        A.muffle(900, 1.2); await line; await wait(id, Math.max(800, 5200 - (performance.now() - t0))); hidePlate(300); A.muffle(20000, .3); await wait(id, 300); }
      else await line; }
    // 11 · the poster on the street wall
    A.bed({ amb_birds: .3, amb_wind: .1 }, .4); await wait(id, 200);
    { P.stop(); v.goStop('street', true); const ps = await makePoster(); scene.add(ps.mesh);
      shot({ look: 'day', p: [ps.wx - 3.6, ps.y - 1.6, 1.75 + ps.gz - v.groundAt(ps.wx - 3.6, ps.y - 1.6)], t: [ps.wx, ps.y, 2.0 + ps.gz - v.groundAt(ps.wx, ps.y)], p2: [ps.wx - 2.4, ps.y - 1.0, 1.85 + ps.gz - v.groundAt(ps.wx - 2.4, ps.y - 1.0)], fov: 34, hand: .4, dur: 7, focus: ps.mesh, ap: .9 });
      await wait(id, 400); await say(id, 'news'); await wait(id, 300); }
    // 12 · across the fields towards the campus
    A.bed({ amb_birds: .45, amb_wind: .3 }, .5); A.sfx('sfx_tractor', { gain: .14, pan: -.6, at: .3 }); A.sfx('sfx_temple_bell', { gain: .2, pan: .4, at: 1.6 }); await wait(id, 250);
    shot({ look: 'day', stop: 'fields', p: [-112, -66, 1.7], t: [-170, -100, 1.2], p2: [-114.5, -67.3, 1.7], fov: 40, hand: .55, dur: 4.5 });
    await wait(id, PACE.fields);
    }

    if (from <= 1) {
    ahead(2);
    // 13 · the portal at the ITI's main door: he walks in
    const oldLab = window.__lab;
    A.music(null, { fade: 2.5 }); A.dawn(0); A.bed({ amb_wind: .2, amb_birds: .25 }, .6); await wait(id, 200);
    v.goStop('iti', true); P.start({ xb: -71.8, yb: -2.6 }, { story: true }); followStudent();
    if (from === 1) await fade(id, 0, 700);
    say(id, 'went').catch(() => {}); P.walk([[-71.8, -9], [-71.8, -15]]);
    // 13b · while the lab loads (it has been loading since the film began): the admission form (his photo slides in, a swell,
    // the stamp), then the old workshop's photograph on the corridor wall, pushed into with a breath of air until it is the
    // workshop itself; the belt hum arrives muffled under the photograph (a J-cut) and opens up as we land in the room
    const labReady = () => window.__lab && window.__lab !== oldLab && window.__lab.story?.ready();
    let covered = false;
    await wait(id, 2200); A.sfx('sfx_iti_bell', { gain: .4, pan: -.2 }); A.space(.35, .5);
    if (await PL.show('form', { fade: 400, state: { onStamp: () => A.sfx('sfx_stamp', { gain: .8 }) } })) {
      covered = true; A.sfx('sfx_paper_slide', { gain: .5, at: .45 }); A.sfxEndingIn('sfx_riser', 1.95, { gain: .42 }); await wait(id, 3100); }
    if (await PL.show('archive', { fade: covered ? 0 : 450 })) {
      covered = true; A.sfx('sfx_whoosh', { gain: .45 }); A.muffle(650, .25); A.bed({ amb_workshop: .1 }, 2.5);
      const t0 = performance.now(); await until(id, labReady, 90000); await wait(id, Math.max(0, PACE.archiveMin - (performance.now() - t0))); }
    // 14 · the old workshop (a fresh lab: an earlier visit leaves its closed one behind on window.__lab); under the photograph
    // he is already at the lathe, so the push-in lands on him there instead of on a walk across the room
    await until(id, labReady, 90000);
    const Lb = curLab = window.__lab.story;
    Lb.place?.(-1.6, 2.4, -3.2, 2.35);
    if (covered) hidePlate(1100); A.muffle(20000, 1.4); A.space(.55, 1.3);
    A.bed({ amb_workshop: .14 }, 1.2);
    await wait(id, 1100);
    Lb.card('lathe'); await say(id, 'father'); await wait(id, 300); Lb.card(null);
    // 15 · the match cut: the old lathe's chuck turning; on a low hit, the CNC's chuck at the same size, place and speed, and a
    // hand-drawn ring around it machines itself true; the room's transformation starts under it
    const spun = await PL.show('chuck_old');
    if (spun) {
      A.bed({ amb_workshop: .22 }, .4); await wait(id, 1700);
      const rim = PL.chuckOnScreen('chuck_old');   // the new chuck lands at this size and place
      A.sfx('sfx_impact', { gain: .75 }); A.sfx('sfx_spindle', { gain: .45, at: .04 }); A.music('music_hope', { gain: .7, fade: .8 });
      await PL.show('chuck_cnc', { at: 1.7 }); if (rim) MO.ring(...rim);
      const tf = race(id, Lb.transform()); await wait(id, 1500); hidePlate(0); await tf;
    } else { A.music('music_hope', { gain: .7, fade: 2 }); await wait(id, 600); await race(id, Lb.transform()); }
    await wait(id, 500); A.bed({ amb_workshop: .32 }, 1.5);
    // 16 · the new lab: his face on the CNC's glass while he says what he does now
    { const glass = await PL.show('cnc', { fade: 300 }); await say(id, 'cnc'); if (glass) { hidePlate(250); await wait(id, 250); } }
    Lb.card('cnc'); await wait(id, 1400); Lb.card(null);
    // the robot cell: the servo whirs, his eyes behind the safety goggles; he's at the cell when the plate lifts (no walk)
    A.sfx('sfx_servo', { gain: .5, pan: .3 });
    { const gog = await PL.show('goggles', { fade: 0 }); Lb.place?.(-0.6, -1.05, -0.8, -2.45); await say(id, 'robot'); if (gog) hidePlate(0); }
    Lb.card('robot'); await wait(id, 1500); Lb.card(null);
    // the solar rig on the roof: outdoors for a moment (wind, a charger's hum); back at the EV trolley when it lifts
    { const sol = await PL.show('solar', { fade: 0 }), hum = sol ? (A.space(0, .3), A.bed({ amb_wind: .22, amb_birds: .2 }, .4), await A.sfx('sfx_electric_hum', { gain: .28, loop: true, fadeIn: .6 })) : null;
      Lb.place?.(0.9, 1.8, 0.9, 0.9);
      await say(id, 'ev'); if (sol) { hidePlate(0); hum?.stop(.3); A.space(.55, .3); A.bed({ amb_workshop: .32 }, .4); } }
    Lb.card('ev'); await wait(id, 1500); Lb.card(null);
    // then and now: the old workshop's photograph and his face on the CNC glass, split by a line that sweeps across
    if (await PL.show('thennow', { fade: 0 })) { A.sfx('sfx_whoosh', { gain: .3, pan: .3 }); await wait(id, PACE.thennow); }
    // out through the door, under black: the exit fires a metre short of the door, so wait for the exit, not the walk
    black(true); hidePlate(0); Lb.place?.(4.4, 2.8, 5.7, 2.8); Lb.walk([[5.7, 2.8]]);
    await until(id, () => labOut, 20000); curLab = null;
    }

    if (from <= 2) {
    ahead(3);
    // 17 · the payoff: the bridge drawn as a line from bank to bank, then built along it segment by segment from the village
    // bank; the last span lands on a beat of the score, with the swell, as the line ends
    if (window.__v.play?.active) window.__v.play.stop();
    A.space(0, .6); A.bed({ amb_river: .4, amb_wind: .18 }, .8);
    shot({ look: 'bridge', stop: 'piers', p: [22, 26, 2.6], t: [64, 60, 4.6], p2: [10, 10, 20], fov: 42, hand: .15, dur: 14 });   // a crane up from the bank as the deck goes out
    const bd = onBeat(PACE.bridge); buildBridge(bd); A.sfxEndingIn('sfx_riser', bd, { gain: .4 }); wait(id, (bd - .5) * 1000).then(() => A.swell(1.6, 1, 2.4)).catch(() => {});
    const toScr = (x, y, z) => { const p = toThree(x, y, z).clone().project(camera); return p.z > 1 ? null : [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
    MO.bridgeLine(() => { const a = toScr(X0, BY, BZ + .45), b = toScr(X1, BY, BZ + .45); return a && b ? [...a, ...b] : null; }, 1.3, Math.max(.5, bd - 3.4));
    await wait(id, 500); await fade(id, 0, 1000);
    await wait(id, 2400); await say(id, 'setu');
    // his reflection in the river under the finished bridge, in the ITI's blue now; a drop breaks the surface
    if (await PL.show('river', { fade: 500 })) { A.bed({ amb_river: .55 }, .8); A.sfx('sfx_ripple', { gain: .4, at: 1.0 }); await wait(id, PACE.river); hidePlate(600); await wait(id, 600); }
    }

    // ============ EPILOGUE: five years at Ravi's home; each year turns with a film burn, and the month's balance climbs
    if (E?.available) {
      A.bed({ amb_birds: .4, amb_wind: .12 }, .6); await wait(id, 300);
      const s = E.SHOTS;
      shot({ look: 'dawn', stop: 'street', p: [s.lane.p[0], s.lane.p[1], 1.55], t: [s.lane.t[0], s.lane.t[1], 1.7], p2: [s.lane.p[0] - .4, s.lane.p[1] - .5, 1.55], fov: 38, hand: .4, dur: 30 });
      E.setStage(0); MO.balance(saved(0) ?? -500, { from: 0, dur: .6 });
      if (from === 3) await fade(id, 0, 700); await wait(id, 1000);
      const turn = (label, en, y, onCovered) => { A.sfx('sfx_page', { gain: .5 }); MO.burn(1.2); return race(id, PL.pageTurn(label, en, async () => { await onCovered(); MO.balance(saved(y) ?? 0, { dur: 1.4 }); }, 350)); };
      // year 1: Ma's chulha crackles and smokes until the frame is grey, the gas catches, the stove clears; his card on its nail
      await turn('१ साल बाद', 'Year 1', 1, () => E.jump(1, { side: true, dipMs: 0 }));
      A.sfx('sfx_coins', { gain: .3, at: .4 }); await wait(id, 1500);
      { let up = await PL.show('hearth', { fade: 300, state: { swap: 4.4 } });
        if (up) { A.bed({ amb_fire: .58, amb_birds: .2 }, .4); A.sfx('sfx_gas_ignite', { gain: .6, at: 4.2 }); wait(id, 4500).then(() => A.bed({ amb_gas: .4, amb_birds: .2 }, .7)).catch(() => {}); }
        await wait(id, 400); await say(id, 'year1'); await wait(id, 300);
        if (await PL.show('idcard')) { up = true; A.bed({ amb_birds: .35, amb_wind: .1 }, .5); await wait(id, 2000); }
        if (up) { hidePlate(300); A.bed({ amb_birds: .4, amb_wind: .12 }, .5); await wait(id, 300); } }
      // year 3: the page turns on the wide view; then the photo with the new motorbike, framed on the wall
      await turn('३ साल बाद', 'Year 3', 3, async () => { await E.jump(3, { side: true, dipMs: 0 });
        shot({ look: 'dawn', p: [s.wide.p[0], s.wide.p[1], 3.2], t: [s.wide.t[0], s.wide.t[1], 2.8], p2: [s.wide.p[0] + .6, s.wide.p[1] - .6, 3.4], fov: 44, hand: .3, dur: 14 }); });
      A.sfx('sfx_motorbike', { gain: .16, pan: -.3, at: .5 });
      await say(id, 'year3'); await wait(id, 500);
      if (await PL.show('bikephoto', { fade: 300 })) { await wait(id, 2400); hidePlate(400); await wait(id, 400); }
      // year 5: the time-lapse from the roof (no page: the nights passing are the turn)
      MO.burn(1.0); MO.balance(saved(5) ?? 0, { dur: 3.6 });
      await timeLapse(id);
      await say(id, 'year5'); await wait(id, 800); E.showLedger(null); MO.balanceOff(.6);
      // the ending: his photos on the ledge at home; the film's own shots fly into the three prints, and the hook is answered
      if (await PL.show('photowall', { fade: 900 })) {
        A.bed({ amb_birds: .3, amb_wind: .08 }, 1.5); await wait(id, 1000);
        const ph = PL.PLATES.photowall.photos, rects = ph.map(([x0, y0, x1, y1]) => { const a = PL.onScreen('photowall', x0, y0), c = PL.onScreen('photowall', x1, y1); return a && c ? [a[0], a[1], c[0] - a[0], c[1] - a[1]] : null; });
        if (rects.every(Boolean)) { A.sfx('sfx_shutter', { gain: .18, at: .5 }); await race(id, MO.assemble(['cnc_reflection', 'river_reflection', 'ravi_bike'].map(n => base + `plates/${n}.webp`), rects)); }
        await race(id, MO.payoff(PAYOFF.hi, PAYOFF.en));
      }
    }
    // 18 · end card
    endCard();
  }

  // ---------------------------------------------------------------- the 60-second cut (9:16, for social; tools/social-cut.mjs records it)
  async function shortFilm(id) {
    const E = v.econ;
    await manifest; A.init(); await Promise.race([MO.ready, new Promise(r => setTimeout(r, 2500))]);
    for (const k of [0, 1, 2, 3]) ahead(k);
    document.body.classList.add('story'); orbit.enabled = false; st.classList.add('on', 'vert'); black(true);
    E?.closeHome(); E?.setStage(0);
    // the hook
    A.bed({ amb_river: .42, amb_wind: .1, amb_birds: .14 }, .8); A.sfx('sfx_ripple', { gain: .45, at: .4 });
    A.music('music_morning', { gain: .65, fade: 3.5, loop: true });   // the bansuri carries the morning until the match cut
    shot(DRONE.bridge); await fade(id, 0, 1000); await wait(id, PACE.droneIn + 400);   // down out of the haze onto the piers
    shot(HOOK_SHOT);
    await PL.show('hook'); await fade(id, 0, 600); MO.word('अधूरा', { at: 1.1, hold: 1.8 }); await say(id, 'hook');
    // who he is, in the chai-stall mirror
    A.bed({ amb_birds: .5, amb_wind: .1, amb_river: .08 }, .8); A.dawn(.38); await PL.show('mirror'); A.sfx('sfx_glass_clink', { gain: .45, at: .2 }); await say(id, 'ravi');
    // the job he can't do: the post on his phone
    await PL.show('phone', { at: .5 }); A.sfx('sfx_phone', { gain: .5 }); A.sfx('sfx_phone_tap', { gain: .4, at: .5 }); await wait(id, 2400);
    // the news: the admission form, stamped; into the old workshop's photograph
    A.sfx('sfx_iti_bell', { gain: .35 }); await PL.show('form', { state: { onStamp: () => A.sfx('sfx_stamp', { gain: .8 }) } });
    A.sfx('sfx_paper_slide', { gain: .5, at: .45 }); A.sfxEndingIn('sfx_riser', 1.95, { gain: .42 }); say(id, 'news').catch(() => {}); await wait(id, 3000);
    A.sfx('sfx_whoosh', { gain: .45 }); A.muffle(700, .2); A.dawn(0); A.musicLevel('music_morning', .22, 1.2); A.bed({ amb_workshop: .14 }, .6); await PL.show('archive', { at: 1.6 }); await wait(id, 2200); A.muffle(20000, .4);
    // the match cut
    await PL.show('chuck_old'); await wait(id, 1400);
    const rim = PL.chuckOnScreen('chuck_old');
    A.sfx('sfx_impact', { gain: .75 }); A.sfx('sfx_spindle', { gain: .45 }); A.music('music_hope', { gain: .7, fade: .6, offset: 60 });
    await PL.show('chuck_cnc', { at: 1.4 }); if (rim) MO.ring(...rim); await wait(id, 1200);
    await PL.show('cnc'); await say(id, 'cnc');
    A.sfx('sfx_servo', { gain: .45, pan: .3 }); await PL.show('goggles', { at: 1 }); await wait(id, 1100);
    // the bridge goes out, and the line
    hidePlate(0); A.bed({ amb_river: .4, amb_wind: .15 }, .3);
    shot({ look: 'bridge', stop: 'piers', p: [22, 26, 2.6], t: [64, 60, 4.6], p2: [12, 14, 16], fov: 42, hand: .15, dur: 9 });
    const bd = onBeat(6.6); buildBridge(bd); A.sfxEndingIn('sfx_riser', bd, { gain: .4 }); wait(id, (bd - .5) * 1000).then(() => A.swell(1.6, .8, 2)).catch(() => {});
    { const toScr = (x, y, z) => { const p = toThree(x, y, z).clone().project(camera); return p.z > 1 ? null : [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
      MO.bridgeLine(() => { const a = toScr(X0, BY, BZ + .45), b = toScr(X1, BY, BZ + .45); return a && b ? [...a, ...b] : null; }, 1.1, Math.max(.4, bd - 2.6)); }
    await wait(id, 2400); await say(id, 'setu');
    // five years at home
    if (E?.available) {
      A.sfx('sfx_page', { gain: .5 }); MO.burn(1.1); await race(id, PL.pageTurn('१ साल बाद', 'Year 1', () => { E.jump(1, { side: false, ledger: false, dipMs: 0 }); return PL.show('hearth', { state: { swap: 3.2 } }); }, 400));
      A.bed({ amb_fire: .55, amb_birds: .2 }, .3); A.sfx('sfx_gas_ignite', { gain: .6, at: 1.2 }); wait(id, 1500).then(() => A.bed({ amb_gas: .38, amb_birds: .2 }, .6)).catch(() => {});
      await say(id, 'year1'); await PL.show('idcard', { at: 1 }); await wait(id, 1000);
      A.sfx('sfx_page', { gain: .5 }); MO.burn(1.1); await race(id, PL.pageTurn('३ साल बाद', 'Year 3', () => { E.jump(3, { side: false, ledger: false, dipMs: 0 }); return PL.show('bikephoto'); }, 400));
      A.sfx('sfx_motorbike', { gain: .18, pan: -.3 }); A.bed({ amb_birds: .4, amb_wind: .1 }, .4); A.dawn(.25); await say(id, 'year3');
      A.dawn(0); hidePlate(0); await timeLapse(id, { ledger: false }); await say(id, 'year5');
      await PL.show('photowall', { fade: 600, at: 4 }); await race(id, MO.payoff(PAYOFF.hi, PAYOFF.en));
    }
    endCard(); await wait(id, 1800);
    window.__story.done = true;
  }

  // the end card; over the photo wall, its three prints replay the ITI, the bridge and the five years
  const hots = $('.st-hots'), HOT = [[1, 'आईटीआई · The ITI'], [2, 'पुल · The bridge'], [3, 'पाँच साल · Five years']];
  HOT.forEach(([ch, label]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'st-hot'; b.innerHTML = `<span>${label}</span>`; b.setAttribute('aria-label', 'Watch again: ' + label); b.onclick = () => play({ from: ch }); hots.appendChild(b); });
  let hotRaf = 0;
  function placeHots() {
    hotRaf = 0; if (!st.classList.contains('ended')) return;
    const ph = PL.PLATES.photowall.photos; let ok = true;
    [...hots.children].forEach((b, i) => { const [x0, y0, x1, y1] = ph[i], a = PL.onScreen('photowall', x0, y0), c = PL.onScreen('photowall', x1, y1);
      if (!a || !c) { ok = false; return; } Object.assign(b.style, { left: a[0] + 'px', top: a[1] + 'px', width: (c[0] - a[0]) + 'px', height: (c[1] - a[1]) + 'px' }); });
    hots.classList.toggle('on', ok); end.classList.toggle('wall', ok); end.querySelector('small').hidden = !ok;
    hotRaf = requestAnimationFrame(placeHots);
  }
  function endCard() { end.classList.add('on'); st.classList.add('ended'); if (!st.classList.contains('vert') && !hotRaf) hotRaf = requestAnimationFrame(placeHots); }

  // ---------------------------------------------------------------- start / stop
  function cleanup() {
    for (const f of extraCleanup) { try { f(); } catch (e) { console.warn(e); } }   // other films' own pieces (story2.js)
    run++; cancelled?.resolve(); v.aaa?.film?.(false); showSub(null); caption(null); end.classList.remove('on', 'wall'); st.classList.remove('ended', 'vert'); hots.classList.remove('on'); endInsert(); PL.clear(); MO.clear(); if (v.clouds) v.clouds.speed = 1; clipStage(5, null);
    for (const a of Object.values(vo)) { try { a.pause(); } catch (e) {} }
    A.stopAll(.8);
    if (ambWasOn && v.aaa) { try { v.aaa.set('ambience', true); } catch (e) {} } ambWasOn = null;
    restoreExit?.(); restoreExit = null; v.storyCam = null; v.dof?.off(); orbit.enabled = true; document.body.classList.remove('story'); st.classList.remove('on');
    const P = window.__v.play; if (P?.active) P.stop();
    if (curLab) { const L = curLab; curLab = null; L.close(); }
    if (poster) scene.remove(poster.mesh);
    if (bridge) { scene.remove(bridge.grp); bridge.on = false; }
    v.econ?.showLedger(null); v.econ?.setStage(0);
    fadeEl.style.transition = 'opacity .6s'; fadeEl.style.opacity = 0;
  }
  // play() the whole film; play({ from: 1 | 2 | 3 }) a chapter onwards; play({ cut: 'short' }) the 60-second 9:16 cut
  async function play(o = {}) {
    A.init(); cleanup(); const id = run; let res;
    cancelled = { promise: new Promise(r => { res = r; }).then(() => { throw CANCEL; }), resolve: () => res() };
    cancelled.promise.catch(() => {});
    v.aaa?.film?.(true);
    // Ravi's home loads just after the village: wait for it (skipping or restarting meanwhile ends this run)
    if (!v.econ && v.econReady) { await Promise.race([v.econReady, new Promise(r => setTimeout(r, 20000))]); if (id !== run) return; }
    try { if (o.cut === 'short') await shortFilm(id); else await film(id, o.from || 0); }
    catch (e) { if (e !== CANCEL) { console.warn(e); cleanup(); v.goStop('riverbank', true); } }
  }
  $('.st-skip').onclick = () => { cleanup(); v.goStop('riverbank', true); };
  end.addEventListener('click', e => { const a = e.target.dataset?.a;
    if (a === 'explore') { cleanup(); v.goStop('riverbank', true); }
    else if (a === 'home') { cleanup(); (v.econReady || Promise.resolve()).then(() => v.econ?.openHome(0)); }
    else if (a === 'again') play(); });
  // the bridge assembles in story time
  let last = performance.now();
  // full-size textures that finish downloading during the film (index.html, slot()): each one is an upload and a hitch, so it
  // goes in on a cut or while the picture is covered, never in the middle of a shot
  let gated = []; const openGate = () => { const g = gated; gated = []; for (const r of g) r(); };
  v.swapGate = () => st.classList.contains('on') && !v.covered ? new Promise(r => gated.push(r)) : null;
  // is the village hidden behind something opaque this frame? (index.html then draws it at a tenth of the rate; never while recording)
  const plEl = st.querySelector('.st-pl'), LIVE = /[?&](record|render)\b/.test(location.search), solid = el => el && +getComputedStyle(el).opacity > .999;
  const isCovered = () => !LIVE && st.classList.contains('on') && ((PL.current && solid(plEl)) || (ins.classList.contains('on') && solid(ins)) || solid(fadeEl));
  (function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; tickBridge(dt); v.covered = isCovered(); if (gated.length && (v.covered || !st.classList.contains('on'))) openGate(); requestAnimationFrame(loop); })(last);

  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'story'; btn.textContent = '▶ Watch the story';
  btn.onclick = () => { A.init(); window.__v.play ? play() : window.__playerReady?.then(p => p && play()); };
  document.getElementById('ui')?.prepend(btn);
  // ---------------------------------------------------------------- shared with other films (story2.js, the V2 story)
  // The same overlay, camera operator, sound, cancellation and Skip, so a second film plays through the same machinery.
  // Nothing here runs unless another film calls it; this film's own play() is unchanged.
  const extraCleanup = new Set();
  async function runFilm(fn) {
    A.init(); cleanup(); const id = run; let res;
    cancelled = { promise: new Promise(r => { res = r; }).then(() => { throw CANCEL; }), resolve: () => res() };
    cancelled.promise.catch(() => {});
    v.aaa?.film?.(true);
    if (!v.econ && v.econReady) { await Promise.race([v.econReady, new Promise(r => setTimeout(r, 20000))]); if (id !== run) return; }
    try { await fn(id); }
    catch (e) { if (e !== CANCEL) { console.warn(e); cleanup(); v.goStop('riverbank', true); } }
  }
  // the opening of a film: under black, the letterbox on, the village's own ambience aside, the full-size textures in
  async function enter(id) {
    await Promise.race([MO.ready, new Promise(r => setTimeout(r, 2500))]);
    if (v.aaa) { ambWasOn = true; try { v.aaa.set('ambience', false); } catch (e) { ambWasOn = null; } }
    await fade(id, 1, 400);
    document.body.classList.add('story'); orbit.enabled = false; st.classList.add('on');
    if (!window.__full) await until(id, () => window.__full, 5000).catch(e => { if (e === CANCEL) throw e; });
    v.econ?.closeHome(); v.econ?.setStage(0);
  }
  // a line of voice-over from any script: { hi, en } and an optional recording's URL (a reading-time estimate without one)
  async function speak(id, line, url) {
    showSub(line); A.duck(true);
    try {
      let a = null;
      if (url) { a = new Audio(); a.preload = 'auto'; a.src = url; a.onerror = () => { a.missing = true; }; await race(id, meta(a)); }
      if (a && !a.missing && a.readyState >= 1) { a.currentTime = 0; await a.play().catch(() => {}); MO.sub(sub, a.duration || 4);
        await race(id, new Promise(r => { a.onended = r; setTimeout(r, (a.duration || 12) * 1000 + 400); })).finally(() => a.pause()); }
      else { const ms = Math.max(2600, line.en.split(/\s+/).length * 420 + 900); MO.sub(sub, ms / 1000); await wait(id, ms); }
      await wait(id, 350);
    } finally { showSub(null); A.duck(false); }
  }
  // the finished bridge, standing (no build, no construction kit); put back as it was when the film ends
  function bridgeDone() {
    const B = makeBridge(); scene.add(B.grp); B.on = false;
    B.spans.forEach(s => { s.visible = true; s.scale.x = 1; s.children.forEach(c => { c.visible = true; }); s.userData.deck.material.color.set(0xb4bcc4); s.userData.landed = true; });
    for (const o of [B.crane, B.hook, B.trav]) if (o) o.visible = false;
    extraCleanup.add(function back() { for (const o of [B.crane, B.hook]) if (o) o.visible = true; B.spans.forEach(s => { s.userData.landed = false; }); extraCleanup.delete(back); });
    return B;
  }
  const kit = { st, A, PL, MO, base, CANCEL, G, ease, easeIO, race, wait, until, fade, black, fresh, hidePlate, showSub, caption, insert, endInsert, shot, followStudent,
    runFilm, enter, speak, bridgeDone, onBeat, cleanup, onCleanup: f => extraCleanup.add(f), btn, cut: () => { window.__shotN = (window.__shotN || 0) + 1; shotFrame = frameNo; v.aaa?.atCut?.(); openGate(); },
    get run() { return run; } };
  window.__story = { play, stop: cleanup, audio: A, get run() { return run; }, kit, debug: { makePoster, shot, buildBridge, insert, plates: PL, clipStage, stageTop, timeLapse, endCard } };   // debug: used by the shot tests
  return window.__story;
}

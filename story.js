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
  font.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@500;600&family=Yatra+One&display=swap'; document.head.appendChild(font);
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
    #ui button.story{background:rgba(255,122,26,.22);border-color:#ff9a3d}`;
  document.head.appendChild(css);
  const st = document.createElement('div'); st.className = 'st';
  st.innerHTML = `<video class="st-ins" muted playsinline preload="auto"></video><div class="st-fade"></div><div class="st-bar t"></div><div class="st-bar b"></div>
    <div class="st-cap"></div>
    <div class="st-sub"><div class="hi"></div><div class="en"></div></div>
    <button class="st-skip" type="button">Skip story</button>
    <div class="st-end"><h2>हुनर और रोज़गार के बीच एक पुल</h2><p>PM-SETU · a bridge between skills and work</p>
      <div><button class="p" data-a="explore" type="button">Explore yourself</button><button data-a="home" type="button">Ravi's home, year by year</button><button data-a="again" type="button">Watch again</button></div></div>`;
  document.body.appendChild(st);
  const PL = createPlates(st, base);
  const $ = s => st.querySelector(s), fadeEl = $('.st-fade'), sub = $('.st-sub'), cap = $('.st-cap'), end = $('.st-end'), ins = $('.st-ins');

  // ---------------------------------------------------------------- voice-over (optional recordings) and inserts (optional video)
  const vo = {}; let haveVO = [], inserts = {};
  const manifest = Promise.all([
    fetch(base + 'audio.json').then(r => r.ok ? r.json() : null).then(j => { haveVO = j?.vo || []; }).catch(() => {}),
    fetch(base + 'inserts/inserts.json').then(r => r.ok ? r.json() : null).then(j => { inserts = j || {}; }).catch(() => {}),
  ]);
  const voClip = k => vo[k] ||= (() => { const a = new Audio(); a.preload = 'auto'; a.src = base + `vo/${k}.m4a`; a.onerror = () => { a.missing = true; }; return a; })();
  const meta = a => a.readyState >= 1 ? Promise.resolve() : new Promise(r => { a.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });

  // ---------------------------------------------------------------- state and cancellation (Skip, Explore, Watch again)
  let run = 0, cancelled = null, restoreExit = null, curLab = null, ambWasOn = null;
  const live = id => { if (id !== run) throw CANCEL; };
  const race = (id, p) => Promise.race([p, cancelled.promise]).then(r => { live(id); return r; });
  const wait = (id, ms) => race(id, new Promise(r => setTimeout(r, ms)));
  const until = (id, fn, ms = 60000) => race(id, new Promise((r, j) => { const t0 = performance.now(); const k = () => fn() ? r() : performance.now() - t0 > ms ? j(new Error('story: timed out')) : setTimeout(k, 100); k(); }));
  const fade = (id, to, ms = 500) => { fadeEl.style.transition = `opacity ${ms}ms ease`; fadeEl.style.opacity = to; return wait(id, ms); };
  const black = on => { fadeEl.style.transition = 'none'; fadeEl.style.opacity = on ? 1 : 0; };    // a hard cut to / from black
  function showSub(line) { if (!line) { sub.classList.remove('on'); return; } sub.querySelector('.hi').textContent = line.hi; sub.querySelector('.en').textContent = line.en; sub.classList.add('on'); }
  function caption(hi, en) { if (!hi) { cap.classList.remove('on'); return; } cap.innerHTML = `${hi}<small>${en}</small>`; cap.classList.add('on'); }
  // a line of voice-over with its subtitle: as long as the recording, or a reading-time estimate without one
  async function say(id, key) {
    const line = LINES[key], a = haveVO.includes(key) ? voClip(key) : null; showSub(line); A.duck(true);
    try {
      if (a) await race(id, meta(a));
      if (a && !a.missing && a.readyState >= 1) { a.currentTime = 0; await a.play().catch(() => {}); await race(id, new Promise(r => { a.onended = r; setTimeout(r, (a.duration || 12) * 1000 + 400); })); }
      else await wait(id, Math.max(2600, line.en.split(/\s+/).length * 420 + 900));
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
  const endInsert = () => { ins.classList.remove('on'); ins.pause(); };

  // ---------------------------------------------------------------- the camera operator
  // positions as [x, y, height above the ground] in Blender metres; handheld drift scaled by `hand` (0 = locked off)
  const G = a => toThree(a[0], a[1], v.groundAt(a[0], a[1]) + a[2]);
  const tgt = new THREE.Vector3(), focusV = new THREE.Vector3();
  function shot(o) {
    window.__shotN = (window.__shotN || 0) + 1;   // a new camera set-up: tools/log-capture.mjs cuts its clips here
    if (o.stop) v.goStop(o.stop, true);
    if (o.look) v.gradeLook?.(o.look);   // the colourist's look for this scene group (grade/GRADING_BRIEF.md), cut with the picture
    const P0 = G(o.p), T0 = G(o.t), P1 = o.p2 ? G(o.p2) : P0.clone(), T1 = o.t2 ? G(o.t2) : T0.clone();
    camera.fov = o.fov || 40; camera.updateProjectionMatrix();
    const dur = o.dur || 8, H = o.hand ?? .6, seed = Math.random() * 100, curve = o.lin ? (x => x) : easeIO;
    const F0 = o.focus ? (o.focus.isObject3D || o.focus.isVector3 ? o.focus : G(o.focus)) : null, F1 = o.focus2 ? (o.focus2.isObject3D || o.focus2.isVector3 ? o.focus2 : G(o.focus2)) : null;
    if (F0) v.dof?.on(focusV, o.ap ?? .7); else v.dof?.off();
    let el = 0;
    const tick = dt => {
      el += dt; const k = curve(Math.min(1, el / dur));
      camera.position.lerpVectors(P0, P1, k); tgt.lerpVectors(T0, T1, k);
      if (H) {   // an operator's breathing: slow, layered, a few millimetres and a fraction of a degree
        const t = el + seed, d = camera.position.distanceTo(tgt);
        camera.position.x += H * .010 * (Math.sin(t * 1.13) + .6 * Math.sin(t * 2.71 + 1.3));
        camera.position.y += H * .008 * (Math.sin(t * .93 + 2.1) + .5 * Math.sin(t * 2.17));
        tgt.x += H * d * .0032 * (Math.sin(t * .71) + .5 * Math.sin(t * 1.93 + 2.0));
        tgt.y += H * d * .0024 * (Math.sin(t * .57 + 1.0) + .5 * Math.sin(t * 1.61 + .4));
        tgt.z += H * d * .0028 * (Math.sin(t * .66 + 3.0) + .4 * Math.sin(t * 2.3));
      }
      orbit.target.copy(tgt); camera.lookAt(tgt);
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
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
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

  // ---------------------------------------------------------------- the film
  const STREET = [{ xb: -10.6, yb: -47 }, [[-10.6, -38], [-10.6, -33.6]]];   // ends in front of the kirana shop
  async function walkTo(id, P, path, maxMs) { await race(id, Promise.race([P.walk(path), new Promise(r => setTimeout(r, maxMs))])); if (P.drive) { P.drive = null; } }
  async function film(id) {
    const P = window.__v.play; if (!P) throw new Error('story: the student is not loaded');
    const E = v.econ, V = v.village;
    await manifest; A.init();
    A.preload(['amb_birds', 'amb_wind', 'amb_river', 'sfx_rooster', 'sfx_temple_bell', 'sfx_kettle', 'sfx_handpump', 'music_morning', 'sfx_shutter', 'sfx_bicycle_bell', 'sfx_radio']);
    haveVO.forEach(k => voClip(k));
    PL.preload(['hook', 'mirror', 'phone', 'form', 'archive', 'chuck_old', 'chuck_cnc', 'cnc', 'river', 'hearth', 'idcard', 'bikephoto', 'photowall']);
    A.preload(['sfx_stamp', 'sfx_iti_bell', 'sfx_phone', 'sfx_page', 'sfx_coins', 'sfx_construction', 'sfx_motorbike']);
    // the village's own synthesised ambience steps aside for the film's recordings
    if (v.aaa) { ambWasOn = true; try { v.aaa.set('ambience', false); } catch (e) { ambWasOn = null; } }
    // the lab announces its exit through v.onLabExit (the player's own hook stays chained)
    let labOut = false; const exitHook = v.onLabExit; v.onLabExit = () => { labOut = true; exitHook?.(); }; restoreExit = () => { v.onLabExit = exitHook; };
    await fade(id, 1, 400);
    document.body.classList.add('story'); orbit.enabled = false; st.classList.add('on');
    E?.closeHome(); E?.setStage(0);

    // ============ COLD OPEN: a village waking up, sound before picture
    A.bed({ amb_birds: .55, amb_wind: .16 }, 3);
    await wait(id, 1400); A.sfx('sfx_rooster', { gain: .55, pan: -.35 });
    await wait(id, 1900); A.sfx('sfx_temple_bell', { gain: .28, pan: .55 });
    await wait(id, 900);
    // 1 · the kettle on the chai stall's stove (pre-rendered insert; the live stall if the video isn't there)
    A.sfx('sfx_kettle', { gain: .7, fadeIn: .4 });
    if (!await insert(id, 'kettle', 4400)) {
      const c = V?.prop('chai_stall')[0];
      if (c) { shot({ look: 'dawn', stop: 'street', p: [c.xb + 1.6, c.yb + .9, 1.25], t: [c.xb + .2, c.yb - .2, 1.05], fov: 30, hand: .35, dur: 5, focus: [c.xb + .3, c.yb - .2, 1.1], ap: 1.1 }); black(false); await wait(id, 4200); }
      else await wait(id, 1500);
    }
    // 2 · down the main street at first light: long lens, shops shut, smoke lying flat over the roofs
    A.sfx('sfx_shutter', { gain: .3, pan: .35, at: 2.2 }); A.sfx('sfx_radio', { gain: .1, pan: -.5, at: .6 });
    endInsert(); black(false);
    shot({ look: 'dawn', stop: 'street', p: [-10.5, -76, 1.5], t: [-10.6, -18, 4.2], p2: [-10.5, -75.4, 1.5], fov: 24, hand: .35, dur: 8 });
    caption('बिहार · सुबह 6:10', 'Bihar · 6:10 am');
    await wait(id, 5400); caption(null);
    // 3 · the lane corner: the chai stall, its chairs, the steam
    A.bed({ amb_birds: .45, amb_wind: .14 }, 1);
    { const c = V?.prop('chai_stall')[0] || { xb: -16.3, yb: -11.3 };
      shot({ look: 'dawn', p: [c.xb + 8.9, c.yb + 4.6, 1.45], t: [c.xb, c.yb, 1.05], p2: [c.xb + 8.6, c.yb + 4.2, 1.45], fov: 32, hand: .5, dur: 6, focus: [c.xb, c.yb, 1.1], ap: .6 }); }
    await wait(id, 4800);
    // 4 · water from the hand pump (insert)
    A.sfx('sfx_handpump', { gain: .75 });
    if (await insert(id, 'handpump', 3800)) endInsert();
    // 5 · Ravi's home, the first morning: Ma's chulha smoking in the lean-to, Ravi steps into the yard and out of the gate
    if (E?.available) {
      A.bed({ amb_birds: .5, amb_wind: .12 }, .6);
      P.start({ xb: E.door[0], yb: E.door[1] + .6 }, { story: true }); P.face(E.gate[0], E.gate[1]); P.holdCam = true;
      const s = E.SHOTS.lane; shot({ stop: 'street', look: 'dawn', p: [s.p[0], s.p[1], 1.55], t: [s.t[0], s.t[1], 1.6], p2: [s.p[0] + .3, s.p[1] + .4, 1.55], fov: 36, hand: .55, dur: 9, focus: P.focus, ap: .5 });
      A.sfx('sfx_bicycle_bell', { gain: .25, pan: -.2, at: 3.5 });
      walkTo(id, P, [[E.gate[0], E.gate[1]], [E.gate[0] + .2, -10.2]], 9000).catch(() => {});
      await wait(id, 6500); P.holdCam = false;
    }
    // 6 · the title painted on the lane wall; Ravi passes it on his way to the street
    A.music('music_morning', { gain: .7, fade: 4, loop: true });
    { const W = V?.wall('title');
      if (W) {
        const c = W.center, n = W.normal, xb = c.x, yb = -c.z, nx = n.x, ny = -n.z;
        if (P.active) { P.start({ xb: -27.5, yb: -10.1 }, { story: true }); P.holdCam = true; P.face(-14.5, -8.4); walkTo(id, P, [[-18.2, -10.0], [-15.0, -8.4]], 9000).catch(() => {}); }
        shot({ look: 'dawn', p: [xb + nx * 8.2 - 2.6, yb + ny * 8.2, 1.5], t: [xb, yb, W.h * .5 + .9], p2: [xb + nx * 8.0 + .6, yb + ny * 8.0, 1.5], fov: 40, hand: .45, dur: 8, focus: [xb, yb, 1.6], ap: .35 });
        await wait(id, 7000);
      } else await wait(id, 1500);
    }
    P.stop();
    // 7 · the ghat at sunrise: the sun, the flare, the factory's smoke, the river holding all of it
    A.bed({ amb_river: .5, amb_birds: .35, amb_wind: .12 }, .8); await wait(id, 500);
    shot({ look: 'ghat', stop: 'ghat', p: [15.6, .4, 1.75], t: [120, -30, 16.4], p2: [16.3, .15, 1.75], fov: 50, hand: .2, dur: 12 });
    await wait(id, 8000);

    // ============ ACT 1: the village, the bridge that was never finished, the factory across the water
    // 8 · the hook, from the reeds on the bank at eye level
    A.bed({ amb_river: .45, amb_wind: .2 }, .7); await wait(id, 400);
    shot({ look: 'day', stop: 'piers', p: [26.5, 33.5, 1.6], t: [70, 60, 3.2], p2: [27.4, 34.4, 1.6], fov: 34, hand: .55, dur: 14 });
    await wait(id, 1300);
    { const rv = await PL.show('hook', { fade: 700 }); await say(id, 'hook'); await wait(id, 600); if (rv) { PL.hide(700); await wait(id, 800); } }
    // 9 · Ravi walks up the main street towards a long lens; the street is open for the day
    A.bed({ amb_birds: .32, amb_wind: .12 }, .6); A.sfx('sfx_motorbike', { gain: .2, pan: .6, at: 2.5 }); await wait(id, 500);
    v.goStop('street', true); P.start(STREET[0], { story: true }); P.face(-10.6, -20); P.holdCam = true;
    // his face in the chai stall's mirror while he says who he is; then from behind as he walks on up the street
    shot({ look: 'day', p: [-10.4, -52, 1.65], t: [-10.6, -30, 1.4], p2: [-10.45, -49.5, 1.65], fov: 30, hand: .5, dur: 16, focus: P.focus, ap: .45 });
    { const walking = walkTo(id, P, STREET[1], 15000), mirrored = await PL.show('mirror');
      await say(id, 'ravi'); if (mirrored) PL.hide(0); await walking; }
    // 10 · at the kirana: the shop's credit book for the family, and what the month looks like
    { P.face(-14.2, -32.6); A.sfx('sfx_page', { gain: .5 });
      shot({ look: 'day', p: [-9.0, -29.6, 1.5], t: [-14.0, -32.8, 1.3], fov: 30, hand: .5, dur: 10, focus: [-14.0, -32.6, 1.3], ap: .55 });
      await wait(id, 900); E?.showLedger(0, { side: true }); A.sfx('sfx_pen', { gain: .4, at: .3 });
      await say(id, 'khata'); await wait(id, 1600); E?.showLedger(null); }
    // 11 · on the ghat, looking across at the factory
    A.bed({ amb_river: .5, amb_wind: .15 }, .7); A.sfx('sfx_train', { gain: .16, pan: .8, at: 3 }); await wait(id, 400);
    v.goStop('ghat', true); P.start({ xb: 18.3, yb: .6 }, { story: true }); P.face(120, -27); P.holdCam = true; P.backlit(true);
    shot({ look: 'ghat', p: [15.4, .9, 1.65], t: [120, -27, 14.4], p2: [15.8, .75, 1.6], fov: 46, hand: .3, dur: 14, focus: P.focus, ap: .5 });
    await wait(id, 900); await say(id, 'factory');
    // 11b · his phone: the job post, then the screen times out and the dark glass shows his face
    if (await PL.show('phone', { fade: 250 })) { A.sfx('sfx_phone', { gain: .5, at: .25 }); await wait(id, 5200); PL.hide(300); await wait(id, 300); }
    // 12 · the poster on the street wall
    P.stop(); A.bed({ amb_birds: .3, amb_wind: .1 }, .5); await wait(id, 300);
    { v.goStop('street', true); const ps = await makePoster(); scene.add(ps.mesh);
      shot({ look: 'day', p: [ps.wx - 3.6, ps.y - 1.6, 1.75 + ps.gz - v.groundAt(ps.wx - 3.6, ps.y - 1.6)], t: [ps.wx, ps.y, 2.0 + ps.gz - v.groundAt(ps.wx, ps.y)], p2: [ps.wx - 2.4, ps.y - 1.0, 1.85 + ps.gz - v.groundAt(ps.wx - 2.4, ps.y - 1.0)], fov: 34, hand: .4, dur: 8, focus: ps.mesh, ap: .9 });
      await wait(id, 900); await say(id, 'news'); await wait(id, 700); }
    // 13 · across the fields towards the campus
    A.bed({ amb_birds: .45, amb_wind: .3 }, .8); A.sfx('sfx_tractor', { gain: .14, pan: -.6, at: 1 }); A.sfx('sfx_temple_bell', { gain: .22, pan: .4, at: 4.6 }); await wait(id, 400);
    shot({ look: 'day', stop: 'fields', p: [-112, -66, 1.7], t: [-170, -100, 1.2], p2: [-118, -69, 1.7], fov: 40, hand: .55, dur: 9 });
    await wait(id, 6500);
    // 14 · the portal at the ITI's main door: he walks in
    const oldLab = window.__lab;
    A.music(null, { fade: 3 }); A.bed({ amb_wind: .2, amb_birds: .25 }, .8); await wait(id, 300);
    v.goStop('iti', true); P.start({ xb: -71.8, yb: -2.6 }, { story: true }); followStudent();
    say(id, 'went').catch(() => {}); P.walk([[-71.8, -9], [-71.8, -15]]);
    // 14b · while the lab loads: the admission form (his photo drops in, the stamp), then the old workshop's photograph on the
    // corridor wall, pushed into until it is the workshop itself, with the belt hum arriving under the photograph (a J-cut)
    const labReady = () => window.__lab && window.__lab !== oldLab && window.__lab.story?.ready();
    let covered = false;
    await wait(id, 2600); A.sfx('sfx_iti_bell', { gain: .4, pan: -.2 });
    if (await PL.show('form', { fade: 450, state: { onStamp: () => A.sfx('sfx_stamp', { gain: .8 }) } })) { covered = true; await wait(id, 3300); }
    if (await PL.show('archive', { fade: covered ? 0 : 450 })) { covered = true; A.bed({ amb_workshop: .08 }, 2.5); const t0 = performance.now(); await until(id, labReady, 90000); await wait(id, Math.max(0, 4300 - (performance.now() - t0))); }
    // 15 · the old workshop (a fresh lab: an earlier visit leaves its closed one behind on window.__lab)
    await until(id, labReady, 90000);
    if (covered) PL.hide(1300); const Lb = curLab = window.__lab.story, labWalk = (pts, ms = 12000) => race(id, Promise.race([Lb.walk(pts), new Promise(r => setTimeout(r, ms))]));
    A.bed({ amb_workshop: .12 }, 1.5);
    await wait(id, 1800); await labWalk([[-1.6, 2.4]]); await wait(id, 500);
    Lb.card('lathe'); await say(id, 'father'); await wait(id, 700); Lb.card(null);
    // the match cut, first half: the old lathe's chuck turning (the second half opens the new lab)
    const spun = await PL.show('chuck_old', { fade: 200 }); if (spun) { await wait(id, 2300); PL.hide(0); }
    // 16 · the transformation
    A.music('music_hope', { gain: .7, fade: 2 });
    await wait(id, 600); await race(id, Lb.transform()); await wait(id, 900);
    A.bed({ amb_workshop: .32 }, 2);
    // 17 · the new lab
    // the match cut, second half: the CNC's chuck at the same size, place and speed; then his face on the machine's glass
    if (spun && await PL.show('chuck_cnc', { at: 2.3 })) await wait(id, 1700);
    { const glass = await PL.show('cnc'); await say(id, 'cnc'); if (glass || spun) { PL.hide(250); await wait(id, 250); } }
    Lb.card('cnc'); await wait(id, 2200); Lb.card(null);
    await labWalk([[-1.0, 0.0], [-0.6, -1.05]]); Lb.card('robot'); await say(id, 'robot'); Lb.card(null);
    await labWalk([[-0.4, 1.8], [0.9, 1.8]]); Lb.card('ev'); await say(id, 'ev'); Lb.card(null);
    // out through the door: the exit fires a metre short of the last point, so wait for the exit, not the walk
    Lb.walk([[3.0, 2.8], [4.6, 2.8], [5.7, 2.8]]); await wait(id, 1500); await fade(id, 1, 900);
    await until(id, () => labOut, 20000); curLab = null;
    // 18 · the payoff: the bridge is built, segment by segment from the village bank
    if (window.__v.play?.active) window.__v.play.stop();
    A.bed({ amb_river: .4, amb_wind: .18 }, 1);
    shot({ look: 'bridge', stop: 'piers', p: [22, 26, 2.6], t: [64, 60, 4.6], p2: [8, 6, 24.5], fov: 42, hand: .15, dur: 22 });   // a crane up from the bank as the deck goes out
    buildBridge(14.2); await wait(id, 1000); await fade(id, 0, 1400);   // the last span lands on the line's final word
    await wait(id, 9000); await say(id, 'setu');
    // his reflection in the river under the finished bridge, in the ITI's blue now
    if (await PL.show('river', { fade: 600 })) { A.bed({ amb_river: .55 }, 1); await wait(id, 4800); PL.hide(700); await wait(id, 700); }

    // ============ EPILOGUE: five years at Ravi's home
    if (E?.available) {
      A.bed({ amb_birds: .4, amb_wind: .12 }, .8); await wait(id, 500);
      const s = E.SHOTS;
      // today, once more: then each year cuts in across time with the ledger beside the house
      shot({ look: 'dawn', stop: 'street', p: [s.lane.p[0], s.lane.p[1], 1.55], t: [s.lane.t[0], s.lane.t[1], 1.7], p2: [s.lane.p[0] - .4, s.lane.p[1] - .5, 1.55], fov: 38, hand: .4, dur: 30 });
      E.setStage(0); await wait(id, 1800);
      // year 1: a ledger page turns; Ma's chulha smokes until the frame is grey and clears on the new gas stove; his card on its nail
      A.sfx('sfx_page', { gain: .5 }); await race(id, PL.pageTurn('1 साल बाद', 'Year 1', () => E.jump(1, { side: true, dipMs: 0 })));
      A.sfx('sfx_coins', { gain: .3, at: .4 }); await wait(id, 2200);
      { let up = await PL.show('hearth', { fade: 300, state: { swap: 4.4 } });
        await wait(id, 500); await say(id, 'year1'); await wait(id, 400);
        if (await PL.show('idcard')) { up = true; await wait(id, 2600); }
        if (up) { PL.hide(300); await wait(id, 300); } }
      // year 3: the page turns on the wide view; then the photo with the new motorbike, framed on the wall
      A.sfx('sfx_page', { gain: .5 });
      await race(id, PL.pageTurn('3 साल बाद', 'Year 3', async () => { await E.jump(3, { side: true, dipMs: 0 });
        shot({ look: 'dawn', p: [s.wide.p[0], s.wide.p[1], 3.2], t: [s.wide.t[0], s.wide.t[1], 2.8], p2: [s.wide.p[0] + .6, s.wide.p[1] - .6, 3.4], fov: 44, hand: .3, dur: 14 }); }));
      A.sfx('sfx_motorbike', { gain: .16, pan: -.3, at: .5 });
      await say(id, 'year3'); await wait(id, 700);
      if (await PL.show('bikephoto', { fade: 300 })) { await wait(id, 3000); PL.hide(400); await wait(id, 400); }
      // year 5: a time-lapse from the roof, locked off: three days pass in four seconds, the clouds race, the room goes up
      { let swapped = false; A.sfx('sfx_construction', { gain: .2, pan: .2, at: .3 });
        shot({ look: 'dawn', p: [s.roof.p[0] - .6, s.roof.p[1] - .7, 6.7], t: [s.roof.t[0], s.roof.t[1], 4.2], fov: 46, hand: 0, dur: 20, onTick: (k, el) => {
          const lapse = el < 3.9, night = lapse ? Math.pow(Math.max(0, Math.sin(Math.PI * el / 1.3)), 6) : 0;
          PL.setVeil(night * .85); if (v.clouds) v.clouds.speed = lapse ? 90 : 1;
          if (!swapped && el > 1.95) { swapped = true; E.jump(5, { side: true, dipMs: 0 }); } } });
        await wait(id, 4300); PL.setVeil(0); if (v.clouds) v.clouds.speed = 1; }
      await say(id, 'year5'); await wait(id, 1600); E.showLedger(null);
      // the ending: his photos on the ledge at home, under the end card
      if (await PL.show('photowall', { fade: 900 })) await wait(id, 5000);
    }
    // 19 · end card
    end.classList.add('on'); st.classList.add('ended');
  }

  // ---------------------------------------------------------------- start / stop
  function cleanup() {
    run++; cancelled?.resolve(); showSub(null); caption(null); end.classList.remove('on'); st.classList.remove('ended'); endInsert(); PL.clear(); if (v.clouds) v.clouds.speed = 1;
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
  async function play() {
    A.init(); cleanup(); const id = run; let res; cancelled = { promise: new Promise(r => { res = r; }).then(() => { throw CANCEL; }), resolve: () => res() };
    cancelled.promise.catch(() => {});
    try { await film(id); }
    catch (e) { if (e !== CANCEL) { console.warn(e); cleanup(); v.goStop('riverbank', true); } }
  }
  $('.st-skip').onclick = () => { cleanup(); v.goStop('riverbank', true); };
  end.addEventListener('click', e => { const a = e.target.dataset?.a;
    if (a === 'explore') { cleanup(); v.goStop('riverbank', true); }
    else if (a === 'home') { cleanup(); v.econ?.openHome(0); }
    else if (a === 'again') play(); });
  // the bridge assembles in story time
  let last = performance.now();
  (function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; tickBridge(dt); requestAnimationFrame(loop); })(last);

  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'story'; btn.textContent = '▶ Watch the story';
  btn.onclick = () => { A.init(); window.__v.play ? play() : window.__playerReady?.then(p => p && play()); };
  document.getElementById('ui')?.prepend(btn);
  window.__story = { play, stop: cleanup, audio: A, get run() { return run; }, debug: { makePoster, shot, buildBridge, insert, plates: PL } };   // debug: used by the shot tests
  return window.__story;
}

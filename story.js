// PM-SETU · story mode: one button plays a three-minute film in the live simulation.
// Ravi, the student, walks his village, looks at a bridge that was never finished and a factory he can't work in,
// walks into the new ITI, watches his father's old workshop become a modern lab, and the bridge is finished.
// Everything is the real scene (camera stops, the playable student, the lab and its transformation); the only new
// things are a poster on a street wall, a bridge deck that assembles itself, voice-over, subtitles and music.
// Audio: assets/story/vo/<line>.m4a and assets/story/music.m4a (Gemini); missing files fall back to timed subtitles.
// Textures: assets/story/poster_art.webp and deck_concrete.webp (ChatGPT); the poster's words are drawn here, not generated.

const LINES = {
  hook:    { hi: 'यह पुल अभी अधूरा है। कभी-कभी लगता है, मैं भी।', en: "This bridge isn't finished yet. Some days, neither am I." },
  ravi:    { hi: 'मैं रवि हूँ। हाथ का काम अच्छा जानता हूँ। पर आजकल सिर्फ़ इतने से नौकरी नहीं मिलती।', en: "I'm Ravi. I'm good with my hands. But these days, that alone doesn't get you hired." },
  factory: { hi: 'नदी के उस पार फ़ैक्टरी में भर्ती चल रही है: सीएनसी ऑपरेटर, रोबोट टेक्नीशियन। पर मैंने ये मशीनें कभी चलाई ही नहीं।', en: "The factory across the river is hiring: CNC operators, robot technicians. But I've never worked those machines." },
  news:    { hi: 'फिर ख़बर आई: हमारा आईटीआई नया बन गया है।', en: 'Then the news came: our ITI had been rebuilt.' },
  went:    { hi: 'तो मैं देखने चला गया।', en: 'So I went to see.' },
  father:  { hi: 'यहीं मेरे पिताजी ने काम सीखा था। एक खराद, दो हाथ, एक बार में एक पुर्ज़ा।', en: 'This is where my father learned. One lathe, two hands, one part at a time.' },
  cnc:     { hi: 'अब पुर्ज़ा मशीन काटती है। प्रोग्राम मैं लिखता हूँ।', en: 'Now the machine cuts the part. I write the program.' },
  robot:   { hi: 'रोबोट चलाना सीखो, और उसके पास सुरक्षित काम करना भी।', en: 'Learn to run a robot, and to work safely beside it.' },
  ev:      { hi: 'बिजली की गाड़ियाँ, सोलर: ऐसे हुनर जिनकी आज उद्योग को ज़रूरत है।', en: 'Electric vehicles, solar: skills that industry is asking for today.' },
  setu:    { hi: 'पीएम-सेतु। हुनर और रोज़गार के बीच एक पुल।', en: 'PM-SETU. A bridge between skills and work.' },
};
export const STORY_LINES = LINES;    // tools read the script from here (voice-over generation, subtitles)

const CANCEL = Symbol('cancel');
const DEV = "'Noto Sans Devanagari','Kohinoor Devanagari','Mukta',system-ui,sans-serif";

export function installStory(v) {
  const { THREE, camera, orbit, toThree, scene } = v;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const base = new URL('./assets/story/', import.meta.url).href;

  // ---------------------------------------------------------------- overlay: letterbox, subtitles, title, fades, skip, end card
  const font = document.createElement('link'); font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@500;600&display=swap'; document.head.appendChild(font);
  const css = document.createElement('style');
  css.textContent = `
    .st{position:fixed;inset:0;z-index:60;pointer-events:none;font-family:Inter,system-ui,sans-serif;color:#f5f0e6}
    .st{--bar:clamp(5vh,calc((100vh - 100vw / 2.39) / 2),16vh)}
    .st-bar{position:absolute;left:0;right:0;height:var(--bar);background:#000;transition:transform 1.2s cubic-bezier(.6,0,.2,1)}
    .st-bar.t{top:0;transform:translateY(-100%)} .st-bar.b{bottom:0;transform:translateY(100%)}
    .st.on .st-bar{transform:none}
    .st-fade{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .5s ease}
    .st-sub{position:absolute;left:50%;bottom:max(14px,calc(var(--bar) / 2 - 34px));transform:translateX(-50%);width:min(900px,88vw);text-align:center;opacity:0;transition:opacity .35s}
    .st-sub.on{opacity:1}
    .st-sub .hi{font:600 clamp(17px,2.1vw,25px)/1.45 ${DEV};text-shadow:0 1px 3px rgba(0,0,0,.85),0 0 18px rgba(0,0,0,.5)}
    .st-sub .en{margin-top:4px;font:500 clamp(13px,1.35vw,16px)/1.4 Inter,system-ui,sans-serif;opacity:.86;text-shadow:0 1px 3px rgba(0,0,0,.9)}
    .st-title{position:absolute;left:0;right:0;top:34%;padding:4vh 0;text-align:center;opacity:0;transition:opacity 1.2s;background:radial-gradient(ellipse 38% 50% at 50% 50%,rgba(0,0,0,.34),transparent)}
    .st-title.on{opacity:1}
    .st-title .hi{font:600 clamp(26px,3.4vw,44px)/1.3 ${DEV};letter-spacing:.02em;text-shadow:0 1px 3px rgba(0,0,0,.55),0 2px 18px rgba(0,0,0,.6)}
    .st-title .en{margin-top:8px;font:500 clamp(12px,1.2vw,15px)/1.3 Inter,system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase;opacity:.92;text-shadow:0 1px 3px rgba(0,0,0,.7)}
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
  st.innerHTML = `<div class="st-fade"></div><div class="st-bar t"></div><div class="st-bar b"></div>
    <div class="st-title"><div class="hi"></div><div class="en"></div></div>
    <div class="st-sub"><div class="hi"></div><div class="en"></div></div>
    <button class="st-skip" type="button">Skip story</button>
    <div class="st-end"><h2>हुनर और रोज़गार के बीच एक पुल</h2><p>PM-SETU · a bridge between skills and work</p>
      <div><button class="p" data-a="explore" type="button">Explore yourself</button><button data-a="again" type="button">Watch again</button></div></div>`;
  document.body.appendChild(st);
  const $ = s => st.querySelector(s), fadeEl = $('.st-fade'), sub = $('.st-sub'), title = $('.st-title'), end = $('.st-end');

  // ---------------------------------------------------------------- audio: voice lines and one music track, both optional
  // assets/story/audio.json lists the recordings that exist ({ "music": "music.m4a", "vo": ["hook", ...] }), so nothing 404s
  const audio = {}; let have = { music: null, vo: [] };
  const manifest = fetch(base + 'audio.json').then(r => r.ok ? r.json() : null).then(j => { if (j) have = { music: j.music || null, vo: j.vo || [] }; }).catch(() => {});
  const clip = name => audio[name] ||= (() => { const a = new Audio(); a.preload = 'auto'; a.src = base + name; a.onerror = () => { a.missing = true; }; return a; })();
  const music = () => have.music ? clip(have.music) : null;
  function duckMusic(on) { const m = music(); if (m && !m.missing) m.volume = on ? .28 : .7; }
  const meta = a => a.readyState >= 1 ? Promise.resolve() : new Promise(r => { a.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });

  // ---------------------------------------------------------------- state and cancellation (Skip, Explore, Watch again)
  let run = 0, cancelled = null, restoreExit = null, curLab = null;
  const live = id => { if (id !== run) throw CANCEL; };
  const race = (id, p) => Promise.race([p, cancelled.promise]).then(r => { live(id); return r; });
  const wait = (id, ms) => race(id, new Promise(r => setTimeout(r, ms)));
  const until = (id, fn, ms = 60000) => race(id, new Promise((r, j) => { const t0 = performance.now(); const k = () => fn() ? r() : performance.now() - t0 > ms ? j(new Error('story: timed out')) : setTimeout(k, 100); k(); }));
  const fade = (id, to, ms = 500) => { fadeEl.style.transition = `opacity ${ms}ms ease`; fadeEl.style.opacity = to; return wait(id, ms); };
  function showSub(line) { if (!line) { sub.classList.remove('on'); return; } sub.querySelector('.hi').textContent = line.hi; sub.querySelector('.en').textContent = line.en; sub.classList.add('on'); }
  function showTitle(hi, en) { if (!hi) { title.classList.remove('on'); return; } title.querySelector('.hi').textContent = hi; title.querySelector('.en').textContent = en; title.classList.add('on'); }
  // a line of voice-over with its subtitle: lasts as long as the recording, or a reading-time estimate without one
  async function say(id, key) {
    const line = LINES[key], a = have.vo.includes(key) ? clip(`vo/${key}.m4a`) : null; showSub(line); duckMusic(true);
    try {
      if (a) await race(id, meta(a));
      if (a && !a.missing && a.readyState >= 1) { a.currentTime = 0; await a.play().catch(() => {}); await race(id, new Promise(r => { a.onended = r; setTimeout(r, (a.duration || 12) * 1000 + 400); })); }
      else await wait(id, Math.max(2600, line.en.split(/\s+/).length * 420 + 900));
      await wait(id, 350);
    } finally { showSub(null); duckMusic(false); }
  }

  // ---------------------------------------------------------------- camera: a slow push from a camera stop (or any pose) for a shot
  function dolly(stop, push = .1, dur = 10, lift = 0) {
    v.goStop(stop, true);
    const p0 = camera.position.clone(), t0 = orbit.target.clone(), p1 = p0.clone().lerp(t0, push); p1.y += lift; let el = 0;
    v.storyCam = dt => { el += dt; const k = ease(Math.min(1, el / dur)); camera.position.lerpVectors(p0, p1, k); orbit.target.copy(t0); camera.lookAt(t0); };
  }
  function pose(p, t, fov, p2, dur) {
    const P0 = toThree(...p), T = toThree(...t), P1 = p2 ? toThree(...p2) : P0.clone(); let el = 0;
    camera.fov = fov; camera.updateProjectionMatrix();
    v.storyCam = dt => { el += dt; camera.position.lerpVectors(P0, P1, ease(Math.min(1, el / dur))); orbit.target.copy(T); camera.lookAt(T); };
  }
  const followStudent = () => { v.storyCam = null; };     // the player's own follow camera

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
    // a wall on the east side of the main street, facing the street, at eye height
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

  // ---------------------------------------------------------------- the bridge deck: spans that settle onto the piers one by one
  let bridge = null;
  function makeBridge() {
    if (bridge) return bridge;
    const X0 = 27.4, X1 = 98.9, Y = 60, Z = 9.15, N = 12, L = (X1 - X0) / N, grp = new THREE.Group(), spans = [];
    const tex = texLoader.load(base + 'deck_concrete.webp', t => { t.needsUpdate = true; }, undefined, () => {});
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(L / 4, 2); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const deckM = new THREE.MeshStandardMaterial({ color: 0xb4bcc4, map: tex, roughness: .9 }), railM = new THREE.MeshStandardMaterial({ color: 0xaab2ba, roughness: .8 });
    for (let i = 0; i < N; i++) {
      const s = new THREE.Group(), deck = new THREE.Mesh(new THREE.BoxGeometry(L - .04, .7, 7.2), deckM);
      s.add(deck);
      for (const side of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(L - .04, .9, .18), railM); r.position.set(0, .8, side * 3.45); s.add(r); }
      s.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      s.position.copy(toThree(X0 + L * (i + .5), Y, Z)); s.userData.home = s.position.clone(); s.visible = false; grp.add(s); spans.push(s);
    }
    bridge = { grp, spans, t: 0, on: false }; return bridge;
  }
  function buildBridge(dur) {               // each span drops in from above in turn, from the village bank across the river
    const B = makeBridge(); scene.add(B.grp); B.on = true; B.t = 0;
    B.tick = dt => { B.t += dt; B.spans.forEach((s, i) => { const k = Math.min(1, Math.max(0, (B.t - i * dur / B.spans.length * .8) / 1.3));
      s.visible = k > 0; s.position.copy(s.userData.home); s.position.y += (1 - ease(k)) * 9; s.scale.setScalar(.6 + .4 * ease(k)); }); };
  }
  const tickBridge = dt => { if (bridge && bridge.on && bridge.tick) bridge.tick(dt); };

  // ---------------------------------------------------------------- the film
  const GHAT_SPOT = { xb: 18.3, yb: 0.6 }, STREET = [{ xb: -10.6, yb: -46 }, [[-10.6, -38], [-10.6, -30]]];   // clear of the cart at y -53..-51
  // walk a path, but never let a blocked path stall the film: after maxMs the student is simply where the path ends
  async function walkTo(id, P, path, maxMs) { await race(id, Promise.race([P.walk(path), new Promise(r => setTimeout(r, maxMs))])); if (P.drive) { P.drive = null; } }
  async function film(id) {
    const P = window.__v.play; if (!P) throw new Error('story: the student is not loaded');
    await manifest; music(); have.vo.forEach(k => clip(`vo/${k}.m4a`));
    // the lab announces its exit through v.onLabExit (the player's own hook stays chained)
    let labOut = false; const exitHook = v.onLabExit; v.onLabExit = () => { labOut = true; exitHook?.(); }; restoreExit = () => { v.onLabExit = exitHook; };
    await fade(id, 1, 400);
    document.body.classList.add('story'); orbit.enabled = false; st.classList.add('on');
    const m = music(); if (m && !m.missing) { m.currentTime = 0; m.volume = .7; m.play().catch(() => {}); }

    // 1 · dawn on the ghat, the title
    // from the river side of the ghat's fence: the sun, the flare, the factory chimney's smoke, the river holding all of it
    v.goStop('ghat', true); pose([15.6, 0.4, 5.2], [120, -30, 20], 50, [16.3, 0.15, 5.15], 12); await fade(id, 0, 1400);
    showTitle('बिहार · सुबह 5:40', 'Bihar · 5:40 am'); await wait(id, 4200); showTitle(null); await wait(id, 1200);
    // 2 · the hook: the bridge that was never finished
    await fade(id, 1); v.dof?.off(); dolly('piers', .2, 14); await fade(id, 0, 900);
    await wait(id, 1200); await say(id, 'hook'); await wait(id, 800);
    // 3 · Ravi walks up the main street
    await fade(id, 1); v.goStop('street', true); P.start(STREET[0], { story: true }); P.face(-10.5, 0); followStudent(); v.dof?.on(P.focus, .55); await fade(id, 0, 700);
    await Promise.all([say(id, 'ravi'), walkTo(id, P, STREET[1], 14000)]);
    // 4 · on the ghat, looking across at the factory
    await fade(id, 1); v.goStop('ghat', true); P.start(GHAT_SPOT, { story: true }); P.face(120, -27); P.holdCam = true; P.backlit(true); v.dof?.on(P.focus, .5);   // Ravi sharp, the far bank soft but still readable
    // low, behind him on the river side of the ghat's fence: his silhouette against the glinting water, the sun and the factory beyond
    pose([15.4, 0.9, 4.6], [120, -27, 18], 46, [15.8, 0.75, 4.58], 14); await fade(id, 0, 700);
    await wait(id, 900); await say(id, 'factory');
    // 5 · the poster on the street wall
    await fade(id, 1); P.stop(); v.goStop('street', true); const ps = await makePoster(); scene.add(ps.mesh); v.dof?.on(ps.mesh, .9);
    pose([ps.wx - 3.6, ps.y - 1.6, ps.gz + 1.75], [ps.wx, ps.y, ps.gz + 2.0], 38, [ps.wx - 2.4, ps.y - 1.0, ps.gz + 1.85], 8);
    await fade(id, 0, 700); await wait(id, 900); await say(id, 'news'); await wait(id, 900);
    // 6 · across the fields towards the campus
    await fade(id, 1); v.dof?.off(); dolly('fields', .3, 9); await fade(id, 0, 900); await wait(id, 6500);
    // 7 · the portal at the ITI's main door: he walks in
    const oldLab = window.__lab;
    await fade(id, 1); v.goStop('iti', true); P.start({ xb: -71.8, yb: -2.6 }, { story: true }); followStudent(); await fade(id, 0, 700);
    say(id, 'went').catch(() => {}); P.walk([[-71.8, -9], [-71.8, -15]]);
    // 8 · the old workshop (a fresh lab: an earlier visit leaves its closed one behind on window.__lab)
    await until(id, () => window.__lab && window.__lab !== oldLab && window.__lab.story?.ready(), 90000); const Lb = curLab = window.__lab.story, labWalk = (pts, ms = 12000) => race(id, Promise.race([Lb.walk(pts), new Promise(r => setTimeout(r, ms))]));
    await wait(id, 1800); await labWalk([[-1.6, 2.4]]); await wait(id, 500);
    Lb.card('lathe'); await say(id, 'father'); await wait(id, 1200); Lb.card(null);
    // 9 · the transformation
    await wait(id, 600); await race(id, Lb.transform()); await wait(id, 900);
    // 10 · the new lab
    Lb.card('cnc'); await say(id, 'cnc'); Lb.card(null);
    await labWalk([[-1.0, 0.0], [-0.6, -1.05]]); Lb.card('robot'); await say(id, 'robot'); Lb.card(null);
    await labWalk([[-0.4, 1.8], [0.9, 1.8]]); Lb.card('ev'); await say(id, 'ev'); Lb.card(null);
    // out through the door: the exit fires a metre short of the last point, so wait for the exit, not the walk
    Lb.walk([[3.0, 2.8], [4.6, 2.8], [5.7, 2.8]]); await wait(id, 1500); await fade(id, 1, 900);
    await until(id, () => labOut, 20000); curLab = null;
    // 11 · the payoff: the bridge is finished
    if (window.__v.play?.active) window.__v.play.stop();
    v.goStop('piers', true); pose([22, 26, 6], [64, 60, 8], 42, [8, 6, 28], 20); buildBridge(10); await wait(id, 1200); await fade(id, 0, 1400);   // a crane up from the bank as the deck lands
    await wait(id, 6600); await say(id, 'setu');   // once the last span has landed await wait(id, 2500);
    // 12 · end card
    end.classList.add('on'); st.classList.add('ended');
  }

  // ---------------------------------------------------------------- start / stop
  function cleanup() {
    run++; cancelled?.resolve(); showSub(null); showTitle(null); end.classList.remove('on'); st.classList.remove('ended');
    for (const a of Object.values(audio)) { try { a.pause(); } catch (e) {} }
    restoreExit?.(); restoreExit = null; v.storyCam = null; v.dof?.off(); orbit.enabled = true; document.body.classList.remove('story'); st.classList.remove('on');
    const P = window.__v.play; if (P?.active) P.stop();
    if (curLab) { const L = curLab; curLab = null; L.close(); }
    if (poster) scene.remove(poster.mesh);
    if (bridge) { scene.remove(bridge.grp); bridge.on = false; }
    fadeEl.style.transition = 'opacity .6s'; fadeEl.style.opacity = 0;
  }
  async function play() {
    cleanup(); const id = run; let res; cancelled = { promise: new Promise(r => { res = r; }).then(() => { throw CANCEL; }), resolve: () => res() };
    cancelled.promise.catch(() => {});
    try { await film(id); }
    catch (e) { if (e !== CANCEL) { console.warn(e); cleanup(); v.goStop('riverbank', true); } }
  }
  $('.st-skip').onclick = () => { cleanup(); v.goStop('riverbank', true); };
  end.addEventListener('click', e => { const a = e.target.dataset?.a; if (a === 'explore') { cleanup(); v.goStop('riverbank', true); } else if (a === 'again') play(); });
  // the bridge assembles in story time
  let last = performance.now();
  (function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; tickBridge(dt); requestAnimationFrame(loop); })(last);

  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'story'; btn.textContent = '▶ Watch the story';
  btn.onclick = () => { window.__v.play ? play() : window.__playerReady?.then(p => p && play()); };
  document.getElementById('ui')?.prepend(btn);
  window.__story = { play, stop: cleanup, get run() { return run; }, debug: { makePoster, pose, dolly, buildBridge } };   // debug: used by the shot tests
  return window.__story;
}

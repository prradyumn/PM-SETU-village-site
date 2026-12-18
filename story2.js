// PM-SETU · V2 story ("One ITI, many villages"): a second film in the same village, chosen with the V1 / V2 switch beside
// the story button (or ?story=v2). V1 (story.js) is untouched: V2 borrows its overlay, camera operator, sound and Skip
// through window.__story.kit and adds its own pieces (plates2.js, world2.js, dashboard.js), built only when V2 plays.
// Ravi's younger sister tells it: she couldn't get to the ITI every day, and now a bus takes her. The hub ITI's class goes
// out on camera to spoke ITIs far away; sensors on the machines feed the workshop's screen; across the river the works
// grows, and the school's children know the ITI is a path after Class 10. Home gets one light shot.
// The script, the beats and the asset list are data at the top so the storyline can be reworked without touching the rest.
// Status: framework. Plates without an image show a labelled placeholder (see assets/story2/PLATES.md); lines without a
// recording are timed by reading length; the bus is a stand-in until assets/story2/models/bus.glb exists.
import { createPlates2 } from './plates2.js';
import { createWorld2 } from './world2.js';

// ---------------------------------------------------------------- the script (placeholder wording until the storyline is locked)
export const LINES2 = {
  far:    { hi: 'आईटीआई हमारे गाँव से दूर था। रोज़ वहाँ आना-जाना मेरे लिए मुश्किल था।', en: 'The ITI was far from our village. Getting there every day was hard for me.' },
  bus:    { hi: 'अब हर सुबह सात बजे बस आती है। गाँव की लड़कियाँ साथ जाती हैं।', en: 'Now a bus comes every morning at seven. The village girls go together.' },
  hub:    { hi: 'मैं हब आईटीआई में पढ़ती हूँ। यहाँ की कक्षा कैमरे से दूर के आईटीआई तक भी पहुँचती है।', en: 'I study at the hub ITI. Its classes reach ITIs far away, on camera.' },
  spoke:  { hi: 'वहाँ के प्रशिक्षु वही पाठ, उसी समय सीखते हैं, और अपनी मशीनों पर साथ-साथ अभ्यास करते हैं।', en: 'Trainees there learn the same lesson at the same time, and practise along on their own machines.' },
  sensor: { hi: 'हर मशीन पर एक छोटा सेंसर लगा है। स्क्रीन बताती है कौन-सी मशीन कितने घंटे चली।', en: 'Every machine has a small sensor. The screen shows how many hours each one has run.' },
  growth: { hi: 'नदी के उस पार काम बढ़ा: नए शेड, नई शिफ़्टें, और गाँव के लोगों के लिए नौकरियाँ।', en: 'Across the river, work grew: new sheds, new shifts, and jobs for people from the village.' },
  kids:   { hi: 'अब स्कूल के बच्चे जानते हैं: दसवीं के बाद आईटीआई भी एक रास्ता है।', en: 'Now the school children know: after Class 10, the ITI is a path too.' },
  home:   { hi: 'घर में भी बदलाव आया, धीरे-धीरे।', en: 'Things changed at home too, little by little.' },
};
export const END2 = { hi: 'एक आईटीआई। कई गाँव।', en: 'PM-SETU · One ITI, many villages' };

// sounds: the V2 recording when it exists, else a stand-in from V1's library (assets/story/audio)
const SND = {
  busEngine: ['sfx_bus_engine', 'sfx_tractor'], busDoor: ['sfx_bus_door', null], busHorn: ['sfx_bus_horn', null],
  schoolBell: ['sfx_school_bell', 'sfx_iti_bell'], classRoom: ['amb_classroom', 'amb_workshop'], factory: ['amb_factory', 'amb_workshop'],
};
// the plates the film uses, in order (preloaded as the film starts)
const PLATES_USED = ['window_before', 'bus_window', 'map_board', 'hub_monitor', 'spoke_class', 'spoke_lathe', 'sensor', 'dashboard', 'factory_gate', 'school_gate'];
const PACE = { black: 1800, drone: 5600, road: 3200, busIn: 9, busHold: 1600, chase: 6.5, toITI: 6.5, sensor: 2600, lapse: 5, sprinkle: 400 };
// V2's light, shot by shot: the exposure for the cut (ev) and trims on top of the stop's grade (keys: GRADE0 in index.html).
// The sun can't move (the village is baked at a low ESE morning sun), so the time of day is told by exposure, contrast and
// colour: warm light against cool shade in the morning, plain clean daylight at the ITI and the works, a deeper, cooler dusk.
// Depth comes from the same few things in every recipe: a real black point and log contrast (con/blk), a sky that cools away
// from the sun (sky), less grey haze over the middle distance (fog/dehaze), shade a little cooler than the light (sh/hi),
// and a vignette that holds the eye in the frame. God rays (shaft) only where they help, never as a veil.
// (tested frame by frame: dehaze subtracts a fixed amount of light, so past ~.03 it turns foliage into black cut-outs, and
// contrast past ~.2 crushes the shade; these are the values where trees keep their green and the shade its detail)
const MORNING = { wb: [1.05, 1, .93], sh: [.93, .98, 1.1], hi: [1.12, 1, .86], lsat: 1.25, sat: 1.04, clar: .34,
  con: .18, blk: .01, sky: .75, dehaze: .03, fog: .62, mist: .9, vig: .42, hal: .6, flare: .6, grain: 1.3, bloom: 1.1, shaft: .55 };
const DAY = { wb: [1.02, 1, .96], sh: [.93, .98, 1.1], hi: [1.08, 1, .9], lsat: 1.2, clar: .32,
  con: .18, blk: .01, sky: .55, dehaze: .03, fog: .7, vig: .38, hal: .3, flare: .3, shaft: .25 };
const LIGHT2 = {
  drone:  { ev: 1.0, g: { ...MORNING, nd: .65, fog: .7, vig: .4 } },      // from the air: the haze kept for scale, the sky held down
  road:   { ev: 1.05, g: { ...MORNING } },
  arrive: { ev: 1.05, g: { ...MORNING, hal: .8 } },                        // the headlamps bloom a little in the haze
  chase:  { ev: 1.2, g: { ...MORNING, shaft: .4 } },                       // the street in its own shade: a touch more exposure
  iti:    { ev: 1.0, g: { ...DAY } },                                      // into the sun at the gate: rays down, so it doesn't veil
  works:  { ev: 1.0, g: { ...DAY, fog: .6, dehaze: .05 } },                // across the river: the far bank clear enough to read
  home:   { ev: 1.6, g: { con: .16, blk: .01, vig: .42, sky: .5, sh: [.93, .98, 1.1], hi: [1.1, 1, .88] } },   // on the street stop's own grade
  // dusk by exposure and contrast, not by a veil: ~0.8 stop down, cooler, deeper, the haze thinner so the distance reads
  dusk:   { ev: .58, g: { con: .22, blk: .025, fog: .55, mist: .5, vig: .48, wb: [.93, .97, 1.1] } },
};

export function installStory2(v, S = window.__story) {
  const K = S?.kit; if (!K) throw new Error('story2: the V1 story kit is missing');
  const { THREE, camera, orbit } = v, { st, A, MO, race, wait, fade, black, shot, speak, cut } = K;
  const base2 = new URL('./assets/story2/', import.meta.url).href;
  let PL2 = null, W2 = null, manifest = null; const loops = new Set();   // looping sounds this film started (stopped when it ends)
  const parts = () => { PL2 ||= createPlates2(st, base2, n => (manifestNow.plates || []).includes(n)); W2 ||= createWorld2(v); return { PL2, W2 }; };
  let manifestNow = {};   // story2.json: which recordings, plates and models exist (nothing else is requested)
  const loadManifest = () => manifest ||= fetch(base2 + 'story2.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(m => (manifestNow = m));
  const say = async (id, key) => { const m = await loadManifest(); return speak(id, LINES2[key], (m.vo || []).includes(key) ? base2 + `vo/${key}.m4a` : null); };
  const snd = (k, o) => { const [a, b] = SND[k]; return A.sfx(a, o).then(r => r || (b ? A.sfx(b, o) : null)); };
  const bedOf = k => A.has?.(SND[k][0]) ? SND[k][0] : SND[k][1];

  // a camera that rides with a moving thing (the bus): offset and look point in its own frame (+Z forward, +Y up, metres),
  // eased in so it trails a little, with the same breathing as the handheld operator
  function track(o) {
    cut(); if (o.stop) v.goStop(o.stop, true); if (o.look) v.gradeLook?.(o.look); v.dof?.off();
    const f0 = o.fov || 40; camera.fov = innerWidth < innerHeight ? 2 * Math.atan(Math.tan(f0 * Math.PI / 360) * 1.8) * 180 / Math.PI : f0; camera.updateProjectionMatrix();
    const off = new THREE.Vector3(...o.off), at = new THREE.Vector3(...o.at), P = new THREE.Vector3(), T = new THREE.Vector3(), seed = Math.random() * 50;
    let el = 0, first = true; const O = new THREE.Vector3();
    const inHouse = q => { const x = q.x, y = -q.z; for (const c of v.colliders) if (x > c[0] - .8 && x < c[2] + .8 && y > c[1] - .8 && y < c[3] + .8 && q.y < v.groundAt(x, y) + 13) return true; return false; };
    v.storyCam = dt => {
      el += dt; o.obj.updateMatrixWorld(); P.copy(off).applyMatrix4(o.obj.matrixWorld); T.copy(at).applyMatrix4(o.obj.matrixWorld);
      // o.trail: the operator rides the bus's own route that many metres behind it (before the start, back along the first
      // tangent), at o.height above the road: on a bend the camera keeps to the road instead of cutting the corner through
      // whatever stands inside it (the neem by the shelter), and low enough to pass under the tree crowns
      const R = o.bus?.route; if (o.trail && R) { const d = o.bus.dist - o.trail;
        if (d >= 0) R.c.getPointAt(d / R.len, P); else { R.c.getPointAt(0, P); R.c.getTangentAt(0, O); P.addScaledVector(O, d); }
        P.y += o.height ?? 2.6; }
      // o.fixed [x, y, h]: an operator standing still at that spot (h above the ground), panning to keep the bus framed,
      // looking a little ahead of it (o.lead m) as a camera operator leads a moving subject
      if (o.fixed) { P.copy(v.toThree(o.fixed[0], o.fixed[1], v.groundAt(o.fixed[0], o.fixed[1]) + o.fixed[2]));
        T.set(0, 1.6, o.lead ?? 3).applyMatrix4(o.obj.matrixWorld); }
      // never inside a house: where the wanted spot is in (or within 0.8 m of) a building's footprint and below its roof,
      // slide it in toward the bus until it is clear (a narrow street pulls the operator in close, as it would)
      if (v.colliders) for (let i = 0; i < 12 && inHouse(P); i++) P.lerp(O.setFromMatrixPosition(o.obj.matrixWorld).setY(P.y), .18);
      const k = first ? 1 : 1 - Math.exp(-dt * (o.lag ?? 4)); first = false;
      camera.position.lerp(P, k); orbit.target.lerp(T, k);
      const t = el + seed, H = o.hand ?? .3;
      camera.position.y += H * .02 * Math.sin(t * 1.7) + .01 * Math.sin(t * 6.1);   // road vibration under the operator
      camera.lookAt(orbit.target); camera.rotateZ(H * .004 * Math.sin(t * .6));
    };
    v.storyCam(0);
  }

  // a shot (or a ride) lit by its LIGHT2 recipe: the stop's exposure is set for the cut only (goStop reads it once, then it is
  // put back, so the stop is unchanged for exploring) and the trims land on the cut, not eased in
  function light(o, L, run = shot) {
    const s = v.stops?.[o.stop], ev0 = s?.ev; if (s && L?.ev) s.ev = L.ev;
    try { run(o); } finally { if (s) { if (ev0 === undefined) delete s.ev; else s.ev = ev0; } }
    if (L?.g && v.gradeTo) { Object.assign(v.gradeTo, structuredClone(L.g)); v.applyGrade?.(1); }
  }

  // ---------------------------------------------------------------- the film, beat by beat
  async function film(id) {
    await loadManifest(); const { PL2, W2 } = parts(), E = v.econ;
    PL2.preload(PLATES_USED);
    const models = manifestNow.models || [];
    await W2.loadModels(models);   // the Blender shelter and sheds, when the manifest lists them
    await K.enter(id); W2.makeShelter(); const bus = await W2.makeBus(models.includes('bus'));
    // the finished bridge: the Blender model when it exists (V1's piers hidden meanwhile), else V1's bridge, completed
    if (await W2.makeBridge(models.includes('bridge'))) W2.showBridge(true); else K.bridgeDone();
    await W2.warm();   // V2's shaders compiled under the black, so no shot stalls on its first frame
    W2.clearPath();    // the banana and shrub cards beside the bus's roads, which it would otherwise drive through
    K.onCleanup(() => { W2.reset(); PL2.clear(); end2.classList.remove('on'); for (const l of loops) l.stop?.(.4); loops.clear(); });

    // ============ 0 · pre-dawn: the village from the air, the bridge finished, the roads empty
    A.bed({ amb_birds: .35, amb_wind: .2, amb_river: .15 }, 1.6); A.dawn(.35);
    A.sfx('sfx_rooster', { gain: .35, pan: -.4, at: .5 });
    await wait(id, PACE.black);
    A.music('music_morning', { gain: .45, fade: 3, loop: true });
    light({ look: 'dawn', stop: 'riverbank', drone: true, p: [80, -30, 6], pc: [55, -60, 14], p2: [20, -120, 28], t: [-10, -60, 2], t2: [-12, -150, 0], fov: 46, dur: 7 }, LIGHT2.drone);
    black(false); await wait(id, PACE.drone);

    // ============ 1 · the distance: the empty road out of the village; her face in the window at home
    A.bed({ amb_birds: .4, amb_wind: .22 }, .6);
    light({ look: 'dawn', stop: 'riverbank', p: [-14.5, -138, 1.6], t: [-11, -200, 1.4], p2: [-14.3, -138.4, 1.6], fov: 30, hand: .35, dur: 6 }, LIGHT2.road);
    await wait(id, PACE.road);
    if (await PL2.show('window_before', { fade: 300 })) { await say(id, 'far'); PL2.hide(300); await wait(id, 300); }

    // ============ 2 · the bus: headlights in the haze, pulling in at the shelter; then riding with it up the street
    const ap = await snd('busEngine', { gain: .3, loop: true, fadeIn: 3 }); if (ap) loops.add(ap); W2.lights(bus, true);
    light({ look: 'dawn', stop: 'riverbank', p: [-5.6, -128.5, 1.1], t: [-13.5, -152, 1.7], p2: [-5.7, -128.2, 1.15], fov: 32, hand: .3, dur: PACE.busIn + 3, focus: bus.grp, ap: .6 }, LIGHT2.arrive);
    await race(id, W2.drive(bus, W2.ROUTES.arrive, PACE.busIn, { start: false }));
    snd('busDoor', { gain: .5 }); await wait(id, PACE.busHold);
    snd('busHorn', { gain: .25, pan: -.2 });
    W2.drive(bus, W2.ROUTES.depart, PACE.chase + 5.4, { stop: false });   // 102 m at the same 8.6 m/s as before
    // standing on the open ground west of the village as the bus rounds the corner from the shelter and comes up the track
    // behind the houses, the camera panning with it (found by a line-of-sight search: the bus in view for 90% of the move,
    // 10-33 m away, the bamboo clump in the near foreground). A camera riding with the bus scraped walls and banana leaves.
    light({ obj: bus.grp, bus, fixed: [-39.5, -124.5, 1.7], lead: 4, off: [0, 0, 0], at: [0, 1.6, 4], fov: 36, lag: 3, hand: .35, look: 'dawn', stop: 'street' }, LIGHT2.chase, track);
    A.bed({ amb_birds: .3, amb_wind: .3 }, .8); A.music('music_hope', { gain: .5, fade: 3 });
    await wait(id, PACE.chase * 1000);
    if (await PL2.show('bus_window', { fade: 250 })) { ap?.stop?.(1.2); await say(id, 'bus'); PL2.hide(300); }

    // ============ 3 · the hub: the bus at the ITI's gate; the map on the notice board; the class going out on camera
    A.bed({ amb_birds: .3, amb_wind: .15 }, .5); W2.lights(bus, false);
    light({ look: 'day', stop: 'iti', p: [-60.5, -9.6, 1.7], t: [-40, -15, 1.6], p2: [-60.2, -9.9, 1.7], fov: 36, hand: .4, dur: PACE.toITI + 2, focus: bus.grp, ap: .5 }, LIGHT2.iti);
    await race(id, W2.drive(bus, W2.ROUTES.toITI, PACE.toITI, { start: false }));
    A.sfx('sfx_iti_bell', { gain: .35, pan: -.2 });
    await PL2.show('map_board', { fade: 300 }); A.space(.35, .5); A.bed({ [bedOf('classRoom')]: .12 }, .8);
    await say(id, 'hub');
    await PL2.show('hub_monitor', { fade: 0 }); await wait(id, 2600);

    // ============ 4 · the spoke: the lens cuts to a TV far away showing the same class; a trainee practising along
    A.sfx('sfx_whoosh', { gain: .2 }); A.muffle(3200, .2);   // the classroom now heard through a TV speaker
    await PL2.show('spoke_class', { fade: 0 }); await say(id, 'spoke'); A.muffle(20000, .6);
    await PL2.show('spoke_lathe', { fade: 250 }); A.sfx('sfx_spindle', { gain: .25 }); await wait(id, 2600);

    // ============ 5 · sensors and the screen: the LED on the machine, then the workshop's wall TV
    A.bed({ amb_workshop: .25 }, .5);
    await PL2.show('sensor', { fade: 0 }); A.sfx('sfx_servo', { gain: .15, pan: .3 }); await wait(id, PACE.sensor);
    await PL2.show('dashboard', { fade: 0 }); await say(id, 'sensor'); await wait(id, 600);

    // ============ 6 · the works grows across the river (days in seconds), then shift change at the gate
    PL2.hide(0); A.space(0, .4); A.bed({ amb_river: .4, amb_wind: .2, amb_birds: .2 }, .6); A.music('music_hope', { gain: .6, fade: 2 });
    light({ look: 'day', stop: 'riverbank', p: [44, 96, 4.5], t: [168, 136, 6], p2: [44, 94, 5.5], fov: 30, hand: 0, dur: PACE.lapse + 6 }, LIGHT2.works);
    W2.growSheds(PACE.lapse); if (v.clouds) v.clouds.speed = 70;
    for (const at of [.4, 1.8, 3.2]) A.sfx('sfx_construction', { gain: .18, pan: .4, at });
    await wait(id, PACE.lapse * 1000 + 300); if (v.clouds) v.clouds.speed = 1;
    { const line = say(id, 'growth'); await wait(id, 1800); await PL2.show('factory_gate', { fade: 400 }); A.bed({ [bedOf('factory')]: .15, amb_wind: .1 }, .6); await line; }

    // ============ 7 · after school: the bell, the gate, the painted wall
    snd('schoolBell', { gain: .4 }); await wait(id, PACE.sprinkle);
    await PL2.show('school_gate', { fade: 0 }); A.bed({ amb_birds: .35, amb_wind: .12 }, .4); await say(id, 'kids');

    // ============ 8 · home, lightly: one shot of the house further along, one line
    PL2.hide(0);
    if (E?.available) { E.setStage(3); const s = E.SHOTS.lane;
      light({ look: 'dawn', stop: 'street', p: [s.p[0], s.p[1], 1.55], t: [s.t[0], s.t[1], 1.7], p2: [s.p[0] - .4, s.p[1] - .4, 1.55], fov: 38, hand: .4, dur: 8 }, LIGHT2.home);
      await say(id, 'home'); }

    // ============ 9 · dusk: the bus comes home over the bridge, headlights on; the end card
    W2.lights(bus, true); W2.bridgeLights(true);
    A.bed({ amb_river: .45, amb_crickets: .2, amb_wind: .1 }, 1.2);
    { const up = (x, y, z) => z - v.groundAt(x, y);   // heights above the ground for an absolute level (the road on the deck is at 6.0)
      // from the village bank beside the approach: the bridge in three-quarter elevation, piers and girders, the bus crossing
      light({ look: 'ghat', stop: 'piers', p: [30, 24, up(30, 24, 8.6)], t: [90, 62, up(90, 62, 6.2)], p2: [29.2, 23.2, up(29.2, 23.2, 9.6)], fov: 44, hand: .2, dur: 16, focus: bus.grp, ap: .4 }, LIGHT2.dusk); }
    const home = W2.drive(bus, W2.ROUTES.bridge, 14, { start: false, stop: true }); snd('busEngine', { gain: .2, fadeIn: 1 });
    await race(id, home); await wait(id, 1500);
    endCard2();
  }

  // ---------------------------------------------------------------- V2's end card
  const end2 = document.createElement('div'); end2.className = 'st-end st-end2';
  end2.innerHTML = `<h2>${END2.hi}</h2><p>${END2.en}</p><div><button class="p" data-a="explore" type="button">Explore yourself</button><button data-a="again" type="button">Watch story 2 again</button><button data-a="v1" type="button">Watch story 1</button></div>`;
  st.appendChild(end2);
  function endCard2() { end2.classList.add('on'); st.classList.add('ended'); }
  end2.addEventListener('click', e => { const a = e.target.dataset?.a;
    if (a === 'explore') { K.cleanup(); v.goStop('riverbank', true); }
    else if (a === 'again') play();
    else if (a === 'v1') { setMode(1); S.play(); } });

  // ---------------------------------------------------------------- the V1 / V2 switch beside the story button
  const css = document.createElement('style');
  css.textContent = `#ui .sv{display:inline-flex;pointer-events:auto;border:1px solid rgba(255,255,255,.14);border-radius:999px;background:rgba(18,17,15,.55);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);padding:2px}
    #ui .sv button{background:none;border:0;padding:8px 11px;font:600 12px/1 Inter,system-ui,sans-serif;letter-spacing:.04em;color:rgba(242,239,233,.7);border-radius:999px}
    #ui .sv button[aria-pressed=true]{background:rgba(255,122,26,.28);color:#fff}
    body.story #ui .sv{display:none}`;
  document.head.appendChild(css);
  const sw = document.createElement('div'); sw.className = 'sv'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Which story');
  sw.innerHTML = '<button type="button" data-v="1" title="Story 1: Ravi and the bridge">V1</button><button type="button" data-v="2" title="Story 2: one ITI, many villages">V2</button>';
  const KEY = 'pm-setu-story';
  let mode = /[?&]story=v?2\b/.test(location.search) ? 2 : +(localStorage.getItem(KEY) || 1) === 2 ? 2 : 1;
  function setMode(m) { mode = m; try { localStorage.setItem(KEY, String(m)); } catch (e) {}
    sw.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === m)));
    K.btn.textContent = m === 2 ? '▶ Watch story 2' : '▶ Watch the story'; }
  sw.addEventListener('click', e => { const m = +e.target.dataset?.v; if (m) setMode(m); });
  K.btn.after(sw); setMode(mode);
  const v1Click = K.btn.onclick;
  K.btn.onclick = () => { A.init(); if (mode === 2) play(); else v1Click(); };

  function play() { return K.runFilm(film); }
  window.__story2 = { play, setMode, get mode() { return mode; }, LINES: LINES2, parts, track, missing: () => parts().PL2.missing() };
  return window.__story2;
}

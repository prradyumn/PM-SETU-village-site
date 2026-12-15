// PM-SETU ITI lab: a liquid portal out of the village, a splat dollhouse that prints itself,
// and a travelling sheet of water that turns the old workshop into the new one.
// Built on Gaussian-Splat-Lite (Apache-2.0, see CREDITS.txt) with its own three.js 0.187 build.
import {
  THREE, OrbitControls, GaussianSplatRenderer, SplatMesh,
  SplatEdit, SplatEditSdf, SplatEditSdfType, SplatEditRgbaBlendMode, GLTFLoader,
} from './gsl_bundle.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';   // standalone, no three.js import
import { loadStudent } from './student.js';
import { makeGlassPortal } from './portal.js';
import { labFX } from './labfx.js';

const ROOM = { x0: -6.25, x1: 6.25, z0: -5.25, z1: 5.25, h: 4.2, cut: 3.0 };
const SAFFRON = { r: 1.0, g: 0.42, b: 0.04 };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// shared GLSL: the dark studio the dollhouse floats in, and the lab picture composited over it
const STUDIO_GLSL = `
  uniform sampler2D tLab; uniform vec2 uRes;
  vec3 studio(vec2 uv){
    vec2 p = (uv - vec2(0.5, 0.58)) * vec2(uRes.x / uRes.y, 1.0);
    return mix(vec3(0.0105, 0.0095, 0.0080), vec3(0.0014, 0.0013, 0.0012), smoothstep(0.0, 1.05, length(p)));
  }
  vec3 labAt(vec2 uv){ vec4 l = texture2D(tLab, uv); return l.rgb + studio(uv) * (1.0 - l.a); }
`;

export async function open({ host, onExit, onProgress, startState = 'old', entry = 'fade', bg = null, ktx2 = null }) {
  // ---------------------------------------------------------------- shell
  const off = new Set((new URLSearchParams(location.search).get('off') || '').split(','));
  const wetContact = {value: new THREE.Vector2(0, 0)};
  const mobile = matchMedia('(pointer:coarse) and (max-width:1000px)').matches;
  const root = document.createElement('div');
  root.style.cssText = 'position:fixed;inset:0;z-index:50;opacity:0;transition:opacity .9s ease;background:#080807';
  // until the first lab frame is drawn, show the village snapshot so the hand-off never flashes black
  if (entry === 'portal' && bg) {
    try { const u = bg instanceof HTMLCanvasElement ? bg.toDataURL('image/jpeg', 0.9) : bg.src; if (u) root.style.background = `#080807 url(${u}) center / cover no-repeat`; } catch (e) {}
  }
  // walked in through the village portal: we arrive inside its light, and the lab clears out of it like water off a lens
  const GLOW = 'radial-gradient(circle at 50% 46%, #d6f1ff 0%, #6fb4d6 38%, #0d1311 78%)';
  if (entry === 'step') { root.style.background = GLOW; root.style.transition = 'none'; root.style.opacity = 1; }
  (host || document.body).appendChild(root);
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: !!window.__labRender });
  // resolution tiers, chosen like the village's: full Retina while the frame rate holds the screen's refresh cap
  const PRS = [...new Set([2, 1.6, 1.3, 1].map(k => Math.min(devicePixelRatio, mobile ? 1 : k)))];
  const pin = new URLSearchParams(location.search).get('labtier');
  let prTier = pin !== null ? Math.min(PRS.length - 1, +pin || 0) : 0;
  renderer.setPixelRatio(PRS[prTier]);
  const sound = window.__v?.aaa?.sound;              // the village's ambience: the lab hums, footsteps sound on its floor
  renderer.setSize(innerWidth, innerHeight);
  renderer.localClippingEnabled = true;
  renderer.transmissionResolutionScale = .5;   // the exit portal's glass: half-size refraction target (three.js r171+)
  renderer.domElement.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%';   // CSS size, or a Retina canvas shows at 2x and only its top-left quarter is seen
  root.appendChild(renderer.domElement);
  if (entry === 'step') renderer.domElement.style.opacity = 0;
  const ui = document.createElement('div'); ui.className = 'lab-ui';
  ui.innerHTML = `
    <div class="lab-title"><h1>Old ITI workshop</h1><p>A well-kept conventional turner and fitter workshop today</p></div>
    <div class="lab-bar"></div>`;
  root.appendChild(ui);
  if ((entry === 'portal' && bg) || entry === 'step') ui.classList.add('off');   // buttons appear once the portal has delivered you
  const css = document.createElement('style');
  css.textContent = `
    .lab-title{position:absolute;left:26px;top:22px;pointer-events:none;color:#f2efe9;font-family:Inter,system-ui,sans-serif}
    .lab-title h1{margin:0;font:600 15px/1.2 Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;transition:opacity .4s}
    .lab-title p{margin:5px 0 0;font:400 12px/1.4 Inter,system-ui,sans-serif;opacity:.7}
    .lab-bar{position:absolute;left:0;right:0;bottom:22px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap;padding:0 12px}
    .lab-bar button{background:rgba(18,17,15,.55);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.14);color:#f2efe9;font:500 13px/1 Inter,system-ui,sans-serif;padding:11px 15px;border-radius:999px;cursor:pointer;min-height:40px}
    .lab-bar button:hover{background:rgba(30,28,25,.8)} .lab-bar button.on{border-color:#ff9a3d;background:rgba(255,121,0,.18)}
    .lab-bar button:disabled{opacity:.45;cursor:default}
    .lab-hint{position:absolute;left:50%;bottom:74px;transform:translateX(-50%);padding:9px 16px;border-radius:10px;background:rgba(10,14,13,.55);backdrop-filter:blur(8px);color:#f5f0e6;font:500 13px/1.45 Inter,system-ui,sans-serif;text-align:center;pointer-events:none}
    .lab-ui{transition:opacity .8s} .lab-ui.off{opacity:0;pointer-events:none}
    .lab-prompt{position:absolute;left:50%;bottom:142px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:8px 14px 8px 8px;border-radius:999px;background:rgba(10,14,13,.6);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.16);color:#f5f0e6;font:500 13px/1 Inter,system-ui,sans-serif;cursor:pointer;transition:opacity .25s,transform .25s}
    .lab-prompt kbd{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:7px;background:#f5f0e6;color:#141210;font:700 12px/1 Inter,system-ui,sans-serif}
    .lab-prompt.hide{opacity:0;transform:translate(-50%,8px);pointer-events:none}
    .lab-card{position:absolute;right:24px;top:50%;width:min(340px,calc(100vw - 48px));transform:translateY(-50%);padding:20px 22px;border-radius:16px;background:rgba(14,16,15,.72);backdrop-filter:blur(16px) saturate(1.2);-webkit-backdrop-filter:blur(16px) saturate(1.2);border:1px solid rgba(255,255,255,.14);color:#f2efe9;font:400 13.5px/1.55 Inter,system-ui,sans-serif;transition:opacity .3s,transform .3s}
    .lab-card.hide{opacity:0;transform:translate(16px,-50%);pointer-events:none}
    .lab-card small{display:block;font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#ff9a3d;margin-bottom:8px}
    .lab-card h2{margin:0 0 8px;font:600 18px/1.25 Inter,system-ui,sans-serif}
    .lab-card p{margin:0}
    .lab-card .next{margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.12)}
    .lab-card .next b{display:block;font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;opacity:.7;margin-bottom:6px}
    @media (max-width:700px){.lab-card{top:auto;bottom:140px;right:50%;transform:translateX(50%)}.lab-card.hide{transform:translate(50%,12px)}}
    body.render .lab-title,body.render .lab-bar{display:none}
    body.story .lab-bar,body.story .lab-hint,body.story .lab-prompt{display:none}`;
  root.appendChild(css);
  const titleEl = ui.querySelector('h1'), subEl = ui.querySelector('p'), bar = ui.querySelector('.lab-bar');

  // ---------------------------------------------------------------- render target for the lab picture
  const size = new THREE.Vector2();
  const rtLab = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, samples: mobile ? 0 : 4 });
  const resUniforms = [];
  const uRes = () => { const u = { value: new THREE.Vector2(1, 1) }; resUniforms.push(u); return u; };
  function resizeTargets() {
    renderer.getDrawingBufferSize(size); rtLab.setSize(size.x, size.y);
    for (const u of resUniforms) u.value.copy(size);
  }

  // ---------------------------------------------------------------- lab scene
  const scene = new THREE.Scene();
  const fx = labFX(THREE, { renderer, scene });      // machines at work, window light, reflections, grade per room (labfx.js)
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.05, 400);
  const splats = new GaussianSplatRenderer({ renderer });
  scene.add(splats);

  const plinth = (() => {     // diorama plinth: soft pale disc under the room, like a studio turntable
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(232,226,216,0.9)'); gr.addColorStop(0.45, 'rgba(205,198,186,0.45)'); gr.addColorStop(1, 'rgba(180,170,155,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshBasicMaterial({ map: t, color: 0x4a4744, transparent: true, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.03; disc.renderOrder = -1; scene.add(disc);
    return disc;
  })();
  const sheetMat = new THREE.ShaderMaterial({   // scan sheet: a faint glowing grid that travels with the build front
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uA: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uA, uT; varying vec2 vUv;
      void main(){
        vec2 e = min(vUv, 1.0 - vUv); float edge = smoothstep(0.0, 0.08, min(e.x, e.y));
        float grid = max(smoothstep(0.96, 1.0, abs(sin(vUv.x * 60.0))), smoothstep(0.96, 1.0, abs(sin(vUv.y * 48.0)))) * 0.35;
        float shimmer = 0.75 + 0.25 * sin(uT * 6.0 + vUv.x * 20.0);
        gl_FragColor = vec4(vec3(1.0, 0.52, 0.12) * (0.10 + grid) * shimmer * edge * uA, 1.0);
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sheetMat); sheet.frustumCulled = false; sheet.visible = false; scene.add(sheet);

  // ---------------------------------------------------------------- labs: baked rooms + splat particles
  const box = (cx, cy, cz, hx, hy, hz, sdfOpts) => {
    const s = new SplatEditSdf(Object.assign({ type: SplatEditSdfType.BOX }, sdfOpts));
    s.position.set(cx, cy, cz); s.scale.set(hx, hy, hz); return s;
  };
  // The room itself is the original baked mesh (sharp textures); the splats only appear as the band of light
  // particles at the front of a build or sweep, where the room is "printing" into existence.
  let cutK = 1;
  const EMISSIVE = { tube: 0xf2fbff, tube_dim: 0x7d898f, led_panel: 0xffffff, lamp_green: 0x5cff8a, lamp_amber: 0xffb340, bms_led: 0x66e0ff, cnc_inside: 0xeef6ff, bulb: 0xffc070 };
  const EMIT_GAIN = { tube: 2.2, led_panel: 1.8, lamp_green: 2.5, lamp_amber: 1.6, bms_led: 2, cnc_inside: 1.6, bulb: 2.6 };
  const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const texCache = {};
  async function fetchBin(u) {          // gzip'd binaries; works whether or not the host already decompressed them
    const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status);
    let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return b;
  }
  function glbJson(b) {               // the JSON chunk of a GLB, read before parsing so textures can load alongside the geometry
    const dv = new DataView(b.buffer, b.byteOffset), n = dv.getUint32(12, true);
    return JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + n)));
  }
  // big baked textures arrive GPU-compressed (KTX2) through the village's loader; the transcoded data is re-wrapped in this
  // bundle's three.js classes (formats are plain GL enums, the same in both). Everything else, and the fallback: WebP.
  function loadTex(uri, useKtx, webp) {
    return texCache[uri] ||= (async () => {
      if (useKtx && ktx2) {
        try {
          const k = await ktx2.loadAsync(`lab/mesh/${uri.replace(/\.jpg$/, '.ktx2')}`);
          if (k.isCompressedTexture) {
            const t = new THREE.CompressedTexture(k.mipmaps, k.image.width, k.image.height, k.format, k.type);
            t.colorSpace = THREE.SRGBColorSpace; t.minFilter = k.minFilter; t.magFilter = THREE.LinearFilter;
            t.generateMipmaps = false; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true;
            return t;
          }
        } catch (e) { console.warn('ktx2 fallback', uri, e); }
      }
      const r = await fetch(`lab/mesh/${webp ? uri.replace(/\.jpg$/, '.webp') : uri}`); if (!r.ok) throw new Error(uri + ' ' + r.status);
      const img = new Image(); img.src = URL.createObjectURL(await r.blob()); await img.decode();
      const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
      return t;
    })();
  }
  async function loadRoom(name, L) {
    // geometry: meshopt-compressed GLB (tools/build.mjs); extras carry material -> texture uri and which textures have KTX2
    const glb = await fetchBin(`lab/mesh/${name}.bin`);
    const { texOf, ktx2: ktxList = [] } = glbJson(glb).extras || {};
    const uris = [...new Set(Object.values(texOf).flatMap(t => [t.map, t.emit]).filter(Boolean))];
    // small textures with no text on them are GPU-compressed too (tools/build.mjs, same rule); a missing file falls back to JPG
    // everything else arrives as WebP (a third of the JPG), except the window glow, which WebP makes bigger
    const jpgOnly = new Set(Object.entries(texOf).filter(([k]) => /^window_plate/.test(k)).flatMap(([, t]) => [t.map, t.emit]));
    for (const [k, t] of Object.entries(texOf)) if (/^(BAKED_metal|BAKED_outside|BAKED_sign_floor_arrow)/.test(k) && t.map && !ktxList.includes(t.map)) ktxList.push(t.map);
    const [tex, gltf] = await Promise.all([
      Promise.all(uris.map(async u => [u, await loadTex(u, ktxList.includes(u), !jpgOnly.has(u))])).then(Object.fromEntries),
      gltfLoader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), './'),
    ]);
    const planes = [L.clip, L.cutPlane];
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      if (/^(floor_mat|S_floor_arrow)/.test(o.name)) o.position.y += /mat/.test(o.name) ? 0.008 : 0.007;
      const src = o.material, mn = (src.name || '').replace(/\.\d+$/, ''), tx = texOf[src.name] || {};
      const baked = tex[tx.map], emitMap = tex[tx.emit];
      let m;
      if (mn === 'BAKED_metal') {
        m = new THREE.MeshBasicMaterial({ color: new THREE.Color(name === 'before' ? 0x8f8a84 : 0xc4c8cc).multiplyScalar(0.92) });
        if (baked) { const ao = baked.clone(); ao.colorSpace = THREE.NoColorSpace; ao.needsUpdate = true; m.aoMap = ao; }
      } else if (mn.startsWith('BAKED_')) {
        m = new THREE.MeshBasicMaterial({ map: baked });
        if (mn === 'BAKED_ceiling' && name === 'after') m.color.setScalar(1.15);
      } else if (EMISSIVE[mn] !== undefined) {
        m = new THREE.MeshBasicMaterial({ color: new THREE.Color(EMISSIVE[mn]).multiplyScalar(EMIT_GAIN[mn] || 1) });
      } else if (['screen', 'cnc_screen', 'vr_screen', 'window_plate'].includes(mn)) {
        const g = mn === 'window_plate' ? 1.15 : 1.05;
        m = new THREE.MeshBasicMaterial({ map: emitMap || baked, color: new THREE.Color(g, g, g) });
      } else if (mn === 'window_glass') {
        m = new THREE.MeshBasicMaterial({ color: name === 'before' ? 0xcfc6ad : 0xffffff, transparent: true, opacity: name === 'before' ? 0.34 : 0.1, depthWrite: false });
      } else if (mn === 'machine_window') {
        m = new THREE.MeshBasicMaterial({ color: 0x0c1216, transparent: true, opacity: 0.82 });
      } else m = new THREE.MeshBasicMaterial({ color: 0x888888 });
      if (/^(floor_mat|S_floor_arrow)/.test(o.name)) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      if (mn.startsWith('BAKED_') && !off.has('wetContact')) {
        m.onBeforeCompile = sh => {
          sh.uniforms.uWetContact = wetContact;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wetWorld;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nwetWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uWetContact; varying vec3 wetWorld;')
            .replace('#include <opaque_fragment>', `
              float seam = abs(wetWorld.x-uWetContact.x);
              float light = (1.-smoothstep(.025,.50,seam))*uWetContact.y;
              float ripple = .5+.5*cos(wetWorld.z*10.+sin(wetWorld.x*8.+wetWorld.y*4.));
              outgoingLight += vec3(.13,.19,.16)*light*(.35+.65*ripple*ripple);
              #include <opaque_fragment>`);
        };
      }
      m.name = mn; m.side = src.side; m.clippingPlanes = planes; o.material = m;
      if (mn === 'BAKED_outside' || mn === 'window_plate') L.outside.push(o);
    });
    L.room.add(gltf.scene); setCut(cutK);
    fx.attach(name, gltf.scene, L);
  }
  function makeLab(name) {
    const mesh = new SplatMesh({ url: `lab/${name}/meta.json` });
    // two hide boxes bound the band of particles that is visible; outside it the splats are off
    const hide = new SplatEdit({ rgbaBlendMode: SplatEditRgbaBlendMode.MULTIPLY_RGBA, softEdge: 0.16 });
    const hideA = box(0, 50, 0, 40, 40, 40, { opacity: 0 }), hideB = box(0, 0, 0, 40, 40, 40, { opacity: 0 }); hide.add(hideA, hideB);
    const cut = new SplatEdit({ rgbaBlendMode: SplatEditRgbaBlendMode.MULTIPLY_RGBA, softEdge: 0.05 });
    const cutTop = box(0, ROOM.cut + 20, 0, 30, 20, 30, { opacity: 0 });
    const cutWin = box(ROOM.x0 - 20.15, 0, 0, 20, 30, 30, { opacity: 0 });
    cut.add(cutTop, cutWin);
    const glow = new SplatEdit({ rgbaBlendMode: SplatEditRgbaBlendMode.ADD_RGBA, softEdge: 0.22 });
    const glowBox = box(0, -50, 0, 0.01, 0.01, 0.01, { color: SAFFRON }); glow.add(glowBox);
    mesh.add(hide, cut, glow);
    const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4), cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
    const room = new THREE.Group();
    const L = { mesh, hideA, hideB, cutTop, cutWin, glowBox, clip, cutPlane, room, outside: [] };
    L.ready = loadRoom(name, L).then(() => { L.loadedRoom = true; });
    return L;
  }
  const labs = { old: makeLab('before'), neu: makeLab('after') };
  scene.add(labs.old.mesh, labs.neu.mesh, labs.old.room, labs.neu.room);
  const show = (L, v) => { L.mesh.visible = v; L.room.visible = v; };
  show(labs.neu, false);
  let loaded = 0; const prog = () => onProgress && onProgress(++loaded / 4);
  for (const L of Object.values(labs)) { L.mesh.initialized.then(prog); L.ready.then(prog); }
  labs.neu.ready.then(() => setTimeout(() => labs.neu.capture?.(), 400));   // the new lab's reflections: one cube capture

  // ---------------------------------------------------------------- reveal helpers
  const BAND = 0.55;
  function setBuild(L, h, glowAmt) {         // vertical build: solid room below h, a band of light particles just above it
    L.hideA.position.set(0, h + BAND + 30, 0); L.hideA.scale.set(40, 30, 40);
    L.hideB.position.set(0, h - 0.04 - 30, 0); L.hideB.scale.set(40, 30, 40);
    L.glowBox.position.set(0, h, 0); L.glowBox.scale.set(ROOM.x1 + 0.5, 0.07 * glowAmt + 0.001, ROOM.z1 + 0.5);
    L.clip.normal.set(0, -1, 0); L.clip.constant = h; L.mesh.visible = L.room.visible;
  }
  function setSweep(L, s, side, glowAmt, band = true) {   // side = +1: the room is solid where x < s (-1 mirrors it)
    const w = band ? 0.4 : 0;
    L.hideA.position.set(s + side * (w + 30), 0, 0); L.hideA.scale.set(30, 40, 40);
    L.hideB.position.set(s - side * (30 + 0.02), 0, 0); L.hideB.scale.set(30, 40, 40);
    L.glowBox.position.set(s, ROOM.h / 2, 0); L.glowBox.scale.set(0.05 * glowAmt + 0.001, ROOM.h, ROOM.z1 + 0.5);
    L.clip.normal.set(-side, 0, 0); L.clip.constant = side * s; L.mesh.visible = L.room.visible;
  }
  function settle(L) {                       // finished: crisp room only, particles off
    L.hideA.position.set(0, 0, 0); L.hideA.scale.set(60, 60, 60); L.hideB.position.set(0, 0, 0); L.hideB.scale.set(60, 60, 60);
    L.glowBox.position.set(0, -50, 0); L.clip.normal.set(0, -1, 0); L.clip.constant = 1e4;
    L.mesh.visible = false;                  // nothing of the particles shows now: stop sorting and drawing them
  }
  function setCut(k) {                       // k = 1 dollhouse (cut), 0 full room
    cutK = k;
    for (const L of Object.values(labs)) {
      L.cutTop.position.y = lerp(ROOM.cut + 20, ROOM.h + 40, 1 - k);
      L.cutWin.scale.set(k > 0.02 ? 20 : 0.0001, 30, 30);
      L.cutPlane.constant = lerp(ROOM.cut, ROOM.h + 40, 1 - k);
      for (const o of L.outside) o.visible = k <= 0.02;
    }
    plinth.material.opacity = k;
  }

  // ---------------------------------------------------------------- ripple simulation (GPU height field, ping-pong)
  // One small water surface drives the portal membrane, the splash as you pass through it, and the liquid curtain.
  const SIM_N = mobile ? 128 : 256, SIM_RATE = 60;
  const simRT = [0, 1].map(() => new THREE.WebGLRenderTarget(SIM_N, SIM_N, { type: THREE.HalfFloatType, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const simMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tPrev: { value: null }, uTexel: { value: new THREE.Vector2(1 / SIM_N, 1 / SIM_N) }, uDrops: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
                uDamp: { value: 0.986 }, uReset: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tPrev; uniform vec2 uTexel; uniform vec4 uDrops[4]; uniform float uDamp, uReset; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tPrev, vUv) * (1.0 - uReset);
        float avg = (texture2D(tPrev, vUv - vec2(uTexel.x, 0.0)).r + texture2D(tPrev, vUv + vec2(uTexel.x, 0.0)).r +
                     texture2D(tPrev, vUv - vec2(0.0, uTexel.y)).r + texture2D(tPrev, vUv + vec2(0.0, uTexel.y)).r) * 0.25 * (1.0 - uReset);
        c.g += (avg - c.r) * 2.0; c.g *= uDamp; c.r += c.g; c.r *= 0.9985;
        for (int i = 0; i < 4; i++) {
          vec4 d = uDrops[i]; if (d.w == 0.0) continue;
          float r = max(0.0, 1.0 - length(vUv - d.xy) / d.z);
          c.r += (0.5 - cos(r * 3.14159265) * 0.5) * d.w;
        }
        gl_FragColor = vec4(c.rg, 0.0, 1.0);
      }`,
  });
  const simScene = new THREE.Scene(); simScene.add(new THREE.Mesh(quadGeo, simMat));
  const sim = { i: 0, steps: 0, queue: [], tex: () => simRT[sim.i].texture };
  sim.drop = (x, y, r, s) => sim.queue.push([x, y, r, s]);
  sim.step = (n = 1) => {
    const prevRT = renderer.getRenderTarget();
    for (let k = 0; k < n; k++) {
      const D = simMat.uniforms.uDrops.value;
      for (let j = 0; j < 4; j++) { const q = sim.queue.shift(); if (q) D[j].set(q[0], q[1], q[2], q[3]); else D[j].set(0, 0, 1, 0); }
      simMat.uniforms.tPrev.value = simRT[sim.i].texture; sim.i ^= 1;
      renderer.setRenderTarget(simRT[sim.i]); renderer.render(simScene, orthoCam);
      simMat.uniforms.uReset.value = 0; sim.steps++;
    }
    renderer.setRenderTarget(prevRT);
  };
  sim.reset = () => { simMat.uniforms.uReset.value = 1; sim.queue.length = 0; sim.step(2); sim.steps = 0; };
  const SIM_GLSL = `
    uniform sampler2D tSim;
    float simH(vec2 u){ return texture2D(tSim, u).r; }
    vec2 simGrad(vec2 u){ float e = 1.5 / ${SIM_N}.0; return vec2(simH(u - vec2(e, 0.0)) - simH(u + vec2(e, 0.0)), simH(u - vec2(0.0, e)) - simH(u + vec2(0.0, e))); }
  `;

  // ---------------------------------------------------------------- liquid curtain (old -> new)
  const curtainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    uniforms: { tLab: { value: rtLab.texture }, tSim: { value: null }, uRes: uRes(), uA: { value: 0 }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW, vN;
      void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
                   gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: STUDIO_GLSL + SIM_GLSL + `
      uniform float uA, uT; varying vec2 vUv; varying vec3 vW, vN;
      void main(){
        vec2 uv = gl_FragCoord.xy / uRes;
        // a sheet of water falling slowly: flowing vertical waves plus the simulated ripples
        float flow = sin(vW.y * 3.1 + uT * 2.4 + sin(vW.z * 1.3 + uT * 0.7) * 1.6) * 0.5 + sin(vW.z * 5.3 - vW.y * 1.7 + uT * 1.9) * 0.3;
        vec2 g = clamp(simGrad(vUv) * 0.6, -0.035, 0.035) + vec2(cos(vW.z * 5.3 - vW.y * 1.7 + uT * 1.9) * 0.008, cos(vW.y * 3.1 + uT * 2.4) * 0.012);
        float dist = max(0.6, length(cameraPosition - vW) * 0.3);
        vec2 o = g / dist * 0.6;
        vec3 c = vec3(labAt(uv + o * 1.0).r, labAt(uv + o * 1.06).g, labAt(uv + o * 1.12).b);
        // soft, living edges: no frame, the sheet thins out and breaks up at its borders
        vec2 e = min(vUv, 1.0 - vUv) * vec2(11.1, 4.7);
        float edgeN = sin(vW.y * 4.0 + uT * 3.0) * 0.08 + sin(vW.z * 3.0 - uT * 2.2) * 0.06 + flow * 0.05;
        float body = smoothstep(0.0, 0.55, min(e.x, e.y) + edgeN);
        // light: water sheen, a bright meniscus near the edges, sun glints on the crests
        vec3 V = normalize(cameraPosition - vW);
        vec3 N3 = normalize(vN * sign(dot(vN, V)) + vec3(0.0, g.y, g.x) * 4.0);
        float fres = pow(1.0 - abs(dot(V, N3)), 4.0);
        vec3 H = normalize(V + normalize(vec3(0.3, 0.8, 0.4)));
        float spec = pow(max(dot(N3, H), 0.0), 90.0);
        float men = (1.0-smoothstep(0.0, 0.55, abs(min(e.x, e.y) + edgeN - 0.18))) * body;
        c = c * vec3(0.96, 0.985, 1.0) + vec3(0.9, 0.95, 1.0) * (fres * 0.3 + men * 0.12) + vec3(1.0, 0.96, 0.9) * spec * 0.45;
        gl_FragColor = vec4(c, uA * body);
        #include <colorspace_fragment>
      }`,
  });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.z1 * 2 + 0.6, ROOM.h + 0.5, 1, 1), curtainMat);
  curtain.rotation.y = Math.PI / 2; curtain.visible = false; curtain.frustumCulled = false;
  const glassScene = new THREE.Scene(); glassScene.add(curtain);

  // ---------------------------------------------------------------- final composite (studio + lab + the splash after you pass through)
  const compMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tLab: { value: rtLab.texture }, tSim: { value: null }, uRes: uRes(), uFluid: { value: 0 }, uT: { value: 0 }, ...fx.gradeU },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: STUDIO_GLSL + SIM_GLSL + fx.GRADE_GLSL + `
      uniform float uFluid, uT; varying vec2 vUv;
      #ifdef LOG_LUT
      uniform highp sampler3D tLogLut, tLogLut2; uniform float uLookMix;   // the old workshop's look and the new lab's
      #endif
      void main(){
        vec2 uv = vUv; vec2 d = uv - 0.5; float r = length(d * vec2(uRes.x / uRes.y, 1.0));
        vec2 su = 0.5 + d * vec2(uRes.x / uRes.y, 1.0) * 0.16;          // the screen looks at the middle of the splash
        vec2 g = clamp(simGrad(su), -0.1, 0.1) * uFluid;
        vec2 o = g * 0.3;
        ${off.has('lensWater') ? '' : `
        // Three shallow drops trail down the lens as the water film clears.
        vec2 aspect=vec2(uRes.x/uRes.y,1.);
        for(int i=0;i<3;i++){
          float fi=float(i);
          vec2 center=vec2(.22+.29*fi,.34+.18*sin(fi*4.7)+.44*uFluid);
          vec2 q=(uv-center)*aspect*vec2(1.,.67);
          float dist=length(q), radius=.024+.009*sin(fi+1.);
          float drop=1.-smoothstep(radius*.50,radius,dist);
          o+=q*drop*.75*uFluid;
        }`}

        vec3 c = vec3(labAt(uv + o * 1.0).r, labAt(uv + o * 1.03).g, labAt(uv + o * 1.06).b);
        float spec = pow(max(0.0, dot(normalize(vec3(-g * 14.0, 1.0)), normalize(vec3(0.35, 0.5, 1.0)))), 40.0);
        c += vec3(1.0, 0.97, 0.92) * spec * 0.08 * uFluid;
        c *= 1.0 - 0.28 * smoothstep(0.45, 1.05, r);
        c = labGrade(c, uv, uT);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        #ifdef LOG_OUT
        gl_FragColor = vec4(logc3(c), 1.0);   // written as is, past the sRGB encode
        #elif defined(LOG_LUT)
        { vec3 lc = clamp(logc3(c), 0.0, 1.0) * ((LUT_N - 1.0) / LUT_N) + 0.5 / LUT_N;   // the colourist's log grade (display out)
          float gr = fract(sin(dot(uv * 997. + floor(uT * 24.), vec2(12.9898, 78.233))) * 43758.5453) - .5;
          gl_FragColor = vec4(mix(texture(tLogLut, lc).rgb, texture(tLogLut2, lc).rgb, uLookMix) + gr * uGrain * .6, 1.0); }
        #endif
      }`,
    defines: new URLSearchParams(location.search).has('log') ? { LOG_OUT: '' } : {},
  });
  // the colourist's looks (index.html loads them; this three.js makes its own textures): group D for the old workshop,
  // group E for the new lab, dissolving as the water sweeps the room over (transform)
  Object.assign(compMat.uniforms, { tLogLut: { value: null }, tLogLut2: { value: null }, uLookMix: { value: startState === 'new' ? 1 : 0 } });
  const looks = window.__gradeLooks;
  if (looks && !compMat.defines.LOG_OUT) Promise.all(['workshop', 'lab'].map(k => looks.load(k))).then(([a, b]) => {
    const tex = f => { const t = new THREE.Data3DTexture(f, looks.n, looks.n, looks.n); t.type = THREE.FloatType; t.format = THREE.RGBAFormat;
      t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    compMat.uniforms.tLogLut.value = tex(a); compMat.uniforms.tLogLut2.value = tex(b);
    Object.assign(compMat.defines, { LOG_LUT: '', LUT_N: looks.n.toFixed(1) }); compMat.needsUpdate = true;
  }).catch(e => console.warn('lab looks failed', e));
  const compScene = new THREE.Scene(); compScene.add(new THREE.Mesh(quadGeo, compMat));

  // ---------------------------------------------------------------- liquid portal (village -> lab)
  const bgTex = (() => {
    if (!bg) return null;
    const t = new THREE.Texture(bg); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
  })();
  const CARD = { w: 2.3, h: 3.5 };
  const door = bg?.dataset?.door && !off.has('doorFocus') ? JSON.parse(bg.dataset.door) : null;
  const halfAngle = Math.tan(Math.PI/10);
  const startZ = door ? CARD.h*.88/(2*halfAngle*Math.max(.12,door.h)) : 6.4;
  const frontCam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.01, 100);
  const frontScene = new THREE.Scene();
  const bgMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tBg: { value: bgTex }, uZoom: { value: 1 }, uC: { value: new THREE.Vector2(.5,.5) }, uBlur: { value: 0 }, uDim: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tBg; uniform float uZoom, uBlur, uDim; uniform vec2 uC; varying vec2 vUv;
      void main(){ vec2 uv = (vUv - uC) / uZoom + uC; vec3 c = texture2D(tBg, uv, uBlur).rgb * (1.0 - uDim);
                   gl_FragColor = vec4(c, 1.0);
                   #include <colorspace_fragment>
      }`,
  });
  const bgQuad = new THREE.Mesh(quadGeo, bgMat); bgQuad.renderOrder = -10; bgQuad.frustumCulled = false; frontScene.add(bgQuad);
  const cardMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { tLab: { value: rtLab.texture }, tBg: { value: bgTex }, tSim: { value: null }, uRes: uRes(), uT: { value: 0 },
                uOpen: { value: 0 }, uBead: { value: 0 }, uNear: { value: 0 }, uZoom: { value: 1 }, uC: { value: new THREE.Vector2(.5,.5) }, uAspect: { value: CARD.w / CARD.h } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: STUDIO_GLSL + SIM_GLSL + `
      uniform sampler2D tBg; uniform float uT, uOpen, uBead, uZoom, uAspect, uNear; uniform vec2 uC; varying vec2 vUv; varying vec3 vW;
      vec3 bgAt(vec2 uv, float bias){ return texture2D(tBg, (uv - uC) / uZoom + uC, bias).rgb; }
      void main(){
        vec2 uv = gl_FragCoord.xy / uRes;
        vec2 p = (vUv - 0.5) * 2.0;                       // -1..1 across the membrane's box
        float a = atan(p.y, p.x), r = length(p);
        float h = simH(vUv);
        // a living edge: surface tension wobble, travelling lobes, and the ripples themselves pushing the rim
        float R = uOpen * (0.88 + 0.016 * sin(3.0 * a + uT * 1.3) + 0.010 * sin(5.0 * a - uT * 2.1) + 0.005 * sin(8.0 * a + uT * 2.9))
                + clamp(h, -0.6, 0.6) * 0.05 * uOpen + uBead * 0.07;
        float d = r - R;                                   // < 0 inside the liquid
        float halo = exp(-max(d, 0.0) * 28.0) * step(0.0, d) * smoothstep(0.0, 0.2, uOpen + uBead);
        vec2 g = clamp(simGrad(vUv), -0.05, 0.05);
        // inside: the lab, seen through moving water; near the rim the liquid thickens into a lens
        float rim = smoothstep(-0.16, 0.0, d);
        vec2 lens = -normalize(p + 1e-5) * rim * rim * 0.05;
        vec2 o = g * 0.32 + lens;
        vec3 win = vec3(labAt(uv + o * 1.0).r, labAt(uv + o * 1.06).g, labAt(uv + o * 1.12).b);
        vec3 thick = bgAt(uv + o * 2.2 - lens * 2.0, 3.0) * vec3(0.9, 0.95, 1.0);
        vec3 c = mix(win, thick, smoothstep(-0.05, 0.0, d) * 0.85 * (1.0 - uNear));   // the bright rim fades as you reach the surface
        // light on the water: sky sheen, sun glints on ripple crests, a bright meniscus line, warm underglow
        vec3 N3 = normalize(vec3(g * 9.0 + lens * 6.0, 1.0));
        float spec = pow(max(dot(N3, normalize(vec3(-0.35, 0.55, 1.0))), 0.0), 70.0);
        float sheen = pow(1.0 - N3.z, 2.0);
        float men = smoothstep(0.012, 0.0, abs(d + 0.008));
        c += (vec3(1.0, 0.97, 0.92) * spec * 0.6 + vec3(0.8, 0.88, 1.0) * sheen * 0.25 + vec3(1.0, 0.98, 0.95) * men * 0.32) * (1.0 - 0.75 * uNear);
        c += vec3(1.0, 0.55, 0.15) * smoothstep(-0.25, 0.0, d) * smoothstep(0.1, -0.9, p.y) * 0.10;
        // faint caustics drifting through the liquid so it reads as water even over the dark studio
        vec2 cq = p * 6.0 + g * 20.0;
        float cs = sin(cq.x + uT * 0.9 + sin(cq.y * 1.3 - uT * 0.6)) * sin(cq.y * 1.1 - uT * 0.7 + sin(cq.x * 0.8 + uT * 0.5));
        c += vec3(1.0, 0.86, 0.66) * pow(max(cs, 0.0), 6.0) * 0.07 * (1.0 - rim);
        float inside = smoothstep(0.004, -0.004, d);
        float bead = uBead * exp(-r * r * 160.0);
        vec3 col = c * inside + vec3(1.0, 0.62, 0.28) * halo * 0.22 + vec3(1.0, 0.85, 0.6) * bead * 1.5;
        float alpha = max(max(inside, halo * 0.22), min(1.0, bead * 1.5));
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(col / max(alpha, 1e-3), alpha);
        #include <colorspace_fragment>
      }`,
  });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(CARD.w, CARD.h), cardMat); card.frustumCulled = false; frontScene.add(card);
  const poolMat = new THREE.ShaderMaterial({    // warm light the portal throws on the ground
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uA; varying vec2 vUv; void main(){ float r = length((vUv - 0.5) * vec2(1.0, 2.6)); gl_FragColor = vec4(vec3(1.0, 0.6, 0.25) * exp(-r * r * 9.0) * 0.30 * uA, 1.0); }`,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.8), poolMat); pool.rotation.x = -Math.PI / 2; pool.position.y = -CARD.h * 0.45; pool.frustumCulled = false;
  pool.renderOrder = -5; frontScene.add(pool);

  const VIEWS = {
    doll: { p: new THREE.Vector3(15.5, 13.5, 17.5), t: new THREE.Vector3(-0.4, 0.6, 0), fov: 36, min: 9, max: 40, pol: [0.25, 1.35] },
    inside: { p: new THREE.Vector3(4.6, 1.62, 3.7), t: new THREE.Vector3(-1.2, 1.3, -1.1), fov: 58, min: 0.6, max: 5.2, pol: [1.15, 1.85] },
  };
  // the pane opens onto the lab world just beyond the dollhouse orbit
  const PORTAL = { S: 2.4, anchor: VIEWS.doll.p.clone().sub(VIEWS.doll.t).multiplyScalar(0.86).add(VIEWS.doll.t), q: new THREE.Quaternion() };
  PORTAL.q.setFromRotationMatrix(new THREE.Matrix4().lookAt(PORTAL.anchor, VIEWS.doll.t, new THREE.Vector3(0, 1, 0)));
  const _v = new THREE.Vector3(), _pc = new THREE.Vector3(), _uc = new THREE.Vector2();
  function mapPortalCamera() {      // the lab camera sits where the front camera would be on the far side of the pane
    _v.copy(frontCam.position).multiplyScalar(PORTAL.S).applyQuaternion(PORTAL.q).add(PORTAL.anchor);
    camera.position.copy(_v); camera.quaternion.copy(PORTAL.q).multiply(frontCam.quaternion);
    camera.fov = frontCam.fov; camera.aspect = frontCam.aspect; camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- camera + controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.07; controls.enablePan = false;
  controls.autoRotate = true; controls.autoRotateSpeed = 0.35;
  let view = 'doll', fly = null, mode = startState, busy = false;
  let phase = entry === 'portal' && bgTex ? 'portal' : 'studio';
  function applyLimits(v) { controls.minDistance = v.min; controls.maxDistance = v.max; controls.minPolarAngle = v.pol[0]; controls.maxPolarAngle = v.pol[1]; }
  function goView(name, dur = 2.6) {
    view = name; const v = VIEWS[name];
    controls.minDistance = 0; controls.maxDistance = Infinity; controls.minPolarAngle = 0; controls.maxPolarAngle = Math.PI;
    fly = { p0: camera.position.clone(), t0: controls.target.clone(), f0: camera.fov, p1: v.p.clone(), t1: v.t.clone(), f1: v.fov, t: 0, dur,
            k0: cutK, k1: name === 'inside' ? 0 : 1, done: () => applyLimits(v) };
    controls.autoRotate = name === 'doll';
    refreshButtons();
  }
  camera.position.set(34, 30, 40); controls.target.set(0, 0.5, 0); camera.lookAt(controls.target);
  setCut(1);

  // ---------------------------------------------------------------- timeline
  const tracks = [];   // small animation tracks
  let anim = null;     // the main reveal (assemble / transform), scrubbable by the test hooks
  function play(dur, step, end) { anim = { t: 0, dur, step, end }; }
  function track(dur, step, end) { const tr = { t: 0, dur, step, end }; tracks.push(tr); return tr; }
  let fluid = 0, liveSim = false, portalRunning = false, simAcc = 0;
  function assemble(L, done) {
    show(L, true); busy = true; refreshButtons();
    play(4.2, k => { const h = lerp(-0.3, ROOM.h + 0.3, ease(k)); setBuild(L, h, Math.sin(Math.PI * Math.min(1, k * 1.15)));
                      sheet.visible = true; sheet.position.set(0, h, 0); sheet.rotation.set(-Math.PI / 2, 0, 0); sheet.scale.set(ROOM.x1 * 2 + 1.2, ROOM.z1 * 2 + 1.2, 1);
                      sheetMat.uniforms.uA.value = Math.sin(Math.PI * k); },
         () => { settle(L); sheet.visible = false; busy = false; refreshButtons(); done && done(); });
  }
  function transform(toNew) {
    // a sheet of water travels toward the viewer; beyond it the room has already changed
    const from = toNew ? labs.old : labs.neu, to = toNew ? labs.neu : labs.old;
    if (!to.loadedRoom) { busy = true; refreshButtons(); to.ready.then(() => { busy = false; transform(toNew); }); return; }
    show(to, true); busy = true; refreshButtons(); titleEl.style.opacity = 0;
    const dir = Math.sign(camera.position.x - controls.target.x) || 1;
    const sx0 = dir > 0 ? ROOM.x0 - 0.5 : ROOM.x1 + 0.5, sx1 = dir > 0 ? ROOM.x1 + 0.6 : ROOM.x0 - 0.6;
    sim.reset(); for (let i = 0; i < 10; i++) sim.drop(0.1 + 0.8 * Math.random(), 0.15 + 0.7 * Math.random(), 0.035, 0.22); sim.step(40);
    curtain.visible = true; let splashed = false; liveSim = true;
    play(5.6, k => {
      const s = lerp(sx0, sx1, ease(k));
      const g = Math.sin(Math.PI * Math.min(1, k * 1.04));
      setSweep(from, s, -dir, g * 0.5, false); setSweep(to, s, dir, g * 0.5);
      wetContact.value.set(s, g);
      curtain.position.set(s, ROOM.h / 2 - 0.05, 0);
      curtainMat.uniforms.uA.value = sstep(0.0, 0.08, k) * (1.0 - sstep(0.92, 1.0, k));
      compMat.uniforms.uLookMix.value = toNew ? sstep(0.25, 0.75, k) : 1 - sstep(0.25, 0.75, k);
      if (Math.random() < 0.5) sim.drop(0.05 + 0.9 * Math.random(), 0.1 + 0.85 * Math.random(), 0.03 + 0.02 * Math.random(), 0.18);
      const inRoom = Math.abs(camera.position.z) < ROOM.z1 && camera.position.y < ROOM.h;
      if (inRoom && !splashed && Math.abs(camera.position.x - s) < 0.35) { splashed = true; fluid = 1; sim.drop(0.5, 0.5, 0.06, 1.2); }
      if (k > 0.5 && titleEl.dataset.m !== (toNew ? 'n' : 'o')) { titleEl.dataset.m = toNew ? 'n' : 'o'; titleEl.textContent = toNew ? 'New ITI workshop' : 'Old ITI workshop'; titleEl.style.opacity = 1; }
    }, () => {
      wetContact.value.y = 0; show(from, false); settle(to); curtain.visible = false; mode = toNew ? 'new' : 'old'; compMat.uniforms.uLookMix.value = toNew ? 1 : 0; busy = false; sound?.zone('lab', mode);
      subEl.textContent = toNew ? 'Smart, safe and industry-ready: the same room after PM-SETU' : 'A well-kept conventional turner and fitter workshop today';
      refreshButtons();
    });
  }

  // ---------------------------------------------------------------- portal choreography
  // one deterministic timeline (seconds) so playback and test renders agree
  const PT = { bead: 0.1, open: 0.4, build0: 0.7, build: 4.2, push0: 2.2, push: 3.4, splash: 5.3, cross: 5.6, end: 6.6 };
  const spring = x => x <= 0 ? 0 : 1 - Math.exp(-4.2 * x) * Math.cos(8.0 * x);
  function portalDrops(t0, t1) {           // drops scheduled in [t0, t1)
    const at = (t) => t >= t0 && t < t1;
    if (at(PT.open)) sim.drop(0.5, 0.5, 0.12, 1.1);
    for (let i = 0; i < 9; i++) { const t = 0.95 + i * 0.42;
      if (at(t)) { const a = i * 2.39996, r = 0.12 + 0.17 * ((i * 0.618) % 1); sim.drop(0.5 + Math.cos(a) * r * 0.8, 0.5 + Math.sin(a) * r, 0.035, 0.28); } }
    if (at(PT.splash)) sim.drop(0.5, 0.5, 0.07, 1.3);
    if (at(PT.cross)) sim.drop(0.5, 0.5, 0.045, 0.9);
  }
  function portalState(t) {
    // the simulation is stepped to exactly this time, replaying the scheduled drops
    let target = Math.floor(t * SIM_RATE);
    if (target < sim.steps) sim.reset();
    target = Math.min(target, sim.steps + 240);
    while (sim.steps < target) { const ts = sim.steps / SIM_RATE; portalDrops(ts, ts + 1 / SIM_RATE); sim.step(1); }
    // 1. a bead of liquid appears and swells into the portal, wobbling as it settles
    const bead = sstep(PT.bead, PT.open, t) * (1 - sstep(PT.open, PT.open + 0.25, t));
    const open = Math.max(0, spring(t - PT.open));
    cardMat.uniforms.uBead.value = bead; cardMat.uniforms.uOpen.value = open;
    poolMat.uniforms.uA.value = Math.min(1, open);
    const kb0 = sstep(0.3, 1.6, t); bgMat.uniforms.uBlur.value = (door ? 1.40 : 3.0) * kb0; bgMat.uniforms.uDim.value = (door ? .10 : .22) * kb0;
    // 2. the old lab prints itself on the far side
    const kb = Math.min(1, Math.max(0, (t - PT.build0) / PT.build)), h = lerp(-0.3, ROOM.h + 0.3, ease(kb));
    if (kb >= 1) settle(labs.old); else setBuild(labs.old, h, Math.sin(Math.PI * Math.min(1, kb * 1.15)));
    sheet.visible = kb > 0 && kb < 1; sheet.position.set(0, h, 0); sheet.rotation.set(-Math.PI / 2, 0, 0);
    sheet.scale.set(ROOM.x1 * 2 + 1.2, ROOM.z1 * 2 + 1.2, 1); sheetMat.uniforms.uA.value = Math.sin(Math.PI * kb);
    // 3. push into the liquid
    const kp = Math.min(1, Math.max(0, (t - PT.push0) / PT.push)), ep = ease(kp);
    if(door){
      const advance = (a => .5*a + .5*sstep(0,1,a))(Math.min(1,Math.max(0,(t-PT.push0)/(PT.cross-PT.push0))));   // eased, but with a steadier middle than a plain smoothstep
      const z = t<PT.cross ? startZ*Math.pow(.04/startZ,advance) : lerp(.04,-.35,sstep(PT.cross,PT.end,t));   // steady-rate dolly: each moment closes the same fraction of the distance
      const g = 1 - sstep(0.30, 0.95, advance), zz = Math.max(z, .04);    // the portal stays pinned on the door as it grows, then glides to centre frame
      frontCam.position.set(-door.x*zz*halfAngle*frontCam.aspect*g, -door.y*zz*halfAngle*g, z);
      frontCam.lookAt(frontCam.position.x,frontCam.position.y,z-1);
    } else {
      frontCam.position.set(lerp(0.32, 0, ep), lerp(0.05, 0, ep), lerp(6.4, -0.35, ep));
    frontCam.lookAt(frontCam.position.x * 0.2, 0, frontCam.position.z - 5);
    }
    cardMat.uniforms.uNear.value = sstep(1.4, 0.2, frontCam.position.z);
    // the village behind only eases forward a touch, around the portal itself, so the whole entrance stays in frame
    const z = frontCam.position.z, zoom = 1 + 0.10 * (1 - Math.max(z, 0) / startZ);
    frontCam.updateMatrixWorld(); frontCam.updateProjectionMatrix();
    _pc.set(0, 0, 0).project(frontCam); if (frontCam.position.z > 0.3) _uc.set(.5 + .5 * _pc.x, .5 + .5 * _pc.y); else _uc.set(.5, .5);
    bgMat.uniforms.uZoom.value = zoom; cardMat.uniforms.uZoom.value = zoom;
    bgMat.uniforms.uC.value.copy(_uc); cardMat.uniforms.uC.value.copy(_uc);
    phase = t >= PT.cross ? 'studio' : 'portal';
    fluid = t >= PT.cross ? Math.exp(-(t - PT.cross) * 1.2) : 0;
    mapPortalCamera(); controls.target.copy(VIEWS.doll.t);
  }
  function runPortal() {
    ui.classList.add('off'); controls.enabled = false; show(labs.old, true); sim.reset(); portalRunning = true;
    track(PT.end, k => portalState(k * PT.end), () => { portalRunning = false; liveSim = true; ui.classList.remove('off'); controls.enabled = true; goView('doll', 1.8); });
  }

  // ---------------------------------------------------------------- the student, walking the lab floor
  // You come through the glass portal on the east wall as the student and walk the room yourself (third-person, W A S D);
  // walking back into the portal takes you home. Floor plans: tools/build.mjs labwalk (10 cm cells, benches and walls set).
  const WALK = { spawn: new THREE.Vector3(2.6, 0, 2.8), door: new THREE.Vector3(5.95, 1.45, 2.8) };
  const studentP = loadStudent({ THREE, GLTFLoader, MeshoptDecoder }).catch(e => (console.warn('lab student unavailable', e), null));
  const gridP = fetch('lab/mesh/walk.json').then(r => r.json()).then(j => {
    const dec = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)); return { ...j, old: dec(j.before), new: dec(j.after) };
  }).catch(() => null);
  const hemiL = new THREE.HemisphereLight(0xeef2ff, 0x4d463d, 1.35); scene.add(hemiL);   // lights only the student: the rooms are baked
  const keyL = new THREE.DirectionalLight(0xfff1de, 1.5); keyL.position.set(-8, 6, 1.5); scene.add(keyL);
  const exitPortal = makeGlassPortal(THREE, { w: 1.7, h: 2.7 });
  exitPortal.rotation.y = -Math.PI / 2; exitPortal.position.copy(WALK.door); exitPortal.setFloor(0); scene.add(exitPortal);
  const W = { on: false, ST: null, grid: null, pos: WALK.spawn.clone(), yaw: -Math.PI / 2, camYaw: -Math.PI / 2, pitch: .3, dist: 3.4, distT: 3.4, fovT: 58, lift: 0,
              arm: 3, speed: 0, light: 1, step: 0, keys: {}, camPos: new THREE.Vector3(), look: new THREE.Vector3(), leaving: false, dragging: false };
  const hint = document.createElement('div'); hint.className = 'lab-hint';
  hint.innerHTML = 'W A S D walk · Shift run · drag to look · wheel: zoom · E: about a machine<br><b>Walk back into the portal to return to the village</b>';
  ui.appendChild(hint);

  // ---------------------------------------------------------------- what each machine is: walk up to one and press E
  // Boxes are the equipment's floor footprints in each room (x0, x1, z0, z1, from the baked GLBs).
  const STATIONS = {
    old: [[-4.4, -2.0, 1.88, 2.79, 'lathe'], [-4.4, -2.0, -.72, .19, 'lathe'], [-4.4, -2.0, -3.32, -2.41, 'lathe'],
          [.1, 3.1, .55, 1.45, 'bench'], [.1, 3.1, -2.65, -1.75, 'bench'], [-5.78, -4.82, -4.85, -4.31, 'almirah'],
          [-5.88, -5.67, -2.35, -1.45, 'fire'], [-2.95, -1.65, -5.0, -4.9, 'notice'], [1.22, 3.6, -5.0, -4.9, 'chalk'], [3.75, 5.05, -5.0, -4.9, 'toolboard']],
    new: [[-4.83, -2.0, 1.0, 3.05, 'cnc'], [-4.83, -2.0, -2.2, -.15, 'cnc'], [.09, 1.71, .5, 1.3, 'ev'], [-2.03, .43, -3.48, -1.42, 'robot'],
          [1.1, 3.7, -1.32, -.48, 'wb'], [4.4, 5.6, -.13, .53, 'vr'], [3.17, 5.38, -4.05, -3.18, 'solar'], [-2.0, -.8, -4.87, -4.3, 'tc'],
          [4.12, 5.54, -4.97, -4.45, 'lockers'], [-5.87, -5.59, -2.4, -1.39, 'ppe'], [1.37, 3.82, -5.0, -4.9, 'display']],
  };
  const INFO = {
    lathe: ['Old workshop', 'Centre lathe', 'Trainees turn shafts, threads and bushes by hand. It teaches a real feel for metal, but every part depends on one operator\'s skill and time.', 'Two CNC machining centres: the trainee writes a program, checks it in simulation, then the machine cuts the part the same way every time.'],
    bench: ['Old workshop', 'Fitter\'s bench', 'Vices, files and hacksaws for marking out and filing to size: the base skill of the fitter trade.', 'An electronics and measurement workbench with a laptop and digital meters, for wiring, testing and fault-finding.'],
    almirah: ['Old workshop', 'Tool almirah', 'Shared hand tools kept under lock and issued one at a time from a register.', 'A drawer cabinet with a place for every tool, and a locker for every trainee.'],
    fire: ['Old workshop', 'Fire buckets', 'Sand buckets on a wall board: the workshop\'s whole safety kit.', 'A PPE station with helmets, goggles, gloves and ear defenders, plus an extinguisher and marked walkways.'],
    notice: ['Old workshop', 'Notice board', 'Timetables and circulars pinned up on paper.', 'A wall display for lessons, machine status and safety briefings.'],
    chalk: ['Old workshop', 'Chalkboard', 'Theory taught in chalk at the end of the workshop.', 'A large display that shows drawings, programs and videos next to the machines.'],
    toolboard: ['Old workshop', 'Tool board', 'Spanners and gauges hung on painted outlines, so a missing tool shows.', 'Trainee lockers and a drawer cabinet; precision gauges live at the measurement bench.'],
    cnc: ['New ITI', 'CNC machining centre', 'Computer-controlled machining. Trainees program a part, check it in simulation, then cut it inside a closed, guarded cabin.', 'the hand-operated centre lathes.'],
    ev: ['New ITI', 'EV training rig', 'A battery pack with its management system, an inverter and a motor on a mobile trolley, for learning electric-vehicle service safely.', 'nothing: EV work was not taught in the old workshop.'],
    robot: ['New ITI', 'Robot cell', 'An industrial robot arm behind a safety fence. Trainees teach it pick-and-place moves and learn how the safety interlocks work.', 'lifting and placing parts by hand.'],
    wb: ['New ITI', 'Electronics workbench', 'A laptop, a multimeter and drawers of components for wiring sensors and finding faults.', 'the fitter\'s benches with vices.'],
    vr: ['New ITI', 'VR training desk', 'A headset and screen for practising a task in simulation before using the real machine, without wasting material.', 'practising only on scarce machines and stock.'],
    solar: ['New ITI', 'Solar PV trainer', 'Panels and wiring for learning to install and test rooftop solar systems.', 'nothing: a new trade for green jobs.'],
    tc: ['New ITI', 'Tool cabinet', 'Drawers with a labelled place for every tool, so nothing goes missing.', 'the shared tool almirah.'],
    lockers: ['New ITI', 'Trainee lockers', 'A locker for each trainee\'s PPE and own kit.', 'the shared almirah.'],
    ppe: ['New ITI', 'PPE station', 'Helmets, goggles, gloves and ear defenders where you enter the machine area.', 'the fire buckets, once the only safety equipment.'],
    display: ['New ITI', 'Wall display', 'A large screen for drawings, programs, lesson videos and machine status.', 'the chalkboard and the paper notice board.'],
  };
  const prompt = document.createElement('div'); prompt.className = 'lab-prompt hide'; ui.appendChild(prompt);
  const infoCard = document.createElement('div'); infoCard.className = 'lab-card hide'; ui.appendChild(infoCard);
  const ask = { key: null, open: null }, lookAt = new THREE.Vector3();
  function nearStation() {
    let best = null, bd = 1.0;                    // within a metre of the machine's footprint
    for (const [x0, x1, z0, z1, key] of STATIONS[mode]) {
      const d = Math.hypot(Math.max(x0 - W.pos.x, 0, W.pos.x - x1), Math.max(z0 - W.pos.z, 0, W.pos.z - z1));
      if (d < bd) { bd = d; best = key;           // the student looks at the nearest point of it, about chest height
        lookAt.set(Math.min(x1, Math.max(x0, W.pos.x)), 1.2, Math.min(z1, Math.max(z0, W.pos.z))); }
    }
    return best;
  }
  function showCard(key) {
    ask.open = key; if (!key) { infoCard.classList.add('hide'); return; }
    const [where, title, what, next] = INFO[key], isNew = where === 'New ITI';
    infoCard.innerHTML = `<small>${where}</small><h2>${title}</h2><p>${what}</p><div class="next"><b>${isNew ? 'Replaces' : 'In the new ITI'}</b>${isNew ? next[0].toUpperCase() + next.slice(1) : next}</div>`;
    infoCard.classList.remove('hide');
  }
  function updatePrompt() {
    const key = W.on && !W.leaving && !busy && view === 'walk' ? nearStation() : null;
    if (key !== ask.key) {
      ask.key = key;
      if (key) prompt.innerHTML = `<kbd>E</kbd>${INFO[key][1]}`;
      prompt.classList.toggle('hide', !key);
    }
    if (ask.open && ask.open !== key) showCard(null);   // walked away: put the card down
    if (W.ST.look) W.ST.look.at = key ? lookAt : null;
    if (ask.open) prompt.classList.add('hide');
  }
  prompt.onclick = () => showCard(ask.key);
  addEventListener('keydown', e => { if (running && W.on && e.code === 'KeyE' && !document.body.classList.contains('story') && !e.repeat) showCard(ask.open ? null : ask.key); });

  // ---------------------------------------------------------------- the student belongs to the room: a contact shadow, and
  // the room's own baked light on them. A one-off top-down render of each lab's floor (everything above 35 cm clipped)
  // gives the brightness under their feet: darker beside the machines, brighter under the tube lights.
  const blob = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,.72)'); gr.addColorStop(.45, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.95, .95), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.visible = false; scene.add(m); return m;
  })();
  const LG = { N: 64, M: 54 }, floorLum = {};
  function measureFloor(L, key) {
    const { N, M } = LG, rt = new THREE.WebGLRenderTarget(N, M), cam = new THREE.OrthographicCamera(ROOM.x0, ROOM.x1, -ROOM.z0, -ROOM.z1, .1, 20);
    cam.position.set(0, 10, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    const vis = scene.children.map(o => o.visible), c0 = L.cutPlane.constant, k0 = L.clip.constant;
    scene.children.forEach(o => { o.visible = o === L.room; }); L.cutPlane.constant = .35; L.clip.constant = 1e4;
    const buf = new Uint8Array(N * M * 4);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, N, M, buf); renderer.setRenderTarget(null);
    scene.children.forEach((o, i) => { o.visible = vis[i]; }); L.cutPlane.constant = c0; L.clip.constant = k0; rt.dispose();
    const lum = new Float32Array(N * M), seen = [];
    for (let i = 0; i < N * M; i++) {
      const v = (.2126 * buf[i * 4] + .7152 * buf[i * 4 + 1] + .0722 * buf[i * 4 + 2]) / 255; lum[i] = v;
      const x = ROOM.x0 + (i % N + .5) / N * (ROOM.x1 - ROOM.x0), z = ROOM.z1 - (Math.floor(i / N) + .5) / M * (ROOM.z1 - ROOM.z0);
      if (buf[i * 4 + 3] > 0 && inRoom(x, z) && !cellSolid(x, z)) seen.push(v);   // only floor you can stand on
    }
    seen.sort((a, b) => a - b);                   // the median walkable floor is "normal"; sun patches brighten, corners darken
    floorLum[key] = { lum, mean: seen.length ? seen[seen.length >> 1] : 1 };
  }
  function lightAt(x, z) {                        // 3x3 average around the feet (about 60 cm), relative to the room's mean
    const F = floorLum[mode]; if (!F) return 1;
    const { N, M } = LG, ci = Math.floor((x - ROOM.x0) / (ROOM.x1 - ROOM.x0) * N), cj = Math.floor((ROOM.z1 - z) / (ROOM.z1 - ROOM.z0) * M);
    let s = 0, n = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if (i >= 0 && j >= 0 && i < N && j < M) { s += F.lum[j * N + i]; n++; } }
    return n && F.mean > 0 ? Math.min(1.25, Math.max(.78, Math.pow(s / n / F.mean, .5))) : 1;
  }
  const solid = (x, z) => {                       // the student's 0.22 m footprint against walls, benches and machines
    if (x < ROOM.x0 + .35 || x > ROOM.x1 - .3 || z < ROOM.z0 + .3 || z > ROOM.z1 - .3) return true;
    const g = W.grid; if (!g) return false; const bits = g[mode];
    for (const [dx, dz] of [[0, 0], [.22, 0], [-.22, 0], [0, .22], [0, -.22]]) {
      const i = Math.floor((x + dx - g.x0) / g.cell), j = Math.floor((z + dz - g.z0) / g.cell);
      if (i < 0 || j < 0 || i >= g.w || j >= g.h) return true;
      const k = j * g.w + i; if (bits[k >> 3] >> (k & 7) & 1) return true;
    }
    return false;
  };
  // A grounded third-person camera: about shoulder height, a little over the right shoulder, looking slightly down (17 deg),
  // so you see the room the way the student does. It stays inside the walls: one behind the student swings it round to the
  // open side, dragging it into a wall slides along it, and it cranes up over a tall machine rather than pass through it.
  const CAM_Y = ROOM.h - .35;                       // never above the ceiling
  const inRoom = (x, z) => x > ROOM.x0 + .3 && x < ROOM.x1 - .3 && z > ROOM.z0 + .3 && z < ROOM.z1 - .3;
  const armLen = () => Math.min(W.dist, (CAM_Y - 1.45) / Math.max(.05, Math.sin(W.pitch)));
  const SHOULDER = .3;
  const cellSolid = (x, z) => {                     // a machine or bench in this 10 cm cell of the floor plan
    const g = W.grid; if (!g) return false; const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell);
    if (i < 0 || j < 0 || i >= g.w || j >= g.h) return false; const k = j * g.w + i; return !!(g[mode][k >> 3] >> (k & 7) & 1);
  };
  function armReach(yaw = W.camYaw) {               // how far the arm can reach behind the student before a wall
    const ox = -Math.sin(yaw), oz = -Math.cos(yaw), hor = Math.cos(W.pitch), L = armLen();
    for (let t = .2; t <= L; t += .05) if (!inRoom(W.pos.x + ox * hor * t, W.pos.z + oz * hor * t)) return Math.max(.2, t - .1);
    return L;
  }
  function freeYaw(y) {
    const need = armLen() * .92;
    if (armReach(y) >= need) return y;
    let best = y, bestR = armReach(y);
    for (let a = .05; a <= Math.PI; a += .05) for (const sg of [1, -1]) {
      const r = armReach(y + sg * a); if (r >= need) return y + sg * a; if (r > bestR) { bestR = r; best = y + sg * a; }
    }
    return best;
  }
  function walkView(out) {
    const rx = -Math.cos(W.camYaw) * SHOULDER, rz = Math.sin(W.camYaw) * SHOULDER;   // camera-right, over the shoulder
    const head = W.look.set(W.pos.x + rx, W.pos.y + 1.4, W.pos.z + rz), hor = Math.cos(W.pitch) * W.arm;
    const short = Math.max(0, 1 - W.arm / Math.max(.5, armLen()));   // pulled in by a wall: rise over the student instead
    out.set(head.x - Math.sin(W.camYaw) * hor, Math.min(CAM_Y, 1.5 + Math.sin(W.pitch) * W.arm + W.lift + short * 1.3), head.z - Math.cos(W.camYaw) * hor);
    return out;
  }
  function startWalk(instant) {
    if (!W.ST) return;
    view = 'walk'; controls.enabled = false; controls.autoRotate = false; refreshButtons();
    W.camYaw = W.yaw; W.camYaw = freeYaw(W.camYaw); W.arm = armReach(); const p = walkView(new THREE.Vector3());
    if (instant) { fly = null; setCut(0); camera.position.copy(p); W.camPos.copy(p); camera.fov = W.fovT; camera.updateProjectionMatrix(); camera.lookAt(W.look); W.on = true; return; }
    fly = { p0: camera.position.clone(), t0: controls.target.clone(), f0: camera.fov, p1: p, t1: W.look.clone(), f1: W.fovT, t: 0, dur: 2.4, k0: cutK, k1: 0,
            done: () => { W.camPos.copy(camera.position); W.on = true; } };
  }
  function stepWalk(dt) {
    const { keys } = W;
    const fwd = new THREE.Vector3(Math.sin(W.camYaw), 0, Math.cos(W.camYaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x), mv = new THREE.Vector3();
    if (keys.KeyW || keys.ArrowUp) mv.add(fwd); if (keys.KeyS || keys.ArrowDown) mv.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) mv.sub(right); if (keys.KeyA || keys.ArrowLeft) mv.add(right);
    if (W.auto) {                                  // story mode: walking to a point by itself
      const dx = W.auto.x - W.pos.x, dz = W.auto.z - W.pos.z, d = Math.hypot(dx, dz);
      if (d < .2) { const r = W.auto.done; W.auto = null; r(); } else mv.set(dx, 0, dz);
    }
    if (W.leaving) mv.set(WALK.door.x - W.pos.x, 0, WALK.door.z - W.pos.z);
    const want = W.leaving ? 1.6 : mv.lengthSq() > 0 ? (keys.ShiftLeft || keys.ShiftRight ? 3.2 : 1.5) : 0;
    if (mv.lengthSq() > 0) { const ty = Math.atan2(mv.x, mv.z); let d = ty - W.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); W.yaw += d * Math.min(1, dt * 10); }
    W.speed += (want - W.speed) * Math.min(1, dt * (want > W.speed ? 6 : 9));
    const nx = W.pos.x + Math.sin(W.yaw) * W.speed * dt, nz = W.pos.z + Math.cos(W.yaw) * W.speed * dt;
    const stuck = solid(W.pos.x, W.pos.z);        // after the room changes around you, you can always walk out of whatever appeared
    if (W.leaving || stuck || !solid(nx, nz)) { W.pos.x = nx; W.pos.z = nz; }
    else if (!solid(nx, W.pos.z)) W.pos.x = nx; else if (!solid(W.pos.x, nz)) W.pos.z = nz; else W.speed *= .5;
    W.ST.rig.position.copy(W.pos); W.ST.rig.rotation.y = W.yaw + W.ST.FACE;
    W.ST.animate(dt, W.speed, true, 0);
    if (!floorLum[mode] && !busy && !anim && labs[mode === 'old' ? 'old' : 'neu'].loadedRoom) measureFloor(labs[mode === 'old' ? 'old' : 'neu'], mode);
    W.light += (lightAt(W.pos.x, W.pos.z) - W.light) * Math.min(1, dt * 3);
    hemiL.intensity = 1.35 * W.light; keyL.intensity = 1.5 * W.light;
    if (W.speed > .25) { W.step += dt * (1.25 + .36 * W.speed); if (W.step >= 1) { W.step -= 1; sound?.footstep('lab', Math.min(1, W.speed / 3)); } } else W.step = .6;
    updatePrompt();
    // walking forward swings the camera round behind the student, so A / D steer like turning a corner
    const fwdOnly = (keys.KeyW || keys.ArrowUp) && !(keys.KeyS || keys.ArrowDown);
    if ((fwdOnly || W.auto) && !W.dragging && W.speed > .3) { let d = W.yaw - W.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); W.camYaw += d * Math.min(1, dt * 1.6); }
    // a wall behind the student: swing the camera round to the open side of the room, but only while standing or walking
    // forward. Backing or sidestepping towards a wall, a swing would flip what S / A / D mean; the arm shortens and rises instead.
    const steering = keys.KeyS || keys.ArrowDown || keys.KeyA || keys.ArrowLeft || keys.KeyD || keys.ArrowRight;
    if (!steering || W.leaving) W.camYaw += (freeYaw(W.camYaw) - W.camYaw) * Math.min(1, dt * 5);
    W.dist += (W.distT - W.dist) * Math.min(1, dt * 6);
    const reach = armReach(); W.arm += (reach - W.arm) * Math.min(1, dt * (reach < W.arm ? 14 : 3));   // pull in fast, let out gently
    { const hor = Math.cos(W.pitch) * W.arm, cx = W.pos.x - Math.sin(W.camYaw) * hor, cz = W.pos.z - Math.cos(W.camYaw) * hor;
      let over = 0; for (const [dx, dz] of [[0, 0], [.25, 0], [-.25, 0], [0, .25], [0, -.25]]) if (cellSolid(cx + dx, cz + dz)) over = 1;
      W.lift += ((over ? Math.max(0, 2.95 - (1.5 + Math.sin(W.pitch) * W.arm)) : 0) - W.lift) * Math.min(1, dt * (over ? 6 : 2.5)); }
    W.camPos.lerp(walkView(new THREE.Vector3()), Math.min(1, dt * 8));
    camera.position.copy(W.camPos); camera.lookAt(W.look);
    const fv = W.fovT + 6 * Math.min(1, Math.max(0, (W.speed - 1.5) / 1.7));   // a little wider when running, as outside
    if (Math.abs(camera.fov - fv) > .05) { camera.fov += (fv - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    // the portal home: brighter as you come close, and walking into it ends the visit
    const dd = Math.hypot(W.pos.x - WALK.door.x, W.pos.z - WALK.door.z);
    exitPortal.near(Math.min(1, Math.max(0, 1 - (dd - .8) / 3)));
    if (!W.leaving && dd < 1.0) { W.leaving = true; setTimeout(() => close(), 380); }
  }
  addEventListener('keydown', e => { if (!running || !W.on || document.body.classList.contains('story')) return; W.keys[e.code] = true; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
  addEventListener('keyup', e => { W.keys[e.code] = false; });
  { let drag = null; const el = renderer.domElement;
    el.addEventListener('pointerdown', e => { if (W.on) { drag = { x: e.clientX, y: e.clientY }; W.dragging = true; } });
    addEventListener('pointerup', () => { drag = null; W.dragging = false; });
    addEventListener('pointermove', e => { if (!drag || !W.on) return;
      const ny = W.camYaw - (e.clientX - drag.x) * .006;
      if (armReach(ny) >= armLen() * .92 || armReach(ny) >= armReach(W.camYaw)) W.camYaw = ny;   // never drag the camera into a wall
      W.pitch = Math.min(.8, Math.max(.08, W.pitch + (e.clientY - drag.y) * .004)); drag = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('wheel', e => { if (W.on) { e.preventDefault(); W.distT = Math.min(5.2, Math.max(1.8, W.distT + e.deltaY * .004)); } }, { passive: false }); }
  Promise.all([studentP, gridP]).then(([ST, g]) => { if (!ST) return; W.ST = ST; W.grid = g; ST.rig.visible = true; ST.rig.position.copy(W.pos); ST.rig.rotation.y = W.yaw + ST.FACE; scene.add(ST.rig); refreshButtons(); });

  // ---------------------------------------------------------------- buttons
  const B = {};
  const mk = (k, label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; bar.appendChild(b); B[k] = b; };
  mk('doll', 'Dollhouse', () => { W.on = false; controls.enabled = true; goView('doll'); });
  mk('inside', 'Walk', () => startWalk(false));
  mk('swap', 'Transform to new ITI', () => transform(mode === 'old'));
  mk('exit', 'Back to the village', () => close());
  function refreshButtons() {
    B.doll.classList.toggle('on', view === 'doll'); B.inside.classList.toggle('on', view === 'walk');
    B.inside.hidden = !W.ST; hint.style.display = view === 'walk' ? '' : 'none';
    B.swap.textContent = mode === 'old' ? 'Transform to new ITI' : 'Back to the old ITI';
    for (const b of Object.values(B)) b.disabled = busy && b !== B.exit;
  }
  refreshButtons();

  // ---------------------------------------------------------------- loop
  let running = true, frames = 0, time = 0, last = performance.now();
  function tick(dt) {
    time += dt;
    exitPortal.tick(dt);
    if (W.on && !fly) stepWalk(dt);
    splats.visible = labs.old.mesh.visible || labs.neu.mesh.visible;
    if (W.ST && W.ST.rig.parent) { blob.visible = W.ST.rig.visible; blob.position.set(W.ST.rig.position.x, .02, W.ST.rig.position.z); }
    if (!W.on && ask.key) { ask.key = null; if (W.ST?.look) W.ST.look.at = null; prompt.classList.add('hide'); showCard(null); }
    sheetMat.uniforms.uT.value = time; curtainMat.uniforms.uT.value = time; cardMat.uniforms.uT.value = time; compMat.uniforms.uT.value = time;
    if (!window.__freeze) {
      if (anim) { anim.t = Math.min(1, anim.t + dt / anim.dur); anim.step(anim.t); if (anim.t >= 1) { const e = anim.end; anim = null; e && e(); } }
      for (let i = tracks.length - 1; i >= 0; i--) { const tr = tracks[i];
        tr.t = Math.min(1, tr.t + dt / tr.dur); tr.step(tr.t); if (tr.t >= 1) { tracks.splice(i, 1); tr.end && tr.end(); } }
    }
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / fly.dur); const k = ease(fly.t);
      camera.position.lerpVectors(fly.p0, fly.p1, k);
      if (fly.k0 !== fly.k1) camera.position.y += Math.sin(k * Math.PI) * 2.5;
      controls.target.lerpVectors(fly.t0, fly.t1, k); camera.fov = lerp(fly.f0, fly.f1, k); camera.updateProjectionMatrix();
      if (fly.k0 !== fly.k1) setCut(lerp(fly.k0, fly.k1, sstep(fly.k1 > fly.k0 ? 0 : 0.35, fly.k1 > fly.k0 ? 0.6 : 0.95, k)));
      if (!controls.enabled) camera.lookAt(controls.target);      // gliding into the walk: no orbit controls to aim the camera
      if (fly.t >= 1) { const d = fly.done; fly = null; d && d(); }
    }
    if (!portalRunning && !window.__freeze) {
      fluid *= Math.exp(-dt * 1.2);
      if (liveSim) { simAcc += dt * SIM_RATE; const n = Math.min(4, Math.floor(simAcc)); simAcc -= n; if (n) sim.step(n);
                     if (fluid < 0.01 && !curtain.visible) liveSim = false; }
    }
    fx.tick(window.__freeze ? 0 : dt, mode);
    adapt(dt);
    const st = sim.tex(); compMat.uniforms.uFluid.value = fluid; compMat.uniforms.tSim.value = st; cardMat.uniforms.tSim.value = st; curtainMat.uniforms.tSim.value = st;
    if (phase !== 'portal' && controls.enabled) controls.update(dt);
  }
  // Adaptive quality: the refresh cap is the fastest rate ever sustained, snapped to a standard rate (30 in Low Power Mode,
  // 60, 120 on ProMotion). Under 86% of it for two 1.2 s windows: one resolution tier down. At the cap for a while: back up.
  const RATES = [30, 60, 75, 90, 120, 144, 165, 240], prFailed = PRS.map(() => 0);
  let aEl = 0, aFr = 0, aSlow = 0, aGood = 0, aBest = 0, aSettle = performance.now() + 2500;
  function adapt(dt) {
    if (pin !== null || PRS.length < 2) return;
    const now = performance.now();
    if (document.hidden || dt >= .05 || now < aSettle || phase === 'portal' || busy) { aEl = aFr = 0; return; }
    aEl += dt; aFr++; if (aEl < 1.2) return;
    const fps = aFr / aEl; aEl = aFr = 0; aBest = Math.max(aBest, fps);
    const cap = RATES.find(r => r >= aBest * .94) || aBest;
    const setTier = t => { prTier = t; renderer.setPixelRatio(PRS[t]); renderer.setSize(innerWidth, innerHeight); resizeTargets(); aSettle = now + 900; };
    if (fps < cap * .86) { aGood = 0; if (++aSlow >= 2 && prTier < PRS.length - 1) { prFailed[prTier]++; aSlow = 0; setTier(prTier + 1); } }
    else { aSlow = 0; if (fps >= cap * .97 && prTier > 0 && prFailed[prTier - 1] < 2 && ++aGood >= 4 * (1 + 2 * prFailed[prTier - 1])) { aGood = 0; setTier(prTier - 1); } }
  }
  function draw() {
    renderer.setRenderTarget(rtLab); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    if (phase === 'portal') renderer.render(frontScene, frontCam);
    else {
      renderer.autoClear = false; renderer.clear();
      renderer.render(compScene, orthoCam);
      if (curtain.visible) renderer.render(glassScene, camera);
      renderer.autoClear = true;
    }
  }
  // shaders compile off the frame (KHR_parallel_shader_compile) before they are first drawn, so opening the lab doesn't
  // stall the page; drawing waits for them, at most 2.5 s
  let warm = null;
  const warmUp = () => { const all = [[scene, camera], [frontScene, frontCam], [compScene, orthoCam], [glassScene, camera]];
    warm = Promise.race([Promise.all(all.map(([s, c]) => renderer.compileAsync(s, c).catch(() => {}))), new Promise(r => setTimeout(r, 2500))]).then(() => { warm = null; }); return warm; };
  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    tick(Math.max(dt, 0)); if (!warm) draw();
    if (++frames === 30) window.__labReady = true;
    requestAnimationFrame(frame);
  }
  function onResize() {
    camera.aspect = frontCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); frontCam.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); resizeTargets();
  }
  addEventListener('resize', onResize); resizeTargets();
  function close() {
    fluid = 1; liveSim = true; sim.drop(0.5, 0.5, 0.06, 2.0); ui.classList.add('off'); root.style.transition = 'opacity .9s ease'; root.style.opacity = 0;
    sound?.zone('village');
    onExit && onExit();             // the village wakes up underneath while the lab fades away
    setTimeout(() => { running = false; removeEventListener('resize', onResize); splats.dispose && splats.dispose(); labs.old.mesh.dispose(); labs.neu.mesh.dispose();
                       rtLab.dispose(); simRT.forEach(r => r.dispose()); bgTex && bgTex.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.remove(); }, 1000);
  }

  // ---------------------------------------------------------------- go
  setBuild(labs.old, -1, 0); setBuild(labs.neu, -1, 0);
  warmUp(); requestAnimationFrame(frame);
  sound?.zone('lab', mode);
  if (phase === 'portal') {
    root.style.transition = 'none'; root.style.opacity = 1;
    await Promise.all([labs.old.mesh.initialized, labs.old.ready]);
    runPortal();
  } else if (entry === 'step') {
    // no camera move and no zoom: we stand where the portal let us out, looking into the dollhouse while the old lab prints itself
    controls.enabled = false; view = 'doll'; setCut(1);
    camera.position.copy(PORTAL.anchor); controls.target.copy(VIEWS.doll.t); camera.fov = VIEWS.doll.fov; camera.updateProjectionMatrix(); camera.lookAt(VIEWS.doll.t);
    await Promise.all([labs.old.mesh.initialized, labs.old.ready, studentP, gridP]);
    await warmUp();
    if (await studentP) { W.ST = await studentP; W.grid = await gridP; startWalk(true); }   // you are the student, just through the portal
    fluid = 1; liveSim = true; sim.reset(); sim.drop(0.5, 0.5, 0.06, 1.6);
    const cv = renderer.domElement; cv.style.transition = 'opacity .55s ease'; requestAnimationFrame(() => { cv.style.opacity = 1; });
    setTimeout(() => { root.style.background = '#080807'; }, 700);
    assemble(labs.old, () => { applyLimits(VIEWS.doll); controls.enabled = !W.on; ui.classList.remove('off'); refreshButtons(); });
  } else {
    requestAnimationFrame(() => { root.style.opacity = 1; });
    await Promise.all([labs.old.mesh.initialized, labs.old.ready]);
    goView('doll', 3.4);
    setTimeout(() => assemble(labs.old), 900);
  }
  // test hooks for the screenshot renderer
  window.__lab = {
    snapTo: (name) => { fly = null; phase = 'studio'; const v = VIEWS[name]; view = name; camera.position.copy(v.p); controls.target.copy(v.t); camera.fov = v.fov; camera.updateProjectionMatrix(); applyLimits(v); setCut(name === 'inside' ? 0 : 1); controls.enabled = true; },
    goView, transform, assemble, labs, portalState, PT, fx, scene, floorLum, LG, setBuild, setSweep, setCut, camera, controls, tick, draw, frontCam, card, tracks, sim, curtain,
    step: (k) => { if (anim) { anim.t = k; anim.step(k); } },
    walker: () => W.ST ? { x: +W.pos.x.toFixed(2), z: +W.pos.z.toFixed(2), on: W.on, view } : null,
    debug: () => ({ on: W.on, view, fly: !!fly, ctl: controls.enabled, cam: camera.position.toArray().map(v => +v.toFixed(2)), look: W.look.toArray().map(v => +v.toFixed(2)), pos: W.pos.toArray().map(v => +v.toFixed(2)), rig: W.ST ? W.ST.rig.position.toArray().map(v => +v.toFixed(2)) : null, inScene: W.ST ? !!W.ST.rig.parent : null, busy, phase, pr: renderer.getPixelRatio(), cv: [renderer.domElement.width, renderer.domElement.height, renderer.domElement.style.width, renderer.domElement.style.height], vp: renderer.getViewport(new THREE.Vector4()).toArray(), rt: [rtLab.width, rtLab.height], dpr: devicePixelRatio, win: [innerWidth, innerHeight], prTier, light: +W.light.toFixed(2), near: ask.key, card: ask.open, floor: Object.keys(floorLum) }), walkerAim: y => { W.camYaw = y; }, walkerTo: (x, z) => { W.pos.set(x, 0, z); },
    get anim() { return anim; }, get fly() { return fly; }, get phase() { return phase; },
    // story mode (story.js) directs the visit
    story: {
      walk: pts => pts.reduce((p, [x, z]) => p.then(() => new Promise(done => { W.auto = { x, z, done }; })), Promise.resolve()),
      card: key => showCard(key),
      // a cut: the student stands at (x, z) facing (fx, fz), the camera settled behind him (the film cuts here under a still)
      place: (x, z, fx, fz) => { W.auto = null; W.speed = 0; W.pos.x = x; W.pos.z = z; W.yaw = W.camYaw = Math.atan2(fx - x, fz - z);
        if (W.ST) { W.ST.rig.position.copy(W.pos); W.ST.rig.rotation.y = W.yaw + W.ST.FACE; }
        W.arm = armReach(); W.camPos.copy(walkView(new THREE.Vector3())); camera.position.copy(W.camPos); camera.lookAt(W.look); },
      transform: () => new Promise(r => { transform(mode === 'old'); const w = () => (busy ? requestAnimationFrame(w) : r()); requestAnimationFrame(w); }),
      ready: () => W.on && !busy && !fly,
      close: () => close(),
    },
  };
  return { close };
}

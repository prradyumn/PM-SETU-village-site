// PM-SETU · V2 story: what the second film adds to the same village, built only when V2 plays and removed when it ends.
// - the ITI bus (a plain village bus, no brand): a stand-in built here until the Blender model assets/story2/models/bus.glb
//   exists, then that is used instead; it drives a route of Blender-metre points over the ground or a given height
// - the bus shelter where the street leaves the village (south end)
// - the factory's growth across the river: new sheds north of the works, raised in a time-lapse
// Coordinates: Blender metres [x, y, z], z up (toThree() converts), like the rest of the site.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const ROUTES = {
  // into the village from the south, pulling in at the shelter on the left (the street's centre line is x = -11)
  arrive: [[-10.8, -200], [-10.8, -175], [-11.2, -152], [-12.5, -143.5]],
  // away again, round the back of the village: the main street is 8 m between house fronts with handcarts and stalls on
  // both sides, so the bus takes the open track behind the west row of houses instead: north out of the shelter, west
  // between the neem and the house by the banana, then up the track. toITI picks up after a cut, west of the cattle pen,
  // haystack and charpoys (none of them colliders), coming north up the open ground to turn in at the gate,
  // head-on to the gate camera. Both were planned on a height map of the whole village rendered from above (everything
  // standing over 0.3 m and under the bus's roof counts) and every point of them sweeps the bus's full 10.2 x 2.5 m
  // footprint with 0.15 m to spare. The low plant cards they pass (bananas, shrubs) are hidden while V2 plays: clearPath.
  depart: [[-12.5, -143.5], [-12.4, -139.5], [-12.9, -136], [-14.4, -133.4], [-17.5, -132.2], [-21.5, -131.9], [-25, -131.3], [-27.4, -128.8],
    [-28.4, -124.5], [-28.6, -118.9], [-29.1, -112.9], [-29.1, -106.9], [-27.4, -100.9], [-26.9, -94.9], [-26.9, -88.9], [-27.9, -82.9],
    [-29.1, -76.9], [-29.1, -64.9], [-29.6, -58], [-29.2, -52]],
  toITI: [[-47.6, -37.5], [-47.8, -34], [-46, -25], [-44.3, -17], [-44.5, -12.4], [-45.9, -10], [-47.7, -9.4]],
  // home across the finished bridge at dusk: down the works ramp, west over the river, onto the village approach (built below)
  bridge: null,
};
// the V2 bridge's road (source/story2/scripts/bridge.py: same numbers): level 6.0 on the deck, 1:12 on both approaches; the
// works ramp leaves the deck's east end (x 127.8) in a left turn of radius 6.5 and runs north along x 134.3 to the yard.
// The bus keeps to the left lane (1.9 m left of the centre line in its own direction, as in India).
export const BRIDGE = { road: 6.0, xa: 36.2, xb: 127.8, R: 6.5, grade: 1 / 12, y: 60 };
ROUTES.bridge = (() => {
  const { road, xa, xb, R, grade, y } = BRIDGE, lane = 1.9, out = [], cx = xb, cy = y + R;
  // ramp: path from the deck end toward the yard (heading h); the bus drives it backwards, so its left is the path's right
  const ramp = []; let s = R * Math.PI / 2;
  for (let yy = 80; yy > cy; yy -= 4.5) ramp.push([cx + R, yy, road - (s + (yy - cy)) * grade, 0, 1]);
  for (let i = 8; i >= 0; i--) { const a = -Math.PI / 2 + Math.PI / 2 * i / 8; ramp.push([cx + R * Math.cos(a), cy + R * Math.sin(a), road - R * (a + Math.PI / 2) * grade, -Math.sin(a), Math.cos(a)]); }
  for (const [x, yy, z, hx, hy] of ramp) out.push([x + lane * hy, yy - lane * hx, z]);
  for (const x of [112, 90, 68, 46]) out.push([x, y - lane, road]);
  for (const x of [xa, 30, 24]) out.push([x, y - lane, road - (xa - x) * grade]);
  return out;
})();
export const SHELTER = { x: -17.3, y: -142.2, face: 90 };     // west side, facing east onto the road: a northbound bus stops on the left, as in India
const SHED_SITE = [[150, 132, 34, 18], [186, 128, 26, 16], [168, 150, 40, 14]];   // new sheds: centre x, y, length, width

export function createWorld2(v) {
  const { THREE, scene, toThree, groundAt } = v;
  const root = new THREE.Group(); root.name = 'V2 world'; root.visible = false; scene.add(root);
  // materials lit like the rest of the village: the sun and shadows from the scene, plus the baked world's diffuse sky bounce
  // (the same term industry.js adds to the works), so shaded sides read as daylit, not black
  // Sky light comes from the scene's environment map (image-based: bright from above, horizon-coloured from the side, dim
  // from below, plus a specular sheen), so faces turned from the low sun still have shape. On top, only a small warm bounce
  // from the ground on downward faces; a flat constant fill here made every shaded face the same grey.
  const ENV = v.effects?.environment || null;
  const bounce = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float upN = dot(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz));
      totalEmissiveRadiance += diffuseColor.rgb * vec3(.17, .13, .09) * clamp(.35 - .65 * upN, 0., 1.);`); };
  const lit = m => { m.onBeforeCompile = bounce; m.customProgramCacheKey = () => 'v2bounce2';
    if (ENV && 'envMap' in m) { m.envMap = ENV; m.envMapIntensity = 1.0; } return m; };
  const std = (color, o = {}) => lit(new THREE.MeshStandardMaterial({ color, roughness: .7, metalness: 0, ...o }));

  // ---------------------------------------------------------------- the bus (stand-in, three.js +Z forward, +Y up, origin at the road)
  function standInBus() {
    const g = new THREE.Group(), L = 10.2, Wd = 2.46, H = 3.05, wr = .48;
    const cream = std(0xe6dfcc, { roughness: .55 }), band = std(0x2f6b70, { roughness: .5 }), stripe = std(0x8c2f24, { roughness: .5 });
    const glass = std(0x1b2328, { roughness: .12, metalness: .3 }), dark = std(0x1a1c1d, { roughness: .8 }), chrome = std(0xb9bec2, { roughness: .3, metalness: .8 });
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
    box(Wd, H - .55, L, cream, 0, .55 + (H - .55) / 2, 0);                         // body
    box(Wd + .01, .5, L + .01, band, 0, .95, 0);                                   // the painted lower band
    box(Wd + .02, .07, L + .02, stripe, 0, 1.24, 0);                               // pinstripe
    box(Wd + .02, .95, L - 2.6, glass, 0, 2.05, -.4);                              // side windows
    box(Wd - .1, 1.05, .04, glass, 0, 2.0, L / 2 + .005);                          // windscreen
    box(Wd - .3, .7, .04, glass, 0, 2.15, -L / 2 - .005);                          // rear window
    box(.05, 2.1, .9, glass, Wd / 2 + .01, 1.6, L / 2 - 1.1);                      // the door, on the left (kerb) side: +X when +Z is forward
    box(Wd + .06, .28, .18, dark, 0, .5, L / 2 + .05); box(Wd + .06, .28, .18, dark, 0, .5, -L / 2 - .05);   // bumpers
    box(Wd - .2, .06, L - 1.2, chrome, 0, H + .03, -.2);                           // roof carrier
    for (const s of [-1, 1]) for (const z of [L / 2 - 2.0, -L / 2 + 2.3]) {        // wheels
      const w = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, .3, 20), dark); w.rotation.z = Math.PI / 2; w.position.set(s * (Wd / 2 - .12), wr, z); w.userData.wheel = true; g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * .45, wr * .45, .32, 12), chrome); hub.rotation.z = Math.PI / 2; hub.position.copy(w.position); hub.userData.wheel = true; g.add(hub);
    }
    const lamp = std(0xfff4dc, { emissive: 0xffe6b8, emissiveIntensity: 0 }), tail = std(0x6a1410, { emissive: 0xff2a14, emissiveIntensity: 0 });
    for (const s of [-1, 1]) { const h = box(.32, .2, .05, lamp, s * (Wd / 2 - .35), .82, L / 2 + .02); h.userData.lamp = 'head'; const t = box(.18, .3, .05, tail, s * (Wd / 2 - .2), .9, -L / 2 - .02); t.userData.lamp = 'tail'; }
    g.userData.wheelR = wr;
    return g;
  }
  let bus = null;
  async function makeBus(useModel = false) {   // useModel: the manifest lists the Blender bus
    if (bus) return bus;
    let model = null;
    if (useModel) try {   // the Blender model, when it has been made (meshopt GLB, origin at the road, +Z forward)
      const r = await fetch(new URL('./assets/story2/models/bus.glb', import.meta.url)); if (r.ok) model = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await r.arrayBuffer(), '')).scene;
    } catch (e) {}
    const body = model || standInBus(), grp = new THREE.Group(); grp.name = 'ITI bus'; grp.add(body); grp.visible = false; root.add(grp);
    body.traverse(o => { if (o.isMesh) { o.castShadow = o.material?.name !== 'glass'; o.receiveShadow = true; } });
    if (model) prepModel(model);
    {   // a soft contact shadow on the road (the sun's shadow map is coarse this far south; without it the bus floats)
      const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
      const r = g.createRadialGradient(32, 64, 4, 32, 64, 62); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(.6, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)');
      g.setTransform(1, 0, 0, 2, 0, -64); g.fillStyle = r; g.fillRect(0, 0, 64, 128);
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 11), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = .03; sh.renderOrder = -1; sh.name = 'bus contact shadow'; body.add(sh);
    }
    const wheels = [], lamps = []; body.traverse(o => {
      if (o.userData.wheel || /^wheel_[FR][LR]$/.test(o.name)) { if (!wheels.some(w => w.getObjectById(o.id))) wheels.push(o); }   // a wheel node, not its parts
      if (o.userData.lamp) lamps.push(o);
    });
    // (no real lights for the headlamps: a light added to the scene recompiles every material in the village and costs every
    // pixel; the lamps are emissive and the bloom carries their glow)
    bus = { grp, body, wheels, lamps, model: !!model, dist: 0, path: null };
    return bus;
  }
  // the Blender bus: every material lit like the village (sky bounce on top of the baked AO in COLOR_0, which three multiplies
  // into the base colour), lamps made emissive and tagged, the glass a thin tinted sheet that hides the interior a little
  function prepModel(model) {
    const done = new Map();
    model.traverse(o => {
      if (!o.isMesh) return;
      const m0 = o.material; let m = done.get(m0);
      if (!m) {
        m = m0; const n = m.name || '';
        if (n === 'glass') { m.transparent = true; m.opacity = .5; m.depthWrite = false; m.color.setRGB(.16, .2, .2); m.roughness = .05; m.metalness = 0; if (ENV) { m.envMap = ENV; m.envMapIntensity = 1.2; } }
        else lit(m);
        if (n === 'lamp_head') { m.emissive = new THREE.Color(0xffe6b8); m.emissiveIntensity = 0; }
        if (n === 'lamp_tail') { m.emissive = new THREE.Color(0xff2a14); m.emissiveIntensity = 0; }
        done.set(m0, m);
      }
      o.material = m;
      if (m.name === 'lamp_head') o.userData.lamp = 'head';
      if (m.name === 'lamp_tail') o.userData.lamp = 'tail';
      if (m.name === 'glass') o.castShadow = false;
    });
    model.userData.wheelR = .5;
  }
  // a route as a smooth curve in three.js space; points without a height sit on the ground
  function curve(pts) { return new THREE.CatmullRomCurve3(pts.map(p => toThree(p[0], p[1], p.length > 2 ? p[2] : groundAt(p[0], p[1]))), false, 'centripetal', .2); }
  // drive the route in `dur` seconds: from a standing start and/or to a stop (eased), or at a steady speed
  function drive(B, pts, dur, o = {}) {
    const c = curve(pts), len = c.getLength(), a = o.start === false ? 0 : .25, b = o.stop === false ? 0 : .3;   // fraction of the time spent accelerating / braking
    const prof = k => {   // distance fraction at time fraction k: trapezoid speed profile
      const vmax = 1 / (1 - a / 2 - b / 2);
      if (k < a) return vmax * k * k / (2 * a);
      if (k <= 1 - b) return vmax * (a / 2 + (k - a));
      const r = 1 - k; return 1 - vmax * r * r / (2 * b);
    };
    B.grp.visible = true; root.visible = true; let el = 0; const P = new THREE.Vector3(), T = new THREE.Vector3(), wr = B.body.userData.wheelR || .48;
    // on the ground (a route without heights) the bus sits on the terrain under its four wheels, not on the curve between
    // route points 20 m apart (which floated it or sank it by up to 8 cm), and pitches with the axles; on the bridge the
    // route's own heights are the deck's
    const onGround = pts.every(q => q.length < 3), HB = 2.6, HT = 1.0;   // half wheelbase, half track (m)
    const gAt = (x, z) => groundAt(x, -z);   // three.js x, z -> ground height
    let sy = null, sp = 0;
    B.place = (k, dt = 0) => {
      const u = Math.min(1, Math.max(0, k)); c.getPointAt(u, P); c.getTangentAt(u, T);
      const yaw = Math.atan2(T.x, T.z); let pitch = -Math.asin(Math.max(-.2, Math.min(.2, T.y)));
      if (onGround) {
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;   // forward and right on the ground
        const zf = (gAt(P.x + fx * HB + rx * HT, P.z + fz * HB + rz * HT) + gAt(P.x + fx * HB - rx * HT, P.z + fz * HB - rz * HT)) / 2;
        const zr = (gAt(P.x - fx * HB + rx * HT, P.z - fz * HB + rz * HT) + gAt(P.x - fx * HB - rx * HT, P.z - fz * HB - rz * HT)) / 2;
        const y = (zf + zr) / 2, p = -Math.atan2(zf - zr, 2 * HB);
        // the suspension takes up the terrain mesh's facets: a few hundredths of a second of give, no jitter
        const a = sy === null || !dt ? 1 : 1 - Math.exp(-dt * 12); sy = sy === null ? y : sy + (y - sy) * a; sp += (p - sp) * a;
        P.y = sy; pitch = sp;
      }
      B.grp.position.copy(P); B.grp.rotation.set(0, yaw, 0); B.grp.rotateX(pitch);
    };
    return new Promise(res => {
      B.tick = dt => {
        el += dt; const k = Math.min(1, el / dur), d = prof(k) * len, step = d - B.dist; B.dist = d;
        B.place(d / len, dt);
        for (const w of B.wheels) w.rotation.x += step / wr;
        // a heavy vehicle on a village road: a little body roll and pitch with speed
        const sp = step / Math.max(dt, 1e-3); B.body.position.y = .015 * Math.sin(el * 7.3) * Math.min(1, sp / 6); B.body.rotation.z = .006 * Math.sin(el * 1.9) * Math.min(1, sp / 6);
        if (k >= 1) { B.tick = null; res(); }
      };
      B.dist = 0; B.route = { c, len }; B.place(0);
    });
  }
  function lights(B, on) {
    for (const m of B.lamps) if (m.material) m.material.emissiveIntensity = on ? (m.userData.lamp === 'tail' ? 1.2 : 2.4) : 0;
  }

  // ---------------------------------------------------------------- Blender models of the shelter and the sheds
  // (source/story2/scripts/shelter.py, sheds.py). Their vertex colour is baked AO with weathering multiplied in; it arrives
  // linear and would read too dark next to the village's own shadows, so it is lifted and only partly applied, as on the
  // bridge. Loaded before the film starts, so makeShelter / makeSheds stay synchronous; without them the stand-ins are used.
  const softAO = g => { const done = new Set(); g.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    const c = o.geometry.attributes.color; if (c && !c.userData?.soft) { for (let i = 0; i < c.count; i++) { const a = .12 + .88 * Math.sqrt(c.getX(i)); c.setXYZ(i, a, a, a); } c.needsUpdate = true; c.userData = { soft: true }; }
    if (!done.has(o.material)) { done.add(o.material); lit(o.material); } }); return g; };
  const GLB = {};
  async function loadModels(list = []) {
    await Promise.all(['shelter', 'sheds'].filter(n => list.includes(n) && !GLB[n]).map(async n => { try {
      const r = await fetch(new URL(`./assets/story2/models/${n}.glb`, import.meta.url)); if (!r.ok) return;
      GLB[n] = softAO((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await r.arrayBuffer(), '')).scene);
    } catch (e) { console.warn('V2 ' + n, e); } }));
  }

  // ---------------------------------------------------------------- the bus shelter at the village edge
  let shelter = null;
  function makeShelter() {
    if (shelter) return shelter;
    if (GLB.shelter) {   // origin at the plinth's bottom centre, open side to +Z (three), like the stand-in
      const g = new THREE.Group(); g.name = 'V2 shelter'; g.add(GLB.shelter);
      g.position.copy(toThree(SHELTER.x, SHELTER.y, groundAt(SHELTER.x, SHELTER.y))); g.rotation.y = SHELTER.face * Math.PI / 180;
      root.add(g); shelter = g; return g;
    }
    const g = new THREE.Group(), steel = std(0x5d6a70, { roughness: .5, metalness: .6 }), tin = std(0x9aa6aa, { roughness: .45, metalness: .5, side: THREE.DoubleSide }), conc = std(0xb8b2a6, { roughness: .95 }), board = std(0xe9e3d3, { roughness: .8 });
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(new THREE.BoxGeometry(4.4, .16, 2.0), conc, 0, .08, 0);                               // plinth
    for (const x of [-2, 2]) for (const z of [-.85, .85]) add(new THREE.CylinderGeometry(.045, .045, 2.6, 8), steel, x, 1.38, z);
    const roof = add(new THREE.BoxGeometry(4.8, .04, 2.4), tin, 0, 2.72, 0); roof.rotation.x = -.09;   // sloping tin roof
    add(new THREE.BoxGeometry(4.0, .45, .06), conc, 0, .55, -.7);                             // bench front
    add(new THREE.BoxGeometry(4.0, .06, .42), conc, 0, .78, -.55);                            // bench seat
    add(new THREE.BoxGeometry(4.0, 1.2, .03), steel, 0, 1.6, -.9);                           // back panel
    add(new THREE.BoxGeometry(1.1, .7, .02), board, 1.2, 1.75, -.87);                         // a timetable board (lettered later, in code)
    g.position.copy(toThree(SHELTER.x, SHELTER.y, groundAt(SHELTER.x, SHELTER.y))); g.rotation.y = SHELTER.face * Math.PI / 180;
    root.add(g); shelter = g; return g;
  }

  // ---------------------------------------------------------------- the works grows: new sheds north of the compound
  let sheds = null;
  function makeSheds() {
    if (sheds) return sheds;
    // walls a warm off-white that has weathered (not a clean CG white, which the grade can only push to grey), darker toward the
    // ground where rain splash and dust collect, on a concrete plinth: the gradient is what seats a plain box on the earth
    const grp = new THREE.Group(), wall = std(0xcfc6b2, { roughness: .92, vertexColors: true }), roofM = std(0x8a979a, { roughness: .42, metalness: .55 }), door = std(0x36424a, { roughness: .6, metalness: .3 }), ridge = std(0x6f7b7e, { roughness: .5, metalness: .5 }), plinth = std(0x8f8a80, { roughness: .95 });
    const grime = (geo, h) => { const p = geo.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = Math.min(1, (p.getY(i) + h / 2) / h), a = .62 + .38 * Math.sqrt(k); c[i * 3] = a; c[i * 3 + 1] = a * .98; c[i * 3 + 2] = a * .95; }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo; };
    if (GLB.sheds) {   // shed_0..2: origin at the footprint centre on the floor, length along x, shutters to +Z (three)
      const list = SHED_SITE.map(([x, y, l, w], i) => {
        const node = GLB.sheds.getObjectByName('shed_' + i), s = new THREE.Group(); if (node) s.add(node);
        const gz = Math.min(groundAt(x - l / 2, y), groundAt(x + l / 2, y), groundAt(x, y - w / 2), groundAt(x, y + w / 2));
        s.position.copy(toThree(x, y, gz)); s.scale.y = .001; s.visible = false; grp.add(s); return s;
      });
      root.add(grp); sheds = { grp, list }; return sheds;
    }
    const list = SHED_SITE.map(([x, y, l, w], i) => {
      const s = new THREE.Group(), h = 7 + (i % 2) * 1.5, gz = Math.min(groundAt(x - l / 2, y), groundAt(x + l / 2, y), groundAt(x, y - w / 2), groundAt(x, y + w / 2));
      const geo = grime(new THREE.BoxGeometry(l, h, w, 1, 4, 1), h);   // (4 rows so the gradient bends low, like real splash)
      const body = new THREE.Mesh(geo, wall); body.position.y = h / 2; s.add(body);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(l + .3, .6, w + .3), plinth); pl.position.y = .3; s.add(pl);
      for (const side of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(l + .6, .12, w / 2 + .5), roofM); r.position.set(0, h + 1.1, side * w / 4); r.rotation.x = side * .26; s.add(r); }
      const rg = new THREE.Mesh(new THREE.BoxGeometry(l + .6, .25, .5), ridge); rg.position.y = h + 2.25; s.add(rg);
      for (const k of [-.3, .1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(4, 4.6, .1), door); d.position.set(l * k, 2.3, w / 2 + .05); s.add(d); }
      s.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      s.position.copy(toThree(x, y, gz - .2)); s.rotation.y = 0; s.scale.y = .001; s.visible = false; grp.add(s); return s;
    });
    root.add(grp); sheds = { grp, list }; return sheds;
  }
  // grow the sheds over `dur` seconds, one after another (steel frame up, then cladding: here simply rising)
  function growSheds(dur) {
    const S = makeSheds(); root.visible = true; let el = 0; const per = dur / S.list.length;
    S.tick = dt => { el += dt; S.list.forEach((s, i) => { const k = Math.min(1, Math.max(0, (el - i * per) / per)); s.visible = k > 0; s.scale.y = Math.max(.001, k * k * (3 - 2 * k)); }); if (el > dur) S.tick = null; };
  }
  const showSheds = on => { const S = makeSheds(); root.visible = true; S.list.forEach(s => { s.visible = on; s.scale.y = 1; }); };

  // one loop drives the bus and the sheds (story time, not frames)
  let last = performance.now(), alive = true;
  (function loop(now) { if (!alive) return; const dt = Math.min(.05, (now - last) / 1000); last = now; bus?.tick?.(dt); sheds?.tick?.(dt); requestAnimationFrame(loop); })(last);
  // ---------------------------------------------------------------- the finished bridge (V2 only)
  // The Blender model replaces the V1 bridge: V1's three pier blocks (one mesh, 'pier', in the baked village) are hidden while
  // V2 plays and shown again on reset. Lamps: material lamp_street, raised at dusk.
  let bridge = null, v1piers = null;
  async function makeBridge(useModel = false) {
    if (bridge) return bridge;
    if (!useModel) return null;
    try {
      const r = await fetch(new URL('./assets/story2/models/bridge.glb', import.meta.url)); if (!r.ok) return null;
      const g = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await r.arrayBuffer(), '')).scene;
      const lamps = [], done = new Set();
      g.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const m = o.material;
        // the baked AO arrives linear (Blender stores it as sRGB bytes): back toward perceptual, and only partly applied,
        // since the village's own shadows already darken the undersides
        const c = o.geometry.attributes.color; if (c && !c.userData?.soft) { for (let i = 0; i < c.count; i++) { const a = .12 + .88 * Math.sqrt(c.getX(i)); c.setXYZ(i, a, a, a); } c.needsUpdate = true; c.userData = { soft: true }; }
        if (!done.has(m)) { done.add(m); lit(m); if (m.name === 'lamp_street') { m.emissive = new THREE.Color(0xffd9a0); m.emissiveIntensity = 0; lamps.push(m); } } });
      g.name = 'V2 bridge'; g.visible = false; root.add(g);
      bridge = { grp: g, lamps };
    } catch (e) { console.warn('V2 bridge', e); return null; }
    return bridge;
  }
  function showBridge(on) {
    if (!bridge) return;
    bridge.grp.visible = on;
    if (!v1piers) scene.traverse(o => { if (!v1piers && o.isMesh && o.name === 'pier') v1piers = o; });
    if (v1piers) v1piers.visible = !on;
    v.renderer && (v.renderer.shadowMap.needsUpdate = true);
  }
  function bridgeLights(on) { if (bridge) for (const m of bridge.lamps) m.emissiveIntensity = on ? 3.2 : 0; }

  // compile every V2 material now (under the opening black), not on the frame each thing first appears: the sheds' first
  // frame cost 400 ms, a visible jolt in the time-lapse. Everything is made visible for the compile only, then put back.
  async function warm() {
    makeSheds(); const back = [];
    root.traverse(o => { back.push([o, o.visible]); o.visible = true; });
    const r = v.renderer; try { await (r.compileAsync ? r.compileAsync(root, v.camera, scene) : r.compile(root, v.camera, scene)); } catch (e) { console.warn('V2 warm', e); }
    for (const [o, vis] of back) o.visible = vis;
  }
  // The banana and shrub cards are camera-facing billboards up to 4.6 m wide: one standing within about two metres of the
  // bus's side cuts through it whichever way the camera looks. Shrink just those to nothing while V2 plays; reset() puts
  // them back exactly (V1 never sees the change).
  const LOW = new Set(['banana', 'shrub']), CARD = { banana: 4.2, shrub: 3.0 }; let hidden = null;
  function clearPath() {
    if (hidden) return; hidden = [];
    const segs = []; for (const k of ['arrive', 'depart', 'toITI']) { const P = ROUTES[k]; for (let i = 1; i < P.length; i++) segs.push([P[i - 1], P[i]]); }
    const near = (x, y, r) => segs.some(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) < r; });
    const keys = new Set(); for (const t of v.lay?.trees || []) if (LOW.has(t.t) && near(t.x, t.y, 1.45 + CARD[t.t] * (t.s || 1) * .5)) keys.add(t.x.toFixed(2) + ',' + t.y.toFixed(2));
    if (!keys.size) return;
    const M = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0), p = new THREE.Vector3();
    scene.traverse(o => { if (!o.isInstancedMesh || o.parent === root) return;
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); p.setFromMatrixPosition(M);
        if (keys.has(p.x.toFixed(2) + ',' + (-p.z).toFixed(2))) { hidden.push([o, i, M.clone()]); o.setMatrixAt(i, Z); o.instanceMatrix.needsUpdate = true; } } });
  }
  function restorePath() { for (const [o, i, M] of hidden || []) { o.setMatrixAt(i, M); o.instanceMatrix.needsUpdate = true; } hidden = null; }
  function reset() {
    restorePath(); root.visible = false; showBridge(false); bridgeLights(false); if (bus) { bus.tick = null; bus.grp.visible = false; lights(bus, false); }
    if (sheds) { sheds.tick = null; sheds.list.forEach(s => { s.visible = false; s.scale.y = .001; }); }
  }
  return { root, warm, clearPath, loadModels, makeBus, makeBridge, showBridge, bridgeLights, drive, lights, makeShelter, makeSheds, growSheds, showSheds, curve, reset, ROUTES, SHELTER, get bus() { return bus; } };
}

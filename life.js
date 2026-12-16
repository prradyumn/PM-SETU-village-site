// PM-SETU · a lived-in village: the everyday things that make a Bihar village feel inhabited at seven in the morning,
// with nobody in frame. Shops opened for the day, a chai stall at the lane corner, parked bikes and an e-rickshaw,
// charpais and plastic chairs, dung cakes drying on back walls, kitchen fires whose smoke hangs flat over the roofs,
// hand-painted wall advertisements and the film's title painted on a lane wall.
// Props come from life/kit.glb (Blender: tools/life, CC0 sources in CREDITS.txt). Painted surfaces are Gemini-made
// backgrounds (assets/life/tex) with the lettering drawn here, so every word is correct Hindi and easy to change.
// Everything static is merged per material (a handful of draw calls); only cloth, steam and smoke move.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TEX = new URL('./assets/life/tex/', import.meta.url).href;
const KIT = new URL('./life/kit.bin', import.meta.url).href;

// a gzip'd meshopt GLB (tools/build.mjs, step "life"); works whether or not the host already un-gzipped it
export async function loadGLB(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  let buf = new Uint8Array(await r.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer, '');
}
const D = Math.PI / 180;

// ---------------------------------------------------------------- where everything goes (Blender metres: x east, y north)
// rot: degrees about the vertical; 0 = the prop's front faces south (-y), 90 = east, -90 = west, 180 = north.
// The main street runs north–south at x ≈ -10.6: west shop fronts at x -14.2 (face east), east fronts at x -5.8 (face west).
export const PROPS = [
  // the lane corner where Ravi's lane meets the main street: the chai stall and its regulars' chairs
  ['chai_stall', -16.3, -11.3, 90],
  ['monobloc_chair_white', -13.3, -9.2, 62], ['monobloc_chair_red', -13.1, -13.4, 118], ['monobloc_chair_white', -15.0, -14.6, 160],
  // west side, south to north
  ['charpai', -13.2, -59.8, 90], ['plastic_drum_blue', -13.5, -56.4, 0], ['steel_bucket', -13.0, -55.7, 0],
  ['bicycle_roadster', -13.35, -51.0, 180],
  ['monobloc_chair_red', -13.2, -48.6, 75], ['monobloc_chair_white', -13.3, -46.6, 104],
  ['matka_pair', -13.5, -43.8, 90],
  ['handcart_veg', -12.6, -40.6, 180],
  ['kirana_dressing', -14.0, -32.6, 90],
  ['motorbike_commuter', -12.8, -26.2, 162],
  ['barber_chair_open', -13.2, 9.4, 90],
  // east side
  ['puncture_shop', -6.9, -55.6, -90],
  ['e_rickshaw', -8.1, -51.2, 174],
  ['monobloc_chair_red', -6.8, -36.8, -98], ['monobloc_chair_white', -6.9, -35.2, -76],
  ['handcart_veg', -7.7, -27.9, 4],
  ['bicycle_roadster', -6.7, -21.6, 0], ['steel_bucket', -6.6, -16.9, 0], ['clay_planter', -6.5, -9.0, 0],
  ['motorbike_commuter', -7.3, -2.8, 8],
  // back yards: where the cooking, drying and storing happen
  ['dung_cakes_wall', -23.65, -33.2, -90], ['dung_cakes_wall', -23.95, -47.6, -90], ['dung_cakes_wall', 3.15, -31.3, 90],
  ['dung_cake_stack', -27.6, -44.2, 0], ['dung_cake_stack', 5.6, -46.5, 30],
  ['firewood_stack', -25.0, -38.6, 90], ['firewood_stack', 3.9, -24.0, -90],
  ['charpai', -27.4, -30.4, 20], ['tulsi_chaura', -26.2, -41.6, 0], ['tulsi_chaura', 4.9, -37.5, 0],
  ['matka_pair', -24.7, -28.2, -90], ['plastic_drum_blue', 3.7, -28.6, 0],
  // Ravi's lane, which the dawn shots look down: the everyday things that live against walls and by gates (clear of the two
  // painted walls and of the paths he walks, gate -> lane at x -32.5 and the lane itself at y -8.4 .. -10)
  ['matka_pair', -21.9, -6.6, 0], ['steel_bucket', -21.0, -6.75, 0], ['tulsi_chaura', -25.3, -6.9, 0], ['plastic_drum_blue', -23.0, -6.8, 0],
  ['clay_planter', -14.6, -15.75, 180], ['firewood_stack', -23.6, -15.9, 180], ['dung_cake_stack', -21.9, -15.7, 20],
  ['charpai', -27.8, -7.2, 8],   // (nothing between the lane camera and Ravi's yard: that shot is his)
  // the open ground on the way to the fields and the ITI
  ['tractor', -40.5, -47.2, 122],
  // the ghat: a pennant over the steps, chairs by the old tea stall, a bucket by the water
  ['flag_pennant', 21.4, -7.6, 0],
  ['monobloc_chair_white', 12.1, 10.0, 200], ['monobloc_chair_red', 14.4, 9.6, 165], ['steel_bucket', 19.6, -3.1, 0],
];

// a wall-mounted prop: raised off the ground (metres above the street)
const LIFT = { electric_meter_box: 1.5 };

// kitchen fires at the backs of houses: their smoke climbs and then flattens over the roofs in the cold morning air
const HEARTHS = [[-27.0, -62.0], [-28.0, -38.5], [-26.6, -27.0], [-27.0, 5.0], [-26.0, 20.0], [4.0, -55.0], [5.0, -40.5],
  [4.5, -25.0], [4.2, -10.0], [5.0, 15.0], [-43.6, -35.0], [-38.0, -57.5], [-46.0, 2.0], [7.0, 40.0], [-27.0, 46.0]];

// hand-painted wall advertisements (fictional businesses, no phone numbers) and the film's painted title.
// at: a point in the street/lane in front of the wall; dir: the way to look to find the wall; z: bottom edge above ground.
const WALLS = [
  { id: 'title', at: [-18.6, -11.4], dir: [0, -1], w: 5.4, h: 1.99, z: 0.55, base: 'title_wall', icon: 'icon_gear',
    lines: [{ t: 'पीएम-सेतु', f: 'Yatra One', s: .34, c: '#1f5a3a' }, { t: 'हुनर से रोज़गार तक', f: 'Yatra One', s: .16, c: '#b4430f' },
            { t: 'सरकारी आईटीआई · नए ट्रेड · प्रवेश जारी', f: 'Tiro Devanagari Hindi', s: .085, c: '#2b2b28' }] },
  { id: 'cement', at: [-18.6, -10.6], dir: [0, 1], w: 4.4, h: 2.1, z: 0.6, base: 'wallad_white_red', icon: 'icon_cement',
    lines: [{ t: 'पक्का घर, मज़बूत नींव', f: 'Yatra One', s: .19, c: '#a3221b' }, { t: 'सीमेंट · सरिया · बालू · गिट्टी', f: 'Tiro Devanagari Hindi', s: .12, c: '#1c3f7a' },
            { t: 'नंदन ट्रेडर्स, मेन रोड', f: 'Yatra One', s: .1, c: '#222' }] },
  { id: 'mobile', at: [-10.6, -45.5], dir: [1, 0], w: 3.0, h: 1.42, z: 3.2, base: 'wallad_blue', icon: 'icon_phone',
    lines: [{ t: 'मोबाइल रिपेयरिंग', f: 'Yatra One', s: .2, c: '#fff7e6' }, { t: 'रिचार्ज · फ़ोटोकॉपी · ऑनलाइन फ़ॉर्म', f: 'Tiro Devanagari Hindi', s: .105, c: '#ffe27a' },
            { t: 'राजा मोबाइल सेंटर', f: 'Yatra One', s: .11, c: '#fff' }] },
  { id: 'coaching', at: [-10.6, -55.2], dir: [-1, 0], w: 3.4, h: 1.88, z: 3.4, base: 'wallad_yellow', icon: 'icon_books',
    lines: [{ t: 'प्रगति कोचिंग क्लासेज़', f: 'Yatra One', s: .17, c: '#173f2a' }, { t: 'कक्षा 6 से 12 · गणित · विज्ञान · अंग्रेज़ी', f: 'Tiro Devanagari Hindi', s: .095, c: '#7a1f12' },
            { t: 'बस स्टैंड के पास', f: 'Yatra One', s: .1, c: '#173f2a' }] },
  { id: 'krishi', at: [-37.0, -27.0], dir: [0, -1], w: 3.8, h: 1.81, z: 0.85, base: 'wallad_white_red', icon: 'icon_seeds',
    lines: [{ t: 'खाद · बीज · कीटनाशक', f: 'Yatra One', s: .19, c: '#1b5e20' }, { t: 'किसान कृषि सेवा केंद्र', f: 'Yatra One', s: .14, c: '#a3221b' },
            { t: 'उचित दाम · सही सलाह', f: 'Tiro Devanagari Hindi', s: .1, c: '#222' }] },
];
// the painted area inside each Gemini background (fractions of the cropped image: left, top, right, bottom)
const BOX = { wallad_blue: [.12, .12, .88, .88], wallad_yellow: [.13, .17, .87, .82], wallad_white_red: [.1, .16, .9, .83], title_wall: [.16, .17, .84, .83],
  tin_sign_yellow: [.06, .12, .94, .88], wood_board_green: [.07, .14, .93, .86], tin_board_white: [.07, .14, .93, .86] };
// boards that belong to kit props (decal_<id> materials)
const BOARDS = {
  chai_board: { base: 'wood_board_green', aspect: 2.18, lines: [{ t: 'चाय ₹10', f: 'Yatra One', s: .38, c: '#ffe9b0' }, { t: 'बिस्कुट · मठरी · समोसा', f: 'Tiro Devanagari Hindi', s: .16, c: '#fff' }] },
  puncture_board: { base: 'tin_board_white', aspect: 2, lines: [{ t: 'पंचर', f: 'Yatra One', s: .4, c: '#b3150f' }, { t: 'यहाँ टायर-ट्यूब का पंचर बनता है', f: 'Tiro Devanagari Hindi', s: .12, c: '#1c2f6b' }] },
  kirana_board: { base: 'tin_sign_yellow', aspect: 3, lines: [{ t: 'मुन्ना जनरल स्टोर', f: 'Yatra One', s: .42, c: '#a3150d' }, { t: 'किराना · दूध · अंडे · रिचार्ज', f: 'Tiro Devanagari Hindi', s: .19, c: '#1c2f6b' }] },
  sachets: { image: 'sachet_strips', keyWhite: true },
  packets: { image: 'shop_shelf' },
  tarp: { image: 'tarp_blue' },
};

export async function installLife(v) {
  const { THREE, scene, camera, toThree, renderer } = v;
  const uTime = v.uTime;

  // ---------------------------------------------------------------- fonts for the sign painting
  if (!document.getElementById('life-fonts')) {
    const l = document.createElement('link'); l.id = 'life-fonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Yatra+One&family=Tiro+Devanagari+Hindi&family=Kalam:wght@400;700&display=swap';
    l.loaded = new Promise(r => { l.onload = r; l.onerror = r; setTimeout(r, 6000); });
    document.head.appendChild(l);
  }
  // the stylesheet first (its @font-face rules), then the Devanagari faces themselves
  const fontsReady = document.getElementById('life-fonts').loaded.then(() => Promise.all(['Yatra One', 'Tiro Devanagari Hindi', 'Kalam']
    .map(f => document.fonts.load(`40px "${f}"`, 'पीएम-सेतु हुनर ₹10').catch(() => {}))));

  // ---------------------------------------------------------------- lighting that sits with the baked village
  // The village is baked (Cycles lightmaps); live props get the real sun and its shadows, plus the sky's diffuse bounce
  // the bake has, as an emissive term (the same numbers the industrial estate uses) scaled by the prop's own baked AO.
  const env = v.effects.environment;
  function settle(mat) {
    if (!mat || mat.userData.settled) return mat; mat.userData.settled = true;
    // the glTF textures arrive with anisotropy 1: walls and floors seen at a glancing angle smear and band between mip levels as the camera moves
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (mat[k] && mat[k].anisotropy < 8) { mat[k].anisotropy = Math.min(8, maxAniso); mat[k].needsUpdate = true; }
    if (env && 'envMap' in mat) { mat.envMap = env; mat.envMapIntensity = .55; }
    const aoAttr = mat.defines && 'LIFE_AO' in mat.defines;   // merged props: AO in its own attribute (the vertex colour also carries the base colour)
    mat.customProgramCacheKey = () => aoAttr ? 'life-ao' : 'life';
    mat.onBeforeCompile = sh => {
      if (aoAttr) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAO; varying float vAO;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAO = aAO;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n#ifdef LIFE_AO\nvarying float vAO;\n#endif')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 nW = inverseTransformDirection(normal, viewMatrix);
          #if defined(LIFE_AO)
            float ao = clamp(vAO * 1.15, 0., 1.);
          #elif defined(USE_COLOR)
            float ao = clamp(vColor.r * 1.15, 0., 1.);
          #else
            float ao = 1.;
          #endif
          totalEmissiveRadiance += diffuseColor.rgb * vec3(.29, .33, .40) * (.83 + .48 * nW.y) * (.35 + .65 * ao); }`);
    };
    // the AO lives in COLOR_0; three multiplies vertex colour into the base colour, which is the contact darkening we want
    return mat;
  }

  // ---------------------------------------------------------------- ground: the surface the village is built on
  const ray = new THREE.Raycaster(); ray.camera = camera;
  const groundTargets = ['built', 'terrain', 'blocks'].map(n => scene.getObjectByName(n)).filter(Boolean);
  const down = new THREE.Vector3(0, -1, 0);
  // Every prop asks what it stands on: a ray straight down, kept only if it lands on something facing up. Asking three's
  // raycaster meant testing every triangle of the village for each of them (2.5 s of the load). The same test over a grid:
  // the up-facing triangles, in world space, binned by where they lie on the map.
  let upGrid = null;
  function buildUpGrid() {
    const CELL = 4, cells = new Map(), wide = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), T = new THREE.Triangle();
    for (const root of groundTargets) root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.layers.test(ray.layers) || !o.material) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, count = idx ? idx.count : pos.count, dr = g.drawRange, M = o.matrixWorld;
      const multi = Array.isArray(o.material), spans = multi ? g.groups.map(G => [G.start, G.start + G.count, o.material[G.materialIndex]]) : [[0, count, o.material]];
      for (const [s0, s1, mat] of spans) {
        if (!mat || mat.side === THREE.BackSide) continue;
        for (let i = Math.max(s0, dr.start), e = Math.min(count, s1, dr.start + dr.count); i + 3 <= e; i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
          if (T.set(a, b, c).getNormal(n).y <= .7) continue;          // the face normal as the raycaster reports it (object space)
          a.applyMatrix4(M); b.applyMatrix4(M); c.applyMatrix4(M);
          if (T.getNormal(n).y <= 0) continue;                        // seen from above
          const t = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z];
          const x0 = Math.floor(Math.min(a.x, b.x, c.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x, c.x) / CELL), z0 = Math.floor(Math.min(a.z, b.z, c.z) / CELL), z1 = Math.floor(Math.max(a.z, b.z, c.z) / CELL);
          if ((x1 - x0 + 1) * (z1 - z0 + 1) > 256) { wide.push(t); continue; }
          for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 100003 + z, L = cells.get(k); if (L) L.push(t); else cells.set(k, [t]); }
        }
      }
    });
    return { CELL, cells, wide };
  }
  function topUnder(x, y, z, far) {   // the highest up-facing surface under (x, z), between y - far and y; -Infinity if none
    upGrid ||= buildUpGrid();
    let best = -Infinity;
    const scan = L => { if (!L) return; for (const t of L) {
      const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]); if (!d) continue;
      const u = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d, w = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d, q = 1 - u - w;
      if (u < 0 || w < 0 || q < 0) continue;
      const h = u * t[1] + w * t[4] + q * t[7]; if (h <= y && h >= y - far && h > best) best = h; } };
    scan(upGrid.cells.get(Math.floor(x / upGrid.CELL) * 100003 + Math.floor(z / upGrid.CELL))); scan(upGrid.wide);
    return best;
  }
  function surfaceAt(xb, yb) {
    const g0 = v.groundAt(xb, yb), o = toThree(xb, yb, g0 + 1.2);   // from knee-to-head height: plinths and steps count, shop awnings and chhajjas overhead don't
    const top = topUnder(o.x, o.y, o.z, 3);
    return top > -Infinity ? Math.max(top, g0 - .05) : g0;
  }
  // a wall: cast from a point in the street toward it at eye height, return the hit point and outward normal
  function wallAt(xb, yb, dx, dy, zAbove = 1.6) {
    const g0 = v.groundAt(xb, yb), o = toThree(xb, yb, g0 + zAbove), d = new THREE.Vector3(dx, 0, -dy).normalize();
    ray.set(o, d); ray.far = 14;
    const hit = ray.intersectObjects(groundTargets, true).find(h => h.object.isMesh && !h.object.isInstancedMesh && h.face && Math.abs(h.face.normal.y) < .3 && h.distance > .4);
    if (!hit) return null;
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); n.y = 0; n.normalize();
    return { p: hit.point, n, g: g0 };
  }

  // ---------------------------------------------------------------- textures (Gemini) and sign painting
  const loadImg = src => new Promise(r => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const imgs = new Map(); const img = id => imgs.get(id) || imgs.set(id, loadImg(TEX + id + '.webp')).get(id);
  for (const w of WALLS) { img(w.base); if (w.icon) img(w.icon); }   // the painted walls' pictures: on their way while the props are placed, not after
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso); return t; }

  // paint lettering like a sign painter: slightly uneven baseline and size, a soft shadow line, chipped and faded paint
  function paintLines(g, W, H, lines, x0, x1, top, bottom) {
    const n = lines.length, span = bottom - top; let y = top;
    const fit = Math.min(1, span * .86 / (lines.reduce((a, l) => a + l.s, 0) * H)), total = lines.reduce((a, l) => a + l.s, 0) * H * fit;
    const gap = Math.max(0, (span - total) / (n + 1)); y += gap;
    lines.forEach((l, i) => {
      let size = l.s * H * fit; g.font = `${size}px "${l.f}"`;
      const maxW = (x1 - x0) * .96; const w = g.measureText(l.t).width; if (w > maxW) { size *= maxW / w; g.font = `${size}px "${l.f}"`; }
      const cx = (x0 + x1) / 2, cy = y + size * .82;
      g.save(); g.translate(cx, cy); g.rotate((Math.sin(i * 12.9 + l.t.length) * .006)); g.textAlign = 'center';
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillText(l.t, size * .025, size * .03);   // the painter's shade line
      g.fillStyle = l.c; g.globalAlpha = .93; g.fillText(l.t, 0, 0); g.restore();
      y += size + gap;
    });
    // chips and fading: knock small holes out of the fresh paint so the wall shows through
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.save(); g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 900; k++) { g.globalAlpha = .15 + r() * .5; g.beginPath(); g.arc(x0 + r() * (x1 - x0), top + r() * span, .6 + r() * r() * 5, 0, 7); g.fill(); }
    g.restore();
  }
  async function painted(spec, W, H, feather = 0) {
    await fontsReady;
    const [base, icon] = await Promise.all([img(spec.base), spec.icon ? img(spec.icon) : null]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    if (base) g.drawImage(base, 0, 0, W, H); else { g.fillStyle = '#ece6d8'; g.fillRect(0, 0, W, H); }
    // lettering on its own layer (so the chips only remove paint, not the wall)
    const L = document.createElement('canvas'); L.width = W; L.height = H; const lg = L.getContext('2d');
    const [bx0, by0, bx1, by1] = (BOX[spec.base] || [.09, .14, .91, .86]).map((f, i) => f * (i % 2 ? H : W));
    const iconW = icon ? Math.min((by1 - by0) * 1.0, (bx1 - bx0) * .3) : 0, gutter = (bx1 - bx0) * .03;
    paintLines(lg, W, H, spec.lines, bx0 + (icon ? iconW + gutter : 0), bx1, by0, by1);
    if (icon) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .96; g.drawImage(icon, bx0 + gutter * .3, (by0 + by1 - iconW) / 2, iconW, iconW); g.restore(); }   // multiply: its white ground disappears into the wall
    g.drawImage(L, 0, 0);
    if (feather) {   // a ragged, soft edge so the whitewash patch melts into the wall it is painted on
      const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d'), f = Math.min(W, H) * feather;
      let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      mg.filter = `blur(${f * .35}px)`; mg.fillStyle = '#fff'; mg.fillRect(f, f, W - 2 * f, H - 2 * f);
      for (let k = 0; k < 160; k++) { const t = r(), side = k % 4, rad = f * (.3 + r() * .9);
        const x = side < 2 ? t * W : (side === 2 ? f * .9 : W - f * .9), y = side < 2 ? (side ? H - f * .9 : f * .9) : t * H;
        mg.beginPath(); mg.arc(x, y, rad, 0, 7); mg.fill(); }
      g.save(); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.restore();
    }
    return canvasTex(c);
  }

  // ---------------------------------------------------------------- the kit
  const kit = await loadGLB(KIT).catch(e => { console.warn('life kit unavailable', e.message); return null; });
  const nodes = new Map(); kit?.scene.children.forEach(o => nodes.set(o.name, o));
  const decalTex = new Map();
  async function boardTex(id) {
    if (decalTex.has(id)) return decalTex.get(id);
    const spec = BOARDS[id]; let p;
    if (!spec) p = Promise.resolve(null);
    else if (spec.lines) p = painted(spec, 1024 * Math.min(2, spec.aspect), Math.round(1024 * Math.min(2, spec.aspect) / spec.aspect));
    else p = img(spec.image).then(im => {
      if (!im) return null; if (!spec.keyWhite) { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; return t; }
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), a = d.data;   // the generated white backdrop becomes transparent
      for (let i = 0; i < a.length; i += 4) { const m = Math.min(a[i], a[i + 1], a[i + 2]); a[i + 3] = m > 238 ? 0 : m > 215 ? (238 - m) * 11 : 255; }
      g.putImageData(d, 0, 0); return canvasTex(c);
    });
    decalTex.set(id, p); return p;
  }
  async function dressMaterial(m) {
    const id = /^decal_(.+?)(\.\d+)?$/.exec(m.name)?.[1];
    if (id) { const t = await boardTex(id === 'chai' ? 'chai_board' : id); if (t) { m.map = t; m.color?.set(0xffffff); if (BOARDS[id]?.keyWhite) { m.transparent = false; m.alphaTest = .5; m.side = THREE.DoubleSide; } m.needsUpdate = true; } }
    return settle(m);
  }
  const mats = new Set(); kit?.scene.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m)); });
  await Promise.all([...mats].map(dressMaterial));

  // the moving bits: cloth that waves from its pole, sachet strips that sway, kept as their own meshes
  const moving = /flag_pennant_cloth|sachet/i;
  function wave(mesh, kind) {
    const m = mesh.material = mesh.material.clone(); m.userData.settled = false; settle(m);
    const prev = m.onBeforeCompile; m.customProgramCacheKey = () => 'life-wave-' + kind;
    mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox;
    m.onBeforeCompile = sh => { prev(sh); sh.uniforms.uT = uTime; sh.uniforms.uB = { value: new THREE.Vector4(bb.min.x, bb.max.x, bb.min.y, bb.max.y) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform vec4 uB;')
        .replace('#include <begin_vertex>', kind === 'flag' ? `#include <begin_vertex>
          float k = clamp((position.x - uB.x) / max(.001, uB.y - uB.x), 0., 1.);
          transformed.z += sin(uT * 4.2 - k * 5.5) * .09 * k + sin(uT * 7.3 - k * 9.) * .025 * k;
          transformed.y += sin(uT * 3.1 - k * 4.) * .03 * k;` : `#include <begin_vertex>
          float k = clamp((uB.w - position.y) / max(.001, uB.w - uB.z), 0., 1.);
          transformed.z += sin(uT * 1.7 + position.x * 9.) * .025 * k * k;`); };
  }

  // compressed glTF attributes are quantized integers: rebuild each mesh as plain float position/normal/uv/colour so
  // copies can be transformed and merged (colour = baked AO, white when a mesh has none)
  function plain(src) {
    const s0 = src.index ? src.toNonIndexed() : src, n = s0.attributes.position.count, g = new THREE.BufferGeometry();
    const take = (a, size, fill) => { const f = new Float32Array(n * size); if (!a) { f.fill(fill); return new THREE.BufferAttribute(f, size); }
      for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) f[i * size + k] = k < a.itemSize ? a.getComponent(i, k) : fill; return new THREE.BufferAttribute(f, size); };
    g.setAttribute('position', take(s0.attributes.position, 3, 0)); g.setAttribute('normal', take(s0.attributes.normal, 3, 0));
    g.setAttribute('uv', take(s0.attributes.uv, 2, 0)); g.setAttribute('color', take(s0.attributes.color, 3, 1));
    const ao = new Float32Array(n); for (let i = 0; i < n; i++) ao[i] = g.attributes.color.array[i * 3]; g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1));
    if (!s0.attributes.normal) g.computeVertexNormals();
    return g;
  }
  // static props: every placed copy, baked into world space, then merged by material
  // materials that differ only in colour and roughness share one draw: same textures, alpha mode, sides, metal or not.
  // Signboards (decal_*) and anything transparent or emissive keep their own material ('own:').
  const texId = t => t ? [t.source?.uuid || t.uuid, t.repeat.x, t.repeat.y, t.offset.x, t.offset.y, t.rotation, t.channel].join(',') : '-';   // same image at another tiling is another texture
  // paint and panels laid flush on another surface (signboards, rust patches, a cooler's pad, geru on limewash, a mirror,
  // a solar cell face): drawn with a small depth bias so they win the depth test instead of flickering against it
  const OVERLAY = /^(decal_|rust|cooler_pad|geru|mirror|solar)/;
  function mergeKey(m) {
    if (/^decal_/.test(m.name) || m.transparent || (m.emissive && m.emissive.getHex() && m.emissiveIntensity > 0)) return 'own:' + m.uuid;
    return [texId(m.map), texId(m.normalMap), texId(m.roughnessMap), texId(m.metalnessMap), texId(m.aoMap), m.alphaTest > 0 ? 'mask' : 'opaque', m.side, (m.metalness ?? 0) > .5 ? 'metal' : 'dielectric', OVERLAY.test(m.name) ? 'overlay' : 'base'].join('|');
  }
  const byMat = new Map(), dynamic = [], placed = [];
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  for (const [name, xb, yb, rot, opt = {}] of PROPS) {
    const src = nodes.get(name); if (!src) continue;
    const z = surfaceAt(xb, yb) + (LIFT[name] || 0) + (opt.z || 0);
    _q.setFromAxisAngle(up, rot * D); _m.compose(toThree(xb, yb, z), _q, _s.setScalar(opt.s || 1));
    placed.push({ name, xb, yb, z, rot });
    kit.scene.updateMatrixWorld(true);
    src.traverse(o => {
      if (!o.isMesh) return;
      // the props are authored at the origin, so a node's own transform is the mesh dequantisation (scale + offset): keep it
      const world = _m.clone().multiply(o.matrixWorld);
      if (moving.test(o.name) || moving.test(o.material.name || '')) {
        const c = o.clone(); c.geometry = o.geometry; c.matrixAutoUpdate = false; c.matrix.copy(world); c.castShadow = true; c.receiveShadow = true;
        wave(c, /flag/i.test(o.name) ? 'flag' : 'sachet'); scene.add(c); dynamic.push(c); return;
      }
      collect(byMat, o, world);
    });
  }
  const group = new THREE.Group(); group.name = 'village life'; scene.add(group);
  for (const mesh of buildMerged(byMat)) group.add(mesh);
  function collect(by, o, world) {   // one mesh, transformed by world, into its merge group
    const g = plain(o.geometry).applyMatrix4(world), m = o.material, key = mergeKey(m);
    if (!by.has(key)) by.set(key, { mats: [], list: [] });
    const e = by.get(key); e.mats.push(m);
    if (!key.startsWith('own:')) { const c = g.attributes.color.array, k = m.color; for (let i = 0; i < c.length; i += 3) { c[i] *= k.r; c[i + 1] *= k.g; c[i + 2] *= k.b; } }   // base colour into the vertices
    e.list.push(g);
  }
  // a node (Ravi's house, one stage of it) as a few merged meshes in its own space, keeping its transform and name
  function mergeNode(root) {
    root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map();
    root.traverse(o => { if (o.isMesh && o.visible) collect(by, o, inv.clone().multiply(o.matrixWorld)); });
    const out = new THREE.Group(); out.name = root.name; out.position.copy(root.position); out.quaternion.copy(root.quaternion); out.scale.copy(root.scale);
    for (const m of buildMerged(by)) out.add(m); return out;
  }
  function buildMerged(by) { const out = [];
  for (const [key, { mats, list }] of by) {
    const merged = mergeGeometries(list, false); if (!merged) continue;
    let mat = mats[0].clone(); mat.userData = {};   // a copy: the kit's own materials stay as they are for make()
    if (!key.startsWith('own:')) {   // one material for the group: white (the colour is in the vertices), the members' mean roughness
      mat.color.set(0xffffff); mat.roughness = mats.reduce((a, m) => a + (m.roughness ?? 1), 0) / mats.length;
      mat.name = 'life:' + key;
    }
    if (key.endsWith('|overlay') || OVERLAY.test(mats[0].name)) Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    mat.vertexColors = true; mat.defines = { ...(mat.defines || {}), LIFE_AO: '' }; mat.userData.settled = false; mat.needsUpdate = true; settle(mat);
    const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; out.push(mesh);
  } return out; }
  // a prop for somebody else to place (Ravi's yard, the bridge site in the story): a fresh copy with settled materials
  function make(name) { const s = nodes.get(name); if (!s) return null; const c = s.clone(true), g = new THREE.Group(); g.name = name; g.add(c);   // the clone keeps its dequantisation transform; move the group
    c.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; settle(o.material); } }); return g; }

  // ---------------------------------------------------------------- warm bulbs inside the shops that have opened
  const bulbs = [[-15.4, -40.55], [-15.4, -32.6], [-15.4, 5.55], [-4.6, -67.35], [-4.6, -61.45], [-4.6, -30.95]];
  const bulbGeo = new THREE.SphereGeometry(.06, 10, 8), bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .72, .4).multiplyScalar(9), toneMapped: true });
  const bulbIM = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbs.length);
  bulbs.forEach(([x, y], i) => bulbIM.setMatrixAt(i, _m.makeTranslation(toThree(x, y, v.groundAt(x, y) + 2.55))));
  bulbIM.userData.noReflect = true; group.add(bulbIM);

  // ---------------------------------------------------------------- kitchen smoke over the roofs, steam off the chai kettle
  const hearths = HEARTHS.map(([x, y]) => v.addSmoke(x, y, v.groundAt(x, y) + 2.4, 'hearth'));
  const chai = placed.find(p => p.name === 'chai_stall');
  let steam = null;
  if (chai) { const off = new THREE.Vector3(.35, 0, -.25).applyAxisAngle(up, chai.rot * D); steam = v.addSmoke(chai.xb + off.x, chai.yb - off.z, chai.z + 1.25, 'chulha'); }

  // ---------------------------------------------------------------- the painted walls
  const walls = [];
  await Promise.all(WALLS.map(async w => {
    const hit = wallAt(w.at[0], w.at[1], w.dir[0], w.dir[1]); if (!hit) { console.warn('life: no wall for', w.id); return; }
    const tex = await painted(w, 2048, Math.round(2048 * w.h / w.w), .045);
    const mat = settle(new THREE.MeshStandardMaterial({ map: tex, roughness: .92, color: 0xdcd8d0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w.w, w.h), mat);
    const street = hit.p.clone().addScaledVector(hit.n, 1.2);   // the ground in front of the wall, not the building's own top
    m.position.copy(hit.p).addScaledVector(hit.n, .015); m.position.y = surfaceAt(street.x, -street.z) + w.z + w.h / 2;
    m.lookAt(m.position.clone().add(hit.n)); m.receiveShadow = true; m.userData.wall = w.id; group.add(m);
    walls.push({ id: w.id, mesh: m, center: m.position.clone(), normal: hit.n.clone(), w: w.w, h: w.h });
  }));

  renderer.shadowMap.needsUpdate = true; v.aaa?.invalidate?.();
  // compiled for the composer's target, where the scene is drawn (see warmPrograms in index.html)
  { const rt = renderer.getRenderTarget(); renderer.setRenderTarget(v.composer.renderTarget1); renderer.compileAsync(scene, camera).catch(() => {}); renderer.setRenderTarget(rt); }   // not waited for here: index.html does, before the first frame

  const api = { group, dynamic, walls, placed, hearths, steam, make, mergeNode, has: n => nodes.has(n), surfaceAt, wallAt, painted, fontsReady,
    wall: id => walls.find(w => w.id === id), prop: name => placed.filter(p => p.name === name) };
  return api;
}

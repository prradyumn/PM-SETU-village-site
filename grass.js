// Real-blade grass: every blade is a small tapered strip (9 vertices) drawn on the GPU many thousand times in one call,
// bent by travelling wind gusts in the vertex shader, lit by the scene's sun (with its shadows), by the terrain's baked
// sky light sampled at the blade's root, and glowing through when the low sun is behind it.
// Two layers, both built in 12 m chunks around the camera, lazily, and dropped when far:
//   field  where the terrain splat paints grass, plus the dry tufts at field edges (their cards fade out where blades start)
//   kaash  the tall plumed riverbank grass (leaves, stalks and plumes), where the layout puts reeds
// Survey coordinates (x, y, z up) as in index.html; toThree maps them to (x, z, -y).
export function createGrass(o) {
  const { THREE, scene, camera, uTime, sunDir, sunCol, SUN_I, lightMap, lightMapIntensity, splatUrl, GX, GY, Z, tnx, tny, paved, tufts, reeds, waterY, pix } = o;
  const S = 12;                                     // chunk size, m

  // ---------------------------------------------------------------- terrain lookups (the rendered grid, so blades sit on it)
  const find = (A, n, v) => { let lo = 0, hi = n - 1; if (v <= A[0]) return 0; if (v >= A[n - 1]) return n - 1.001; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] <= v) lo = m; else hi = m; } return lo + (v - A[lo]) / (A[hi] - A[lo]); };
  const ground = (fi, fj) => { const i = Math.min(tnx - 2, Math.floor(fi)), j = Math.min(tny - 2, Math.floor(fj)), a = fi - i, b = fj - j, k = j * tnx + i;
    return (Z[k] * (1 - a) + Z[k + 1] * a) * (1 - b) + (Z[k + tnx] * (1 - a) + Z[k + tnx + 1] * a) * b; };
  let SP = null, spW = 0, spH = 0;
  const ready = new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => {
    const c = document.createElement('canvas'); c.width = spW = im.width; c.height = spH = im.height; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0); SP = g.getImageData(0, 0, spW, spH).data; res(); }; im.onerror = () => res(); im.src = splatUrl; });
  // the splat texture is uploaded with flipY, so v = 0 is the image's bottom row
  const splat = (u, v, ch) => { if (!SP) return 0; const x = Math.min(spW - 1, Math.round(u * (spW - 1))), y = Math.min(spH - 1, Math.round((1 - v) * (spH - 1))); return SP[(y * spW + x) * 4 + ch] / 255; };

  // ---------------------------------------------------------------- deterministic randomness per chunk
  const mulberry = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const h2 = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b);
    return (h2(i, j) * (1 - sa) + h2(i + 1, j) * sa) * (1 - sb) + (h2(i, j + 1) * (1 - sa) + h2(i + 1, j + 1) * sa) * sb; };

  // ---------------------------------------------------------------- one blade: 4 tapering segments and a tip
  const base = new THREE.BufferGeometry();
  { const P = [], I = [], L = 4;
    for (let l = 0; l < L; l++) { const t = l / L, w = .5 * (1 - .82 * t); P.push(-w, t, 0, w, t, 0); }
    P.push(0, 1, 0);
    for (let l = 0; l < L - 1; l++) { const a = l * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    I.push((L - 1) * 2, (L - 1) * 2 + 1, L * 2);
    base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); base.setIndex(I); }

  const uWind = { value: 1 }, uWindDir = { value: new THREE.Vector2(.82, .57).normalize() }, uFar = { value: 45 };
  function material(key, far) {
    const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, side: THREE.DoubleSide, lightMap, lightMapIntensity, envMapIntensity: .12 });
    m.customProgramCacheKey = () => 'blade_' + key;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime, uWind, uWindDir, uPix: pix || { value: .0012 }, uFarB: { value: far }, uSunD: { value: sunDir }, uSunC: { value: sunCol.clone().multiplyScalar(SUN_I / Math.PI) } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 iPos; attribute vec2 iUv; attribute vec4 iP; attribute vec3 iQ;
        uniform float uTime, uWind, uFarB, uPix; uniform vec2 uWindDir; uniform vec3 uSunD;
        varying vec3 vCol; varying float vTrans, vT;
        vec2 windAt(vec2 p, float h, float t, float stiff) {
          float g = sin(dot(p, uWindDir) * .11 - uTime * 1.35) * .5 + .5; g = g * g;
          float f = sin(uTime * 3.1 + p.x * 1.7 + p.y * 1.3) * .5 + sin(uTime * 4.7 + p.x * 2.9 - p.y * 2.1) * .25;
          return (uWindDir * (.10 + .32 * g) * uWind + vec2(-uWindDir.y, uWindDir.x) * f * .05) * t * t * h * stiff;
        }`)
        .replace('#include <beginnormal_vertex>', `
        float ang = iP.x; vec2 wdir = vec2(cos(ang), sin(ang)), ldir = vec2(-wdir.y, wdir.x);
        vec3 objectNormal = normalize(vec3(ldir.x, 0., ldir.y) * .55 + vec3(0., 1., 0.));`)
        .replace('#include <begin_vertex>', `
        float t = position.y, cd = distance(iPos, cameraPosition);
        float H = iP.y * (1. - smoothstep(uFarB - 12., uFarB, cd));
        float W = max(iP.z * mix(1., 1.8, smoothstep(10., 34., cd)), cd * uPix * 1.1);
        float lean = iQ.x;
        vec2 off = ldir * lean * t * t * H + windAt(iPos.xz, H, t, iQ.z > 0. ? .25 : 1.);
        float y = H * t * (1. - .28 * lean * lean * t);
        vec3 transformed = iPos + vec3(wdir.x * position.x * W + off.x, y, wdir.y * position.x * W + off.y);
        if (iQ.z > 0.) { vec2 r = windAt(iPos.xz, iQ.z, 1., .25); transformed.xz += r; }   // plume strands ride their stalk's tip
        vT = t;
        // root olive -> straw tip; dry blades are straw throughout; kind 2 is the silvery kaash plume
        vec3 green = mix(vec3(.10, .12, .045), vec3(.30, .32, .13), t), straw = mix(vec3(.22, .18, .09), vec3(.62, .54, .33), t);
        vCol = mix(green, straw, iQ.y) * iP.w;
        if (iQ.z > 0.) vCol = mix(vec3(.78, .68, .52), vec3(1.08, .98, .82), t) * iP.w;
        vec3 vd = normalize(iPos - cameraPosition);
        vTrans = pow(max(dot(vd, uSunD), 0.), 4.) * t * (iQ.z > 0. ? 1.8 : .9) + (iQ.z > 0. ? .12 : 0.);`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_LIGHTMAP
          vLightMapUv = iUv;
        #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vCol; varying float vTrans, vT; uniform vec3 uSunC;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = vCol * mix(.55, 1., smoothstep(0., .5, vT));`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        { vec3 upV = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); normal = normalize(normalize(vNormal) * faceDirection + upV * 1.3); }`)
        .replace('#include <opaque_fragment>', `outgoingLight += vCol * uSunC * vTrans * .55;
        #include <opaque_fragment>`);
    };
    return m;
  }
  const fieldMat = material('field', 45), kaashMat = material('kaash', 60);

  // ---------------------------------------------------------------- blade writers
  // per blade: iPos (3), iUv (2), iP = (angle, height, width, brightness), iQ = (lean, dryness, plume-lift)
  function sink() { const P = [], U = [], A = [], B = []; return { P, U, A, B, add(x, y, z, u, v, ang, h, w, br, lean, dry, lift = 0) {
    P.push(x, z, -y); U.push(u, v); A.push(ang, h, w, br); B.push(lean, dry, lift); } }; }
  const uvAt = (x, y) => [find(GX, tnx, x), find(GY, tny, y)];

  function genField(cx, cy) {
    const R = mulberry(cx * 92821 ^ cy * 68917 ^ 0x5eed), s = sink(), x0 = cx * S, y0 = cy * S, N = S * S * 70;
    for (let k = 0; k < N; k++) {
      const x = x0 + R() * S, y = y0 + R() * S, [fi, fj] = uvAt(x, y), u = fi / (tnx - 1), v = fj / (tny - 1);
      const g = splat(u, v, 0) * (1 - splat(u, v, 2)) * (1 - .75 * splat(u, v, 1));
      if (g < .08) continue;
      const clump = vnoise(x * .45, y * .45) * .7 + vnoise(x * 1.9, y * 1.9) * .3;
      if (R() > g * (.15 + .85 * clump * clump * 1.6)) continue;
      if (paved(x, y)) continue;
      const z = ground(fi, fj); if (z < waterY + .1) continue;
      const tall = R() < .08, dry = Math.min(1, .25 + .6 * vnoise(x * .13 + 7, y * .13) + .25 * R());
      const h = tall ? .38 + R() * .3 : (.10 + .22 * R() * R()) * (.7 + .6 * g);
      s.add(x, y, z, u, v, R() * 6.283, h, .009 + R() * .008, .85 + R() * .3, .15 + R() * .5, dry);
    }
    for (const t of tuftsB.get(cx + ',' + cy) || []) {           // the dry tufts: a clump of tall straw blades each
      const [fi, fj] = uvAt(t.x, t.y), u = fi / (tnx - 1), v = fj / (tny - 1), sc = t.s || 1;
      for (let k = 0; k < 55; k++) { const a = R() * 6.283, r = Math.sqrt(R()) * .16 * sc;
        s.add(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, t.z - .02, u, v, a + 1.5708 + (R() - .5) * .8, (.16 + R() * .3) * sc, .008 + R() * .006, .8 + R() * .35, .25 + R() * .65, .6 + R() * .4); }
    }
    return shuffle(s, R);
  }
  function genKaash(cx, cy) {
    const R = mulberry(cx * 15731 ^ cy * 789221 ^ 0xca5), s = sink();
    const spots = []; for (const r0 of reedsB.get(cx + ',' + cy) || []) { const n = 2 + (R() < .5); for (let i = 0; i < n; i++) { const a = R() * 6.283, d = i ? .7 + R() * .7 : 0, x = r0.x + Math.cos(a) * d, y = r0.y + Math.sin(a) * d;
      spots.push({ x, y, z: i ? ground(...uvAt(x, y)) : r0.z, s: (r0.s || 1) * (i ? .7 + R() * .3 : 1) }); } }
    for (const t of spots) {
      const [fi, fj] = uvAt(t.x, t.y), u = fi / (tnx - 1), v = fj / (tny - 1), sc = (t.s || 1), z = t.z;
      if (z < waterY + .05) continue;
      for (let k = 0; k < 110; k++) { const a = R() * 6.283, r = Math.sqrt(R()) * .42 * sc;        // a fountain of arching leaves
        s.add(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r, z, u, v, a + 1.5708 + (R() - .5) * .6, (.8 + R() * .9) * sc, .016 + R() * .016, .95 + R() * .3, .9 + R() * .8, .2 + R() * .45); }
      const stalks = 10 + (R() * 8 | 0);
      for (let k = 0; k < stalks; k++) { const a = R() * 6.283, r = R() * .2 * sc, sx = t.x + Math.cos(a) * r, sy = t.y + Math.sin(a) * r, H = (1.9 + R() * .9) * sc;
        s.add(sx, sy, z, u, v, R() * 6.283, H, .007, .9, .02, .9);                                     // the stalk
        for (let q = 0; q < 30; q++) { const pa = R() * 6.283, pr = R() * .04;                          // its plume: dense silky strands, nodding
          s.add(sx + Math.cos(pa) * pr, sy + Math.sin(pa) * pr, z + H * (.72 + R() * .2), u, v, pa + 1.5708, .3 + R() * .3, .022 + R() * .015, .9 + R() * .2, .5 + R() * .6, 1, H * .8); }
      }
    }
    return shuffle(s, R);
  }
  // random order, so drawing only the first part of a chunk thins it evenly
  function shuffle(s, R) {
    const n = s.U.length / 2, o = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = R() * (i + 1) | 0; [o[i], o[j]] = [o[j], o[i]]; }
    const P = new Float32Array(n * 3), U = new Float32Array(n * 2), A = new Float32Array(n * 4), B = new Float32Array(n * 3);
    const sP = s.P, sU = s.U, sA = s.A, sB = s.B;
    for (let i = 0; i < n; i++) { const k = o[i];
      P[i * 3] = sP[k * 3]; P[i * 3 + 1] = sP[k * 3 + 1]; P[i * 3 + 2] = sP[k * 3 + 2]; U[i * 2] = sU[k * 2]; U[i * 2 + 1] = sU[k * 2 + 1];
      A[i * 4] = sA[k * 4]; A[i * 4 + 1] = sA[k * 4 + 1]; A[i * 4 + 2] = sA[k * 4 + 2]; A[i * 4 + 3] = sA[k * 4 + 3]; B[i * 3] = sB[k * 3]; B[i * 3 + 1] = sB[k * 3 + 1]; B[i * 3 + 2] = sB[k * 3 + 2]; }
    return { n, P, U, A, B };
  }

  // ---------------------------------------------------------------- chunk layers
  function layer(gen, mat, radius, lodFrom, lodTo, keep) {
    const live = new Map();
    function build(cx, cy) {
      const d = gen(cx, cy); if (!d.n) return { mesh: null };
      const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position);
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(d.P, 3)); g.setAttribute('iUv', new THREE.InstancedBufferAttribute(d.U, 2));
      g.setAttribute('iP', new THREE.InstancedBufferAttribute(d.A, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(d.B, 3));
      g.instanceCount = d.n; let zc = 0; for (let i = 1; i < d.P.length; i += 3) zc += d.P[i]; zc /= d.n;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3((cx + .5) * S, zc + 1, -(cy + .5) * S), S * .75 + 2.5);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.userData.noReflect = true; m.layers.set(1); m.matrixAutoUpdate = false;
      scene.add(m); return { mesh: m, n: d.n };
    }
    // budget: milliseconds of building per frame, nearest chunks first (more right after a cut, which is under a cover)
    return function update(cam, jumped) {
      const px = cam.position.x, py = -cam.position.z, r = Math.ceil(radius / S), ccx = Math.floor(px / S), ccy = Math.floor(py / S);
      const want = [];
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const cx = ccx + i, cy = ccy + j, dx = (cx + .5) * S - px, dy = (cy + .5) * S - py, d = Math.hypot(dx, dy) - S * .7;
        if (d < radius) want.push([d, cx, cy]); }
      want.sort((a, b) => a[0] - b[0]);
      const until = performance.now() + (jumped ? 14 : 3); let pending = 0;
      for (const [d, cx, cy] of want) { const k = cx + ',' + cy; let c = live.get(k);
        if (!c) { if (performance.now() > until) { if (d < 25) pending++; continue; } c = build(cx, cy); live.set(k, c); }
        if (c.mesh) { c.mesh.visible = true; c.mesh.geometry.instanceCount = Math.max(1, Math.round(c.n * (1 - .72 * Math.min(1, Math.max(0, (d - lodFrom) / (lodTo - lodFrom)))))); } }
      for (const [k, c] of live) { if (!c.mesh) { if (live.size > keep) live.delete(k); continue; }
        const [cx, cy] = k.split(',').map(Number), d = Math.hypot((cx + .5) * S - px, (cy + .5) * S - py) - S * .7;
        if (d > radius) { c.mesh.visible = false; if (d > radius + 40 || live.size > keep) { scene.remove(c.mesh); c.mesh.geometry.dispose(); live.delete(k); } } }
      return pending;
    };
  }
  const bucket = list => { const m = new Map(); for (const t of list) { const k = Math.floor(t.x / S) + ',' + Math.floor(t.y / S); if (!m.has(k)) m.set(k, []); m.get(k).push(t); } return m; };
  const tuftsB = bucket(tufts), reedsB = bucket(reeds);

  const field = layer(genField, fieldMat, 45, 14, 40, 90), kaash = layer(genKaash, kaashMat, 60, 28, 56, 110);
  let lastP = null, on = false, busy = true;
  ready.then(() => { on = true; });
  return {
    ready, uWind, near: { field: 40, kaash: 56 }, get busy() { return !on || busy; },
    update() {
      if (!on) return;
      if (lastP && !busy && lastP.equals(camera.position)) return;   // which chunks show, and how dense, depends on nothing but where the camera is
      const jumped = !lastP || lastP.distanceTo(camera.position) > 6; (lastP ||= new THREE.Vector3()).copy(camera.position);
      busy = field(camera, jumped) + kaash(camera, jumped) > 0;   // the grass near the camera isn't all built yet
    },
  };
}

// PM-SETU lab · life and light. Everything here is code over the baked rooms: no new assets.
//  - machines that work: the old lathe turns and feeds, the ceiling fans spin, a tube light flickers; in the new lab
//    the CNC chucks spin behind clearer glass while their turrets feed, and the robot arm runs pick-and-place (real IK)
//  - reflections in the new lab: one cube capture of the room, box-projected onto the epoxy floor and the steel
//  - window light: soft beams through the three windows with the mullions' shadow, and dust drifting in them
//  - a grade per room (warm, dusty, a little worn for the old workshop; clean and cool for the new lab), used by lab.js
export function labFX(THREE, { renderer, scene }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rooms = {};          // name ('before' | 'after') -> { tick(dt, t), group }
  let time = 0;

  // ---------------------------------------------------------------- machines
  function machines(name, root) {
    root.updateMatrixWorld(true);
    const get = n => root.getObjectByName(n) || root.getObjectByName(n.replace(/\./g, ''));
    const jobs = [];
    const spin = (o, axis, w) => o && jobs.push(dt => o.rotateOnWorldAxis(axis, w * dt));
    if (name === 'before') {
      // lathe 0 is running: chuck, spindle and work turn on the spindle axis (x); the carriage feeds toward the chuck and
      // returns, its handwheel turning with it. The other two stand idle, as on a real shop floor.
      for (const p of ['chuck', 'spindle', 'work']) spin(get(`eq_lathe0__${p}`), V(1, 0, 0), -9);
      const carr = ['saddle', 'apron', 'crossslide', 'compound', 'toolpost', 'toolbit', 'handwheel'].map(p => get(`eq_lathe0__${p}`)).filter(Boolean);
      const x0 = carr.map(o => o.position.x), wheel = get('eq_lathe0__handwheel');
      let ph = 0, lastOff = 0;
      jobs.push(dt => {
        ph = (ph + dt / 9) % 1;                                    // 7 s slow feed toward the chuck, 2 s back
        const off = ph < .78 ? -0.16 * (ph / .78) : -0.16 * (1 - ease((ph - .78) / .22));
        carr.forEach((o, i) => { o.position.x = x0[i] + off; });
        if (wheel) wheel.rotateOnWorldAxis(V(0, 0, 1), (off - lastOff) * 40); lastOff = off;
      });
      // the two ceiling fans: three blades each, about their hub
      const blades = []; root.traverse(o => { if (/^blade/.test(o.name)) blades.push(o); });
      const hubs = [];
      for (const b of blades) { let h = hubs.find(h => h.c.distanceTo(b.position) < 1.2); if (!h) hubs.push(h = { c: b.position.clone(), b: [] }); h.b.push(b); }
      for (const h of hubs) {
        const c = h.b.reduce((s, b) => s.add(b.position), V()).multiplyScalar(1 / h.b.length);
        const pivot = new THREE.Object3D(); pivot.position.copy(c); root.add(pivot); pivot.updateMatrixWorld(true);
        h.b.forEach(b => pivot.attach(b));
        jobs.push(dt => { pivot.rotation.y -= dt * 6.5; });
      }
      // one tube light that's on its way out: a stutter every few seconds
      const tube = get('tube.002');
      if (tube) { tube.material = tube.material.clone(); const c0 = tube.material.color.clone(); let next = 3;
        jobs.push((dt, t) => { if (t > next + .6) next = t + 3 + Math.random() * 5;
          const k = t > next ? (Math.sin(t * 90) > .2 ? .25 : 1) : 1; tube.material.color.copy(c0).multiplyScalar(k); }); }
    } else {
      // two CNC turning centres: chuck and part spin on z behind the glass, the turret indexes and feeds the tool in
      for (const c of ['cnc0', 'cnc1']) {
        spin(get(`eq_${c}__chuck`), V(0, 0, 1), 16); spin(get(`eq_${c}__work`), V(0, 0, 1), 16);
        const tur = get(`eq_${c}__turret`); if (!tur) continue;
        const p0 = tur.position.clone(), q0 = tur.quaternion.clone(), off = c === 'cnc0' ? 0 : 2.3; let idx = 0, lastCycle = -1;
        jobs.push((dt, t) => {
          const u = ((t + off) % 6) / 6, cyc = Math.floor((t + off) / 6);
          if (cyc !== lastCycle) { lastCycle = cyc; idx = (idx + 1) % 8; }
          const feed = u < .15 ? ease(u / .15) : u < .8 ? 1 : 1 - ease((u - .8) / .2);   // in, cut, out
          tur.position.set(p0.x + .1 * feed, p0.y, p0.z + .05 * Math.sin(u * Math.PI));
          const turn = u > .85 ? ease((u - .85) / .15) : 0;                          // indexes to the next tool once out
          tur.quaternion.copy(q0).premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), (idx + turn) * Math.PI / 4));
        });
      }
      // clearer glass on the machine windows so the work inside reads
      root.traverse(o => { if (o.isMesh && (o.material?.name === 'machine_window' || /__window$/.test(o.name)) && o.material.transparent) {
        o.material = o.material.clone(); o.material.opacity = .42; o.material.color.setRGB(.05, .09, .1); } });
      // battery management LED breathes
      const led = get('eq_ev__bms_led');
      if (led) { led.material = led.material.clone(); const c0 = led.material.color.clone();
        jobs.push((dt, t) => led.material.color.copy(c0).multiplyScalar(.55 + .45 * (.5 + .5 * Math.sin(t * 2.4)))); }
      const arm = robot(root, get); if (arm) jobs.push(arm);
    }
    return (dt, t) => { for (const j of jobs) j(dt, t); };
  }

  // a 4-joint arm from the baked links: base yaw, shoulder, elbow, wrist (the wrist keeps the gripper's attitude);
  // two-link IK in the arm's vertical plane, carrying one part between two spots on its table
  function robot(root, get) {
    const S = get('eq_robot__shoulder'), U = get('eq_robot__upper'), F = get('eq_robot__fore'), G = get('eq_robot__gripper');
    const parts = ['part0', 'part1', 'part2'].map(p => get(`eq_robot__${p}`));
    if (!S || !U || !F || !G || !parts[2]) return null;
    root.updateMatrixWorld(true);
    const ends = o => {                          // the two ends of a link along its longest side, in world space
      let m = o; if (!m.isMesh) o.traverse(c => { if (!m.isMesh && c.isMesh) m = c; });
      m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, sz = b.getSize(V()), c = b.getCenter(V());
      const ax = sz.x >= sz.y && sz.x >= sz.z ? 'x' : sz.y >= sz.z ? 'y' : 'z';
      const p0 = c.clone(), p1 = c.clone(); p0[ax] = b.min[ax]; p1[ax] = b.max[ax];
      return [p0.applyMatrix4(m.matrixWorld), p1.applyMatrix4(m.matrixWorld)];
    };
    const sw = S.getWorldPosition(V()), base = V(sw.x, 0, sw.z);
    const [u0, u1] = ends(U), J2 = u0.distanceTo(sw) < u1.distanceTo(sw) ? u0 : u1, J3u = J2 === u0 ? u1 : u0;
    const [f0, f1] = ends(F), J3f = f0.distanceTo(J3u) < f1.distanceTo(J3u) ? f0 : f1, J4 = J3f === f0 ? f1 : f0;
    const J3 = J3u.clone().add(J3f).multiplyScalar(.5);
    const Gc = G.getWorldPosition(V());
    const gBox = new THREE.Box3().setFromObject(G), tipDrop = Gc.y - gBox.min.y;
    const dirH = V(J4.x - base.x, 0, J4.z - base.z).normalize(), axis = V().crossVectors(dirH, UP).normalize();
    const plane = p => [V(p.x - base.x, 0, p.z - base.z).dot(dirH), p.y];      // (radius along the arm, height)
    const [r2, h2] = plane(J2), [r3, h3] = plane(J3), [r4, h4] = plane(J4), [rg, hg] = plane(Gc);
    const L1 = Math.hypot(r3 - r2, h3 - h2), L2 = Math.hypot(r4 - r3, h4 - h3);
    const t2r = Math.atan2(h3 - h2, r3 - r2), t3r = Math.atan2(h4 - h3, r4 - r3);
    const offR = r4 - rg, offH = h4 - hg;                                       // wrist relative to the gripper centre
    const alpha = v => Math.atan2(-v.z, v.x), aRest = alpha(dirH);
    // pivots: yaw at the base, then shoulder, elbow, wrist; each link re-parented under its joint (world pose kept)
    const mk = (parent, at) => { const p = new THREE.Object3D(); parent.add(p); parent.updateMatrixWorld(true); p.position.copy(parent.worldToLocal(at.clone())); p.updateMatrixWorld(true); return p; };
    const P1 = mk(root, base), P2 = mk(P1, J2), P3 = mk(P2, J3), P4 = mk(P3, J4);
    P1.attach(S); P2.attach(U); P3.attach(F); P4.attach(G);
    const solve = (r, h) => {                     // shoulder and elbow angles that put the wrist at (r, h)
      const x = r - r2, y = h - h2, d = Math.min(L1 + L2 - 1e-3, Math.max(Math.abs(L1 - L2) + 1e-3, Math.hypot(x, y)));
      const a = Math.atan2(y, x), b = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
      return [a + b, a - b].map(t2 => [t2, Math.atan2(y - L1 * Math.sin(t2), x - L1 * Math.cos(t2))]);
    };
    const restSol = solve(r4, h4), branch = Math.abs(restSol[0][0] - t2r) < Math.abs(restSol[1][0] - t2r) ? 0 : 1;
    const q = new THREE.Quaternion();
    function pose(target) {                       // put the gripper centre at a world point
      const tv = V(target.x - base.x, 0, target.z - base.z);
      P1.rotation.set(0, alpha(tv) - aRest, 0);
      const [t2, t3] = solve(tv.length() + offR, target.y + offH)[branch];
      P2.quaternion.copy(q.setFromAxisAngle(axis, t2 - t2r));
      P3.quaternion.copy(q.setFromAxisAngle(axis, (t3 - t3r) - (t2 - t2r)));
      P4.quaternion.copy(q.setFromAxisAngle(axis, -(t3 - t3r)));
    }
    // the cycle: from home, over the part, down, grip, up, across, down, release, up, home; then the other way
    const part = parts[2], spots = [part.position.clone(), V(-1.27, part.position.y, -2.33)];
    const partTop = .04, home = Gc.clone();
    const over = (s, k) => V(s.x, s.y + partTop + tipDrop + .2 * k, s.z);      // k = 1 hover, 0 gripping
    const cyl = p => [alpha(V(p.x - base.x, 0, p.z - base.z)), Math.hypot(p.x - base.x, p.z - base.z), p.y];
    const arc = (a, b, k) => { const A = cyl(a), B = cyl(b), m = A.map((v, i) => v + (B[i] - v) * k);
      return V(base.x + Math.cos(m[0]) * m[1], m[2], base.z - Math.sin(m[0]) * m[1]); };
    let from = 0, t = 0, held = false;
    const segs = [[1.3, 'move'], [.6, 'down'], [.35, 'grip'], [.6, 'up'], [1.6, 'move'], [.6, 'down'], [.35, 'drop'], [.6, 'up'], [1.4, 'home'], [1.2, 'rest']];
    const total = segs.reduce((s, x) => s + x[0], 0);
    return dt => {
      t += dt; if (t >= total) { t -= total; from = 1 - from; }
      const A = spots[from], B = spots[1 - from];
      let acc = 0, i = 0; while (i < segs.length - 1 && t > acc + segs[i][0]) acc += segs[i++][0];
      const k = ease(Math.min(1, (t - acc) / segs[i][0]));
      let p;
      switch (i) {
        case 0: p = arc(home, over(A, 1), k); break;
        case 1: p = over(A, 1 - k); break;
        case 2: p = over(A, 0); if (!held && k > .5) { P4.attach(part); held = true; } break;
        case 3: p = over(A, k); break;
        case 4: p = arc(over(A, 1), over(B, 1), k); break;
        case 5: p = over(B, 1 - k); break;
        case 6: p = over(B, 0); if (held && k > .5) { root.attach(part); part.position.set(B.x, B.y, B.z); part.quaternion.identity(); held = false; } break;
        case 7: p = over(B, k); break;
        case 8: p = arc(over(B, 1), home, k); break;
        default: p = home;
      }
      pose(p);
    };
  }

  // ---------------------------------------------------------------- reflections (new lab): box-projected room capture
  const BOX = { min: V(-6.25, 0, -5.25), max: V(6.25, 4.2, 5.25) };
  let cubeRT = null, cubeCam = null;
  const envU = { uEnv: { value: null }, uBoxMin: { value: BOX.min }, uBoxMax: { value: BOX.max }, uProbe: { value: V(0, 1.6, 0) }, uEnvOn: { value: 0 } };
  const REFL_GLSL = `
    uniform samplerCube uEnv; uniform vec3 uBoxMin, uBoxMax, uProbe; uniform float uEnvOn;
    vec3 boxEnv(vec3 wp, vec3 R, float lod){
      vec3 a = (uBoxMax - wp) / R, b = (uBoxMin - wp) / R, m = max(a, b);
      float d = min(min(m.x, m.y), m.z);
      return textureLod(uEnv, wp + R * d - uProbe, lod).rgb;
    }`;
  // patch a baked material: reflection strength k0 at normal incidence rising to k90 at grazing, blur lod
  function reflective(m, { k0, k90, lod, flatFloor = false, tint = 1 }) {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev && prev.call(m, sh, r);
      Object.assign(sh.uniforms, envU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 fxW; varying vec3 fxN;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nfxW=(modelMatrix*vec4(transformed,1.)).xyz; fxN=normalize(mat3(modelMatrix)*normal);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 fxW; varying vec3 fxN;' + REFL_GLSL)
        .replace('#include <opaque_fragment>', `
          if (uEnvOn > 0.5) {
            vec3 N = ${flatFloor ? 'vec3(0.0, 1.0, 0.0)' : 'normalize(fxN) * (gl_FrontFacing ? 1.0 : -1.0)'};
            vec3 Vd = normalize(fxW - cameraPosition), R = reflect(Vd, N);
            float F = ${k0.toFixed(3)} + ${(k90 - k0).toFixed(3)} * pow(1.0 - max(dot(-Vd, N), 0.0), 5.0);
            #ifdef USE_AOMAP
              F *= texture2D(aoMap, vAoMapUv).r;
            #endif
            outgoingLight += F * boxEnv(fxW, R, ${lod.toFixed(1)}) * mix(vec3(1.0), diffuseColor.rgb, ${tint.toFixed(2)});
          }
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `fxrefl${k0}${k90}${lod}${flatFloor}${tint}` + (prev ? prev.toString().length : 0);
    m.needsUpdate = true;
  }
  function makeReflective(root) {
    root.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mn = o.material.name;
      if (mn === 'BAKED_floor') reflective(o.material, { k0: .07, k90: .6, lod: 1.4, flatFloor: true, tint: .3 });
      else if (mn === 'BAKED_metal') reflective(o.material, { k0: .35, k90: .85, lod: 3.2, tint: 1 });
    });
  }
  // capture once the room is in, with everything but that room hidden and no cut planes
  function capture(room) {
    if (!cubeRT) { cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      cubeCam = new THREE.CubeCamera(.05, 40, cubeRT); cubeCam.position.copy(envU.uProbe.value); scene.add(cubeCam); }
    const vis = scene.children.map(o => [o, o.visible]); scene.children.forEach(o => { o.visible = o === room || o === cubeCam; });
    const wasRoom = room.visible; room.visible = true;
    const lc = renderer.localClippingEnabled; renderer.localClippingEnabled = false;
    const beamsWere = beamGroups.map(g => [g, g.visible]); beamGroups.forEach(g => { g.visible = false; });
    // the reflective materials must not sample the cube they are being drawn into (the second room's capture):
    // WebGL drops those draws as a feedback loop
    envU.uEnv.value = null; envU.uEnvOn.value = 0;
    cubeCam.update(renderer, scene);
    renderer.localClippingEnabled = lc; room.visible = wasRoom; vis.forEach(([o, v]) => { o.visible = v; }); beamsWere.forEach(([g, v]) => { g.visible = v; });
    envU.uEnv.value = cubeRT.texture; envU.uEnvOn.value = 1;
  }

  // ---------------------------------------------------------------- window light: beams and dust
  const beamGroups = [];
  const WINDOWS = [-0.4, -3.4, 2.6].map(z => ({ x: -6.1, z, y0: 1.2, y1: 2.7, w: .9 }));
  // the sun of each bake, fitted to its floor: window rectangles projected along it land on the brightest patches
  const SUNS = { before: V(2.2, -1, 1.0).normalize(), after: V(1.6, -1, 0.6).normalize() };
  const toFloor = (p, sun) => p.clone().addScaledVector(sun, p.y / -sun.y);
  function beams(name, room, L) {
    const old = name === 'before', grp = new THREE.Group(), SUN = SUNS[name]; grp.renderOrder = 5;
    const pos = [], uvs = [], idx = [];
    for (const W of WINDOWS) {
      const c = [V(W.x, W.y1, W.z - W.w), V(W.x, W.y1, W.z + W.w), V(W.x, W.y0, W.z + W.w), V(W.x, W.y0, W.z - W.w)];
      const e = c.map(p => toFloor(p, SUN));
      const base = pos.length / 3;
      // four long faces of the prism, each with (u across the window, v along the beam)
      const faces = [[0, 1], [1, 2], [2, 3], [3, 0]];
      for (const [a, b] of faces) {
        const i0 = pos.length / 3;
        for (const [p, u, v] of [[c[a], 0, 0], [c[b], 1, 0], [e[b], 1, 1], [e[a], 0, 1]]) { pos.push(p.x, p.y, p.z); uvs.push(u, v); }
        idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
    const col = old ? V(1.0, .8, .55) : V(1.0, .97, .92), amt = old ? .07 : .04;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uCol: { value: col }, uAmt: { value: amt } },
      vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN;
        void main(){ vUv = uv; vW = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: `uniform float uT, uAmt; uniform vec3 uCol; varying vec2 vUv; varying vec3 vW; varying vec3 vN;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          vec3 Vd = normalize(cameraPosition - vW);
          float face = pow(abs(dot(normalize(vN), Vd)), 1.4);               // edge-on faces fade: no hard prism edges
          float along = (1. - .65 * smoothstep(.45, 1., vUv.y)) * smoothstep(0., .1, vUv.y);
          float edge = smoothstep(0., .14, vUv.x) * smoothstep(1., .86, vUv.x);
          float mull = 1. - .55 * (1. - smoothstep(.0, .018, abs(vUv.x - .5)));  // the mullion's shadow down the middle
          float dust = .65 + .7 * n3(vW * 2.2 + vec3(uT * .05, -uT * .02, uT * .03));
          gl_FragColor = vec4(uCol * uAmt * face * along * edge * mull * dust, 1.);
        }`,
    });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; grp.add(mesh);
    // dust motes: drifting specks that only show inside the beams
    const N = old ? 520 : 140, P = new Float32Array(N * 3), S = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const W = WINDOWS[i % 3], w0 = V(W.x, W.y0 + Math.random() * (W.y1 - W.y0), W.z + (Math.random() * 2 - 1) * W.w), p = w0.clone().lerp(toFloor(w0, SUN), .08 + Math.random() * .85);
      P.set([p.x, p.y, p.z], i * 3); S[i] = Math.random();
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P, 3)); pg.setAttribute('seed', new THREE.BufferAttribute(S, 1));
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uCol: { value: col }, uAmt: { value: old ? 1.0 : .55 }, uPR: { value: renderer.getPixelRatio() } },
      vertexShader: `attribute float seed; uniform float uT, uPR; varying float vA;
        void main(){
          vec3 p = position + vec3(sin(uT * .21 + seed * 40.), sin(uT * .13 + seed * 17.) * .6 - mod(uT * .02 + seed, 1.) * .25, cos(uT * .17 + seed * 23.)) * .12;
          vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
          gl_PointSize = (1.2 + 2.2 * fract(seed * 7.13)) * uPR * 2.2 / max(-mv.z, .3);
          vA = (.35 + .65 * fract(seed * 3.7)) * smoothstep(.2, 1.2, -mv.z);
        }`,
      fragmentShader: `uniform vec3 uCol; uniform float uAmt; varying float vA;
        void main(){ vec2 d = gl_PointCoord - .5; float a = smoothstep(.5, .0, length(d)); gl_FragColor = vec4(uCol * a * vA * uAmt * .9, 1.); }`,
    });
    const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; grp.add(pts);
    room.add(grp); beamGroups.push(grp);
    return dt => { grp.visible = L.clip.constant > 1e3; mat.uniforms.uT.value = time; pm.uniforms.uT.value = time; pm.uniforms.uPR.value = renderer.getPixelRatio(); };
  }

  // ---------------------------------------------------------------- grade per room, eased across the transformation
  const GRADE = {
    old: { wb: V(1.06, 1.0, .9), sat: .9, con: .12, lift: V(.006, .004, .002), vig: .14, grain: .018 },
    new: { wb: V(.98, 1.0, 1.03), sat: 1.05, con: .08, lift: V(0, .001, .003), vig: 0, grain: .007 },
  };
  const gradeU = { uWB: { value: GRADE.old.wb.clone() }, uSat: { value: GRADE.old.sat }, uCon: { value: GRADE.old.con }, uLift: { value: GRADE.old.lift.clone() }, uVigG: { value: GRADE.old.vig }, uGrain: { value: GRADE.old.grain } };
  const GRADE_GLSL = `
    uniform vec3 uWB, uLift; uniform float uSat, uCon, uVigG, uGrain;
    vec3 logc3(vec3 c){   // ARRI LogC3 (EI 800) in AWG3, as the village writes it: ?log footage for grading
      const mat3 toAWG = mat3(0.631321, 0.036820, 0.017370, 0.270801, 0.793037, 0.148789, 0.097878, 0.170143, 0.833841);
      c = max(toAWG * c, 0.0);
      return mix(5.367655 * c + 0.092809, 0.247190 * log(5.555556 * c + 0.052272) / log(10.0) + 0.385537, step(0.010591, c));
    }
    vec3 labGrade(vec3 c, vec2 uv, float t){
      #if defined(LOG_OUT) || defined(LOG_LUT)
      return c * uWB;   // log footage / a log grade: white balance only; the look is the colourist's
      #endif
      float L = max(dot(c, vec3(.2126, .7152, .0722)), 1e-5);
      c *= pow(L / .18, uCon);                        // contrast in log light around middle grey
      c *= uWB; L = dot(c, vec3(.2126, .7152, .0722)); c = max(L + uSat * (c - L), 0.);
      c += uLift * (1. - smoothstep(0., .25, L));      // tinted shadows
      float r = length((uv - .5) * vec2(1.2, 1.)); c *= 1. - uVigG * smoothstep(.35, 1.0, r);
      float g = fract(sin(dot(uv * 997. + floor(t * 24.), vec2(12.9898, 78.233))) * 43758.5453) - .5;
      return c + g * uGrain * (.3 + .7 * sqrt(max(L, 0.)));
    }`;
  function tickGrade(dt, mode) {
    const G = GRADE[mode === 'new' ? 'new' : 'old'], k = Math.min(1, dt * 1.2);
    gradeU.uWB.value.lerp(G.wb, k); gradeU.uLift.value.lerp(G.lift, k);
    for (const [u, key] of [['uSat', 'sat'], ['uCon', 'con'], ['uVigG', 'vig'], ['uGrain', 'grain']]) gradeU[u].value += (G[key] - gradeU[u].value) * k;
  }

  return {
    GRADE_GLSL, gradeU,
    // a room's meshes are in: bring its machines to life, light its windows, make the new lab reflective
    attach(name, root, L) {
      const off = new Set((new URLSearchParams(location.search).get('off') || '').split(','));
      const jobs = [];
      if (!off.has('life')) jobs.push(machines(name, root));
      if (!off.has('beams')) jobs.push(beams(name, L.room, L));
      if (name === 'after' && !off.has('refl')) { makeReflective(root); L.capture = () => capture(L.room); }
      rooms[name] = { tick: (dt, t) => jobs.forEach(j => j(dt, t)), L };
    },
    tick(dt, mode) {
      time += dt;
      for (const r of Object.values(rooms)) if (r.L.room.visible) r.tick(dt, time);
      tickGrade(dt, mode);
    },
  };
}

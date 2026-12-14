// PM-SETU · playable ITI student: third-person explore mode for the river village.
// WASD / arrows move, Shift runs, Space jumps, drag (or click for mouse-look) orbits the camera, wheel zooms.
// Walk into the liquid portal at the ITI main entrance to drop into the lab.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function installPlayer(v) {
  const { THREE, scene, camera, orbit, toThree, renderer } = v;
  const terrain = v.groundAt, colliders = v.colliders || [];
  const ground = (xb, yb) => { const g = terrain(xb, yb), cg = v.campusGrid; return cg ? Math.max(g, cg.floorAt(xb, yb)) : g; };
  const wallHit = (xb, yb) => { const cg = v.campusGrid; if (!cg) return false;
    for (const [dx, dy] of [[0, 0], [.28, 0], [-.28, 0], [0, .28], [0, -.28]]) if (cg.wallAt(xb + dx, yb + dy)) return true; return false; };

  // ---- load the rigged student: gzip'd GLB with meshopt geometry (tools/build.mjs); works whether or not the host already un-gzipped it
  const r = await fetch(new URL('./player/student.bin', import.meta.url)); if (!r.ok) throw new Error('student ' + r.status);
  let buf = new Uint8Array(await r.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.buffer, '');

  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model), h = box.max.y - box.min.y;
  const S = 1.72 / (h || 1.72);
  model.scale.setScalar(S); model.position.y = -box.min.y * S;
  model.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const m = o.material; if (m) { m.envMapIntensity = 0.85; if (m.map) m.map.anisotropy = 8; } }
  });
  const rig = new THREE.Group(); rig.add(model); rig.visible = false; scene.add(rig);
  // soft contact shadow + a camera-side fill and a cool rim so he never turns into a silhouette in shade
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64;
  { const g = blobC.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2; blob.visible = false; scene.add(blob);
  const fill = new THREE.PointLight(0xfff1df, 0, 7, 2), rim = new THREE.DirectionalLight(0xbfdcff, 0);
  rig.add(fill); fill.position.set(0, 1.6, 0); scene.add(rim); scene.add(rim.target);
  model.traverse(o => { if (o.isMesh && o.material) o.material.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fr=pow(1.-clamp(dot(normalize(vViewPosition),-normal)*-1.,0.,1.),3.);\ntotalEmissiveRadiance+=vec3(.55,.68,.85)*fr*.10;'); }; });
  const FACE = -Math.PI / 2;   // the model looks down its own +X

  const mixer = new THREE.AnimationMixer(model);
  const idleA = gltf.animations[0] ? mixer.clipAction(gltf.animations[0]) : null;
  if (idleA) idleA.play();
  // Mixamo walk (motion capture), remapped onto the student's own rest pose
  let walkA = null, armsA = null;
  try {
    const wj = await (await fetch(new URL('./player/walk.json', import.meta.url))).json();
    // world-space retarget: each bone's rotation away from its rest pose (X Bot, facing +Z) is re-applied
    // to the student's own rest pose (facing +X), so differing bone axes don't twist the limbs
    const src = THREE.AnimationClip.parse(wj.clip), Q = THREE.Quaternion;
    model.updateMatrixWorld(true);
    const C = new Q().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), Ci = C.clone().invert(), root = new Q().fromArray(wj.restW.__root);
    const interp = {}; for (const t of src.tracks) interp[t.name.split('.')[0]] = t.createInterpolant();
    const times = src.tracks[0].times, n = times.length, tb = {}, Wt = {}, WsI = {}, out = {};
    for (const bn of wj.order) { WsI[bn] = new Q().fromArray(wj.restW[bn]).invert(); const o = model.getObjectByName(bn);
      if (o) { tb[bn] = o; Wt[bn] = o.getWorldQuaternion(new Q()); out[bn] = new Float32Array(n * 4); } }
    const As = {}, At = {};
    for (let i = 0; i < n; i++) for (const bn of wj.order) {
      const pn = wj.parent[bn];
      const ql = interp[bn] ? new Q().fromArray(interp[bn].evaluate(times[i])).normalize() : new Q().fromArray(wj.rest[bn]);
      As[bn] = (pn ? As[pn].clone() : root.clone()).multiply(ql);
      if (!tb[bn]) continue;
      At[bn] = C.clone().multiply(As[bn].clone().multiply(WsI[bn])).multiply(Ci).multiply(Wt[bn]);
      const pw = pn && At[pn] ? At[pn] : tb[bn].parent.getWorldQuaternion(new Q());
      pw.clone().invert().multiply(At[bn]).toArray(out[bn], i * 4);
    }
    const isArm = bn => /Shoulder|Arm|Hand/.test(bn);
    const clip = new THREE.AnimationClip('walk', src.duration, Object.entries(out).filter(([bn]) => !isArm(bn)).map(([bn, v]) => new THREE.QuaternionKeyframeTrack(bn + '.quaternion', times, v)));
    // the student's own idle keeps driving the arms at full weight; a gentle swing is layered on top
    if (gltf.animations[0]) { const ac = gltf.animations[0].clone(); ac.name = 'arms'; ac.tracks = ac.tracks.filter(t => isArm(t.name.split('.')[0])); armsA = mixer.clipAction(ac); armsA.play(); }
    walkA = mixer.clipAction(clip); walkA.play(); walkA.setEffectiveWeight(0);
  } catch (e) { console.warn('walk clip unavailable, using procedural gait', e); }
  const bone = n => model.getObjectByName('mixamorig' + n) || model.getObjectByName('mixamorig:' + n);
  const B = Object.fromEntries(['Hips', 'Spine', 'Spine1', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot',
    'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'Head'].map(n => [n, bone(n)]));
  const hip0 = B.Hips ? B.Hips.position.clone() : null;

  // rotate a bone about an axis given in the rig's own space (independent of how the skeleton is oriented)
  const _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _ax = new THREE.Vector3();
  function swing(b, axis, a) {
    if (!b || !a) return;
    rig.getWorldQuaternion(_qr); _ax.copy(axis).applyQuaternion(_qr);
    b.parent.getWorldQuaternion(_qp);
    _qw.setFromAxisAngle(_ax, a);
    b.quaternion.premultiply(_qp.clone().invert().multiply(_qw).multiply(_qp));
  }
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Zax = new THREE.Vector3(0, 0, 1);

  // ---- the liquid portal at the ITI main door lives in the village (index.html, v.portal); the student only walks into it
  const door = v.portal.position.clone();
  // a tall soft light column so the goal reads from anywhere in the village
  const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uT; void main(){ float x = abs(vUv.x-.5)*2.;
      float a = (1.-x)*(1.-x) * smoothstep(1.,.15,vUv.y) * smoothstep(0.,.04,vUv.y) * (.55+.15*sin(vUv.y*30.-uT*2.));
      gl_FragColor = vec4(vec3(.55,.85,1.)*a*.55, a*.55); }` });
  const beam = new THREE.Group();
  for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 70), beamMat); m.rotation.y = i * Math.PI / 2; m.position.y = 35; beam.add(m); }
  beam.position.copy(door); beam.position.y -= 1.4; beam.visible = false; scene.add(beam);

  // ---- HUD
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:50%;bottom:74px;transform:translateX(-50%);padding:9px 16px;border-radius:10px;background:rgba(10,14,13,.55);backdrop-filter:blur(8px);color:#f5f0e6;font:500 13px/1.45 Inter,system-ui,sans-serif;letter-spacing:.02em;text-align:center;pointer-events:none;display:none;z-index:20';
  document.body.appendChild(hud);
  const exitBtn = document.createElement('button'); exitBtn.textContent = 'Exit play';
  exitBtn.style.cssText = 'position:fixed;top:16px;right:16px;z-index:21;display:none;padding:8px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:rgba(10,14,13,.55);color:#f5f0e6;font:500 13px Inter,system-ui,sans-serif;cursor:pointer';
  document.body.appendChild(exitBtn);

  // ---- state
  const P = { active: false, focus: new THREE.Vector3() };
  const pos = new THREE.Vector3(), vel = new THREE.Vector3();
  let yaw = 0, camYaw = 0, pitch = 0.32, dist = 4.6, distT = 4.6, vy = 0, grounded = true, phase = 0, speedS = 0, fov = 50, entering = false, land = 0;
  const keys = {};
  const camPos = new THREE.Vector3(), look = new THREE.Vector3();
  const blocked = (xb, yb) => { for (const c of colliders) if (xb > c[0] - .32 && xb < c[2] + .32 && yb > c[1] - .32 && yb < c[3] + .32) return true; return wallHit(xb, yb) || terrain(xb, yb) < 0.25 || ground(xb, yb) - pos.y > 0.55; };

  addEventListener('keydown', e => { if (!P.active) return; keys[e.code] = true;
    if (e.code === 'Space') { e.preventDefault(); if (grounded) { vy = 5.6; grounded = false; } }
    if (e.code === 'Escape' && !document.pointerLockElement) stop(); });
  addEventListener('keyup', e => { keys[e.code] = false; });
  let drag = null;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => { if (P.active) drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => drag = null);
  addEventListener('pointermove', e => {
    if (!P.active) return;
    let dx = 0, dy = 0;
    if (document.pointerLockElement === el) { dx = e.movementX; dy = e.movementY; }
    else if (drag) { dx = e.clientX - drag.x; dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; }
    camYaw -= dx * 0.0042; pitch = THREE.MathUtils.clamp(pitch + dy * 0.0032, -0.25, 1.05);
  });
  el.addEventListener('dblclick', () => { if (P.active) el.requestPointerLock?.(); });
  el.addEventListener('wheel', e => { if (P.active) { e.preventDefault(); distT = THREE.MathUtils.clamp(distT + e.deltaY * 0.004, 2.4, 10); } }, { passive: false });

  function start(at) {
    const sp = at || { xb: -50, yb: 6 };
    pos.copy(toThree(sp.xb, sp.yb, ground(sp.xb, sp.yb)));
    const d = new THREE.Vector3().subVectors(door, pos); yaw = camYaw = Math.atan2(d.x, d.z);
    vy = 0; grounded = true; entering = false;
    P.active = true; rig.visible = beam.visible = blob.visible = true; fill.intensity = 2.2; rim.intensity = .6;
    if (sp.away) yaw = camYaw = yaw + Math.PI;     // coming back out of the lab: walk away from the door
    orbit.enabled = false; hud.style.display = exitBtn.style.display = '';
    hud.innerHTML = 'W A S D move · Shift run · Space jump · drag to look (double-click for mouse-look) · wheel zoom<br><b>Follow the light to the ITI main entrance and step through the portal</b>';
    camera.fov = fov = 50; camera.updateProjectionMatrix();
    const vw = viewAt(pos, camYaw); camPos.copy(vw.p); look.copy(vw.t);
    camera.position.copy(camPos); camera.lookAt(look);
  }
  // where the follow camera sits for a student standing at pos, looking along yaw (same maths as the per-frame follow)
  function viewAt(at, cy) {
    const head = new THREE.Vector3(at.x, at.y + 1.55, at.z);
    const off = new THREE.Vector3(-Math.sin(cy) * Math.cos(pitch), Math.sin(pitch), -Math.cos(cy) * Math.cos(pitch)).multiplyScalar(dist);
    const p = head.clone().add(off).add(new THREE.Vector3(Math.cos(cy) * 0.45, 0, -Math.sin(cy) * 0.45));   // over-the-shoulder
    p.y = Math.max(p.y, ground(p.x, -p.z) + 0.45);
    return { p, t: head };
  }
  // the view the ITI button glides to before handing control to the student, facing the door
  P.viewFor = sp => { const at = toThree(sp.xb, sp.yb, ground(sp.xb, sp.yb)), d = new THREE.Vector3().subVectors(door, at); return viewAt(at, Math.atan2(d.x, d.z)); };
  function stop() {
    P.active = false; rig.visible = beam.visible = blob.visible = false; fill.intensity = 0; rim.intensity = 0;
    hud.style.display = exitBtn.style.display = 'none'; orbit.enabled = true; document.exitPointerLock?.();
    orbit.target.copy(pos).add(new THREE.Vector3(0, 1.4, 0)); orbit.update();
  }
  exitBtn.onclick = stop;
  P.start = start; P.stop = stop;

  P.step = function (dt) {
    const t = performance.now() / 1000;
    beamMat.uniforms.uT.value = t;
    // input → desired move relative to the camera
    const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const mv = new THREE.Vector3();
    if (keys.KeyW || keys.ArrowUp) mv.add(fwd); if (keys.KeyS || keys.ArrowDown) mv.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) mv.sub(right); if (keys.KeyA || keys.ArrowLeft) mv.add(right);
    const running = keys.ShiftLeft || keys.ShiftRight;
    // once inside the portal's pull the student keeps walking on through it
    const want = entering ? Math.max(1.6, speedS) : mv.lengthSq() > 0 ? (running ? 4.4 : 1.6) : 0;
    if (entering) { const d = new THREE.Vector3().subVectors(door, pos); mv.set(d.x, 0, d.z); }
    if (mv.lengthSq() > 0) { mv.normalize(); const ty = Math.atan2(mv.x, mv.z); let d = ty - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 10); }
    speedS += (want - speedS) * Math.min(1, dt * (want > speedS ? 6 : 9));
    const step = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(speedS * dt);
    // slide along walls: try both axes, then each alone
    const nx = pos.x + step.x, nz = pos.z + step.z;
    if (!blocked(nx, -nz)) { pos.x = nx; pos.z = nz; }
    else if (!blocked(nx, -pos.z)) pos.x = nx;
    else if (!blocked(pos.x, -nz)) pos.z = nz;
    else speedS *= 0.5;
    // vertical: gravity + terrain
    const gz = ground(pos.x, -pos.z);
    vy -= 17 * dt; pos.y += vy * dt;
    if (pos.y <= gz) { if (!grounded && vy < -3) land = 1; pos.y = Math.min(gz, pos.y + Math.max(gz - pos.y, 0) * Math.min(1, dt * 14) + 0.002); if (gz - pos.y < 0.02) pos.y = gz; vy = 0; grounded = true; }
    else if (pos.y - gz > 0.25) grounded = false;
    land = Math.max(0, land - dt * 4);

    rig.position.copy(pos); rig.rotation.y = yaw + FACE;
    blob.position.set(pos.x, gz + .03, pos.z); blob.material.opacity = THREE.MathUtils.clamp(1 - (pos.y - gz) * 0.8, .25, 1); blob.scale.setScalar(1 + (pos.y - gz) * .4);
    fill.position.set(-Math.sin(camYaw - yaw - FACE) * 1.6, 1.7, -Math.cos(camYaw - yaw - FACE) * 1.6);
    rim.position.set(pos.x + Math.sin(camYaw) * 6, pos.y + 4, pos.z + Math.cos(camYaw) * 6); rim.target.position.copy(pos);

    // animation: idle clip underneath, procedural gait on top
    const w = Math.min(1, speedS / 1.6), run = THREE.MathUtils.clamp((speedS - 1.6) / 2.8, 0, 1);
    if (walkA) {
      walkA.setEffectiveWeight(grounded ? w : w * 0.4); if (idleA) idleA.setEffectiveWeight(1 - w);
      walkA.timeScale = Math.max(0.6, speedS / 1.45) * (1 - 0.35 * run);
    }
    mixer.update(dt);
    phase += dt * (speedS > 0.05 ? 2.2 + speedS * 0.95 : 0);
    
    const amp = (walkA ? 0.3 + 0.25 * run : 0.42 + 0.28 * run) * w, air = grounded ? 0 : 1, wp = walkA ? walkA.time / walkA.getClip().duration * 2 : phase;
    const s = Math.sin(wp * Math.PI), c = Math.cos(wp * Math.PI);
    swing(B.LeftUpLeg, Zax, (walkA ? 0 : s * amp) + air * 0.55);   swing(B.RightUpLeg, Zax, (walkA ? 0 : -s * amp) + air * 0.15);
    swing(B.LeftLeg, Zax, -((walkA ? 0 : Math.max(0, c) * (0.55 + 0.5 * run) * w) + air * 0.9 + land * 0.5));
    swing(B.RightLeg, Zax, -((walkA ? 0 : Math.max(0, -c) * (0.55 + 0.5 * run) * w) + air * 0.35 + land * 0.5));
    swing(B.LeftArm, Zax, -s * amp * 0.75 + air * 0.5);  swing(B.RightArm, Zax, s * amp * 0.75 + air * 0.5);
    swing(B.LeftForeArm, Zax, (walkA ? 0 : 0.85) * run * w); swing(B.RightForeArm, Zax, (walkA ? 0 : 0.85) * run * w);
    swing(B.Spine, Zax, -((0.05 + 0.16 * run) * w + land * 0.2)); swing(B.Spine1, Y, -s * 0.08 * w);
    if (B.Hips && hip0 && !walkA) { B.Hips.position.y = hip0.y - (Math.abs(c) * 0.035 * w + land * 0.12) / S; }

    // portal pulse + trigger: walking into the liquid is what takes you through
    const dp = Math.hypot(pos.x - door.x, pos.z - door.z);
    v.portal.near(THREE.MathUtils.clamp(1 - (dp - 1) / 6, 0, 1));
    if (!entering && dp < 1.35) { entering = true; enter(); }

    // camera: lagged orbit follow with a slight run FOV kick, kept above ground
    dist += (distT - dist) * Math.min(1, dt * 6);
    const head = new THREE.Vector3(pos.x, pos.y + 1.55, pos.z);
    const off = new THREE.Vector3(-Math.sin(camYaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(camYaw) * Math.cos(pitch)).multiplyScalar(dist);
    const want3 = head.clone().add(off).add(new THREE.Vector3(Math.cos(camYaw) * 0.45, 0, -Math.sin(camYaw) * 0.45));   // over-the-shoulder
    want3.y = Math.max(want3.y, ground(want3.x, -want3.z) + 0.45);
    camPos.lerp(want3, Math.min(1, dt * 7)); look.lerp(head, Math.min(1, dt * 10));
    camera.position.copy(camPos); camera.lookAt(look);
    const fv = 50 + run * 7; fov += (fv - fov) * Math.min(1, dt * 3); camera.fov = fov; camera.updateProjectionMatrix();
    P.focus.copy(pos);
  };

  async function enter() {
    hud.innerHTML = '<b>Stepping into the ITI lab…</b>';
    P.resumeAt = { xb: -71.8, yb: -9.5, away: true };
    await v.enterLab({ by: 'player' });
    stop(); entering = false;
  }
  v.onLabExit = () => { if (P.resumeAt) { const r = P.resumeAt; P.resumeAt = null; setTimeout(() => start(r), 50); } };
  return P;
}

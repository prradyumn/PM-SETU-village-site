// PM-SETU · playable ITI student: third-person explore mode for the river village.
// WASD / arrows move, Shift runs, Space jumps, drag (or click for mouse-look) orbits the camera, wheel zooms.
// Walk into the liquid portal at the ITI main entrance to drop into the lab.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadStudent } from './student.js';

export async function installPlayer(v) {
  const { THREE, scene, camera, orbit, toThree, renderer } = v;
  const terrain = v.groundAt, colliders = v.colliders || [];
  const ground = (xb, yb) => { const g = terrain(xb, yb), cg = v.campusGrid; return cg ? Math.max(g, cg.floorAt(xb, yb)) : g; };
  const wallHit = (xb, yb) => { const cg = v.campusGrid; if (!cg) return false;
    for (const [dx, dy] of [[0, 0], [.28, 0], [-.28, 0], [0, .28], [0, -.28]]) if (cg.wallAt(xb + dx, yb + dy)) return true; return false; };

  const ST = await loadStudent({ THREE, GLTFLoader, MeshoptDecoder });
  const { rig, model, FACE } = ST; scene.add(rig); ST.sunW.value.copy(v.sunDir);
  // soft contact shadow + a camera-side fill and a cool rim so he never turns into a silhouette in shade
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64;
  { const g = blobC.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2; blob.visible = false; scene.add(blob);
  // fill and rim live in the student's own shader (student.js): no extra lights in the village
  const envMap = v.effects.environment; model.traverse(o => { if (o.isMesh && o.material && envMap) o.material.envMap = envMap; });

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

  addEventListener('keydown', e => { if (!P.active || P.story) return; keys[e.code] = true;
    if (e.code === 'Space') { e.preventDefault(); if (grounded) { vy = 5.6; grounded = false; } }
    if (e.code === 'Escape' && !document.pointerLockElement) stop(); });
  addEventListener('keyup', e => { keys[e.code] = false; });
  let drag = null;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => { if (P.active) drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => drag = null);
  addEventListener('pointermove', e => {
    if (!P.active || P.story) return;
    let dx = 0, dy = 0;
    if (document.pointerLockElement === el) { dx = e.movementX; dy = e.movementY; }
    else if (drag) { dx = e.clientX - drag.x; dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; }
    camYaw -= dx * 0.0042; pitch = THREE.MathUtils.clamp(pitch + dy * 0.0032, -0.25, 1.05);
  });
  el.addEventListener('dblclick', () => { if (P.active) el.requestPointerLock?.(); });
  el.addEventListener('wheel', e => { if (P.active) { e.preventDefault(); distT = THREE.MathUtils.clamp(distT + e.deltaY * 0.004, 2.4, 10); } }, { passive: false });

  function start(at, opts = {}) {
    const sp = at || { xb: -50, yb: 6 };
    if (ST.back.value) P.backlit(false);
    P.story = !!opts.story; P.holdCam = false; P.drive = null; for (const k in keys) keys[k] = false;
    pos.copy(toThree(sp.xb, sp.yb, ground(sp.xb, sp.yb)));
    const d = new THREE.Vector3().subVectors(door, pos); yaw = camYaw = Math.atan2(d.x, d.z);
    vy = 0; grounded = true; entering = false;
    P.active = true; rig.visible = beam.visible = blob.visible = true; ST.fill.value = .28;
    if (sp.away) yaw = camYaw = yaw + Math.PI;     // coming back out of the lab: walk away from the door
    orbit.enabled = false; hud.style.display = exitBtn.style.display = P.story ? 'none' : '';
    if (P.story) beam.visible = false;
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
    if (ST.back.value) P.backlit(false);
    P.active = false; rig.visible = beam.visible = blob.visible = false; ST.fill.value = 0; P.drive = null; P.story = false; P.holdCam = false;
    hud.style.display = exitBtn.style.display = 'none'; orbit.enabled = true; document.exitPointerLock?.();
    orbit.target.copy(pos).add(new THREE.Vector3(0, 1.4, 0)); orbit.update();
  }
  exitBtn.onclick = stop;
  P.start = start; P.stop = stop;
  // story mode: walk a path of Blender (x, y) points; face a point; where the student is
  // story: the backlit look against the sunrise (warm sun rim, less fill and sky light), and back
  P.backlit = on => { ST.back.value = on ? 1 : 0; ST.fill.value = on ? .04 : .28; model.traverse(o => { if (o.isMesh && o.material) o.material.envMapIntensity = on ? .3 : .85; }); };
  P.walk = path => new Promise(done => { P.drive = { path, i: 0, done }; });
  P.face = (xb, yb) => { const t = toThree(xb, yb, 0); yaw = camYaw = Math.atan2(t.x - pos.x, t.z - pos.z); rig.rotation.y = yaw + FACE; };

  P.step = function (dt) {
    const t = performance.now() / 1000;
    beamMat.uniforms.uT.value = t;
    // input → desired move relative to the camera
    const fwd = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const mv = new THREE.Vector3();
    if (keys.KeyW || keys.ArrowUp) mv.add(fwd); if (keys.KeyS || keys.ArrowDown) mv.sub(fwd);
    if (keys.KeyD || keys.ArrowRight) mv.sub(right); if (keys.KeyA || keys.ArrowLeft) mv.add(right);
    // story autopilot: walk a path of Blender (x, y) points instead of reading the keys
    if (P.drive) {
      const D = P.drive, [tx, ty] = D.path[D.i], tp = toThree(tx, ty, 0), dx = tp.x - pos.x, dz = tp.z - pos.z, d = Math.hypot(dx, dz);
      if (d < (D.i === D.path.length - 1 ? .35 : .9)) { if (++D.i >= D.path.length) { P.drive = null; D.done(); } }
      else mv.set(dx / d, 0, dz / d);
    }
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

    ST.animate(dt, speedS, grounded, land);

    // portal pulse + trigger: walking into the liquid is what takes you through
    const dp = Math.hypot(pos.x - door.x, pos.z - door.z);
    v.portal.near(THREE.MathUtils.clamp(1 - (dp - 1) / 6, 0, 1));
    if (!entering && dp < 1.35) { entering = true; enter(); }

    // camera: lagged orbit follow with a slight run FOV kick, kept above ground (story mode may hold it for its own shot)
    if (P.story && speedS > .3) { let d = yaw - camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); camYaw += d * Math.min(1, dt * 1.4); }
    if (P.holdCam) { P.focus.copy(pos); P.pos = pos; P.speed = speedS; P.grounded = grounded; return; }
    dist += (distT - dist) * Math.min(1, dt * 6);
    const head = new THREE.Vector3(pos.x, pos.y + 1.55, pos.z);
    const off = new THREE.Vector3(-Math.sin(camYaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(camYaw) * Math.cos(pitch)).multiplyScalar(dist);
    const want3 = head.clone().add(off).add(new THREE.Vector3(Math.cos(camYaw) * 0.45, 0, -Math.sin(camYaw) * 0.45));   // over-the-shoulder
    want3.y = Math.max(want3.y, ground(want3.x, -want3.z) + 0.45);
    camPos.lerp(want3, Math.min(1, dt * 7)); look.lerp(head, Math.min(1, dt * 10));
    camera.position.copy(camPos); camera.lookAt(look);
    const run = THREE.MathUtils.clamp((speedS - 1.6) / 2.8, 0, 1), fv = 50 + run * 7; fov += (fv - fov) * Math.min(1, dt * 3); camera.fov = fov; camera.updateProjectionMatrix();
    P.focus.copy(pos); P.pos = pos; P.speed = speedS; P.grounded = grounded;   // read by the ambience for footsteps
  };

  async function enter() {
    if (!P.story) { hud.innerHTML = '<b>Stepping into the ITI lab…</b>'; P.resumeAt = { xb: -71.8, yb: -9.5, away: true }; }
    await v.enterLab({ by: 'player' });
    stop(); entering = false;
  }
  v.onLabExit = () => { if (P.resumeAt) { const r = P.resumeAt; P.resumeAt = null; setTimeout(() => start(r), 50); } };
  return P;
}

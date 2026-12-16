// PM-SETU · the ITI student: rigged model, retargeted Mixamo walk and procedural gait, shared by the village (player.js,
// three.js 0.170) and the lab (lab.js, the splat bundle's three.js 0.187). Pass in the THREE, GLTFLoader and MeshoptDecoder to use.
export async function loadStudent({ THREE, GLTFLoader, MeshoptDecoder }) {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  // ---- load the rigged student: gzip'd GLB with meshopt geometry (tools/build.mjs); works whether or not the host already un-gzipped it
  const r = await fetch(new URL('./player/student.bin', import.meta.url).href); if (!r.ok) throw new Error('student ' + r.status);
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
  const rig = new THREE.Group(); rig.add(model); rig.visible = false;
  // a cool fresnel rim, and (uFill, set by the village while you play) a soft camera-side fill so the student never turns
  // into a silhouette in shade. Done in the student's own shader: real lights would relight, and recompile, every material.
  const uFill = { value: 0 }, uBack = { value: 0 }, uSunW = { value: new THREE.Vector3(0, 1, 0) };   // uBack: the backlit look (story's sunrise shots)
  model.traverse(o => { if (o.isMesh && o.material) { o.material.customProgramCacheKey = () => 'student'; o.material.onBeforeCompile = sh => {
    sh.uniforms.uFill = uFill; sh.uniforms.uBack = uBack; sh.uniforms.uSunW = uSunW;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFill, uBack; uniform vec3 uSunW;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fr=pow(1.-clamp(dot(normalize(vViewPosition),-normal)*-1.,0.,1.),3.);\ntotalEmissiveRadiance+=vec3(.55,.68,.85)*fr*(.10+.22*uFill)+diffuseColor.rgb*vec3(1.,.95,.88)*uFill*(.35+.65*max(dot(normal,normalize(-vViewPosition)),0.));\nif(uBack>0.){vec3 sv=normalize((viewMatrix*vec4(uSunW,0.)).xyz);totalEmissiveRadiance+=vec3(1.,.6,.27)*pow(fr,.75)*smoothstep(-.15,.55,dot(normal,sv))*uBack*2.4;}');   // warm sun rim, only on the edges toward the sun
  }; } });
  const FACE = -Math.PI / 2;   // the model looks down its own +X

  const mixer = new THREE.AnimationMixer(model);
  const idleA = gltf.animations[0] ? mixer.clipAction(gltf.animations[0]) : null;
  if (idleA) idleA.play();
  // Mixamo walk (motion capture), remapped onto the student's own rest pose
  let walkA = null, armsA = null;
  try {
    const wj = await (await fetch(new URL('./player/walk.json', import.meta.url).href)).json();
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
  // the walk clip's own ground speed, from how far a foot travels back under the hips in one cycle (two steps a cycle):
  // playing the clip at speed / NAT keeps the planted foot still on the ground instead of skating
  let NAT = 1.45;
  if (walkA && B.LeftFoot) {
    const w0 = idleA ? idleA.getEffectiveWeight() : 0; if (idleA) idleA.setEffectiveWeight(0); walkA.setEffectiveWeight(1);
    const d = walkA.getClip().duration, p = new THREE.Vector3(); let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 32; i++) { mixer.setTime(d * i / 32); rig.updateMatrixWorld(true); B.LeftFoot.getWorldPosition(p); rig.worldToLocal(p); lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); }
    mixer.setTime(0); walkA.setEffectiveWeight(0); if (idleA) idleA.setEffectiveWeight(w0 || 1);
    if (hi > lo) NAT = clamp(2 * (hi - lo) / d, .9, 2.2);
  }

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
  let phase = 0, prevSpeed = 0, accel = 0, prevYaw = null, turn = 0, still = 0, headA = 0, glance = null;
  const look = { at: null };                       // set look.at to a world point and the student turns their head to it
  const _lp = new THREE.Vector3();
  // speedS m/s along the ground; grounded / land (0..1 landing squash) from the caller's physics
  function animate(dt, speedS, grounded = true, land = 0) {
    // body language, all layered on the animation and never touching movement: a lean into turns and when speeding up
    // or slowing down, a head that turns to what you walk up to, and small fidgets when you stand still
    const k = Math.min(1, dt * 6);
    accel += (clamp((speedS - prevSpeed) / Math.max(dt, 1e-3), -6, 6) - accel) * k; prevSpeed = speedS;
    const yawNow = rig.rotation.y; let dy = prevYaw === null ? 0 : yawNow - prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); prevYaw = yawNow;
    turn += (clamp(dy / Math.max(dt, 1e-3), -4, 4) - turn) * k;
    still = speedS < .05 ? still + dt : 0;
    // animation: idle clip underneath, procedural gait on top
    const w = Math.min(1, speedS / 1.6), run = clamp((speedS - 1.6) / 2.8, 0, 1);
    if (walkA) {
      walkA.setEffectiveWeight(grounded ? w : w * 0.4); if (idleA) idleA.setEffectiveWeight(1 - w);
      walkA.timeScale = Math.max(0.6, speedS / NAT) * (1 - 0.35 * run);   // running: longer strides, not just faster ones
    }
    mixer.update(dt);
    phase += dt * (speedS > 0.05 ? 2.2 + speedS * 0.95 : 0);
    
    const amp = (walkA ? 0.3 + 0.25 * run : 0.42 + 0.28 * run) * w, air = grounded ? 0 : 1, wp = walkA ? walkA.time / walkA.getClip().duration * 2 : phase;
    const s = Math.sin(wp * Math.PI), c = Math.cos(wp * Math.PI);
    swing(B.LeftUpLeg, Zax, (walkA ? 0 : s * amp) + air * 0.55);   swing(B.RightUpLeg, Zax, (walkA ? 0 : -s * amp) + air * 0.15);
    swing(B.LeftLeg, Zax, -((walkA ? 0 : Math.max(0, c) * (0.55 + 0.5 * run) * w) + air * 0.9 + land * 0.5));
    swing(B.RightLeg, Zax, -((walkA ? 0 : Math.max(0, -c) * (0.55 + 0.5 * run) * w) + air * 0.35 + land * 0.5));
    swing(B.LeftArm, Zax, -s * amp * 0.9 + air * 0.5);  swing(B.RightArm, Zax, s * amp * 0.9 + air * 0.5);
    // walking, the elbows never lock: a relaxed bend that deepens as each arm swings forward (+Z swings a limb forward)
    const elL = w * (0.16 + 0.24 * Math.max(0, -s)), elR = w * (0.16 + 0.24 * Math.max(0, s));
    swing(B.LeftForeArm, Zax, (walkA ? 0 : 0.85) * run * w + elL); swing(B.RightForeArm, Zax, (walkA ? 0 : 0.85) * run * w + elR);
    swing(B.Spine, Zax, -((0.05 + 0.16 * run) * w + land * 0.2)); swing(B.Spine1, Y, -s * 0.08 * w);
    if (B.Hips && hip0 && !walkA) { B.Hips.position.y = hip0.y - (Math.abs(c) * 0.035 * w + land * 0.12) / S; }
    swing(B.Spine, Zax, -clamp(accel * .022, -.07, .09));                        // lean forward speeding up, back slowing down
    swing(B.Spine, X, clamp(-turn * Math.min(1, speedS / 1.6) * .05, -.1, .1));   // and into the turn
    // head: towards look.at if it's in front of them, else an occasional glance around after standing a few seconds
    let want = 0;
    if (look.at) { _lp.copy(look.at); rig.worldToLocal(_lp); const a = Math.atan2(-_lp.z, _lp.x); if (Math.abs(a) < 1.9) want = clamp(a, -.95, .95); }
    else if (still > 3) {
      if (!glance && Math.random() < dt * .25) glance = { t: 0, d: 2.4 + Math.random(), a: (Math.random() < .5 ? -1 : 1) * (.35 + Math.random() * .35) };
    }
    if (glance) { glance.t += dt; want = glance.a * Math.sin(Math.PI * Math.min(1, glance.t / glance.d)); if (glance.t >= glance.d || speedS > .05 || look.at) glance = null; }
    headA += (want - headA) * Math.min(1, dt * 4);
    swing(B.Spine1, Y, headA * .3); swing(B.Head, Y, headA * .7);
    if (still > 1.5) swing(B.Hips, X, Math.sin(still * .55) * .02 * Math.min(1, still - 1.5));   // weight shifting foot to foot
  }
  return { rig, model, FACE, animate, S, fill: uFill, back: uBack, sunW: uSunW, look, NAT };
}

// PM-SETU · atmosphere pass: sun shafts through trees and roofs, and low morning mist over the river.
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function installRealism(v) {
  const { THREE, scene, camera, composer, toThree } = v;

  // ---- sun shafts: radial light scattering from the sun's screen position, masked by the bright sky
  const shafts = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(.5, .5) }, uAmt: { value: 0 }, uAspect: { value: 1 }, uSpread: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uAmt, uAspect, uSpread; varying vec2 vUv;
      void main(){
        vec4 base = texture2D(tDiffuse, vUv);
        if (uAmt < .001) { gl_FragColor = base; return; }
        // each pixel starts its 36 steps at its own random fraction of a step: without it a bright gap between two roofs is
        // copied 36 times at fixed spacing, and the copies show as stair steps down the walls. White noise, not a patterned
        // dither, so what's left reads as the film grain laid over it later
        float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 d = (vUv - uSun) * (1. / 36.) * .92; vec2 p = vUv + d * (.5 - jit); float decay = 1.; vec3 acc = vec3(0.);
        // a step that leaves the picture counts for nothing, fading out over the last few percent: the edge pixel repeated
        // (clamping) lit the whole frame in one step the moment the sky's first row came into a tilting shot
        // (the march only ever heads for the sun, so once it is out it stays out: stop there. With the sun well off screen
        // that is most of the 36 reads of most pixels, about a fifth of the frame's GPU time from the air)
        for (int i = 0; i < 36; i++) { p -= d; vec2 m = min(p, 1. - p); if (min(m.x, m.y) <= 0.) break;
          vec3 s = textureLod(tDiffuse, p, 0.).rgb; vec2 e = smoothstep(vec2(0.), vec2(.06), m);
          float l = dot(s, vec3(.2126,.7152,.0722)); acc += s * smoothstep(.72, 1.35, l) * decay * e.x * e.y; decay *= .955; }
        vec2 q = (vUv - uSun) * vec2(uAspect, 1.); float fall = exp(-dot(q, q) * 2.2);
        gl_FragColor = vec4(base.rgb + acc * (1. / 36.) * uAmt * vec3(1., .86, .66) * (.35 * uSpread + .65 * fall), base.a);   // spread: the scattered glow over the whole frame (0 keeps it round the sun)
      }`,
  });
  // shafts work on scene-linear light: before the output transform (OutputPass, or the village's grade pass that replaces it)
  let out = composer.passes.findIndex(p => p.isOutputPass || p.constructor?.name === 'OutputPass');
  if (out < 0) out = composer.passes.indexOf(v.effects.grade);
  composer.insertPass(shafts, out >= 0 ? out : composer.passes.length);
  const sunW = new THREE.Vector3(), camDir = new THREE.Vector3();
  const render0 = shafts.render.bind(shafts);
  shafts.render = (...a) => {
    sunW.copy(v.sunDir).multiplyScalar(4000).add(camera.position);
    camera.getWorldDirection(camDir);
    const facing = camDir.dot(v.sunDir);                 // only when looking roughly toward the sun
    sunW.project(camera);
    shafts.uniforms.uSun.value.set(sunW.x * .5 + .5, sunW.y * .5 + .5);
    shafts.uniforms.uAmt.value = THREE.MathUtils.smoothstep(facing, .15, .7) * 1.1 * (v.cine?.shaft ?? 1);
    shafts.uniforms.uAspect.value = camera.aspect; shafts.uniforms.uSpread.value = v.cine?.spread ?? 1;
    // facing away from the sun there's nothing to add: skip the full-screen copy and leave the image where it is
    shafts.needsSwap = shafts.uniforms.uAmt.value >= .001;
    if (shafts.needsSwap) render0(...a);
  };

  // ---- river mist: soft drifting layers hugging the water, fading near the camera so no edges show
  const mistMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uK: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.); }',
    fragmentShader: `uniform float uT, uK; uniform vec3 uCam; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 p = vW.xz * .045 + vec2(uT * .012, uT * .004);
        float m = n(p) * .55 + n(p * 2.3 + 7.) * .3 + n(p * 5.1 - 3.) * .15;
        float edge = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x) * smoothstep(0., .08, vUv.y) * smoothstep(1., .92, vUv.y);
        float near = smoothstep(18., 70., distance(vW, uCam));
        // a thin layer of mist only shows edge-on (looking along the water); from a drone overhead it is all but clear,
        // and what is left is soft, not the sheet's noise seen face-on
        float graze = 1. - abs(normalize(vW - uCam).y), side = smoothstep(.5, .93, graze);
        float a = smoothstep(mix(.25, .42, side), mix(1.05, .85, side), m) * edge * near * .16 * uK * mix(.28, 1., side);
        gl_FragColor = vec4(vec3(.86, .89, .9), a);
      }`,
  });
  const cx = y => 75 + 12 * Math.sin(y / 90), hw = y => 34 + 4 * Math.sin(y / 61 + 1.3);
  // all 26 sheets in one mesh: one draw call, and its uniforms update whenever any of it is on screen
  const sheets = [], o = new THREE.Object3D();
  for (let y = -330; y <= 330; y += 55) {
    for (const lift of [.55, 1.35]) {
      o.rotation.set(-Math.PI / 2, 0, Math.atan2(cx(y + 1) - cx(y - 1), 2) * -1); o.position.copy(toThree(cx(y), y, lift + .02)); o.updateMatrix();
      sheets.push(new THREE.PlaneGeometry(hw(y) * 2 + 26, 70).applyMatrix4(o.matrix));
    }
  }
  const mist = new THREE.Mesh(mergeGeometries(sheets), mistMat); mist.renderOrder = 3; mist.userData.noReflect = true;
  scene.add(mist);
  mist.onBeforeRender = () => { mistMat.uniforms.uT.value = performance.now() / 1000; mistMat.uniforms.uCam.value.copy(camera.position); mistMat.uniforms.uK.value = v.cine?.mist ?? 1; };
  return { shafts, mist };
}

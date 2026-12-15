// PM-SETU · the ITI portal: a standing pane of frosted, rippling glass with a bright rim. It really refracts and blurs what is
// behind it (MeshPhysicalMaterial transmission), so it reads as glass, not as a sticker. Shared by the village (three.js 0.170)
// and the lab (the splat bundle's three.js 0.187): pass in the THREE to use. Faces +Z; 2.5 m wide, 3.6 m tall.
export function makeGlassPortal(THREE, { envMap = null, w = 2.5, h = 3.6 } = {}) {
  const g = new THREE.Group(); g.name = 'ITI portal';

  // slow liquid ripples on the surface: a tiling normal map, scrolled two ways at once in the shader below
  const N = 256, cached = makeGlassPortal.ripple, cv = cached || document.createElement('canvas'); if (!cached) { cv.width = cv.height = N; makeGlassPortal.ripple = cv; }   // computed once, shared (it takes ~0.2 s)
  if (!cached) { const x = cv.getContext('2d'), img = x.createImageData(N, N), H = new Float32Array(N * N), TAU = Math.PI * 2;
    const waves = Array.from({ length: 9 }, (_, i) => [1 + (i * 7) % 5, 1 + (i * 3) % 4, (i * 1.7) % TAU, .7 / (1 + i * .35)]);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0; for (const [a, b, ph, amp] of waves) s += amp * Math.sin(TAU * (a * i + b * j) / N + ph) * Math.cos(TAU * (b * i - a * j) / N + ph * .5);
      H[j * N + i] = s;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const dx = H[j * N + (i + 1) % N] - H[j * N + (i + N - 1) % N], dy = H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i];
      const nx = -dx * 2.2, ny = -dy * 2.2, l = Math.hypot(nx, ny, 1), k = (j * N + i) * 4;
      img.data[k] = (nx / l * .5 + .5) * 255; img.data[k + 1] = (ny / l * .5 + .5) * 255; img.data[k + 2] = (1 / l * .5 + .5) * 255; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0); }
  const ripple = new THREE.CanvasTexture(cv); ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping; ripple.colorSpace = THREE.NoColorSpace;

  const uT = { value: 0 }, uNear = { value: 0 };
  const glass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(.93, .97, 1), transmission: 1, roughness: .2, thickness: .4, ior: 1.33, metalness: 0,
    attenuationColor: new THREE.Color(.78, .9, 1), attenuationDistance: 1.6, specularIntensity: 1,
    clearcoat: 1, clearcoatRoughness: .04, normalMap: ripple, normalScale: new THREE.Vector2(.28, .28),
    envMap, envMapIntensity: 1.3, side: THREE.FrontSide, iridescence: .35, iridescenceIOR: 1.25,
  });
  glass.onBeforeCompile = sh => {       // two ripple layers drifting against each other, and a soft cool glow inside the pane
    sh.uniforms.uT = uT; sh.uniforms.uNear = uNear;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uT, uNear;')
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D( normalMap, vNormalMapUv * 1.3 + vec2( uT * .021, uT * .013 ) ).xyz * 2.0 - 1.0;
        vec3 mapN2 = texture2D( normalMap, vNormalMapUv * 2.1 - vec2( uT * .017, -uT * .025 ) ).xyz * 2.0 - 1.0;
        mapN = normalize( vec3( ( mapN.xy + mapN2.xy * .6 ) * normalScale * ( 1. + uNear ), mapN.z ) );
        normal = normalize( tbn * mapN );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 q = vNormalMapUv * 2. - 1.; float r = length(q);
          totalEmissiveRadiance += vec3(.55, .8, 1.) * (.05 + .1 * uNear) * smoothstep(1., .2, r) * (.75 + .25 * sin(uT * 1.3 + r * 6.)); }`);
  };
  glass.customProgramCacheKey = () => 'iti-portal-glass';
  // From afar the pane is a few dozen pixels, but real transmission still re-renders everything behind it at full size every
  // frame. Beyond ~30 m it swaps to the same glass without transmission: see-through by blending, same ripples and glow.
  const farGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(.82, .9, 1), transparent: true, opacity: .42, depthWrite: false, roughness: .2, metalness: 0,
    clearcoat: 1, clearcoatRoughness: .04, normalMap: ripple, normalScale: new THREE.Vector2(.28, .28),
    envMap, envMapIntensity: 1.3, side: THREE.FrontSide, iridescence: .35, iridescenceIOR: 1.25,
  });
  farGlass.onBeforeCompile = glass.onBeforeCompile; farGlass.customProgramCacheKey = () => 'iti-portal-glass-far';
  // two one-sided panes back to back, not one DoubleSide pane: for a DoubleSide transmissive material three.js draws the back
  // faces into the transmission target while that same target is bound as their input (no MSAA here), a GL feedback loop
  // that is undefined on the GPU and can flicker
  const disc = new THREE.Mesh(new THREE.CircleGeometry(.5, 96), glass); disc.scale.set(w, h, 1); g.add(disc);
  const back = new THREE.Mesh(disc.geometry, glass); back.rotation.y = Math.PI; disc.add(back);
  // the rim: a thin bevel of brighter glass that catches the light, like the edge of a pane of crystal
  const rimM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.96, .99, 1), roughness: .08, metalness: 0, clearcoat: 1,
    emissive: new THREE.Color(.62, .82, 1), emissiveIntensity: .35, envMap, envMapIntensity: 1.6 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.5, .018, 12, 160), rimM); rim.scale.set(w, h, w); g.add(rim);
  // its light pooled on the floor
  const pc = document.createElement('canvas'); pc.width = pc.height = 64;
  { const x = pc.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); }
  const poolM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), color: new THREE.Color(.5, .75, 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, 2.4), poolM); pool.rotation.x = -Math.PI / 2; pool.renderOrder = 3; g.add(pool);

  let near = 0, want = 0;
  const _w = new THREE.Vector3();
  return Object.assign(g, {
    hit: disc, pool,
    // close: real refracting glass; far: the cheap pane (with a little hysteresis so it doesn't flicker at the boundary)
    lod(cam) { const d = cam.distanceTo(g.getWorldPosition(_w));
      if (disc.material === glass && d > 32) disc.material = back.material = farGlass; else if (disc.material === farGlass && d < 27) disc.material = back.material = glass; },
    // compile both looks up front, so the swap never stalls a frame
    warm(renderer, camera, scene) { const m = new THREE.Mesh(disc.geometry);
      return Promise.all([glass, farGlass].map(mat => { m.material = mat; return renderer.compileAsync(m, camera, scene); })); },
    setFloor(y) { pool.position.y = y - g.position.y + .02; },
    near(k) { want = Math.max(want, k); },
    tick(dt) {
      uT.value += dt; near += (want - near) * Math.min(1, dt * 4); want = 0; uNear.value = near;
      disc.position.y = rim.position.y = .05 * Math.sin(uT.value * .9);
      rimM.emissiveIntensity = .35 + .5 * near; poolM.opacity = .45 + .4 * near;
    },
  });
}

// Coordinates in the source survey use Blender's Z-up convention.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const base = new URL('./campus/', import.meta.url).href;
// start the downloads as soon as the page can (index.html calls this while the village is still loading)
export function prefetchCampus(ktx2) {
  const glbP = (async () => {
    const r = await fetch(base + 'iti_campus.bin'); if (!r.ok) throw new Error('campus ' + r.status);
    let b = new Uint8Array(await r.arrayBuffer());
    if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return b;
  })();
  // the baked masonry atlas is not GPU-compressed (ETC1S blotches its plaster and lettering): WebP, a third of the JPG
  const masonryP = (async () => { const img = new Image(); img.src = base + 'iti_campus_masonry.webp'; await img.decode(); return img; })();
  const stoneP = ktx2 ? ktx2.loadAsync('tex/concrete.ktx2').catch(() => null) : Promise.resolve(null);
  glbP.catch(() => {}); return { glbP, masonryP, stoneP };
}

export async function installCampus(v = window.__v, pre = prefetchCampus(v.ktx2)) {
  const { THREE, scene, stops } = v;
  // geometry: gzip'd GLB with meshopt geometry (tools/build.mjs), and the baked masonry atlas
  let [glb, img, stone] = await Promise.all([pre.glbP, pre.masonryP, pre.stoneP]);
  const masonry = new THREE.Texture(img); masonry.needsUpdate = true;
  if (!stone) stone = new THREE.TextureLoader().load('tex/lo/concrete.webp');
  masonry.flipY = false;
  masonry.colorSpace = THREE.SRGBColorSpace; masonry.wrapS = masonry.wrapT = THREE.RepeatWrapping; masonry.anisotropy = 8;
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + new DataView(glb.buffer, glb.byteOffset).getUint32(12, true))));
  const texMats = new Set(json.extras?.masonry || []);
  const { scene: campus } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), base);
  campus.traverse(o => { if (o.isMesh && texMats.has(o.material.name)) { o.material.map = masonry; o.material.needsUpdate = true; } });
  campus.name = 'Government ITI';
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  stone.colorSpace = THREE.SRGBColorSpace;
  const finish = (mesh, paving) => {
    const material = mesh.material;
    material.onBeforeCompile = sh => {
      sh.uniforms.campusFinish = { value: stone };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 campusPosition;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ncampusPosition=(modelMatrix*vec4(position,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 campusPosition; uniform sampler2D campusFinish;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 n=abs(normalize(cross(dFdx(campusPosition),dFdy(campusPosition))));
          vec2 uv=n.y>.65 ? campusPosition.xz : (n.z>n.x ? campusPosition.xy : campusPosition.zy);
          float mineral=dot(texture2D(campusFinish,uv*.5).rgb,vec3(.30,.59,.11));
          diffuseColor.rgb *= mix(.90, 1.08, smoothstep(.08,.58,mineral));
          ${paving ? 'diffuseColor.rgb*=.82+.18*smoothstep(.08,.5,mineral);' : ''}
          // weathering: grime rising from the ground, rain streaks under ledges, dusty patches and wheel-worn bands on paving
          float big=dot(texture2D(campusFinish,campusPosition.xz*.031).rgb,vec3(.33)), big2=dot(texture2D(campusFinish,campusPosition.xz*.011+.37).rgb,vec3(.33));
          if(n.y<.65){
            float base=1.-smoothstep(0.,1.1,campusPosition.y-3.95);
            float streak=dot(texture2D(campusFinish,vec2(uv.x*1.7,campusPosition.y*.06)).rgb,vec3(.33));
            diffuseColor.rgb*=1.-.40*base*(.6+.4*big)-.16*smoothstep(.42,.72,streak);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.03,.97,.9),base*.5);
          } else {
            float dust=smoothstep(.30,.62,big)*.6+smoothstep(.35,.7,big2)*.45;
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.72,.60),dust*${paving ? '.8' : '.5'});
            float wet=smoothstep(.66,.74,big2)*smoothstep(.62,.7,big);
            diffuseColor.rgb*=1.-wet*.42;
          }`);
      if(paving)sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=.54+.46*smoothstep(.08,.58,mineral);');
    };
    material.customProgramCacheKey = () => paving ? 'ITI paving' : 'ITI masonry';
  };
  campus.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = !mesh.material.isMeshBasicMaterial;
    // The village lights its static meshes with atlases. Give painted fittings the
    // same cool skylight floor that is already present in the baked masonry.
    if (mesh.material.emissive) mesh.material.emissive.copy(mesh.material.color).multiplyScalar(.64);
    if (mesh.material.name === 'Window glass') {
      mesh.material.envMap = v.effects.environment;
      // real glass: dark interior, crisp sky reflection that grows at grazing angles, faint warm tube-lights inside
      mesh.material.color.setRGB(.035, .05, .055);
      mesh.material.envMapIntensity = 1.55;
      mesh.material.metalness = .05;
      mesh.material.roughness = .06;
      mesh.material.emissive.setRGB(1, .86, .62); mesh.material.emissiveIntensity = .045;
      mesh.material.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gW;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngW=(modelMatrix*vec4(position,1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gW;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat tube=smoothstep(.93,1.,fract(gW.x*.42+gW.z*.42))*smoothstep(.6,.95,fract(gW.y*.31));\ntotalEmissiveRadiance*= .25+tube*6.;');
      };
    }
    if (mesh.material.isMeshBasicMaterial || mesh.material.name === 'Paving') finish(mesh,mesh.material.name === 'Paving');
    if (mesh.material.name === 'Limestone lettering') mesh.material.emissiveIntensity = 1.45;
    mesh.material.side = THREE.DoubleSide;
  });
  scene.add(campus);

  // walkable grid for the playable student: walls block, steps and plinths raise the floor
  {
    campus.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(campus), cell = .25;
    const x0 = box.min.x - 2, y0 = -box.max.z - 2, W = Math.ceil((box.max.x - box.min.x + 4) / cell), H = Math.ceil((box.max.z - box.min.z + 4) / cell);
    const wall = new Uint8Array(W * H), floor = new Float32Array(W * H).fill(-1e3);
    const ci = (xb, yb) => { const i = Math.floor((xb - x0) / cell), j = Math.floor((yb - y0) / cell); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), pt = new THREE.Vector3();
    campus.traverse(m => {
      if (!m.isMesh || /Leaf|Notice|lettering|Ochre/.test(m.material.name)) return;
      const pos = m.geometry.attributes.position, idx = m.geometry.index, mw = m.matrixWorld, nt = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw); b.fromBufferAttribute(pos, i1).applyMatrix4(mw); c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        nn.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const area = nn.length(); if (area < 1e-6) continue; nn.divideScalar(area);
        const g = v.groundAt((a.x + b.x + c.x) / 3, -(a.z + b.z + c.z) / 3), lo = Math.min(a.y, b.y, c.y), hi = Math.max(a.y, b.y, c.y);
        const steps = Math.min(400, Math.ceil(Math.sqrt(area) / cell * 1.5) + 1);
        if (Math.abs(nn.y) < .3) {
          if (hi < g + 1.2 || lo > g + 1.0) continue;               // risers and high walls never block
          for (let u = 0; u <= steps; u++) for (let w = 0; w + u <= steps; w++) {
            pt.copy(a).addScaledVector(e1, u / steps).addScaledVector(e2, w / steps);
            const k = ci(pt.x, -pt.z); if (k >= 0) wall[k] = 1;
          }
        } else if (nn.y > .7 && hi < g + 1.6 && hi > g + .05) {
          for (let u = 0; u <= steps; u++) for (let w = 0; w + u <= steps; w++) {
            pt.copy(a).addScaledVector(e1, u / steps).addScaledVector(e2, w / steps);
            const k = ci(pt.x, -pt.z); if (k >= 0 && pt.y > floor[k]) floor[k] = pt.y;
          }
        }
      }
    });
    v.campusGrid = { wallAt: (xb, yb) => { const k = ci(xb, yb); return k >= 0 && wall[k] === 1; },
                     floorAt: (xb, yb) => { const k = ci(xb, yb); return k >= 0 ? floor[k] : -1e3; } };
  }

  const blocks = scene.getObjectByName('blocks');
  for (const mesh of blocks.children) {
    if (!['block', 'boundary'].includes(mesh.name)) continue;
    const g = mesh.geometry, pos = g.attributes.position, index = g.index.array;
    const inside = i => pos.getX(i) >= -108.65 && pos.getX(i) <= -55.35 &&
      pos.getZ(i) >= -22.35 && pos.getZ(i) <= 40.35 &&
      pos.getY(i) >= 2.85 && pos.getY(i) <= 11.85;
    const keep = [];
    for (let i = 0; i < index.length; i += 3) {
      if (inside(index[i]) && inside(index[i + 1]) && inside(index[i + 2])) continue;
      keep.push(index[i], index[i + 1], index[i + 2]);
    }
    if (keep.length !== index.length) g.setIndex(keep);
    mesh.visible = keep.length > 0;
  }
  // Remove seeded field plants on the developed parcel. Copy their per-instance
  // illumination with the transforms so neighbouring fields keep the right bake.
  scene.traverse(mesh => {
    if (!mesh.isInstancedMesh || !/tuft_card|mustard_card|wheat_card/.test(mesh.material.map?.image?.src || '')) return;
    const matrix = mesh.instanceMatrix.array, light = mesh.geometry.attributes.aInd;
    let count = 0;
    for (let i = 0; i < mesh.count; i++) {
      const x = matrix[i*16 + 12], z = matrix[i*16 + 14];
      if (x > -108 && x < -55.8 && z > -22 && z < 40) continue;
      matrix.copyWithin(count*16, i*16, (i+1)*16);
      light.array.copyWithin(count*3, i*3, (i+1)*3);
      count++;
    }
    mesh.count = count; mesh.instanceMatrix.needsUpdate = light.needsUpdate = true;
  });
  // Pause in the courtyard, then move from the establishing view to the porch.
  Object.assign(stops.iti, {p: [-60.8, 5.8, 6.60], t: [-80.4, -17.3, 7.05], fov: 52, ev: 1.03});
  stops.doorway = {p: [-68.9,2.2,6.3], t: [-74.2,-15.8,5.1], fov: 54, ext: 80, ev: 1.03};
  v.doorway = true;
}

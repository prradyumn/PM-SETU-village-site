// pack a Blender export for the web: meshopt geometry (reorder + quantize), textures re-encoded as JPEG at most `px`
//   node tools/pack-glb.mjs <in.glb> <out.glb> [px=1024]
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsSpecular } from '@gltf-transform/extensions';
import { reorder, quantize, dedup, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
const [inp, out, pxA] = process.argv.slice(2), PX = +(pxA || 1024);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRMaterialsSpecular]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
for (const t of doc.getRoot().listTextures()) {
  const img = t.getImage(); if (!img) continue; const m = await sharp(img).metadata();
  const s = Math.min(PX, m.width), isN = /_n|nor/i.test(t.getName() + t.getURI());
  t.setImage(await sharp(img).resize(s, Math.round(s * m.height / m.width)).jpeg({ quality: isN ? 90 : 82 }).toBuffer()).setMimeType('image/jpeg');
}
await doc.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize());
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(out, doc);
console.log('packed', out);

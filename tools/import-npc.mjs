// Import d'un PNJ FBX animé (maillage + squelette + animations déjà sur place) en GLB léger.
// Usage (depuis la racine) :
//   node tools/import-npc.mjs <pnj.fbx> apps/web/public/models/tux.glb Walking,Idle_7,Wave_for_Help_4
// - ne garde que les clips listés ; texture recompressée en JPEG 1K (sips, macOS) ; matériau mat.
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { resolveObjectURL } from 'buffer';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup } from '@gltf-transform/functions';
const T = fileURLToPath(new URL('../apps/web/node_modules/three', import.meta.url));
const THREE = await import(`${T}/build/three.module.js`);
const { FBXLoader } = await import(`${T}/examples/jsm/loaders/FBXLoader.js`);
const { GLTFExporter } = await import(`${T}/examples/jsm/exporters/GLTFExporter.js`);

const [SRC, OUT, list] = process.argv.slice(2);
if (!list) throw new Error('Usage : import-npc.mjs <pnj.fbx> <sortie.glb> <Clip1,Clip2,...>');
const KEEP = list.split(',');

// Node n'a pas de DOM : textures non décodées (on garde l'URL du blob), FileReader minimal pour l'export.
THREE.TextureLoader.prototype.load = function (url) { const t = new THREE.Texture(); t.userData.url = url; return t; };
globalThis.FileReader = class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); }
  readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); }); }
};

const buf = readFileSync(SRC);
const root = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
const mesh = root.getObjectByProperty('isSkinnedMesh', true);
const texBlob = resolveObjectURL(mesh.material.map?.userData.url ?? '');
mesh.material = new THREE.MeshStandardMaterial({ name: 'corps' });
// Les UV FBX supposent une texture retournée (flipY), glTF non : on inverse v.
const uv = mesh.geometry.attributes.uv;
for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));

const kept = root.animations.filter((c) => KEEP.includes(c.name));
const missing = KEEP.filter((n) => !kept.some((c) => c.name === n));
if (missing.length) throw new Error(`Clips introuvables : ${missing.join(', ')} (dispo : ${root.animations.map((c) => c.name).join(', ')})`);

const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: kept });
const tmp = mkdtempSync(join(tmpdir(), 'pnj-'));
writeFileSync(join(tmp, 'raw.glb'), Buffer.from(glb));
const io = new NodeIO();
const doc = await io.read(join(tmp, 'raw.glb'));
if (texBlob) {
  const png = join(tmp, 'tex.png');
  const jpg = join(tmp, 'tex.jpg');
  writeFileSync(png, Buffer.from(await texBlob.arrayBuffer()));
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '1024', png, '--out', jpg], { stdio: 'ignore' });
  const tex = doc.createTexture('corps').setImage(readFileSync(jpg)).setMimeType('image/jpeg');
  for (const m of doc.getRoot().listMaterials()) m.setBaseColorTexture(tex).setRoughnessFactor(1).setMetallicFactor(0);
}
await doc.transform(prune(), dedup());
await io.write(OUT, doc);
console.log('écrit', OUT, kept.map((c) => c.name).join(', '));

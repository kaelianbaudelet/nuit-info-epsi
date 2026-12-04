// Import d'un « skin » de bot (FBX Meshy riggé) en GLB, avec les animations du visiteur reciblées dessus.
// Usage (depuis la racine) :
//   node tools/import-bot-skin.mjs <dossier_meshy> apps/web/public/models/bots/<nom>.glb
// Le dossier contient <dossier>.fbx et <dossier>.png (couleur de base).
// - Squelette Meshy (Hips, Spine02, neck…) ≠ squelette Mixamo du visiteur : les clips de visiteur.glb sont
//   reciblés os par os (table MAP) en alignant la direction de chaque os sur celle du visiteur au repos
//   (absorbe une pose de repos différente, T ou A), puis en appliquant la même rotation monde image par image.
// - Translation des hanches mise à l'échelle (rapport des hauteurs de hanches).
// - Extras du GLB : mesures des clips (copiées du visiteur) et hauteur du cou, lues par makeCharacter.
// - Texture recompressée en JPEG 1K (sips, macOS) ; cartes normal/rugosité ignorées (rendu toon).
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { basename, join } from 'path';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, quantize } from '@gltf-transform/functions';
const T = fileURLToPath(new URL('../apps/web/node_modules/three', import.meta.url));
const THREE = await import(`${T}/build/three.module.js`);
const { FBXLoader } = await import(`${T}/examples/jsm/loaders/FBXLoader.js`);
const { GLTFLoader } = await import(`${T}/examples/jsm/loaders/GLTFLoader.js`);
const { GLTFExporter } = await import(`${T}/examples/jsm/exporters/GLTFExporter.js`);

const [DIR, OUT] = process.argv.slice(2);
if (!OUT) throw new Error('Usage : import-bot-skin.mjs <dossier_meshy> <sortie.glb>');
const NAME = basename(DIR);
const VISITOR = fileURLToPath(new URL('../apps/web/public/models/visiteur.glb', import.meta.url));
/** Clips du visiteur reciblés (ceux dont l'Animator a besoin pour un bot). */
const CLIPS = ['Walking', 'Running', 'Idle_7', 'Idle_3', 'Idle_4', 'Idle_6'];
const FPS = 30;
/** Os du visiteur (Mixamo) → os du skin (Meshy). Pas de mains chez Meshy. */
const MAP = [
  ['mixamorigHips', 'Hips'],
  ['mixamorigSpine', 'Spine02'], ['mixamorigSpine1', 'Spine01'], ['mixamorigSpine2', 'Spine'],
  ['mixamorigNeck', 'neck'], ['mixamorigHead', 'Head'], ['mixamorigHeadTop_End', 'head_end'],
  ...['Left', 'Right'].flatMap((s) => [
    [`mixamorig${s}UpLeg`, `${s}UpLeg`], [`mixamorig${s}Leg`, `${s}Leg`], [`mixamorig${s}Foot`, `${s}Foot`], [`mixamorig${s}ToeBase`, `${s}ToeBase`],
    [`mixamorig${s}Shoulder`, `${s}Shoulder`], [`mixamorig${s}Arm`, `${s}Arm`], [`mixamorig${s}ForeArm`, `${s}ForeArm`],
  ]),
];
/** Enfant qui donne la direction de l'os (alignement des poses de repos). */
const CHILD = {
  Spine02: 'Spine01', Spine01: 'Spine', Spine: 'neck', neck: 'Head', Head: 'head_end',
  ...Object.fromEntries(['Left', 'Right'].flatMap((s) => [
    [`${s}UpLeg`, `${s}Leg`], [`${s}Leg`, `${s}Foot`], [`${s}Foot`, `${s}ToeBase`], [`${s}Shoulder`, `${s}Arm`], [`${s}Arm`, `${s}ForeArm`],
  ])),
};

// Node n'a pas de DOM : textures non décodées, FileReader minimal pour l'export.
globalThis.self = globalThis;
THREE.TextureLoader.prototype.load = function (url, onLoad) { const t = new THREE.Texture(); t.userData.url = url; if (onLoad) setTimeout(() => onLoad(t)); return t; };
globalThis.FileReader = class {
  readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); }
  readAsDataURL(b) { b.arrayBuffer().then((r) => { this.result = `data:${b.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); }); }
};
const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

// --- Source : le visiteur (squelette Mixamo + clips) ---
const src = await new Promise((res, rej) => new GLTFLoader().parse(ab(readFileSync(VISITOR)), '', res, rej));
const srcRoot = src.scene;
const srcBone = (n) => srcRoot.getObjectByName(n);
srcRoot.updateMatrixWorld(true);

// --- Cible : le skin Meshy ---
const root = new FBXLoader().parse(ab(readFileSync(join(DIR, `${NAME}.fbx`))), '');
const mesh = root.getObjectByProperty('isSkinnedMesh', true);
mesh.material = new THREE.MeshStandardMaterial({ name: 'peau' });
const uv = mesh.geometry.attributes.uv; // UV FBX → glTF : on inverse v
for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
root.animations = [];
root.updateMatrixWorld(true);
const tgtBone = (n) => root.getObjectByName(n);

const pairs = MAP.map(([s, t]) => ({ s: srcBone(s), t: tgtBone(t) })).filter((p) => p.s && p.t);
const missing = MAP.filter(([s, t]) => !srcBone(s) || !tgtBone(t)).map(([s, t]) => `${s}→${t}`);
if (missing.length) console.log('os non appariés :', missing.join(', '));
const depth = (o) => { let d = 0; for (let p = o.parent; p; p = p.parent) d++; return d; };
pairs.sort((a, b) => depth(a.t) - depth(b.t));

// Décalages de repos : orientation monde que l'os cible aurait s'il était posé comme le visiteur au repos.
const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
const wp = (o) => o.getWorldPosition(new THREE.Vector3());
const pairByT = new Map(pairs.map((p) => [p.t.name, p]));
for (const p of pairs) {
  let tRest = wq(p.t);
  const child = CHILD[p.t.name] && pairByT.get(CHILD[p.t.name]);
  if (child) {
    const ds = wp(child.s).sub(wp(p.s)).normalize();
    const dt = wp(child.t).sub(wp(p.t)).normalize();
    tRest = new THREE.Quaternion().setFromUnitVectors(dt, ds).multiply(tRest);
  }
  p.offset = wq(p.s).invert().multiply(tRest);
}
const hips = pairs.find((p) => p.t.name === 'Hips');
const sHips0 = wp(hips.s);
const tHips0 = wp(hips.t);
const k = tHips0.y / sHips0.y; // rapport des hauteurs de hanches (unités monde de chaque modèle)

const mixer = new THREE.AnimationMixer(srcRoot);
const clips = [];
for (const name of CLIPS) {
  const clip = src.animations.find((c) => c.name === name);
  if (!clip) throw new Error(`Clip absent du visiteur : ${name}`);
  mixer.stopAllAction();
  const act = mixer.clipAction(clip);
  act.reset().play();
  const n = Math.max(2, Math.round(clip.duration * FPS) + 1);
  const times = new Float32Array(n);
  const quats = new Map(pairs.map((p) => [p, new Float32Array(n * 4)]));
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * clip.duration;
    times[i] = t;
    mixer.setTime(t);
    srcRoot.updateMatrixWorld(true);
    for (const p of pairs) {
      const target = wq(p.s).multiply(p.offset);
      const parent = wq(p.t.parent);
      p.t.quaternion.copy(parent.invert().multiply(target));
      p.t.updateMatrixWorld(true);
      p.t.quaternion.toArray(quats.get(p), i * 4);
    }
    // Hanches : même déplacement monde que le visiteur (balancement, rebond), à l'échelle du skin.
    const w = tHips0.clone().add(wp(hips.s).sub(sHips0).multiplyScalar(k));
    hips.t.parent.worldToLocal(w).toArray(pos, i * 3);
  }
  const tracks = pairs.map((p) => new THREE.QuaternionKeyframeTrack(`${p.t.name}.quaternion`, times, quats.get(p)));
  tracks.push(new THREE.VectorKeyframeTrack(`${hips.t.name}.position`, times, pos));
  clips.push(new THREE.AnimationClip(name, clip.duration, tracks));
}
// Remet le squelette cible au repos avant l'export.
const fresh = new FBXLoader().parse(ab(readFileSync(join(DIR, `${NAME}.fbx`))), '');
fresh.traverse((o) => {
  const t = o.isBone && tgtBone(o.name);
  if (t) { t.position.copy(o.position); t.quaternion.copy(o.quaternion); t.scale.copy(o.scale); }
});
root.updateMatrixWorld(true);
const height = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).y;
const neck = wp(tgtBone('neck')).y - new THREE.Box3().setFromObject(mesh).min.y;

const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: clips });
const tmp = mkdtempSync(join(tmpdir(), 'skin-'));
writeFileSync(join(tmp, 'raw.glb'), Buffer.from(glb));
const io = new NodeIO();
const doc = await io.read(join(tmp, 'raw.glb'));
const jpg = join(tmp, 'tex.jpg');
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '1024', join(DIR, `${NAME}.png`), '--out', jpg], { stdio: 'ignore' });
const tex = doc.createTexture('peau').setImage(readFileSync(jpg)).setMimeType('image/jpeg');
for (const m of doc.getRoot().listMaterials()) m.setBaseColorTexture(tex).setRoughnessFactor(1).setMetallicFactor(0);
const extras = src.userData ?? {};
doc.getRoot().setExtras({ clips: extras.clips ?? {}, neck: +(neck / height).toFixed(4) });
await doc.transform(prune(), dedup(), quantize());
await io.write(OUT, doc);
console.log(`écrit ${OUT} (clips ${CLIPS.join(', ')}, cou ${(neck / height).toFixed(3)}, hanches ×${k.toFixed(3)})`);

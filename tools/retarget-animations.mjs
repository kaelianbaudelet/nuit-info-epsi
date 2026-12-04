// Reciblage d'animations Mixamo (FBX, T-pose) sur le personnage du visiteur (GLB, squelette Mixamo).
// Usage (depuis la racine, après `pnpm install`) :
//   node tools/retarget-animations.mjs \
//     <personnage.glb> <repos.glb> <marche.fbx> <course.fbx> apps/web/public/models/visiteur.glb
// <repos.glb> doit contenir une animation nommée « idle ». Le script affiche la vitesse native des clips :
// reporter les valeurs dans WALK_RATE / RUN_RATE (apps/web/src/components/player/Body.tsx).
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup } from '@gltf-transform/functions';
const T = fileURLToPath(new URL('../apps/web/node_modules/three', import.meta.url));
const THREE = await import(`${T}/build/three.module.js`);
const { FBXLoader } = await import(`${T}/examples/jsm/loaders/FBXLoader.js`);
const { GLTFLoader } = await import(`${T}/examples/jsm/loaders/GLTFLoader.js`);

const [CHAR, IDLE, WALK_FBX, RUN_FBX, OUT] = process.argv.slice(2);
if (!OUT) throw new Error('Usage : retarget-animations.mjs <personnage.glb> <repos.glb> <marche.fbx> <course.fbx> <sortie.glb>');
const ab = (f) => { const b = readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const loadFbx = (f) => { const g = new FBXLoader().parse(ab(f), ''); return { root: g, clip: g.animations[0] }; };
const loadGlb = (f, name) => new Promise((res, rej) => new GLTFLoader().parse(ab(f), '', (g) => res({ root: g.scene, clip: g.animations.find((a) => a.name === name) }), rej));

const SOURCES = [
  { name: 'idle', src: await loadGlb(IDLE, 'idle'), fps: 30 },
  { name: 'walk', src: loadFbx(WALK_FBX), fps: 30 },
  { name: 'run', src: loadFbx(RUN_FBX), fps: 30 },
];

// ---- Cible (gltf-transform) ----
const io = new NodeIO();
const dst = await io.read(CHAR);
const D = (() => {
  const nodes = dst.getRoot().listNodes();
  const parent = new Map();
  for (const n of nodes) for (const c of n.listChildren()) parent.set(c, n);
  return { nodes, parent };
})();
const key = (n) => n.replace(':', '');
function dWorld(node, over) {
  const chain = [];
  for (let n = node; n; n = D.parent.get(n)) chain.unshift(n);
  const m = new THREE.Matrix4();
  for (const n of chain) {
    const o = over?.get(n);
    m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...(o?.t ?? n.getTranslation())), o?.q ?? new THREE.Quaternion(...n.getRotation()), new THREE.Vector3(...n.getScale())));
  }
  return m;
}
const rotOf = (m) => { const p = new THREE.Vector3(), r = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, r, s); return r; };
const depth = (n) => { let d = 0; for (let p = D.parent.get(n); p; p = D.parent.get(p)) d++; return d; };
const bones = D.nodes.filter((n) => n.getName().startsWith('mixamorig:')).sort((a, b) => depth(a) - depth(b));
const dRest = new Map(bones.map((b) => [b, rotOf(dWorld(b))]));
const dHips = bones.find((b) => b.getName() === 'mixamorig:Hips');
const dHipsRest = new THREE.Vector3().setFromMatrixPosition(dWorld(dHips));
const dHipsParentInv = dWorld(D.parent.get(dHips)).invert();

for (const a of dst.getRoot().listAnimations()) a.dispose();
const buffer = dst.getRoot().listBuffers()[0];
const speeds = {};

for (const { name, src, fps } of SOURCES) {
  const { root, clip } = src;
  root.updateMatrixWorld(true);
  const sb = new Map();
  root.traverse((o) => o.isBone && sb.set(o.name, o));
  const sRest = new Map([...sb].map(([n, o]) => [n, o.getWorldQuaternion(new THREE.Quaternion())]));
  const sHips = sb.get('mixamorigHips');
  const sHipsRest = sHips.getWorldPosition(new THREE.Vector3());
  const ratio = dHipsRest.y / sHipsRest.y;
  const mixer = new THREE.AnimationMixer(root);
  const act = mixer.clipAction(clip);
  act.setLoop(THREE.LoopOnce, 1);
  act.clampWhenFinished = true;
  act.play();
  const n = Math.max(2, Math.round(clip.duration * fps) + 1);
  const times = Float32Array.from({ length: n }, (_, i) => (i / (n - 1)) * clip.duration);
  const used = bones.filter((b) => sb.has(key(b.getName())));
  const rot = new Map(used.map((b) => [b, new Float32Array(n * 4)]));
  const disp = [];
  times.forEach((t, fi) => {
    mixer.setTime(t);
    root.updateMatrixWorld(true);
    const world = new Map();
    for (const b of used) {
      const s = sb.get(key(b.getName()));
      const sw = s.getWorldQuaternion(new THREE.Quaternion());
      const W = sw.multiply(sRest.get(key(b.getName())).clone().invert()).multiply(dRest.get(b));
      const p = D.parent.get(b);
      const pW = world.get(p) ?? rotOf(dWorld(p));
      pW.clone().invert().multiply(W).toArray(rot.get(b), fi * 4);
      world.set(b, W);
    }
    disp.push(sHips.getWorldPosition(new THREE.Vector3()).sub(sHipsRest).multiplyScalar(ratio));
  });
  // Sur place : on retire la dérive horizontale (tendance linéaire du premier au dernier pas).
  const drift = disp[n - 1].clone().sub(disp[0]);
  drift.y = 0;
  speeds[name] = drift.length() / clip.duration;
  const hips = new Float32Array(n * 3);
  disp.forEach((d, i) => {
    const p = d.clone().sub(drift.clone().multiplyScalar(i / (n - 1)));
    if (drift.lengthSq() > 0) p.sub(new THREE.Vector3(disp[0].x, 0, disp[0].z));
    dHipsRest.clone().add(p).applyMatrix4(dHipsParentInv).toArray(hips, i * 3);
  });
  const input = dst.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
  const anim = dst.createAnimation(name);
  const add = (node, path, arr, type) => {
    const s = dst.createAnimationSampler().setInput(input).setOutput(dst.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR');
    anim.addSampler(s).addChannel(dst.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s));
  };
  for (const b of used) add(b, 'rotation', rot.get(b), 'VEC4');
  add(dHips, 'translation', hips, 'VEC3');
  console.log(name, n, 'frames', clip.duration.toFixed(2), 's', 'bones', used.length, 'speed', speeds[name].toFixed(2), 'm/s');
}
dst.getRoot().setExtras({ speeds });
for (const m of dst.getRoot().listMaterials()) { m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
for (const e of dst.getRoot().listExtensionsUsed()) e.dispose();
await dst.transform(prune(), dedup());
await io.write(OUT, dst);
console.log('written', OUT);

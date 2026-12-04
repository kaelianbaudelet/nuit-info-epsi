// Import d'un personnage FBX animé (maillage + squelette Mixamo + animations) en GLB pour le visiteur.
// Usage (depuis la racine, après `pnpm install`) :
//   node tools/import-character.mjs <personnage.fbx> apps/web/public/models/visiteur.glb [col]
// - garde les animations sur place (les clips qui font avancer le personnage sont ignorés) ;
// - sépare la tête dans un second matériau « tete » (caché à la première personne) ; [col] = hauteur de
//   coupe au-dessus du cou, en unités du FBX ;
// - mesure pour chaque clip la vitesse native (hauteurs/s) et les appuis (instants normalisés où le pied
//   avant se pose), stockés dans les extras du GLB et lus par Body.tsx ;
// - recompresse la texture en JPEG 2K (sips, macOS).
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { resolveObjectURL } from 'buffer';
import { fileURLToPath } from 'url';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { prune, dedup } from '@gltf-transform/functions';
const T = fileURLToPath(new URL('../apps/web/node_modules/three', import.meta.url));
const THREE = await import(`${T}/build/three.module.js`);
const { FBXLoader } = await import(`${T}/examples/jsm/loaders/FBXLoader.js`);
const { GLTFExporter } = await import(`${T}/examples/jsm/exporters/GLTFExporter.js`);

const [SRC, OUT, collar = '2'] = process.argv.slice(2);
if (!OUT) throw new Error('Usage : import-character.mjs <personnage.fbx> <sortie.glb> [col]');
const COLLAR = Number(collar);
/** Poids cumulé tête + cou au-delà duquel un sommet appartient à la tête (cheveux de la nuque compris). */
const HEAD_W = 0.1;
/** Hauteur (unités FBX) sous le cou jusqu'où les sommets situés derrière le cou vont avec la tête. */
const NAPE = 6;
/** Clips qui avancent mais qu'on garde, convertis sur place (saut en courant). */
const MAKE_IN_PLACE = ['Run_and_Leap'];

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
mesh.material = new THREE.MeshStandardMaterial({ name: 'peau' });
// Les UV FBX supposent une texture retournée (flipY), glTF non : on inverse v.
const uv = mesh.geometry.attributes.uv;
for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));

const find = (re) => { let r; root.traverse((o) => { if (!r && o.isBone && re.test(o.name)) r = o; }); return r; };
const hips = find(/hips$/i);
const [footL, footR] = [find(/leftfoot$/i), find(/rightfoot$/i)];
root.updateMatrixWorld(true);
const neckPos = find(/neck$/i).getWorldPosition(new THREE.Vector3());
const neckY = neckPos.y;
const neckZ = neckPos.z;
const height = new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).y;

// Tête et cou dans un groupe à part (matériau 1) : triangles liés aux os de la tête/du cou ou au-dessus du col.
// Replier l'os du cou étirerait les sommets à poids mixtes : on cache ce matériau à la place.
const neckBone = mesh.skeleton.bones.findIndex((b) => /neck$/i.test(b.name));
const headBones = new Set(mesh.skeleton.bones.flatMap((b, i) => (/head/i.test(b.name) ? [i] : [])));
{
  const g = mesh.geometry;
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const v = new THREE.Vector3();
  const isHead = new Uint8Array(pos.count).map((_, i) => {
    let w = 0;
    for (let k = 0; k < 4; k++) if (headBones.has(si.getComponent(i, k)) || si.getComponent(i, k) === neckBone) w += sw.getComponent(i, k);
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    // Cheveux de la nuque : derrière le cou, au-dessus des épaules (souvent pesés sur les épaules).
    const nape = v.y > neckY - NAPE && v.z < neckZ - 2;
    return w > HEAD_W || nape || v.y > neckY + COLLAR ? 1 : 0;
  });
  const src = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  const body = [], head = [];
  for (let t = 0; t < src.length; t += 3) {
    const tri = src.slice(t, t + 3);
    (tri.some((i) => isHead[i]) ? head : body).push(...tri);
  }
  const cap = capCut(g, body, head);
  g.setIndex([...body, ...head, ...cap]);
  g.clearGroups();
  g.addGroup(0, body.length, 0);
  g.addGroup(body.length, head.length, 1);
  g.addGroup(body.length + head.length, cap.length, 2);
  mesh.material = [mesh.material, new THREE.MeshStandardMaterial({ name: 'tete' }), new THREE.MeshStandardMaterial({ name: 'col', color: 0x6a625f })];
  console.log(`tête : ${head.length / 3} triangles sur ${src.length / 3}, col : ${cap.length / 3} triangles`);
}

/**
 * Ferme la coupure entre le corps et la tête : chaque bord libre du corps qui touche la tête est relié au
 * centre de sa boucle (éventail, sens inverse du triangle voisin donc normale vers l'extérieur). Sans ça,
 * à la première personne on verrait l'intérieur du maillage par l'encolure. Ajoute un sommet par boucle.
 */
function capCut(g, body, head) {
  const pos = g.attributes.position;
  const key = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((x) => Math.round(x * 100)).join(',');
  const headKeys = new Set(head.map(key));
  const edges = new Map();
  for (let t = 0; t < body.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = body[t + e], b = body[t + ((e + 1) % 3)];
      const [ka, kb] = [key(a), key(b)];
      const k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      const cur = edges.get(k);
      edges.set(k, cur ? null : { a, b, ka, kb });
    }
  }
  const free = [...edges.values()].filter((e) => e && headKeys.has(e.ka) && headKeys.has(e.kb));
  // Boucles = composantes connexes des bords libres.
  const parent = new Map();
  const findRoot = (k) => { while (parent.get(k) !== k) k = parent.get(k); return k; };
  for (const e of free) for (const k of [e.ka, e.kb]) if (!parent.has(k)) parent.set(k, k);
  for (const e of free) parent.set(findRoot(e.ka), findRoot(e.kb));
  const loops = new Map();
  for (const e of free) { const r = findRoot(e.ka); if (!loops.has(r)) loops.set(r, []); loops.get(r).push(e); }
  // Nouveaux sommets (un centre par boucle) : copie des attributs du premier sommet de la boucle.
  const names = Object.keys(g.attributes);
  const base = pos.count;
  const grown = Object.fromEntries(names.map((n) => {
    const at = g.attributes[n];
    const arr = new at.array.constructor((base + loops.size) * at.itemSize);
    arr.set(at.array);
    return [n, arr];
  }));
  const tris = [];
  let c = base;
  for (const loop of loops.values()) {
    const center = new THREE.Vector3();
    for (const e of loop) center.add(new THREE.Vector3().fromBufferAttribute(pos, e.a));
    center.divideScalar(loop.length);
    for (const n of names) {
      const at = g.attributes[n];
      for (let k = 0; k < at.itemSize; k++) grown[n][c * at.itemSize + k] = at.array[loop[0].a * at.itemSize + k];
    }
    grown.position.set(center.toArray(), c * 3);
    for (const e of loop) tris.push(e.b, e.a, c);
    c++;
  }
  for (const n of names) {
    const at = g.attributes[n];
    g.setAttribute(n, new THREE.BufferAttribute(grown[n], at.itemSize, at.normalized));
  }
  return tris;
}

// Analyse des clips : sur place ou non, vitesse native, appuis.
const mixer = new THREE.AnimationMixer(root);
const toRoot = (o) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
const clips = {};
const kept = [];
function sample(clip) {
  mixer.stopAllAction();
  mixer.uncacheClip(clip);
  const act = mixer.clipAction(clip);
  act.reset().setLoop(THREE.LoopOnce, 1);
  act.clampWhenFinished = true;
  act.play();
  const n = Math.round(clip.duration * 60) + 1;
  const f = [];
  for (let i = 0; i < n; i++) {
    mixer.setTime((i / (n - 1)) * clip.duration);
    root.updateMatrixWorld(true);
    const h = toRoot(hips);
    f.push({ h, l: toRoot(footL).sub(h), r: toRoot(footR).sub(h) });
  }
  return { n, f };
}

/** Retire l'avancée horizontale des hanches (tendance linéaire du début à la fin) : clip joué sur place. */
function makeInPlace(clip, f, n) {
  const track = clip.tracks.find((t) => /hips\.position$/i.test(t.name));
  if (!track) return;
  const d = f[n - 1].h.clone().sub(f[0].h);
  d.y = 0;
  // Vecteur exprimé dans l'espace du parent des hanches (sans normaliser : l'échelle compte).
  hips.parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix3().setFromMatrix4(hips.parent.matrixWorld.clone().invert());
  const local = d.applyMatrix3(inv);
  const v = track.values;
  for (let i = 0; i < track.times.length; i++) {
    const k = track.times[i] / clip.duration;
    v[i * 3] -= local.x * k;
    v[i * 3 + 1] -= local.y * k;
    v[i * 3 + 2] -= local.z * k;
  }
}

for (const clip of root.animations) {
  let { n, f } = sample(clip);
  let drift = Math.hypot(f[n - 1].h.x - f[0].h.x, f[n - 1].h.z - f[0].h.z);
  if (drift > 0.1 * height && MAKE_IN_PLACE.includes(clip.name)) {
    makeInPlace(clip, f, n);
    ({ n, f } = sample(clip));
    const after = Math.hypot(f[n - 1].h.x - f[0].h.x, f[n - 1].h.z - f[0].h.z);
    console.log(`mis sur place : ${clip.name} (avance ${drift.toFixed(0)} → ${after.toFixed(1)})`);
    drift = after;
  }
  if (drift > 0.1 * height) { console.log(`ignoré (avance) : ${clip.name}`); continue; }
  let travel = 0;
  for (let i = 1; i < n; i++) {
    const k = f[i].l.y < f[i].r.y ? 'l' : 'r';
    travel += Math.hypot(f[i][k].x - f[i - 1][k].x, f[i][k].z - f[i - 1][k].z);
  }
  // Appuis : maxima de l'écart avant-arrière des pieds (axe +Z, sens du modèle) = talon avant qui se pose.
  const spread = f.map((x) => x.l.z - x.r.z);
  const peak = Math.max(...spread.map(Math.abs));
  const strikes = [];
  for (let i = 0; i < n - 1; i++) {
    const p = spread[(i - 1 + n - 1) % (n - 1)], c = spread[i], q = spread[i + 1];
    if (Math.abs(c) > 0.5 * peak && Math.abs(c) >= Math.abs(p) && Math.abs(c) > Math.abs(q)) strikes.push(+(i / (n - 1)).toFixed(3));
  }
  const left = strikes.find((t) => spread[Math.round(t * (n - 1))] > 0) ?? 0;
  clips[clip.name] = { speed: +(travel / clip.duration / height).toFixed(3), strikes, left };
  kept.push(clip);
  console.log(`${clip.name.padEnd(26)} ${clip.duration.toFixed(2)} s  vitesse ${clips[clip.name].speed} h/s  appuis ${strikes.join(' ')} (gauche ${left})`);
}

const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: kept });
const tmp = mkdtempSync(join(tmpdir(), 'perso-'));
writeFileSync(join(tmp, 'raw.glb'), Buffer.from(glb));

const io = new NodeIO();
const doc = await io.read(join(tmp, 'raw.glb'));
if (texBlob) {
  const png = join(tmp, 'tex.png');
  const jpg = join(tmp, 'tex.jpg');
  writeFileSync(png, Buffer.from(await texBlob.arrayBuffer()));
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', '2048', png, '--out', jpg], { stdio: 'ignore' });
  const tex = doc.createTexture('peau').setImage(readFileSync(jpg)).setMimeType('image/jpeg');
  for (const m of doc.getRoot().listMaterials()) m.setBaseColorTexture(tex).setRoughnessFactor(1).setMetallicFactor(0);
}
doc.getRoot().setExtras({ clips, neck: +(neckY / height).toFixed(4) });
// dedup sans les matériaux : « peau » et « tete » sont identiques mais doivent rester séparés.
await doc.transform(prune(), dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }));
await io.write(OUT, doc);
console.log('écrit', OUT);

import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { toonGradient } from '../../lib/materials';
import { Animator, type ClipMeta } from './animator';

/** Hauteur du cou (m) : juste sous l'œil (EYE_H), pieds au sol (le modèle a une grosse tête cartoon). */
export const NECK_H = 1.52;
const FACING = Math.PI; // Mixamo regarde vers +Z, le joueur vers -Z.

export interface Character {
  /** Pivot au sol : position et lacet (même convention que `player.yaw`). */
  root: THREE.Group;
  model: THREE.Object3D;
  neck: THREE.Bone;
  /** Matériaux de la tête (cachés à la première personne). */
  head: THREE.Material[];
  anim: Animator;
}

/**
 * Instance indépendante du personnage (squelette cloné, mixeur propre), matériaux toon.
 * `shared` : cache de matériaux partagé entre instances (les bots), absent pour le joueur
 * dont la tête est masquée individuellement. `height` : taille totale voulue (m) ; par défaut, mise à
 * l'échelle par la hauteur du cou (personnage du visiteur).
 */
export function makeCharacter(gltf: GLTF, shared?: Map<THREE.Material, THREE.Material>, height?: number): Character {
  const model = clone(gltf.scene);
  const head: THREE.Material[] = [];
  model.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    const old = mesh.material as THREE.MeshStandardMaterial;
    let m = shared?.get(old);
    if (!m) {
      m = new THREE.MeshToonMaterial({ map: old.map, color: old.map ? 0xffffff : old.color, gradientMap: toonGradient });
      shared?.set(old, m);
    }
    if (old.name === 'tete' && !head.includes(m)) head.push(m);
    mesh.material = m;
    mesh.castShadow = true;
  });
  const neck = (model.getObjectByName('mixamorigNeck') ?? model.getObjectByName('neck')) as THREE.Bone;
  const root = new THREE.Group();
  model.rotation.y = FACING;
  root.add(model);

  const extras = gltf.userData as { clips?: Record<string, ClipMeta>; neck?: number };
  root.updateMatrixWorld(true); // squelette en pose de liaison avant de mesurer
  const h = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y;
  const scale = height ? height / h : NECK_H / ((extras.neck ?? 0.8) * h);
  model.scale.setScalar(scale);
  const anim = new Animator(new THREE.AnimationMixer(model), gltf.animations, extras.clips ?? {}, h * scale);
  anim.update(0, 0, false, 1, 1, 1);
  root.updateMatrixWorld(true);
  return { root, model, neck, head, anim };
}

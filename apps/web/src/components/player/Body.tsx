import { useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { motion, player, useGame } from '../../state/store';
import { Animator, CLIPS } from './animator';
import { makeCharacter } from './character';
import { RUN, WALK } from './Player';

/**
 * Corps du visiteur : personnage riggé (squelette Mixamo) animé par ses captures Mixamo (repos, idles,
 * marche, course, saut ; voir animator.ts). À la première personne, le matériau de la tête est caché :
 * on voit le bord du buste, les bras, les jambes ; avec la caméra détachée (F6) la tête est affichée.
 * La caméra suit l'os du cou : le balancement de la vue correspond exactement aux pas du corps.
 * Modèle et animations : voir public/models/CREDITS.md. Les bots (Bots.tsx) en sont des clones.
 */
export const BODY_URL = '/models/visiteur.glb';

/**
 * La caméra est légèrement devant le buste (le corps est décalé vers l'arrière) : en baissant les yeux
 * on voit les bras et les jambes, jamais l'intérieur du torse ; un peu plus de recul en regardant en bas.
 */
const NECK_BEHIND = 0.12;
const LEAN = 0.04;
/** Plafonds de cadence : au-delà, le pied glisse un peu plutôt que de pédaler. */
export const WALK_CAP = 1.7;
const RUN_CAP = 1.5;

interface Rig {
  root: THREE.Group;
  neck: THREE.Bone;
  head: THREE.Material[];
  anim: Animator;
  base: THREE.Vector3;
  walkRate: number;
  runRate: number;
}

function setup(gltf: GLTF): Rig {
  const { root, model, neck, head, anim } = makeCharacter(gltf);
  // Le maillage est collé à la caméra : sa sphère englobante (pose de repos) n'est pas fiable.
  model.traverse((o) => void (o.frustumCulled = false));
  const base = root.worldToLocal(neck.getWorldPosition(new THREE.Vector3()));
  model.position.z = NECK_BEHIND - base.z;
  base.z = NECK_BEHIND;
  const walkRate = anim.rate(CLIPS.walk, WALK, WALK_CAP);
  const runRate = anim.rate(CLIPS.run, RUN, RUN_CAP);
  return { root, neck, head, anim, base, walkRate, runRate };
}

const tmp = new THREE.Vector3();

export function Body() {
  const gltf = useLoader(GLTFLoader, BODY_URL);
  const rig = useMemo(() => setup(gltf), [gltf]);

  useFrame((_, rawDt) => {
    const { root, neck, head, anim, base } = rig;
    root.visible = useGame.getState().mode !== 'start';
    if (!root.visible) return;
    for (const m of head) {
      m.visible = motion.detached;
      m.userData.outlineParameters = { visible: motion.detached }; // sinon OutlineEffect dessine encore la tête
    }
    if (motion.jump) {
      anim.startJump(motion.gait > 1.2);
      motion.jump = false;
    }
    anim.update(Math.min(rawDt, 0.1), motion.gait, motion.moving, motion.dir, rig.walkRate, rig.runRate);

    const lean = motion.detached ? 0 : Math.max(0, -player.pitch) * LEAN;
    root.position.set(player.x + Math.sin(player.yaw) * lean, 0, player.z + Math.cos(player.yaw) * lean);
    root.rotation.y = player.yaw;
    root.updateMatrixWorld(true);
    // Mouvement de la tête produit par l'animation, transmis à la caméra (voir shake dans Player).
    root.worldToLocal(neck.getWorldPosition(tmp));
    if (!motion.detached) {
      // Le corps penché en avant (course) ne passe pas sous la caméra : le cou reste à NECK_BEHIND.
      const back = Math.max(0, base.z - tmp.z);
      root.position.x += Math.sin(player.yaw) * back;
      root.position.z += Math.cos(player.yaw) * back;
      root.updateMatrixWorld(true);
    }
    motion.headX = tmp.x - base.x;
    motion.headY = tmp.y - base.y;
    motion.jumpWeight = anim.jumpWeight;
  });

  return <primitive object={rig.root} />;
}

useLoader.preload(GLTFLoader, BODY_URL);

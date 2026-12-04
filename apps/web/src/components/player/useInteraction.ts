import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useGame } from '../../state/store';
import { interactables } from './registry';

export const INTERACT_DISTANCE = 2.5;
const CENTER = new THREE.Vector2(0, 0);

/** Raycast depuis le centre de l'écran : quelle œuvre est visée à moins de 2,5 m ? */
export function useInteraction() {
  const camera = useThree((s) => s.camera);
  const ray = useMemo(() => {
    const r = new THREE.Raycaster();
    r.far = INTERACT_DISTANCE;
    return r;
  }, []);

  useFrame(() => {
    const game = useGame.getState();
    let id: string | null = null;
    if (game.mode === 'playing') {
      ray.setFromCamera(CENTER, camera);
      const hit = ray.intersectObjects([...interactables.values()], false)[0];
      id = (hit?.object.userData.exhibitId as string | undefined) ?? null;
    }
    if (id !== game.targetId) game.setTarget(id);
  });
}

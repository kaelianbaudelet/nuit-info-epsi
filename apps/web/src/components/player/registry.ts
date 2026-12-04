import type * as THREE from 'three';

/** Objets examinables, visés par le raycast de useInteraction. */
export const interactables = new Map<string, THREE.Object3D>();

/** Ref callback : enregistre un mesh comme cible de l'œuvre `id` (et le retire au démontage). */
export function registerInteractable(id: string) {
  return (obj: THREE.Object3D | null) => {
    if (obj) {
      obj.userData.exhibitId = id;
      interactables.set(id, obj);
    } else interactables.delete(id);
  };
}

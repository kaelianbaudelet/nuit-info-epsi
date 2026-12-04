import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';

/**
 * Contours « dessin animé » : OutlineEffect redessine chaque objet en coque inversée sombre.
 * Prend la main sur le rendu (priorité 1). Désactivable par matériau via userData.outlineParameters.
 */
export function Outlines() {
  const gl = useThree((s) => s.gl);
  const effect = useMemo(
    () => new OutlineEffect(gl, { defaultThickness: 0.0035, defaultColor: [0.16, 0.1, 0.07], defaultAlpha: 1 }),
    [gl],
  );
  useFrame((s) => effect.render(s.scene, s.camera), 1);
  return null;
}
